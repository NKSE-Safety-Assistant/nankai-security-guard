/*
 * 错题本数据层(学生端共用)
 *
 * 数据只保存在当前浏览器的 localStorage 中,按学生身份分开存放:
 *   键名 = "nks_" + 飞书用户ID + ":" + "mistakes"
 *
 * 对外接口(window.NKMistakes):
 *   ready                                        等待读取学生身份,返回 true/false
 *   recordResult({question, selected, correct})  记录一次作答结果
 *   review(id, selected)                         在错题本中重新作答,返回判分结果
 *   list() / stats()                             读取错题与统计
 *   setMastered(id, false)                       取消已掌握,改回待复习
 *   remove(id) / clear()                         删除单题 / 清空
 *
 * 规则:
 *   - 答错:收录进错题本(已在其中则错误次数 +1),状态变为"待复习"。
 *   - 已掌握只能通过答对获得:答对一次即自动标记为"已掌握"。
 *     本模块不提供"直接标记为已掌握"的接口;setMastered(id, true) 会被拒绝。
 */
(() => {
  'use strict';

  const root = typeof window !== 'undefined' ? window : globalThis;
  const STORE_KEY = 'mistakes';
  const CHANGE_EVENT = 'nk-mistakes-changed';
  const MAX_ITEMS = 300;
  const staticDemo = root.location.protocol === 'file:' || String(root.location.hostname).endsWith('.github.io');

  let prefix = null;

  // ---------- 学生身份 ----------
  async function resolveIdentity() {
    if (staticDemo) return 'nks_';
    try {
      const response = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!response.ok) return null;
      const payload = await response.json();
      const user = payload && payload.user;
      if (!user || user.role !== 'student' || !user.feishuUserId) return null;
      return 'nks_' + user.feishuUserId + ':';
    } catch {
      return null;
    }
  }

  const ready = resolveIdentity().then((value) => {
    prefix = value;
    return value !== null;
  });

  // ---------- 数据整理 ----------
  function toIndexes(value) {
    if (value === undefined || value === null || value === '') return [];
    return (Array.isArray(value) ? value : [value])
      .filter((item) => item !== undefined && item !== null && item !== '')
      .map(Number)
      .filter(Number.isInteger);
  }

  // 只保留错题本需要的字段,保证题库之后变动时,错题仍然能完整显示和重做
  function snapshot(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const question = String(raw.question || '').trim();
    const options = Array.isArray(raw.options) ? raw.options.map((item) => String(item === undefined || item === null ? '' : item).trim()) : [];
    const answer = [...new Set(toIndexes(raw.answer))].sort((a, b) => a - b);
    if (!question || options.length < 2 || !answer.length || answer.some((index) => index < 0 || index >= options.length)) return null;
    return {
      id: String(raw.id || 'text:' + question),
      question,
      options,
      answer,
      type: answer.length > 1 || raw.type === 'multiple' ? 'multiple' : 'single',
      category: String(raw.category || '安全知识').trim() || '安全知识',
      scene: String(raw.scene || '').trim(),
      explain: String(raw.explain || '').trim()
    };
  }

  function normalizeEntry(raw) {
    const base = snapshot(raw);
    if (!base) return null;
    const firstWrongAt = Number(raw.firstWrongAt) || 0;
    return {
      ...base,
      selected: toIndexes(raw.selected !== undefined ? raw.selected : raw.selectedAnswer).filter((index) => index >= 0 && index < base.options.length),
      wrongCount: Math.max(1, Math.floor(Number(raw.wrongCount)) || 1),
      firstWrongAt,
      lastWrongAt: Number(raw.lastWrongAt) || firstWrongAt,
      mastered: raw.mastered === true,
      masteredAt: Number(raw.masteredAt) || 0
    };
  }

  function isCorrectSelection(selected, answer) {
    const picked = [...new Set(toIndexes(selected))].sort((a, b) => a - b);
    const correct = [...new Set(toIndexes(answer))].sort((a, b) => a - b);
    return picked.length === correct.length && picked.every((value, index) => value === correct[index]);
  }

  // ---------- 读写 ----------
  const storageKey = () => prefix + STORE_KEY;

  function load() {
    if (prefix === null) return [];
    let parsed = null;
    try {
      parsed = JSON.parse(localStorage.getItem(storageKey()));
    } catch {
      parsed = null;
    }
    if (!Array.isArray(parsed)) return [];
    const unique = new Map();
    for (const raw of parsed) {
      const entry = normalizeEntry(raw);
      if (entry && !unique.has(entry.id)) unique.set(entry.id, entry);
    }
    return [...unique.values()];
  }

  // 超过上限时,先丢弃最早的"已掌握"错题,再丢弃最早的"待复习"错题
  function trim(list) {
    if (list.length <= MAX_ITEMS) return list;
    return [...list]
      .sort((a, b) => (Number(a.mastered) - Number(b.mastered)) || (b.lastWrongAt - a.lastWrongAt))
      .slice(0, MAX_ITEMS);
  }

  function emitChange() {
    try {
      root.dispatchEvent(new root.CustomEvent(CHANGE_EVENT));
    } catch {
      /* 事件通知失败不影响数据保存 */
    }
  }

  function save(list) {
    if (prefix === null) return false;
    try {
      localStorage.setItem(storageKey(), JSON.stringify(trim(list)));
    } catch {
      return false; // 浏览器存储已满或被禁用
    }
    emitChange();
    return true;
  }

  // ---------- 作答结果处理 ----------
  function applyResult(question, selected, correct) {
    const base = snapshot(question);
    if (!base) return null;
    const list = load();
    const now = Date.now();
    const picked = toIndexes(selected).filter((index) => index >= 0 && index < base.options.length);
    let entry = list.find((item) => item.id === base.id) || null;
    const result = { entry: null, correct, isNew: false, reopened: false, justMastered: false, changed: true, saved: true };

    if (!correct) {
      if (entry) {
        result.reopened = entry.mastered;
        Object.assign(entry, base, {
          selected: picked,
          wrongCount: entry.wrongCount + 1,
          firstWrongAt: entry.firstWrongAt || now,
          lastWrongAt: now,
          mastered: false,
          masteredAt: 0
        });
      } else {
        entry = { ...base, selected: picked, wrongCount: 1, firstWrongAt: now, lastWrongAt: now, mastered: false, masteredAt: 0 };
        list.push(entry);
        result.isNew = true;
      }
    } else if (entry && !entry.mastered) {
      // 答对一次即自动标记为已掌握
      entry.mastered = true;
      entry.masteredAt = now;
      result.justMastered = true;
    } else {
      // 答对了一道不在错题本中、或已经掌握的题,无需改动
      result.changed = false;
      result.entry = entry;
      return result;
    }

    result.entry = entry;
    result.saved = save(list);
    return result;
  }

  // ---------- 对外接口 ----------
  async function recordResult(options) {
    if (!(await ready)) return null;
    if (!options) return null;
    return applyResult(options.question, options.selected, Boolean(options.correct));
  }

  function review(id, selected) {
    const entry = load().find((item) => item.id === id);
    if (!entry) return null;
    const correct = isCorrectSelection(selected, entry.answer);
    return applyResult(entry, selected, correct);
  }

  // 只允许"取消已掌握"。"标记为已掌握"必须通过答对产生,这里直接拒绝。
  function setMastered(id, value) {
    if (value) return false;
    const list = load();
    const entry = list.find((item) => item.id === id);
    if (!entry || !entry.mastered) return false;
    entry.mastered = false;
    entry.masteredAt = 0;
    return save(list);
  }

  function remove(id) {
    const list = load();
    const next = list.filter((item) => item.id !== id);
    if (next.length === list.length) return false;
    return save(next);
  }

  function clear() {
    return save([]);
  }

  function stats(list = load()) {
    const pendingList = list.filter((item) => !item.mastered);
    const byCategory = new Map();
    pendingList.forEach((item) => byCategory.set(item.category, (byCategory.get(item.category) || 0) + 1));
    let topCategory = '';
    let topCount = 0;
    byCategory.forEach((count, category) => {
      if (count > topCount) {
        topCategory = category;
        topCount = count;
      }
    });
    return { total: list.length, pending: pendingList.length, mastered: list.length - pendingList.length, topCategory, topCount };
  }

  if (typeof root.addEventListener === 'function') {
    // 另一个标签页修改了错题本时,通知当前页面刷新
    root.addEventListener('storage', (event) => {
      if (prefix !== null && event.key === storageKey()) emitChange();
    });
  }

  root.NKMistakes = {
    CHANGE_EVENT,
    ready,
    isReady: () => prefix !== null,
    list: load,
    stats,
    recordResult,
    review,
    setMastered,
    remove,
    clear,
    isCorrectSelection
  };
})();

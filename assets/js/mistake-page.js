/*
 * 错题本页面(mistakes.html)
 * 依赖 assets/js/mistake-book.js 提供的 window.NKMistakes。
 *
 * 规则:
 *  - 错题本列表默认不显示答案和解析,每道题可单独"显示答案"。
 *  - 重新作答时选项顺序随机打乱;作答后显示正确答案和本次作答情况。
 *  - "开始复习":把待复习(未掌握)的错题随机排成一轮,逐题作答,结束后显示汇总。
 *  - 记录错题时不打乱选项(打乱只发生在重做时,由本文件负责)。
 * 所有来自题库或学生输入的文字一律使用 textContent 写入,不使用 innerHTML。
 */
(() => {
  'use strict';

  const api = window.NKMistakes;
  const list = document.querySelector('#mistakeList');
  const search = document.querySelector('#mistakeSearch');
  const clearButton = document.querySelector('#clearMistakes');
  const startReviewButton = document.querySelector('#startReviewButton');
  const statsBox = document.querySelector('#mistakeStats');
  const filterBox = document.querySelector('#mistakeFilters');
  if (!api || !list || !search || !clearButton) return;

  const LETTER = (index) => String.fromCharCode(65 + index);
  const panels = new Map();   // 单题状态:题目 id -> 本次浏览中的显示状态
  let filter = 'all';
  let orderIds = null;        // 列表排序快照:作答后位置保持不变
  let session = null;         // 复习状态:{ ids, index, results, current }

  // ---------- 基础工具 ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(kind, text, onClick) {
    const node = el('button', 'nk-btn ' + kind, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function emptyState() {
    return { open: false, showAnswer: false, order: null, selected: [], feedback: null };
  }

  function panelOf(id) {
    if (!panels.has(id)) panels.set(id, emptyState());
    return panels.get(id);
  }

  // Fisher-Yates 洗牌:返回原始选项编号的随机排列
  function shuffledOrder(length) {
    const order = Array.from({ length }, (_, index) => index);
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  function formatTime(timestamp) {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleString('zh-CN', { hour12: false });
  }

  function answerText(item) {
    return item.answer.map((index) => `${LETTER(index)}. ${item.options[index]}`).join('；');
  }

  function lettersText(indexes) {
    if (!indexes.length) return '未作答';
    return [...indexes].sort((a, b) => a - b).map((index) => LETTER(index)).join('、');
  }

  function masteryText(result) {
    if (result.correct && result.justMastered) return '回答正确，已自动标记为已掌握。';
    if (result.correct && result.entry && result.entry.mastered) return '回答正确，该题已掌握。';
    if (result.correct) return '回答正确。';
    return '回答错误，已重新列入待复习。';
  }

  // ---------- 显示组件 ----------
  function headRow(item) {
    const row = el('div', 'nk-row');
    row.append(
      el('span', item.mastered ? 'nk-tag mistake-tag-done' : 'nk-tag', item.mastered ? '已掌握' : '待复习'),
      el('small', 'nk-muted', `错 ${item.wrongCount} 次${item.lastWrongAt ? ' · 最近 ' + formatTime(item.lastWrongAt) : ''}`)
    );
    return row;
  }

  // 不带任何标记的选项列表(默认显示)
  function buildPlainOptions(item) {
    const wrap = el('div', 'mistake-options');
    item.options.forEach((text, index) => wrap.append(el('div', 'mistake-opt', `${LETTER(index)}. ${text}`)));
    return wrap;
  }

  // 带标记的选项列表:标出正确答案和作答者的选择
  function buildMarkedOptions(item, picked, pickedLabel) {
    const wrap = el('div', 'mistake-options');
    item.options.forEach((text, index) => {
      const correct = item.answer.includes(index);
      const chosen = picked.includes(index);
      const row = el('div', 'mistake-opt' + (correct ? ' is-correct' : '') + (chosen && !correct ? ' is-wrong' : ''));
      const tags = [correct ? '正确答案' : '', chosen ? pickedLabel : ''].filter(Boolean).join('·');
      row.textContent = `${LETTER(index)}. ${text}${tags ? '（' + tags + '）' : ''}`;
      wrap.append(row);
    });
    return wrap;
  }

  // 作答后的结果:作答情况 + 正确答案 + 掌握进度 + 解析
  function buildResult(item, feedback) {
    const box = el('div', 'mistake-feedback ' + (feedback.correct ? 'ok' : 'bad'));
    box.append(
      el('strong', '', feedback.correct ? '回答正确' : '回答错误'),
      el('p', '', `你的选择：${lettersText(feedback.selected)}`),
      el('p', '', `正确答案：${answerText(item)}`),
      el('p', '', feedback.mastery)
    );
    if (item.explain) box.append(el('p', '', `解析：${item.explain}`));
    return box;
  }

  // 作答面板:选项按 state.order 的随机顺序显示,记录的仍是原始编号,判分与题库一致
  function buildAnswerPanel(item, state, onSubmit, onRefresh) {
    const isMultiple = item.type === 'multiple';
    const box = el('div', 'mistake-answer');
    box.append(el('p', 'nk-muted', isMultiple ? '多选题：选择所有正确选项后点击"提交答案"。' : '单选题：点击选项即提交。'));
    state.order.forEach((original, position) => {
      const chosen = state.selected.includes(original);
      const option = el('button', 'nk-quiz-opt', `${LETTER(position)}. ${item.options[original]}`);
      option.type = 'button';
      option.classList.toggle('selected', chosen);
      option.setAttribute('aria-pressed', String(chosen));
      option.addEventListener('click', () => {
        if (!isMultiple) {
          onSubmit([original]);
          return;
        }
        state.selected = chosen ? state.selected.filter((value) => value !== original) : [...state.selected, original];
        onRefresh();
      });
      box.append(option);
    });
    if (isMultiple) {
      const submit = button('', '提交答案', () => onSubmit([...state.selected]));
      submit.disabled = state.selected.length === 0;
      box.append(submit);
    }
    return box;
  }

  // ---------- 单题卡片 ----------
  function submitSingle(item, selected) {
    const result = api.review(item.id, selected);
    const state = panelOf(item.id);
    state.open = false;
    state.selected = [];
    if (result) state.feedback = { correct: result.correct, selected: [...selected], mastery: masteryText(result) };
    render();
  }

  function buildActions(item, state) {
    const row = el('div', 'mistake-actions');
    row.append(
      button('alt', state.open ? '收起作答' : '重新作答', () => {
        if (state.open) {
          state.open = false;
          state.selected = [];
        } else {
          state.open = true;
          state.order = shuffledOrder(item.options.length);
          state.selected = [];
          state.feedback = null;
        }
        render();
      }),
      ...(state.open || state.feedback ? [] : [button('alt', state.showAnswer ? '隐藏答案' : '显示答案', () => {
        state.showAnswer = !state.showAnswer;
        render();
      })]),
      ...(item.mastered ? [button('alt', '取消已掌握', () => {
        api.setMastered(item.id, false);
        state.feedback = null;
        render();
      })] : []),
      button('outline', '移出错题本', () => {
        if (!confirm('确定把这道题移出错题本吗？')) return;
        api.remove(item.id);
        panels.delete(item.id);
        render();
      })
    );
    return row;
  }

  function buildItem(item) {
    const state = panelOf(item.id);
    const card = el('article', 'nk-item mistake-item');
    card.append(
      headRow(item),
      el('p', 'nk-muted', [item.category, item.scene].filter(Boolean).join(' · ')),
      el('strong', '', item.question)
    );
    if (state.feedback) {
      card.append(buildMarkedOptions(item, state.feedback.selected, '你的选择'), buildResult(item, state.feedback));
    } else if (state.open) {
      // 重做时:随机顺序的选项直接替换原来的选项位置,不另外新增一组
      card.append(buildAnswerPanel(item, state, (selected) => submitSingle(item, selected), render));
    } else if (state.showAnswer) {
      card.append(buildMarkedOptions(item, item.selected, '上次作答'));
      if (item.explain) card.append(el('p', '', `解析：${item.explain}`));
    } else {
      card.append(buildPlainOptions(item));
    }
    card.append(buildActions(item, state));
    return card;
  }

  // ---------- 开始复习 ----------
  function emptyCurrent() {
    return { order: null, selected: [], feedback: null };
  }

  function startSession(all) {
    const order = shuffledOrder(all.length);
    session = { ids: order.map((index) => all[index].id), index: 0, results: [], current: emptyCurrent() };
    render();
  }

  function exitSession() {
    session = null;
    render();
  }

  function submitSession(item, selected) {
    const result = api.review(item.id, selected);
    const current = session.current;
    current.selected = [];
    if (result) {
      current.feedback = { correct: result.correct, selected: [...selected], mastery: masteryText(result) };
      session.results.push({ title: item.question, correct: result.correct, justMastered: Boolean(result.justMastered) });
    }
    render();
  }

  function nextInSession() {
    session.index += 1;
    session.current = emptyCurrent();
    render();
  }

  function buildSummary(total) {
    const box = el('article', 'nk-item mistake-summary');
    const results = session.results;
    const correct = results.filter((item) => item.correct).length;
    const mastered = results.filter((item) => item.justMastered).length;
    box.append(
      el('span', 'nk-tag', '本轮完成'),
      el('strong', '', `共 ${total} 题，作答 ${results.length} 题，答对 ${correct} 题`),
      el('p', '', `本轮新标记为已掌握 ${mastered} 题。`)
    );
    const wrong = results.filter((item) => !item.correct);
    if (wrong.length) {
      box.append(el('p', '', '以下题目仍需复习：'));
      wrong.forEach((item) => box.append(el('p', 'mistake-summary-item', '· ' + item.title)));
    }
    box.append(button('', '返回错题本', exitSession));
    return box;
  }

  function renderSession(all) {
    list.replaceChildren();
    const total = session.ids.length;
    if (session.index >= total) {
      list.append(buildSummary(total));
      return;
    }
    const card = el('article', 'nk-item mistake-session');
    const head = el('div', 'nk-row');
    head.append(el('span', 'nk-tag', `复习 · 第 ${session.index + 1} / ${total} 题`), button('outline', '退出复习', exitSession));
    card.append(head);
    const item = all.find((candidate) => candidate.id === session.ids[session.index]);
    if (!item) {
      card.append(el('p', 'nk-muted', '这道题已从错题本移出，已跳过。'), button('', '下一题 →', nextInSession));
      list.append(card);
      return;
    }
    const current = session.current;
    if (!current.order) current.order = shuffledOrder(item.options.length);
    card.append(el('p', 'nk-muted', [item.category, item.scene].filter(Boolean).join(' · ')), el('strong', '', item.question));
    if (current.feedback) {
      card.append(buildMarkedOptions(item, current.feedback.selected, '你的选择'), buildResult(item, current.feedback));
      card.append(button('', session.index + 1 === total ? '查看本轮结果 →' : '下一题 →', nextInSession));
    } else {
      card.append(buildAnswerPanel(item, current, (selected) => submitSession(item, selected), render));
    }
    list.append(card);
  }

  // ---------- 统计、筛选与列表 ----------
  function renderStats() {
    if (!statsBox) return;
    const stats = api.stats();
    const cards = [
      ['错题总数', stats.total],
      ['待复习', stats.pending],
      ['已掌握', stats.mastered],
      ['易错类别', stats.topCategory ? `${stats.topCategory}（${stats.topCount}）` : '—']
    ];
    statsBox.replaceChildren();
    cards.forEach(([label, value]) => {
      const card = el('div', 'nk-panel');
      card.append(el('span', 'nk-overline', label), el('div', 'nk-stat mistake-stat-value', String(value)));
      statsBox.append(card);
    });
  }

  // 列表排序快照:作答后位置保持不变,只有换筛选或搜索时才重新排序
  function sortItems(items) {
    if (!orderIds) {
      orderIds = [...items]
        .sort((a, b) => (Number(a.mastered) - Number(b.mastered)) || (b.lastWrongAt - a.lastWrongAt))
        .map((item) => item.id);
    }
    const rank = new Map(orderIds.map((id, index) => [id, index]));
    const rankOf = (item) => (rank.has(item.id) ? rank.get(item.id) : Number.MAX_SAFE_INTEGER);
    return [...items].sort((a, b) => rankOf(a) - rankOf(b));
  }

  function visibleItems(all) {
    const term = search.value.trim();
    return sortItems(all).filter((item) => {
      if (filter === 'pending' && item.mastered) return false;
      if (filter === 'mastered' && !item.mastered) return false;
      if (!term) return true;
      return [item.question, item.category, item.scene].join(' ').includes(term);
    });
  }

  // 复习期间隐藏统计和筛选,让注意力集中在当前题目
  function setChromeHidden(hidden) {
    [statsBox, filterBox, search.parentElement].forEach((node) => {
      if (node) node.hidden = hidden;
    });
  }

  function render() {
    if (!api.isReady()) {
      setChromeHidden(false);
      list.replaceChildren(el('div', 'nk-empty', '无法读取学生身份，请刷新页面再试。'));
      return;
    }
    const all = api.list();
    if (startReviewButton) {
      const pendingCount = all.filter((item) => !item.mastered).length;
      startReviewButton.disabled = pendingCount === 0 || Boolean(session);
      startReviewButton.textContent = `开始复习（${pendingCount} 题）`;
    }
    setChromeHidden(Boolean(session));
    if (session) {
      renderSession(all);
      return;
    }
    renderStats();
    list.replaceChildren();

    if (!all.length) {
      const empty = el('div', 'nk-empty');
      empty.append(document.createTextNode('还没有错题。去 '));
      const link = el('a', '', '安全答题');
      link.href = 'quiz.html';
      empty.append(link, document.createTextNode(' 做几轮练习，答错的题会自动收录到这里。'));
      list.append(empty);
      return;
    }

    const shown = visibleItems(all);
    if (!shown.length) {
      list.append(el('div', 'nk-empty', '没有符合条件的错题。'));
      return;
    }
    shown.forEach((item) => list.append(buildItem(item)));
  }

  // ---------- 事件 ----------
  search.addEventListener('input', () => {
    orderIds = null;
    render();
  });

  if (filterBox) {
    filterBox.querySelectorAll('[data-filter]').forEach((node) => {
      node.addEventListener('click', () => {
        filter = node.dataset.filter;
        orderIds = null;
        filterBox.querySelectorAll('[data-filter]').forEach((other) => {
          other.setAttribute('aria-pressed', String(other === node));
        });
        render();
      });
    });
  }

  if (startReviewButton) {
    startReviewButton.addEventListener('click', () => {
      if (session) return;
      const pending = api.list().filter((item) => !item.mastered);
      if (pending.length) startSession(pending);
    });
  }

  clearButton.addEventListener('click', () => {
    if (!confirm('确定清空本机错题本吗？清空后无法恢复。')) return;
    api.clear();
    panels.clear();
    orderIds = null;
    render();
  });

  window.addEventListener(api.CHANGE_EVENT, () => {
    if (api.isReady()) render();
  });

  api.ready.then(() => render());
})();

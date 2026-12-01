// 错题本数据层回归检查:不需要浏览器、数据库或飞书,直接 node 运行。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/js/mistake-book.js'), 'utf8');

// 沙箱(vm)里创建的数组与主环境不是同一类型,先转成普通 JSON 再比较
const plain = (value) => JSON.parse(JSON.stringify(value));
const deepEq = (actual, expected, message) => assert.deepStrictEqual(plain(actual), plain(expected), message);

function createEnv({ user = { feishuUserId: 'stu-A', role: 'student' }, status = 200 } = {}) {
  const store = new Map();
  const listeners = {};
  let changeEvents = 0;
  const win = {
    location: { protocol: 'http:', hostname: 'localhost' },
    CustomEvent: class { constructor(type) { this.type = type; } },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(event) { if (event.type === 'nk-mistakes-changed') changeEvents += 1; return true; }
  };
  const context = {
    window: win,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); }
    },
    fetch: async () => ({ ok: status === 200, status, json: async () => ({ user }) }),
    console
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { api: win.NKMistakes, store, getChangeEvents: () => changeEvents };
}

const single = { id: 'Q1', category: '消防安全', scene: '宿舍', question: '宿舍起火第一步?', options: ['先灭火', '先报警并撤离', '拍视频', '等待'], answer: 1, explain: '先保证人身安全。' };
const multi = { id: 'Q2', category: '反诈骗', question: '哪些做法正确?', options: ['核实身份', '转账', '报警', '泄露验证码'], answer: [0, 2], type: 'multiple', explain: '核实并报警。' };

(async () => {
  // 1. 身份与键名:按飞书ID隔离
  const a = createEnv();
  assert.strictEqual(await a.api.ready, true);
  await a.api.recordResult({ question: single, selected: [0], correct: false });
  assert([...a.store.keys()].every((key) => key === 'nks_stu-A:mistakes'), '错题必须存放在该学生专属的键下');

  // 2. 答错收录;重复答错只增加次数,不产生重复条目
  let list = a.api.list();
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].wrongCount, 1);
  deepEq(list[0].answer, [1]);
  deepEq(list[0].selected, [0]);
  await a.api.recordResult({ question: single, selected: [2], correct: false });
  list = a.api.list();
  assert.strictEqual(list.length, 1, '同一道题不能重复收录');
  assert.strictEqual(list[0].wrongCount, 2);
  deepEq(list[0].selected, [2], '应记录最近一次选择');

  // 3. 答对不在错题本中的题:不收录
  await a.api.recordResult({ question: multi, selected: [0, 2], correct: true });
  assert.strictEqual(a.api.list().length, 1, '答对的新题不应进入错题本');

  // 4. 已掌握只能通过答对获得:直接设为已掌握必须被拒绝,且数据不变
  assert.strictEqual(a.api.setMastered('Q1', true), false, '未答对的题不能被直接标记为已掌握');
  assert.strictEqual(a.api.list()[0].mastered, false, '被拒绝后状态不应改变');
  assert.strictEqual(a.api.setMastered('Q1', false), false, '待复习的题无需取消掌握');

  // 5. 答对一次即自动标记为已掌握
  const r = a.api.review('Q1', [1]);
  assert.strictEqual(r.correct, true);
  assert.strictEqual(r.justMastered, true, '答对一次就应标记为已掌握');
  assert.strictEqual(a.api.list()[0].mastered, true);
  const again = a.api.review('Q1', [1]);
  assert.strictEqual(again.justMastered, false, '已掌握的题再次答对不应重复触发');
  deepEq({ ...a.api.stats(), topCategory: '' }, { total: 1, pending: 0, mastered: 1, topCategory: '', topCount: 0 });

  // 6. 已掌握的题再答错 -> 重新变回待复习
  const wrong = a.api.review('Q1', [0]);
  assert.strictEqual(wrong.correct, false);
  assert.strictEqual(wrong.reopened, true);
  assert.strictEqual(a.api.list()[0].mastered, false, '答错后必须回到待复习');

  // 7. 取消已掌握:已掌握的题可以改回待复习(这不违反"只能答对获得"的规则)
  a.api.review('Q1', [1]);
  assert.strictEqual(a.api.setMastered('Q1', false), true);
  assert.strictEqual(a.api.list()[0].mastered, false);

  // 8. 多选题的判定必须"完全一致"
  assert.strictEqual(a.api.isCorrectSelection([2, 0], [0, 2]), true);
  assert.strictEqual(a.api.isCorrectSelection([0], [0, 2]), false);
  assert.strictEqual(a.api.isCorrectSelection([0, 1, 2], [0, 2]), false);
  await a.api.recordResult({ question: multi, selected: [0], correct: false });
  assert.strictEqual(a.api.review('Q2', [0]).correct, false);
  assert.strictEqual(a.api.review('Q2', [0, 2]).justMastered, true, '多选题答对一次同样自动掌握');
  assert.strictEqual(a.api.setMastered('Q2', true), false, '多选题也不能直接标记');

  // 9. 删除、清空
  assert.strictEqual(a.api.remove('Q1'), true);
  assert.strictEqual(a.api.remove('不存在'), false);
  assert.strictEqual(a.api.list().length, 1);
  assert.strictEqual(a.api.clear(), true);
  assert.strictEqual(a.api.list().length, 0);
  assert(a.getChangeEvents() > 0, '数据变化后应通知页面刷新');

  // 10. 兼容旧版本留下的错题;损坏数据被忽略
  const legacy = createEnv();
  await legacy.api.ready;
  legacy.store.set('nks_stu-A:mistakes', JSON.stringify([
    { id: 'old-1', category: '消防安全', question: '旧错题', options: ['甲', '乙'], answer: 0, explain: '旧解析' },
    { id: 'old-1', category: '消防安全', question: '旧错题(重复)', options: ['甲', '乙'], answer: 0 },
    { id: 'old-2', question: '旧版已掌握', options: ['甲', '乙'], answer: 0, mastered: true, streak: 2 },
    { id: 'broken', question: '缺少选项' },
    { id: 'bad-answer', question: 'x', options: ['甲', '乙'], answer: 9 },
    null
  ]));
  const migrated = legacy.api.list();
  assert.strictEqual(migrated.length, 2, '旧数据应去重并过滤掉无效记录');
  assert.strictEqual(migrated.find((item) => item.id === 'old-1').mastered, false);
  assert.strictEqual(migrated.find((item) => item.id === 'old-2').mastered, true, '旧版已掌握的记录应保持已掌握');
  legacy.store.set('nks_stu-A:mistakes', '这不是JSON');
  deepEq(legacy.api.list(), [], '损坏的存储内容不能导致页面报错');

  // 11. 不同学生互不可见
  const other = createEnv({ user: { feishuUserId: 'stu-B', role: 'student' } });
  await other.api.ready;
  assert.strictEqual(other.api.list().length, 0);
  await other.api.recordResult({ question: single, selected: [0], correct: false });
  assert([...other.store.keys()].every((key) => key === 'nks_stu-B:mistakes'));

  // 12. 身份读取失败:不记录、不报错,避免把数据写到公共键下
  const anonymous = createEnv({ status: 401 });
  assert.strictEqual(await anonymous.api.ready, false);
  assert.strictEqual(await anonymous.api.recordResult({ question: single, selected: [0], correct: false }), null);
  assert.strictEqual(anonymous.store.size, 0);
  deepEq(anonymous.api.list(), []);

  // 13. 数量上限:超过 300 条时优先丢弃"已掌握"的旧题
  const big = createEnv();
  await big.api.ready;
  const many = Array.from({ length: 305 }, (_, index) => ({
    id: 'B' + index, category: '测试', question: '题' + index, options: ['甲', '乙'], answer: 0,
    wrongCount: 1, lastWrongAt: index + 1, mastered: index < 10
  }));
  big.store.set('nks_stu-A:mistakes', JSON.stringify(many));
  await big.api.recordResult({ question: { id: 'NEW', question: '新题', options: ['甲', '乙'], answer: 0 }, selected: [1], correct: false });
  const trimmed = big.api.list();
  assert.strictEqual(trimmed.length, 300);
  assert(trimmed.some((item) => item.id === 'NEW'), '新错题必须保留');
  assert(!trimmed.some((item) => item.id === 'B0'), '应先丢弃最早的已掌握题');

  console.log('错题本数据层检查通过:收录去重、答对一次即掌握、禁止直接标记、取消掌握、多选判定、旧数据兼容、学生隔离、数量上限。');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

// ---------- 页面接线检查:脚本加载顺序、页面元素、安全写入方式 ----------
try {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const scriptsOf = (html) => [...html.matchAll(/<script src="assets\/js\/([^"?]+)/g)].map((m) => m[1]);
  for (const page of ['quiz.html', 'tasks.html', 'scenarios.html']) {
    const list = scriptsOf(read(page));
    assert(list.indexOf('mistake-book.js') >= 0, page + ' 必须加载 mistake-book.js');
    assert(list.indexOf('mistake-book.js') < list.indexOf('app.js'), page + ' 中 mistake-book.js 必须早于 app.js');
  }
  for (const page of ['exam.html', 'profile.html', 'mistakes.html']) {
    const list = scriptsOf(read(page));
    assert(list.indexOf('mistake-book.js') >= 0 && list.indexOf('mistake-book.js') < list.indexOf('student-features.js'), page + ' 中 mistake-book.js 必须早于 student-features.js');
  }
  const mistakesHtml = read('mistakes.html');
  for (const id of ['mistakeStats', 'mistakeFilters', 'mistakeSearch', 'clearMistakes', 'mistakeList', 'startReviewButton']) {
    assert(mistakesHtml.includes('id="' + id + '"'), 'mistakes.html 缺少元素 #' + id);
  }
  const pageScript = read('assets/js/mistake-page.js');
  for (const id of [...pageScript.matchAll(/querySelector\('#([A-Za-z]+)'\)/g)].map((m) => m[1])) {
    assert(mistakesHtml.includes('id="' + id + '"'), 'mistake-page.js 使用的 #' + id + ' 在 mistakes.html 中不存在');
  }
  assert(!/\.innerHTML\s*[+]?=|insertAdjacentHTML/.test(pageScript) && !/\.innerHTML\s*[+]?=|insertAdjacentHTML/.test(read('assets/js/mistake-book.js')), '错题本脚本不得使用 innerHTML,防止题目内容被当作网页代码执行');
  assert(!/setMastered\(\s*[^,]+,\s*true\s*\)|setMastered\(\s*[^,]+,\s*!/.test(pageScript), '错题本页面不得直接把题目设为已掌握');
  console.log('错题本页面接线检查通过:脚本顺序、页面元素、安全写入方式、掌握规则。');
} catch (error) {
  console.error(error);
  process.exit(1);
}

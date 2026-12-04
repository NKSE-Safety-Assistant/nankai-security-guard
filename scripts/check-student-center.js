// Integration checks use a temporary MySQL database; they never alter the deployed database.
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
require('../lib/env').loadEnv();
if (!process.env.TEST_MYSQL_USER || process.env.TEST_MYSQL_PASSWORD === undefined) {
  console.error(
    '请设置 TEST_MYSQL_USER 和 TEST_MYSQL_PASSWORD，使用可创建临时测试数据库的专用 MySQL 账号。参见 docs/DEVELOPMENT.md。',
  );
  process.exit(1);
}
const database = 'nkse_center_test_' + crypto.randomBytes(6).toString('hex');
Object.assign(process.env, {
  DB_MODE: 'mysql',
  MYSQL_DATABASE: database,
  MYSQL_USER: process.env.TEST_MYSQL_USER,
  MYSQL_PASSWORD: process.env.TEST_MYSQL_PASSWORD,
  HOST: '127.0.0.1',
  FEISHU_APP_ID: '',
  FEISHU_APP_SECRET: '',
  FEISHU_TENANT_KEY: '',
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
  FEISHU_EDITOR_WEBHOOK_URL: '',
  FEISHU_REVIEWER_WEBHOOK_URL: '',
  FEISHU_WEBHOOK_SECRET: '',
  ADMIN_PASSWORD: crypto.randomBytes(24).toString('hex'),
});
const db = require('../db-adapter');
let child,
  base,
  port,
  stderr = '';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function cookie(
  id = 'center-test-a',
  displayName = id === 'center-test-a' ? '测试学生甲' : '测试学生乙',
) {
  const payload = Buffer.from(
    JSON.stringify({
      feishuUserId: id,
      name: displayName,
      role: 'student',
      authType: 'feishu',
      exp: Date.now() + 3600000,
    }),
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', process.env.SESSION_SECRET)
    .update(JSON.stringify(['', '', payload]))
    .digest('base64url');
  return 'nsg_session=' + payload + '.' + signature;
}
async function request(
  route,
  { user = 'center-test-a', method = 'GET', body, origin, displayName } = {},
) {
  const response = await fetch(base + route, {
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
    headers: {
      ...(user ? { Cookie: cookie(user, displayName) } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data };
}
async function ok(route, options) {
  const response = await request(route, options);
  assert.equal(response.status, 200, route + ': ' + JSON.stringify(response.data));
  return response.data;
}
async function start() {
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), PUBLIC_BASE_URL: base },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (data) => {
    stderr += data.toString();
  });
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw new Error('Test server exited: ' + stderr);
    try {
      const response = await fetch(base + '/api/health', { signal: AbortSignal.timeout(500) });
      if (response.ok) return;
    } catch {}
    await pause(150);
  }
  throw new Error('Test server startup timed out: ' + stderr);
}
async function stop() {
  if (child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await exited;
  }
}
function task(id, scope = '本科生 2026 级', end = 'DATE_ADD(NOW(), INTERVAL 1 DAY)') {
  db.mysqlExec(`INSERT INTO safety_education_tasks (id,title,target_scope,expected_count,categories_json,question_count,pass_score,starts_at,ends_at,status,created_by,created_at,updated_at)
    VALUES ('${id}','集成测试任务','${scope}',1,'["消防安全"]',5,80,DATE_SUB(NOW(),INTERVAL 1 DAY),${end},'active','test',NOW(),NOW());`);
}
(async () => {
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  base = 'http://127.0.0.1:' + port;
  const initialize = spawnSync(process.execPath, ['scripts/mysql-init.js'], {
    cwd: root,
    env: process.env,
    windowsHide: true,
    encoding: 'utf8',
  });
  assert.equal(initialize.status, 0, initialize.stderr);
  assert.equal(Number(db.mysqlExec('SELECT COUNT(*) FROM quiz_questions;').trim()), 315);
  assert.equal(
    Number(
      db
        .mysqlExec(
          "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name = 'student_center_notifications';",
        )
        .trim(),
    ),
    1,
  );
  assert.equal(
    Number(
      db
        .mysqlExec(
          "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='student_mastered_questions';",
        )
        .trim(),
    ),
    0,
    'student center must not create the mistake module table',
  );
  db.writeMysqlDatabase({
    sourcePool: [{ name: 'Test fixture', url: 'http://127.0.0.1:9', types: [] }],
    cases: [{ id: 'center-case', title: '测试情景', reviewStatus: 'approved' }],
    collection: {
      lastRun: {
        date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()),
        candidates: [],
      },
    },
  });
  task('center-task');
  task('other-scope', '研究生 2025 级');
  // Reproduce the earlier center schema in this isolated temporary database.
  db.mysqlExec(`DROP TABLE student_notifications;
    RENAME TABLE student_center_notifications TO student_notifications;
    INSERT INTO student_notifications (student_id,event_key,kind,title,body,link,created_at,read_at)
    VALUES ('center-test-b','migration-fixture','system','既有消息','保留历史已读状态','/profile.html','2026-01-01 00:00:00','2026-01-01 01:00:00');`);
  await start();
  const migrated = await ok('/api/student/notifications', { user: 'center-test-b' });
  assert.ok(migrated.items.some((item) => item.title === '既有消息' && item.readAt));
  assert.equal(
    Number(
      db
        .mysqlExec(
          "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='student_notifications' AND column_name='student_feishu_user_id';",
        )
        .trim(),
    ),
    1,
  );
  console.log(
    'PASS: existing center messages and read state migrate without replacing staff reminder storage.',
  );
  for (const route of [
    '/api/student/profile',
    '/api/student/history',
    '/api/student/notifications',
  ])
    assert.equal((await request(route, { user: null })).status, 401);
  assert.equal(
    (
      await request('/api/student/profile', {
        method: 'PATCH',
        body: { revision: 0 },
        origin: 'https://example.invalid',
      })
    ).status,
    403,
  );
  console.log('PASS: authentication and cross-origin write protection.');
  let profile = await ok('/api/student/profile');
  assert.equal(profile.stats.quizCount, 0);
  assert.equal(profile.profile.revision, 0);
  assert.equal(
    (await request('/api/student/profile', { method: 'PATCH', body: null })).status,
    422,
  );
  assert.equal(
    (
      await request('/api/student/profile', {
        method: 'PATCH',
        body: { revision: 0, studyStage: '不合法', grade: '2026' },
      })
    ).status,
    422,
  );
  const number = "A'); DROP TABLE students; -- <b>test</b>";
  await ok('/api/student/profile', {
    method: 'PATCH',
    body: {
      revision: 0,
      studyStage: '本科生',
      grade: '2026',
      studentNumber: number,
      gender: '不便透露',
      feishuUserId: 'center-test-b',
    },
  });
  profile = await ok('/api/student/profile');
  assert.equal(profile.profile.studentNumber, number);
  assert.equal(profile.academicLocked, true);
  assert.equal(
    (await request('/api/student/profile', { method: 'PATCH', body: { revision: 0 } })).status,
    409,
  );
  assert.equal(
    (
      await request('/api/student/profile', {
        method: 'PATCH',
        body: { revision: 1, grade: '2025' },
      })
    ).status,
    409,
  );
  const other = await ok('/api/student/profile', { user: 'center-test-b' });
  assert.equal(other.profile.studentNumber, '');
  assert.equal(profile.profile.name, '测试学生甲');
  assert.equal(other.profile.name, '测试学生乙');
  db.mysqlExec(
    "UPDATE student_profiles SET name='旧演示姓名' WHERE feishu_user_id='center-test-a';",
  );
  const renamed = await ok('/api/student/profile', { displayName: '当前登录姓名' });
  assert.equal(renamed.profile.name, '当前登录姓名');
  const savedName = await ok('/api/student/profile', {
    displayName: '当前登录姓名',
    method: 'PATCH',
    body: { revision: renamed.profile.revision, name: '客户端伪造的姓名' },
  });
  assert.equal(savedName.profile.name, '当前登录姓名');
  assert.equal(
    (await ok('/api/student/profile', { user: 'center-test-b' })).profile.name,
    '测试学生乙',
  );
  assert.equal((await ok('/api/student/profile', { displayName: '' })).profile.name, '同学');
  console.log(
    'PASS: login names override old profile names, remain correct after saving, and are isolated between accounts.',
  );
  await ok('/api/student/profile', {
    user: 'center-test-b',
    method: 'PATCH',
    body: { revision: 0, studyStage: '研究生', grade: '2025' },
  });
  console.log(
    'PASS: profile persistence, validation, academic lock, stale-write conflict and student isolation.',
  );
  const bank = (await ok('/api/quiz-questions')).questions
    .filter((item) => item.category === '消防安全')
    .slice(0, 5);
  assert.equal(bank.length, 5);
  assert.throws(() =>
    db.insertMysqlQuizAttempt(
      {
        id: 'invalid-transaction',
        studentFeishuUserId: 'center-test-a',
        studentName: 'Test',
        score: 0,
        totalQuestions: 1,
        correctCount: 0,
      },
      [
        {
          questionId: 'x'.repeat(100),
          category: '消防安全',
          selectedAnswer: [0],
          correctAnswer: [1],
          isCorrect: false,
        },
      ],
    ),
  );
  assert.equal(
    Number(
      db.mysqlExec("SELECT COUNT(*) FROM quiz_attempts WHERE id='invalid-transaction';").trim(),
    ),
    0,
    'failed answer insertion must roll back the attempt',
  );
  const answers = bank.map((item) => ({
    questionId: item.id,
    selectedAnswer: Array.isArray(item.answer) ? item.answer : [item.answer],
  }));
  const wrongAnswers = answers.map((item, index) =>
    index
      ? item
      : { ...item, selectedAnswer: [(item.selectedAnswer[0] + 1) % bank[0].options.length] },
  );
  assert.equal(
    (
      await request('/api/quiz-attempts', {
        method: 'POST',
        body: { taskId: 'center-task', answers: wrongAnswers },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await request('/api/quiz-attempts', {
        user: 'center-test-b',
        method: 'POST',
        body: { answers },
      })
    ).status,
    201,
  );
  await ok('/api/learning/complete', {
    method: 'POST',
    body: {
      caseId: 'center-case',
      scenarioTitle: '测试情景 <script>alert(1)</script>',
      role: 'helper',
      endingKey: 'completed',
    },
  });
  profile = await ok('/api/student/profile');
  assert.equal(profile.stats.quizCount, 1);
  assert.equal(profile.stats.averageScore, 80);
  assert.equal(profile.stats.scenarioCount, 1);
  assert.equal(
    Object.hasOwn(profile.stats, 'wrongCount'),
    false,
    'profile keeps only the mistake-page entry',
  );
  assert.equal(profile.stats.passedTasks, 1);
  assert.equal(
    (await ok('/api/student/profile', { user: 'center-test-b' })).stats.scenarioCount,
    0,
  );
  const history = await ok('/api/student/history?pageSize=1');
  assert.equal(history.total, 2);
  assert.equal(history.items.length, 1);
  assert.equal((await ok('/api/student/history?type=scenario')).items[0].role, 'helper');
  assert.equal((await request('/api/student/history?page=-1')).status, 422);
  console.log(
    'PASS: real quiz/scenario submissions, statistics, task completion, history filters and pagination.',
  );
  assert.equal((await request('/api/student/mistakes')).status, 404);
  assert.equal(
    (await request('/api/student/mistakes/master', { method: 'POST', body: {} })).status,
    404,
  );
  console.log(
    'PASS: mistake-page entry is preserved without adding mistake APIs or database ownership.',
  );
  db.insertMysqlStudentNotifications([
    {
      studentFeishuUserId: 'center-test-a',
      taskId: 'center-task',
      title: '管理员任务提醒',
      message: '请及时完成学习任务。',
    },
    {
      studentFeishuUserId: 'center-test-b',
      taskId: 'center-task',
      title: '另一账号的提醒',
      message: '仅另一账号可见。',
    },
  ]);
  let messages = await ok('/api/student/notifications');
  const reminder = messages.items.find((item) => item.title === '管理员任务提醒');
  assert.ok(reminder && reminder.kind === 'task');
  assert.ok(!messages.items.some((item) => item.title === '另一账号的提醒'));
  assert.ok(messages.notifications.some((item) => item.title === '管理员任务提醒'));
  await ok(`/api/student/notifications/${reminder.id}/read`, { method: 'POST', body: {} });
  assert.equal(db.readMysqlStudentNotifications('center-test-a')[0].status, 'read');
  messages = await ok('/api/student/notifications');
  assert.ok(messages.items.find((item) => item.id === reminder.id).readAt);
  console.log(
    'PASS: staff reminders remain compatible, isolated by account and synchronized when read.',
  );
  assert.ok(messages.items.some((item) => item.kind === 'task'));
  assert.ok(messages.items.some((item) => item.kind === 'result'));
  const originalTotal = messages.total;
  const compactMessages = await ok('/api/student/notifications?pageSize=2');
  assert.equal(compactMessages.items.length, 2);
  assert.equal(compactMessages.categoryCounts.all, compactMessages.total);
  assert.ok(compactMessages.categoryCounts.all > compactMessages.items.length);
  assert.equal(
    compactMessages.categoryCounts.task +
      compactMessages.categoryCounts.result +
      compactMessages.categoryCounts.system,
    compactMessages.categoryCounts.all,
  );
  const taskMessages = await ok('/api/student/notifications?kind=task&pageSize=1');
  assert.equal(taskMessages.total, taskMessages.categoryCounts.task);
  assert.deepEqual(taskMessages.categoryCounts, compactMessages.categoryCounts);
  const otherMessages = await ok('/api/student/notifications?pageSize=50', {
    user: 'center-test-b',
  });
  assert.ok(otherMessages.total < 50);
  assert.equal(otherMessages.categoryCounts.all, otherMessages.items.length);
  for (const category of ['task', 'result', 'system']) {
    assert.equal(
      otherMessages.categoryCounts[category],
      otherMessages.items.filter((item) => item.kind === category).length,
    );
  }
  assert.equal(
    (await ok('/api/student/notifications')).total,
    originalTotal,
    'synchronization must not duplicate messages',
  );
  const id = messages.items.find((item) => !item.readAt).id;
  assert.equal(
    (
      await request(`/api/student/notifications/${id}/read`, {
        user: 'center-test-b',
        method: 'POST',
        body: {},
      })
    ).status,
    404,
  );
  await ok(`/api/student/notifications/${id}/read`, { method: 'POST', body: {} });
  await ok(`/api/student/notifications/${id}/read`, { method: 'POST', body: {} });
  assert.equal((await ok('/api/student/notifications')).unreadCount, messages.unreadCount - 1);
  const snapshotId = messages.snapshotId;
  task('arrived-later', '本科生 2026 级', 'NULL');
  await ok('/api/student/notifications');
  await ok('/api/student/notifications/read-all', { method: 'POST', body: { snapshotId } });
  messages = await ok('/api/student/notifications?state=unread');
  assert.equal(messages.total, 1, 'read-all must preserve messages arriving after its snapshot');
  assert.equal(messages.unreadCount, 1);
  assert.deepEqual(messages.categoryCounts, { all: 1, task: 1, result: 0, system: 0 });
  assert.equal((await request('/api/student/notifications?kind=invalid')).status, 422);
  assert.equal((await request('/api/student/notifications?pageSize=1000')).status, 422);
  assert.equal(
    (await ok('/api/student/notifications?kind=system')).items.every(
      (item) => item.kind === 'system',
    ),
    true,
  );
  console.log(
    'PASS: authentic task/result messages, deadline reminders, deduplication, filters, ownership, idempotent read and safe read-all snapshot.',
  );
  await stop();
  await start();
  assert.equal((await ok('/api/student/profile')).profile.studentNumber, number);
  assert.equal((await ok('/api/student/notifications')).unreadCount, 1);
  for (const route of [
    '/profile.html',
    '/notifications.html',
    '/mistakes.html',
    '/assets/js/student-center.js',
    '/assets/css/student-center.css',
  ])
    assert.equal((await request(route)).status, 200, route);
  console.log(
    'PASS: profile and read state survive server restart; all page assets are available.',
  );
  console.log('Student center integration checks completed.');
})()
  .catch((error) => {
    console.error(error);
    if (stderr) console.error(stderr);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stop();
    assert.match(database, /^nkse_center_test_[a-f0-9]{12}$/);
    try {
      db.mysqlExec('DROP DATABASE `' + database + '`;', false);
    } catch (error) {
      console.error('Temporary database cleanup failed:', error.message);
      process.exitCode = 1;
    }
  });

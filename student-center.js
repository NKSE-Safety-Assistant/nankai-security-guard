// Student data is always selected using the authenticated session, never a client user ID.
module.exports = function createStudentCenter({
  dbAdapter: db,
  requireApiRole,
  readRequestBody,
  sendJson,
  eligibleQuizTasks,
}) {
  const quote = (value) => {
    const hex = Buffer.from(String(value ?? ''), 'utf8').toString('hex');
    return hex ? `(CONVERT(0x${hex} USING utf8mb4) COLLATE utf8mb4_unicode_ci)` : "''";
  };
  const exec = (sql) => db.mysqlExec("SET time_zone = '+08:00'; " + sql);
  const rows = (sql) =>
    exec(sql)
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  const count = (sql) => Number(exec(sql).trim() || 0);
  const date = (column) => `DATE_FORMAT(${column}, '%Y-%m-%d %H:%i:%s')`;
  let ready = false;
  function ensureSchema() {
    if (ready) return;
    db.initMysqlSchema();
    if (
      !count(
        "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'student_profiles' AND column_name = 'center_revision';",
      )
    ) {
      exec(
        'ALTER TABLE student_profiles ADD COLUMN center_revision INT UNSIGNED NOT NULL DEFAULT 0;',
      );
    }
    exec(`CREATE TABLE IF NOT EXISTS student_center_notifications (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      student_id VARCHAR(128) NOT NULL, event_key VARCHAR(191) NOT NULL,
      kind VARCHAR(16) NOT NULL, title VARCHAR(255) NOT NULL, body TEXT NOT NULL,
      link VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, read_at DATETIME NULL,
      UNIQUE KEY unique_student_event (student_id, event_key),
      KEY student_messages (student_id, created_at, id), KEY student_unread (student_id, read_at)
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    ready = true;
  }
  function fail(status, message) {
    const error = new Error(message);
    error.statusCode = status;
    throw error;
  }
  function integer(value, fallback, max = 1000000) {
    if (value === null || value === undefined) return fallback;
    if (
      !/^\d+$/.test(String(value)) ||
      !Number.isSafeInteger(Number(value)) ||
      Number(value) < 1 ||
      Number(value) > max
    )
      fail(422, '分页或消息编号无效。');
    return Number(value);
  }
  function profile(session) {
    const stored =
      rows(`SELECT JSON_OBJECT('name', name, 'gender', gender, 'studentNumber', student_number,
      'studyStage', study_stage, 'grade', grade, 'revision', center_revision,
      'createdAt', ${date('created_at')}, 'updatedAt', ${date('updated_at')})
      FROM student_profiles WHERE feishu_user_id = ${quote(session.feishuUserId)};`)[0] || {
        name: '',
        gender: '',
        studentNumber: '',
        studyStage: '',
        grade: '',
        revision: 0,
      };
    // Names come only from the signed login session, including after profile saves.
    return { ...stored, name: currentStudentName(session) };
  }
  function currentStudentName(session) {
    return typeof session.name === 'string' && session.name.trim() ? session.name.trim() : '同学';
  }
  function quizRecords(user, limit = 50) {
    return rows(`SELECT JSON_OBJECT('id', p.id, 'taskId', COALESCE(p.task_id, ''),
      'title', COALESCE(t.title, '日常安全答题'), 'score', p.score, 'totalQuestions', p.total_questions,
      'correctCount', p.correct_count, 'completedAt', ${date('p.completed_at')})
      FROM quiz_attempts p LEFT JOIN safety_education_tasks t ON t.id = p.task_id
      WHERE p.student_feishu_user_id = ${quote(user)} ORDER BY p.completed_at DESC, p.id DESC LIMIT ${limit};`);
  }
  function scenarioRecords(user, limit = 50) {
    return rows(`SELECT JSON_OBJECT('id', id, 'caseId', case_id, 'title', scenario_title,
      'role', role, 'endingKey', ending_key, 'completedAt', ${date('completed_at')})
      FROM learning_records WHERE student_feishu_user_id = ${quote(user)}
      ORDER BY completed_at DESC, id DESC LIMIT ${limit};`);
  }
  function tasksFor(session) {
    const tasks = eligibleQuizTasks(session);
    const latest = rows(`SELECT JSON_OBJECT('taskId', task_id, 'score', score) FROM (
      SELECT task_id, score, ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY completed_at DESC,
        (SELECT MAX(answer_order.id) FROM quiz_attempt_answers answer_order WHERE answer_order.attempt_id=quiz_attempts.id) DESC, id DESC) AS rn
      FROM quiz_attempts WHERE student_feishu_user_id = ${quote(session.feishuUserId)} AND task_id IS NOT NULL
    ) x WHERE rn = 1;`);
    const scores = new Map(latest.map((item) => [item.taskId, item.score]));
    return tasks.map((task) => ({
      ...task,
      completed: scores.has(task.id),
      passed: scores.has(task.id) && scores.get(task.id) >= task.passScore,
    }));
  }
  function sync(session) {
    ensureSchema();
    const user = session.feishuUserId,
      owner = quote(user),
      info = profile(session),
      tasks = tasksFor(session);
    const events = [
      {
        key: 'welcome',
        kind: 'system',
        title: '欢迎来到你的安全学习空间',
        body: '这里会同步你的学习记录、任务提醒和答题成绩。消息已读状态会随账号保存。',
        link: '/profile.html',
        at: info.createdAt,
      },
    ];
    if (!info.studentNumber)
      events.push({
        key: 'profile-incomplete',
        kind: 'system',
        title: '完善你的个人资料',
        body: '可按需补充学号，便于核对学习记录。姓名会随飞书登录账号同步。',
        link: '/profile.html#profileForm',
      });
    // Import staff reminders without taking ownership of their original table.
    for (const reminder of db.readMysqlStudentNotifications(user, 100)) {
      events.push({
        key: 'staff-reminder:' + reminder.id,
        kind: 'task',
        title: reminder.title,
        body: reminder.message,
        link: '/tasks.html',
        at: reminder.createdAt,
        readAt: reminder.readAt || null,
      });
    }
    for (const task of tasks) {
      events.push({
        key: 'task:' + task.id,
        kind: 'task',
        title: '学习任务：' + task.title,
        body: `共 ${task.questionCount} 道题，合格分数 ${task.passScore} 分。${task.endsAt ? '截止时间：' + task.endsAt + '（北京时间）。' : '请在学习任务页查看详情。'}`,
        link: '/tasks.html',
        at: task.createdAt,
      });
      const ends = task.endsAt ? Date.parse(task.endsAt.replace(' ', 'T') + ':00+08:00') : NaN;
      if (!task.passed && ends > Date.now() && ends - Date.now() <= 72 * 3600000)
        events.push({
          key: 'deadline:' + task.id + ':' + task.endsAt,
          kind: 'task',
          title: '即将截止：' + task.title,
          body: '任务截止时间为 ' + task.endsAt + '（北京时间），请及时完成并达到合格分数。',
          link: '/tasks.html',
        });
    }
    for (const item of quizRecords(user))
      events.push({
        key: 'quiz:' + item.id,
        kind: 'result',
        title: '答题成绩已保存',
        body: `${item.title}：${item.score} 分，答对 ${item.correctCount} / ${item.totalQuestions} 题。`,
        link: '/profile.html#learningHistory',
        at: item.completedAt,
      });
    for (const item of scenarioRecords(user))
      events.push({
        key: 'scenario:' + item.id + ':' + item.completedAt,
        kind: 'result',
        title: '情景训练已完成',
        body: '已保存《' + item.title + '》的训练记录，可在个人中心查看。',
        link: '/profile.html#learningHistory',
        at: item.completedAt,
      });
    const values = events
      .map(
        (item) =>
          `(${owner},${quote(item.key)},${quote(item.kind)},${quote(item.title)},${quote(item.body)},${quote(item.link)},${item.at ? quote(item.at) : 'NOW()'},${item.readAt ? quote(item.readAt) : 'NULL'})`,
      )
      .join(',');
    exec(`INSERT INTO student_center_notifications (student_id,event_key,kind,title,body,link,created_at,read_at) VALUES ${values}
      ON DUPLICATE KEY UPDATE read_at = COALESCE(read_at, VALUES(read_at)),
      title = IF(event_key = 'profile-incomplete', VALUES(title), title),
      body = IF(event_key = 'profile-incomplete', VALUES(body), body);
      ${info.studentNumber ? `DELETE FROM student_center_notifications WHERE student_id = ${owner} AND event_key = 'profile-incomplete';` : ''}`);
  }
  function syncReminderReads(owner) {
    exec(`UPDATE student_notifications n JOIN student_center_notifications c
      ON c.event_key=CONCAT('staff-reminder:',n.id)
      SET n.status='read', n.read_at=COALESCE(n.read_at,c.read_at)
      WHERE n.student_feishu_user_id=${owner} AND c.student_id=${owner} AND c.read_at IS NOT NULL;`);
  }
  function summary(session) {
    const owner = quote(session.feishuUserId);
    const stats = rows(`SELECT JSON_OBJECT('quizCount', COUNT(*), 'bestScore', MAX(score),
      'averageScore', ROUND(AVG(score)), 'answeredCount', COALESCE(SUM(total_questions),0),
      'correctCount', COALESCE(SUM(correct_count),0)) FROM quiz_attempts WHERE student_feishu_user_id = ${owner};`)[0];
    const tasks = tasksFor(session);
    return {
      ...stats,
      scenarioCount: count(
        `SELECT COUNT(*) FROM learning_records WHERE student_feishu_user_id = ${owner};`,
      ),
      taskCount: tasks.length,
      passedTasks: tasks.filter((task) => task.passed).length,
    };
  }
  async function handle(request, response, url) {
    const path = url.pathname;
    if (!/^\/api\/student\/(?:profile|history|notifications)(?:\/|$)/.test(path)) return false;
    const session = requireApiRole(request, response, 'student');
    if (!session) return true;
    response.setHeader('Cache-Control', 'no-store');
    // Restrict writes to same-origin browser requests; CLI clients without Origin remain supported.
    if (!['GET', 'HEAD'].includes(request.method)) {
      if (request.headers['sec-fetch-site'] === 'cross-site') fail(403, '请从本站提交操作。');
      if (request.headers.origin) {
        let origin;
        try {
          origin = new URL(request.headers.origin);
        } catch {
          fail(403, '请求来源无效。');
        }
        if (origin.host !== request.headers.host) fail(403, '请从本站提交操作。');
      }
    }
    if (!db.mysqlEnabled()) fail(503, '个人中心与消息中心需要连接 MySQL 数据库。');
    ensureSchema();
    const owner = quote(session.feishuUserId),
      method = request.method;
    if (path === '/api/student/profile' && method === 'GET') {
      const info = profile(session);
      sendJson(response, 200, {
        profile: info,
        stats: summary(session),
        academicLocked: Boolean(info.studyStage && info.grade),
      });
    } else if (path === '/api/student/profile' && method === 'PATCH') {
      const body = await readRequestBody(request);
      if (!body || Array.isArray(body) || typeof body !== 'object') fail(422, '资料格式无效。');
      if (!Number.isSafeInteger(body.revision) || body.revision < 0)
        fail(422, '请刷新资料后重试。');
      const info = profile(session);
      const field = (key, max) => {
        if (body[key] === undefined) return info[key] || '';
        if (
          typeof body[key] !== 'string' ||
          body[key].length > max ||
          /[\x00-\x1f\x7f]/.test(body[key])
        )
          fail(422, '资料包含无效内容或超出长度限制。');
        return body[key].trim();
      };
      const gender = field('gender', 16),
        studentNumber = field('studentNumber', 64),
        studyStage = field('studyStage', 32),
        grade = field('grade', 16);
      if (!['', '男', '女', '不便透露'].includes(gender)) fail(422, '请选择有效的性别选项。');
      if (
        (studyStage || grade) &&
        (!['本科生', '研究生'].includes(studyStage) ||
          !/^20\d{2}$/.test(grade) ||
          Number(grade) > new Date().getUTCFullYear() + 1)
      )
        fail(422, '请选择学段并填写有效的四位入学年份。');
      if (info.studyStage && info.grade && (info.studyStage !== studyStage || info.grade !== grade))
        fail(409, '学段和入学年份已用于任务匹配，更正请联系工作人员。');
      const changed =
        exec(`INSERT IGNORE INTO student_profiles (feishu_user_id,name) VALUES (${owner},${quote(currentStudentName(session))});
        UPDATE student_profiles SET name=${quote(currentStudentName(session))}, gender=${quote(gender)}, student_number=${quote(studentNumber)}, study_stage=${quote(studyStage)}, grade=${quote(grade)}, center_revision=center_revision+1
        WHERE feishu_user_id=${owner} AND center_revision=${body.revision}; SELECT ROW_COUNT();`).trim();
      if (Number(changed) !== 1) fail(409, '资料已在其他页面更新，请刷新后重新编辑。');
      sync(session);
      sendJson(response, 200, {
        profile: profile(session),
        academicLocked: Boolean(studyStage && grade),
      });
    } else if (path === '/api/student/history' && method === 'GET') {
      const page = integer(url.searchParams.get('page'), 1),
        size = integer(url.searchParams.get('pageSize'), 10, 50),
        type = url.searchParams.get('type') || 'all';
      if (!['all', 'quiz', 'scenario'].includes(type)) fail(422, '学习记录类型无效。');
      const source = `(${type !== 'scenario' ? `SELECT CONCAT('quiz:',p.id) AS record_id, 'quiz' AS kind, COALESCE(t.title,'日常安全答题') AS title, p.score, p.correct_count, p.total_questions, '' AS role, p.completed_at FROM quiz_attempts p LEFT JOIN safety_education_tasks t ON t.id=p.task_id WHERE p.student_feishu_user_id=${owner}` : ''}
      ${type === 'all' ? 'UNION ALL' : ''}
      ${type !== 'quiz' ? `SELECT CONCAT('scenario:',id) AS record_id, 'scenario' AS kind, scenario_title AS title, NULL AS score, NULL AS correct_count, NULL AS total_questions, role, completed_at FROM learning_records WHERE student_feishu_user_id=${owner}` : ''}) records`;
      const total = count(`SELECT COUNT(*) FROM ${source};`);
      const items = rows(
        `SELECT JSON_OBJECT('id',record_id,'type',kind,'title',title,'score',score,'correctCount',correct_count,'totalQuestions',total_questions,'role',role,'completedAt',${date('completed_at')}) FROM ${source} ORDER BY completed_at DESC, record_id DESC LIMIT ${size} OFFSET ${(page - 1) * size};`,
      );
      sendJson(response, 200, { items, total, page, pageSize: size });
    } else if (path === '/api/student/notifications' && method === 'GET') {
      const page = integer(url.searchParams.get('page'), 1),
        size = integer(url.searchParams.get('pageSize'), 10, 50);
      const kind = url.searchParams.get('kind') || 'all',
        state = url.searchParams.get('state') || 'all';
      if (
        !['all', 'task', 'result', 'system'].includes(kind) ||
        !['all', 'unread', 'read'].includes(state)
      )
        fail(422, '消息筛选条件无效。');
      sync(session);
      const where = `student_id=${owner}${kind === 'all' ? '' : ' AND kind=' + quote(kind)}${state === 'all' ? '' : ' AND read_at IS ' + (state === 'unread' ? '' : 'NOT ') + 'NULL'}`;
      const stateWhere = `student_id=${owner}${state === 'all' ? '' : ' AND read_at IS ' + (state === 'unread' ? '' : 'NOT ') + 'NULL'}`;
      const categoryCounts = { all: 0, task: 0, result: 0, system: 0 };
      for (const group of rows(
        `SELECT JSON_OBJECT('kind',kind,'total',COUNT(*)) FROM student_center_notifications WHERE ${stateWhere} GROUP BY kind;`,
      )) {
        categoryCounts.all += group.total;
        if (Object.hasOwn(categoryCounts, group.kind) && group.kind !== 'all')
          categoryCounts[group.kind] = group.total;
      }
      const total = categoryCounts[kind];
      const items = rows(
        `SELECT JSON_OBJECT('id',id,'kind',kind,'title',title,'body',body,'link',link,'createdAt',${date('created_at')},'readAt',${date('read_at')}) FROM student_center_notifications WHERE ${where} ORDER BY created_at DESC,id DESC LIMIT ${size} OFFSET ${(page - 1) * size};`,
      );
      const unreadCount = count(
        `SELECT COUNT(*) FROM student_center_notifications WHERE student_id=${owner} AND read_at IS NULL;`,
      );
      const snapshotId = count(
        `SELECT COALESCE(MAX(id),0) FROM student_center_notifications WHERE student_id=${owner};`,
      );
      sendJson(response, 200, {
        items,
        total,
        page,
        pageSize: size,
        unreadCount,
        snapshotId,
        categoryCounts,
        notifications: db.readMysqlStudentNotifications(session.feishuUserId, 100),
      });
    } else if (path === '/api/student/notifications/unread-count' && method === 'GET') {
      sync(session);
      sendJson(response, 200, {
        unreadCount: count(
          `SELECT COUNT(*) FROM student_center_notifications WHERE student_id=${owner} AND read_at IS NULL;`,
        ),
      });
    } else if (path === '/api/student/notifications/read-all' && method === 'POST') {
      const body = await readRequestBody(request);
      if (!body || !Number.isSafeInteger(body.snapshotId) || body.snapshotId < 0)
        fail(422, '请刷新消息后重试。');
      exec(
        `UPDATE student_center_notifications SET read_at=NOW() WHERE student_id=${owner} AND id<=${body.snapshotId} AND read_at IS NULL;`,
      );
      syncReminderReads(owner);
      sendJson(response, 200, { ok: true });
    } else if (/^\/api\/student\/notifications\/\d+\/read$/.test(path) && method === 'POST') {
      const id = integer(path.split('/')[4], null, 4294967295);
      if (
        !count(
          `SELECT COUNT(*) FROM student_center_notifications WHERE student_id=${owner} AND id=${id};`,
        )
      )
        fail(404, '消息不存在。');
      exec(
        `UPDATE student_center_notifications SET read_at=COALESCE(read_at,NOW()) WHERE student_id=${owner} AND id=${id};`,
      );
      syncReminderReads(owner);
      sendJson(response, 200, { ok: true });
    } else {
      sendJson(response, 404, { error: '接口不存在或操作不支持。' });
    }
    return true;
  }
  return { handle, sync, initialize: ensureSchema };
};

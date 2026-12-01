const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { root, isPublicFile, getProjectFiles } = require('../lib/project-files');
const files = getProjectFiles();
const failures = [];
const secrets = [];

// Compare against this machine's actual secrets without printing their values.
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.trim().match(/^([A-Z_]*(?:SECRET|PASSWORD)[A-Z_]*)=(.*)$/);
    if (match) {
      const value = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
      if (value.length >= 8) secrets.push({ label: match[1], value });
    }
  }
}
const localCredentials = path.join(root, '.local', 'credentials.json');
if (fs.existsSync(localCredentials)) {
  const credentials = JSON.parse(fs.readFileSync(localCredentials, 'utf8').replace(/^\uFEFF/, ''));
  for (const [label, value] of Object.entries(credentials)) {
    if (/password|secret/i.test(label) && typeof value === 'string' && value.length >= 8)
      secrets.push({ label, value });
  }
}
if (fs.existsSync(path.join(root, '.git'))) {
  const tracked = spawnSync('git', ['-C', root, 'ls-files', '-z'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (tracked.status !== 0) throw new Error('无法检查 Git 上传清单。');
  for (const name of tracked.stdout.split('\0').filter(Boolean)) {
    if (!isPublicFile(name)) failures.push('Git 仍在跟踪不应发布的文件：' + name);
  }
}
for (const name of files) {
  const bytes = fs.readFileSync(path.join(root, name));
  for (const secret of secrets) {
    if (bytes.includes(Buffer.from(secret.value)))
      failures.push(name + ': 包含本机配置值 ' + secret.label);
  }
}
const snapshot = JSON.parse(
  fs.readFileSync(path.join(root, 'data', 'safety-case-db.json'), 'utf8'),
);
for (const field of [
  'users',
  'students',
  'studentProfiles',
  'learningRecords',
  'quizAttempts',
  'notifications',
]) {
  if (snapshot[field]?.length) failures.push('JSON 公开种子含业务记录字段：' + field);
}
const sql = fs.readFileSync(
  path.join(root, 'database', 'nankai_security_guard_public_seed.sql'),
  'utf8',
);
if (
  /INSERT\s+INTO\s+`?(?:admin_users(?:_deleted_backup)?|students|student_profiles|quiz_attempts|quiz_attempt_answers|learning_records|notification_logs|student_notifications|student_center_notifications|student_mastered_questions)`?\s/i.test(
    sql,
  )
) {
  failures.push('公开 SQL 种子含账号或个人业务数据。');
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else if (process.argv.includes('--manifest')) process.stdout.write(JSON.stringify(files));
else console.log(`发布检查通过：${files.length} 个源码/资源文件；未包含本机配置值和运行目录。`);

const fs = require('fs');
const path = require('path');
const dbAdapter = require('../db-adapter');

if (!dbAdapter.mysqlEnabled()) {
  console.error(
    '请先在 .env 中设置 DB_MODE=mysql，并填写 MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE。',
  );
  process.exit(1);
}

const root = path.join(__dirname, '..');
const dbPath = path.join(root, 'data', 'safety-case-db.json');
const seedPath = path.join(root, 'data', 'safety-cases.json');
const fallback = fs.existsSync(dbPath) ? dbPath : seedPath;
const database = JSON.parse(fs.readFileSync(fallback, 'utf8'));

const name = dbAdapter.mysqlConfig().database;
if (!/^[A-Za-z0-9_]{1,64}$/.test(name))
  throw new Error('数据库名仅支持 1–64 个字母、数字和下划线。');
dbAdapter.mysqlExec(
  `CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
  false,
);
const tables = Number(
  dbAdapter
    .mysqlExec(
      `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${name}';`,
      false,
    )
    .trim(),
);
if (tables === 0) {
  dbAdapter.mysqlExec(
    fs.readFileSync(path.join(root, 'database', 'nankai_security_guard_public_seed.sql'), 'utf8'),
  );
  console.log('已向新的空数据库导入公开种子。');
} else {
  console.log('数据库已有表，跳过公开种子的重建表操作。');
}
dbAdapter.ensureMysqlSeed(database);
require('../lib/campus-content').initialize(dbAdapter);
require('../student-center')({ dbAdapter }).initialize();
const mysqlDatabase = dbAdapter.readMysqlDatabase(database);
console.log(`MySQL 初始化完成：${dbAdapter.mysqlConfig().database}`);
console.log(`官方来源：${mysqlDatabase.sourcePool.length} 个`);
console.log(`案例：${mysqlDatabase.cases.length} 条`);
console.log(`采集状态：${mysqlDatabase.collection ? '已导入' : '暂无'}`);

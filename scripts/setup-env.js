const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const target = path.join(root, '.env');
if (fs.existsSync(target)) {
  console.log('.env 已存在，保留现有配置。');
} else {
  const template = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  const content = template
    .replace(/^SESSION_SECRET=.*$/m, 'SESSION_SECRET=' + crypto.randomBytes(32).toString('hex'))
    .replace(
      /^ADMIN_PASSWORD=.*$/m,
      'ADMIN_PASSWORD=' + crypto.randomBytes(18).toString('base64url'),
    );
  fs.writeFileSync(target, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  console.log('已生成 .env 和独立随机密钥。请编辑数据库及飞书配置；管理员初始密码见 .env。');
}

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const privateDirectory =
  /(^|\/)(?:\.git|\.local|node_modules|dist|outputs|work|__pycache__|\.idea|\.agents|\.codex)(\/|$)/;
const privateRootFile =
  /^(?:\.local-.*\.ps1|启动本地服务\.bat|停止本地服务\.bat|查看学生功能预览\.bat|本地部署说明\.txt)$/;
const privateData = /^data\/(?:admin-accounts\.json|guest-student-[^/]+\.json|quiz-backups\/|quiz-uploads\/)/;

function isPublicFile(filename) {
  const name = filename.replaceAll('\\', '/');
  if (privateDirectory.test(name) || privateRootFile.test(name) || privateData.test(name))
    return false;
  if (/(^|\/)\.env(?:\.|$)/.test(name) && !/^\.env\.(?:mysql\.)?example$/.test(name)) return false;
  if (/\.(?:log|tmp|zip|exe|dll|pid|pem|key|p12|ibd|pyc)$/i.test(name)) return false;
  if (
    /^database\/.*\.sql$/i.test(name) &&
    !['database/nankai_security_guard_public_seed.sql', 'database/campus_safety_content_seed.sql'].includes(name)
  )
    return false;
  if (['.DS_Store', 'Thumbs.db'].includes(path.basename(name))) return false;
  return true;
}

function walk(directory = root) {
  const result = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    const relative = path.relative(root, filename).replaceAll('\\', '/');
    if (!isPublicFile(relative)) continue;
    if (entry.isDirectory()) result.push(...walk(filename));
    else if (entry.isFile()) result.push(relative);
  }
  return result;
}

function getProjectFiles() {
  if (!fs.existsSync(path.join(root, '.git'))) return walk().sort();
  const result = spawnSync(
    'git',
    ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { encoding: 'utf8', windowsHide: true },
  );
  if (result.status !== 0) throw new Error('无法读取项目文件清单：' + result.stderr.trim());
  return [...new Set(result.stdout.split('\0').filter(Boolean))]
    .filter(
      (name) =>
        isPublicFile(name) &&
        fs.existsSync(path.join(root, name)) &&
        fs.statSync(path.join(root, name)).isFile(),
    )
    .sort();
}

module.exports = { root, isPublicFile, getProjectFiles };

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { root, getProjectFiles } = require('../lib/project-files');
const files = getProjectFiles();
const failures = [];
let javascript = 0,
  references = 0;

for (const name of files) {
  const filename = path.join(root, name);
  if (name.endsWith('.js')) {
    javascript++;
    const result = spawnSync(process.execPath, ['--check', filename], {
      encoding: 'utf8',
      windowsHide: true,
    });
    if (result.status !== 0) failures.push(name + ': ' + result.stderr.trim());
  }
  if (!name.endsWith('.html')) continue;
  const html = fs.readFileSync(filename, 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  for (const [, reference] of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\/api\/)/i.test(reference) || reference.includes('${'))
      continue;
    const value = reference.split(/[?#]/)[0];
    if (!value) continue;
    references++;
    const target = value.startsWith('/')
      ? path.join(root, value)
      : path.resolve(path.dirname(filename), value);
    if (!fs.existsSync(target)) failures.push(name + ': 缺少静态资源 ' + value);
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else
  console.log(`源码检查通过：${javascript} 个 JavaScript 文件、${references} 个页面资源引用。`);

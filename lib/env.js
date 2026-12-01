const fs = require('node:fs');
const path = require('node:path');

/** Read local configuration without overwriting values provided by the process. */
function loadEnv(filename = path.join(__dirname, '..', '.env'), target = process.env) {
  if (!fs.existsSync(filename)) return;
  const lines = fs
    .readFileSync(filename, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  for (const line of lines) {
    const match = line.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (!match || Object.prototype.hasOwnProperty.call(target, match[1])) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    target[match[1]] = value;
  }
}

/** Keep the existing parent-directory fallback without replacing local or process values. */
function loadProjectEnv(directory = path.join(__dirname, '..'), target = process.env) {
  loadEnv(path.join(directory, '.env'), target);
  loadEnv(path.join(directory, '..', '.env'), target);
}

module.exports = { loadEnv, loadProjectEnv };

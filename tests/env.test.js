const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadEnv, loadProjectEnv } = require('../lib/env');

test('configuration preserves process overrides, quoted secrets, BOM and literal special characters', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nkse-env-'));
  const filename = path.join(directory, '.env');
  try {
    fs.writeFileSync(
      filename,
      '\uFEFF# ignored\r\nPORT=8021\r\nPASSWORD=" a#b=c "\r\nEMPTY=\r\nSINGLE=\'literal $value\'\r\nINVALID KEY=x\r\n',
    );
    const values = { PORT: '9000' };
    loadEnv(filename, values);
    assert.deepEqual(values, {
      PORT: '9000',
      PASSWORD: ' a#b=c ',
      EMPTY: '',
      SINGLE: 'literal $value',
    });
    assert.doesNotThrow(() => loadEnv(path.join(directory, 'missing'), values));
  } finally {
    fs.unlinkSync(filename);
    fs.rmdirSync(directory);
  }
});

test('project configuration keeps parent fallback behind local and process values', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nkse-env-parent-'));
  const child = path.join(directory, 'project');
  fs.mkdirSync(child);
  try {
    fs.writeFileSync(path.join(directory, '.env'), 'PORT=8000\nPARENT_ONLY=parent\n');
    fs.writeFileSync(path.join(child, '.env'), 'PORT=8021\nLOCAL_ONLY=local\n');
    const values = { LOCAL_ONLY: 'process' };
    loadProjectEnv(child, values);
    assert.deepEqual(values, { PORT: '8021', PARENT_ONLY: 'parent', LOCAL_ONLY: 'process' });
  } finally {
    fs.unlinkSync(path.join(child, '.env'));
    fs.unlinkSync(path.join(directory, '.env'));
    fs.rmdirSync(child);
    fs.rmdirSync(directory);
  }
});

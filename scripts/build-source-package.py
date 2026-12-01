"""Build a public source archive from the same audited file list used by CI."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=root / 'dist' / 'nankai-security-guard-github.zip')
args = parser.parse_args()
result = subprocess.run(['node', str(root / 'scripts' / 'check-release.js'), '--manifest'], cwd=root, check=True, capture_output=True, encoding='utf-8')
files = json.loads(result.stdout)
output = args.output.resolve()
output.parent.mkdir(parents=True, exist_ok=True)
if output.exists():
    raise SystemExit('目标文件已存在，请更换输出文件名。')
with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for relative in files:
        source = (root / relative).resolve()
        if not source.is_relative_to(root) or not source.is_file():
            raise SystemExit('源码路径无效：' + relative)
        archive.write(source, 'nankai-security-guard/' + relative)
digest = hashlib.sha256(output.read_bytes()).hexdigest()
output.with_suffix(output.suffix + '.sha256').write_text(digest + '  ' + output.name + '\n', encoding='utf-8')
print(f'已打包 {len(files)} 个文件：{output}')
print('SHA256: ' + digest)

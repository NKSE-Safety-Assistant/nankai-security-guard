# 上传到 GitHub

## 使用整理后的源码包

1. 解压 `nankai-security-guard-github.zip`。
2. 使用其中 `nankai-security-guard` 文件夹内的项目文件创建或更新仓库。
3. 保留 `.gitignore`、`.github`、配置样例、源码、素材和公开 SQL 种子。
4. 不复制本机运行目录、真实 `.env`、数据库文件或带密码的部署说明。

源码包不含 `.git` 历史。若需要保留原仓库历史，使用现有工作目录进行正常 Git 提交。

## 在现有项目中提交

```sh
git status
npm test
npm run format:check
npm run check:release
git add -A
git diff --cached --stat
git commit -m "Organize project and add student account features"
```

推送前确认 `git remote -v` 指向你要上传且有权限的仓库，再执行正常 `git push`。不要用强制推送覆盖远端历史。

## 重新打包

需要 Python 3.9+ 和 Node.js：

```sh
python scripts/build-source-package.py
```

默认输出 `dist/nankai-security-guard-github.zip` 及 `.sha256` 校验文件。也可使用 `--output` 指定另一个文件名。为避免覆盖已有交付物，输出文件存在时脚本会停止。

打包器先执行发布检查，并使用 Git 文件清单和公开文件规则收集当前源码，包括本次新增且尚未提交的文件。它不会复制真实配置、`.local`、依赖安装目录、日志、完整数据库备份或 Git 元数据。

旧的 `scripts/build-handoff-package.ps1` 已改为调用同一公开源码打包流程，不再把整个运行目录直接打包。

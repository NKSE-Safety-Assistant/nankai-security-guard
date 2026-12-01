# 本地部署入口

当前部署步骤统一维护在 [DEPLOY.md](DEPLOY.md)，目录和功能说明见 [README.md](README.md)。

1. 安装 Node.js、MySQL 服务与 MySQL 命令行客户端。
2. 运行 `npm ci`、`npm run setup`。
3. 编辑 `.env` 后运行 `npm run db:init`、`npm start`。

学生始终通过飞书登录，完整个人中心和消息中心需要 MySQL。旧版“JSON 模式默认关闭飞书登录”的说明已不适用。

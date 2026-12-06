# 部署说明

## 1. 准备环境

- Node.js 18+；持续集成检查 Node.js 22 和 24。
- MySQL 8.0+，同时安装 `mysql` 命令行客户端。本项目通过客户端执行 SQL，无需安装 Node.js MySQL 驱动。
- 服务器对外使用 HTTPS 域名；本地默认为 http://localhost:8021。

运行时无需 `npm install` 或 `npm ci`。XLSX 解析所需 XML 库已随项目附带；仅开发用的 Prettier 格式化命令按需联网下载。

## 2. 生成配置

```sh
npm run setup
```

已有 `.env` 不会被覆盖。首次生成时，会产生独立的 `SESSION_SECRET` 和管理员初始密码。编辑 `.env`：

| 配置 | 用途 |
| --- | --- |
| DB_MODE | 完整功能设为 mysql |
| MYSQL_CLI | mysql 命令的名称或完整路径 |
| MYSQL_HOST / MYSQL_PORT | 数据库连接地址 |
| MYSQL_USER / MYSQL_PASSWORD | 本环境数据库账号 |
| MYSQL_DATABASE | 本项目数据库名，只使用字母、数字、下划线 |
| HOST / PORT | HTTP 监听地址与端口 |
| PUBLIC_BASE_URL | 浏览器访问站点的地址 |
| ADMIN_USERNAME / ADMIN_PASSWORD | 空库初始化的管理员账号 |
| SESSION_SECRET | 会话签名密钥，不少于 32 个字符 |
| FEISHU_APP_ID / FEISHU_APP_SECRET | 飞书企业自建应用凭据 |
| FEISHU_REDIRECT_URI | 飞书授权回调地址 |
| FEISHU_TENANT_KEY | 选填，限制飞书组织 |

Windows 若未把 MySQL 加入 PATH，可以设置 `MYSQL_CLI=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`。不要复制其他电脑上的磁盘路径。`.env` 仅保存在部署环境，不上传到 GitHub。

## 3. 初始化数据库

```sh
npm run db:init
```

脚本创建指定数据库。仅当该数据库没有表时，导入 `database/nankai_security_guard_public_seed.sql`；已有数据库跳过 SQL 种子的重建操作，再补充所需结构。

公开种子提供题库、案例、来源和任务，不含工作人员账号、学生身份、个人答题记录和消息状态。首次初始化会根据 `.env` 创建管理员账号。已有管理员不会因为修改 `.env` 而重设密码。

新增结构包括 `student_profiles.center_revision`、`student_center_notifications`。原有 `student_notifications` 保留用于管理员任务提醒；旧版个人中心消息会保留已读状态迁移到新表。现有学生资料和学习记录保留。

## 4. 配置飞书（必需）

当前版本始终启用飞书身份认证，旧版 `FEISHU_AUTH_REQUIRED=false` 不再生效。配置真实应用凭证、组织标识、回调地址及随机 SESSION_SECRET 后重启。工作人员保留原有授权账号密码登录。

在飞书组织中创建企业自建应用，把目标学生与工作人员加入可用范围，在安全设置中登记与 `FEISHU_REDIRECT_URI` 完全相同的回调地址。

本地配置示例：

```dotenv
PUBLIC_BASE_URL=http://localhost:8021
FEISHU_REDIRECT_URI=http://localhost:8021/api/auth/callback
```

如果飞书平台不接受本地地址，使用可访问的 HTTPS 域名，并同步修改这两项。浏览器入口和回调主机名应一致。学生首次授权后自动建立档案；工作人员权限在管理员后台绑定和维护。

## 5. 启动与验证

```sh
npm start
```

打开 `/api/health` 确认 `databaseMode` 为 `mysql`，打开 `/admin-login.html` 用 `.env` 中的管理员账号登录。学生访问 `/`、`/profile.html` 和 `/notifications.html` 时需要飞书授权。

JSON 模式仅保留有限旧功能，不会关闭学生身份认证。完整个人中心、消息和任务记录需要 MySQL；错题模块保留原实现。GitHub Pages 不能运行 Node.js 或 MySQL。

运行 `npm test` 做离线检查；真实数据库验证方式见 [开发说明](docs/DEVELOPMENT.md)。飞书应用配置完成后，仍需使用实际学生及工作人员账号验收授权流程。

## 6. 数据备份与公开导出

数据库运行数据由部署环境自行备份，不放在仓库。公开导出使用：

```sh
npm run db:export-public
```

导出器只写入公开内容表的数据；账号、学生资料、答题明细、通知和错题掌握状态仅导出空表结构。导出后运行 `npm run check:release` 再上传。

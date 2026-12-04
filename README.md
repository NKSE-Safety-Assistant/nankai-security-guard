# 南开安全卫士

校园安全学习与服务项目，使用原生 HTML / CSS / JavaScript、Node.js 和 MySQL。学生通过飞书登录，工作人员通过账号密码或飞书进入对应工作台。

## 功能

- 安全答题、学习任务、三角色情景训练和学习记录：情景训练覆盖体验者 / 帮助者 / 观察者三种独立玩法（10 个已审核案例精品剧本 + 6 类安全领域模板），支持随机选项排序、现场查证、20 秒限时作答与暂停、全程表现 S 级评定、结局收集与分叉回溯，采用浅色暖白与南开紫界面风格。
- 个人中心：资料保存、答题统计、任务达标进度、学习时间线和账号退出。
- 消息中心：任务与截止提醒、学习结果通知、分类筛选、分页和已读状态保存。
- 错题本：保留原有页面和入口，由对应模块维护，本次不扩展错题功能。
- 工作人员后台：案例编辑、审核发布、题库维护、任务和角色管理。
- 校园求助、飞书隐患上报入口、公开政策知识同步。

## 快速开始

运行环境：Node.js 18+（开发与检查使用 Node.js 22/24）、MySQL 8.0+，并安装 MySQL 命令行客户端。

```sh
npm ci
npm run setup
```

编辑新生成的 `.env`，填写 MySQL 连接和飞书应用配置，然后运行：

```sh
npm run db:init
npm start
```

`db:init` 只向空数据库导入公开种子；数据库已有表时跳过重建表操作。个人中心和消息中心的新表会自动初始化。

| 入口 | 地址 |
| --- | --- |
| 学生首页 | http://localhost:8021/ |
| 情景训练 | http://localhost:8021/scenarios.html |
| 个人中心 | http://localhost:8021/profile.html |
| 消息中心 | http://localhost:8021/notifications.html |
| 错题本 | http://localhost:8021/mistakes.html |
| 工作人员登录 | http://localhost:8021/admin-login.html |
| 一键求助 | http://localhost:8021/help.html |
| 服务状态 | http://localhost:8021/api/health |

学生页面需要飞书授权；JSON 模式同样保留身份校验，且不支持完整个人中心功能。GitHub Pages 只运行静态页面，不能提供登录、数据库、个人档案和站内消息功能。完整部署见 [DEPLOY.md](DEPLOY.md)。

## 开发与检查

```sh
npm test
node scripts/check-scenarios.js
npm run format:check
npm run check:release
```

真实 MySQL 集成测试使用临时数据库，需要显式提供测试账号：

```sh
npm run test:integration
```

测试变量、代码位置和格式化范围见 [开发说明](docs/DEVELOPMENT.md)。学生接口见 [接口说明](docs/STUDENT-CENTER-API.md)。

## 目录

```text
├── *.html                    页面入口，保留现有 URL
├── server.js                 HTTP 服务、飞书登录与原有业务路由
├── db-adapter.js             MySQL / JSON 数据适配
├── student-center.js         个人中心和消息业务
├── lib/                      共享配置与公开文件清单
├── assets/
│   ├── css/                  页面样式的唯一维护位置
│   ├── js/                   浏览器脚本的唯一维护位置
│   └── scenario-covers/      页面与情景素材
├── data/                     题库、公开案例和知识内容
├── database/                 公开 SQL 种子
├── scripts/                  初始化、检查、同步和源码打包工具
├── tests/                    配置读取测试
├── docs/                     开发、接口、部署与历史交接资料
└── .github/workflows/        GitHub 自动检查
```

根目录旧版 JS/CSS 副本已移除，Node.js 服务会将旧静态资源地址跳转到 `assets`，已有页面地址保持兼容。根目录 `student-center.js` 是服务端模块，与 `assets/js/student-center.js` 的浏览器脚本职责不同。

## 上传与源码包

`.env`、`.local/`、日志、数据库运行文件、后台账号存储和本机启动脚本不进入仓库。只发布 `database/nankai_security_guard_public_seed.sql`；内部全量备份应保留在本机。

```sh
npm run check:release
python scripts/build-source-package.py
```

源码包生成在 `dist/nankai-security-guard-github.zip`，同时生成 SHA256 校验文件。上传步骤见 [GitHub 上传说明](docs/GITHUB.md)。

上游项目：[NKSE-Safety-Assistant/nankai-security-guard](https://github.com/NKSE-Safety-Assistant/nankai-security-guard)。历史交接文档保留在 `docs`，当前运行与部署以本 README 和 DEPLOY.md 为准。

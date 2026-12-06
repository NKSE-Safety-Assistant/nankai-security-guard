# 开发说明

## 维护位置

- 页面入口保留在根目录，保持已有飞书菜单、页面链接和 GitHub Pages 路径。
- 前端 JS/CSS 统一维护在 `assets/js`、`assets/css`，根目录不再保留副本。
- `server.js` 负责原有路由、静态文件和飞书会话；`student-center.js` 处理学生个人中心、历史记录、消息接口。
- `db-adapter.js` 负责数据库适配；`lib/env.js` 统一读取配置。
- 个人中心与消息中心共用 `assets/css/student-center.css`，不再通过版本后缀样式文件叠加修改。
- `lib/project-files.js` 统一定义公开文件清单，发布检查与源码打包使用同一规则。

`server.js` 和旧学习脚本仍保留原有结构，避免在这次整理中扩大业务重构范围。

## 日常命令

```sh
npm test
npm run format:check
npm run check:release
```

`npm test` 无需 MySQL，检查配置覆盖规则、答题/任务逻辑、情景数据、JavaScript 语法和 HTML 资源路径。

```sh
npm run format
```

格式化范围包括共享模块、新增学生业务、学生中心页面/样式和本次整理的工具。旧学习测试会抽取源码片段，因此没有对整个旧业务代码做机械格式改写。

## MySQL 集成测试

测试需要 MySQL 客户端及可创建、删除临时测试数据库的专用测试账号。测试从 `.env` 读取 `MYSQL_CLI`、主机和端口，但不会使用业务账号密码作为测试账号；必须显式提供以下变量。

PowerShell：

```powershell
$env:TEST_MYSQL_USER = 'test_user'
$env:TEST_MYSQL_PASSWORD = 'your-test-password'
npm run test:integration
```

macOS / Linux：

```sh
TEST_MYSQL_USER=test_user TEST_MYSQL_PASSWORD=your-test-password npm run test:integration
```

脚本创建随机命名的 `nkse_center_test_...` 数据库，验证公开种子初始化、学生数据隔离、身份校验、资料并发修改、真实答题记录、历史分页、通知去重与已读状态。结束后只清理该临时数据库。测试进程屏蔽飞书通知配置，不发送真实群消息。

GitHub Actions 会运行 Node.js 22/24 的离线检查，以及独立 MySQL 8.0 服务的集成检查。

## 数据与样例

- `database/nankai_security_guard_public_seed.sql`：可公开的表结构与内容数据。
- `data/safety-case-db.json`：仅含公开案例、来源与采集状态的备用种子。
- `docs` 中早期交接文档是历史记录，不代表当前部署配置。
- 本机 `.local` 目录中的数据库、凭据和预览进程不参与代码发布。

本版启动和项目测试无需安装 npm 包；格式化命令单独按需获取 Prettier，需网络。

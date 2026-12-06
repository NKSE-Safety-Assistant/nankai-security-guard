# 校园安全资讯与活动资料库

收录快照日期：2026-12-06。当前种子共 106 条（校园安全资讯 59 条、安全活动 47 条），统一为治安、政保、交通、消防四领域。来源为南开大学保卫处、新闻网及其明确标注的媒体转载。内容为标题、简要摘要、日期和原文地址，不是官方实时公告系统。活动历史招募不代表仍可报名；活动回顾不提供模拟报名。封面仅为栏目主题示意图。

## 使用

沿用原项目启动方式。已配置 MySQL 的部署无需删除或重建数据库：重新启动 `node server.js`，服务自动创建 `campus_safety_content` 表并以 `INSERT IGNORE` 导入缺少的初始记录，不覆盖现有同 ID 或同来源 URL 的记录。也可执行 `npm run db:init` 或向既有 MySQL 库执行 `database/campus_safety_content_seed.sql`。

JSON 模式读取 `data/campus-safety-content.json`，不需要为本栏目额外配置数据库。GitHub Pages 使用公开 JSON 快照。当前开发版默认免飞书登录；上线前通过 FEISHU_AUTH_REQUIRED=true 恢复认证。静态模式请通过 HTTP 服务访问，不建议直接双击 HTML。

## 数据与接口

- `data/campus-safety-content.json`：公开种子和静态模式数据。
- `database/campus_safety_content_seed.sql`：可独立导入的 MySQL 表与种子。
- `lib/campus-content.js`：数据库初始化与读取。
- `GET /api/campus-content`：读取全部公开记录；可选 `?kind=news` 或 `?kind=activity`。该接口仅返回公开内容，不返回学生、人员、案例或账号信息。
- `news.html` / `activity.html`：分类、内容类型、年份、关键词、日期排序、分页与官方原文跳转。

字段包括 ID、类型、标题、安全领域、内容类型、发布日期、事项日期（未知时为空）、校区（未知时为空）、摘要、来源、来源链接、状态、核验日期。历史交通通知必须结合最新学校公告使用。

## 后续更新

当前为人工核验后的初始快照，不包含自动抓取或后台编辑页面。新增数据时维护 JSON 种子（来源链接不可重复、ID 不可重复），执行 `node -e "require('fs').writeFileSync('database/campus_safety_content_seed.sql',require('./lib/campus-content').seedSql())"` 更新 SQL，再重启服务增量导入。已导入记录的修订需在 MySQL 表中明确更新；静态版本同步修改 JSON。执行 `npm test` 验证。

来源入口：
- https://guard.nankai.edu.cn/10128/list.htm
- https://guard.nankai.edu.cn/10127/list.htm
- https://guard.nankai.edu.cn/10122/list.htm
- https://news.nankai.edu.cn/

# 学生个人中心接口

除健康检查与原有公开页面外，下列接口均要求有效学生会话。服务端从已签名会话取得学生标识，不接收客户端指定的数据所有者。写入操作校验浏览器请求来源；个人数据响应禁用缓存。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | /api/student/profile | 当前学生资料、学习统计和学段年级锁定状态 |
| PATCH | /api/student/profile | 保存性别、学号、首次学段与年级 |
| GET | /api/student/history | 个人学习记录，按类型筛选、分页 |
| GET | /api/student/notifications | 同步并读取个人通知，分类和分页 |
| GET | /api/student/notifications/unread-count | 同步并读取未读总数 |
| POST | /api/student/notifications/:id/read | 标记本人指定消息已读 |
| POST | /api/student/notifications/read-all | 标记快照范围内的本人消息已读 |

## 资料保存

PATCH 请求传入读取接口返回的 `revision`，以及需要保存的 `gender`、`studentNumber`、`studyStage`、`grade`。资料被其他页面修改后返回 409，客户端应刷新后重新编辑。姓名来自飞书会话，不能通过这个接口改名。学段与年级用于任务匹配，首次填写完成后需要工作人员更正。

## 记录与分页

`history` 支持 `type=all|quiz|scenario`、`page`、`pageSize`。默认每页 10 条，最大 50 条，按完成时间倒序返回。

`notifications` 支持 `kind=all|task|result|system`、`state=all|unread|read`，以及相同的分页参数；返回 `items`、`total`、`unreadCount`、`snapshotId` 等字段。

全部已读的请求体为 `{ "snapshotId": 123 }`。服务端只更新当前学生且不晚于这个快照编号的消息，避免把刚到达的新消息误标为已读。单条已读重复执行不会改变已有已读时间。

## 消息生成与模块边界

错题本由独立模块维护。个人中心仅保留 `mistakes.html` 入口，不读取错题数量，不新增错题接口或已掌握数据表；原错题页与原脚本保持原样。

通知由适用学习任务、72 小时内待达标的任务截止时间、最近的答题与情景记录生成。事件键按学生去重，不会因刷新重复插入。首次同步会补充最近 50 次答题与 50 条情景结果。个人消息保存在 `student_center_notifications`；工作人员的任务提醒保留在原 `student_notifications` 表并同步显示，已读状态会同步回原提醒。响应保留 `notifications` 字段，兼容原有消息读取方式。站内通知与工作人员飞书群提醒使用不同数据表。

常见响应：401 未登录、403 请求来源或权限不符合、404 非本人消息或接口不存在、409 资料版本冲突、422 参数无效、503 未启用 MySQL。

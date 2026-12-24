# 当前状态

新项目从 `jb-init-project` 开始。创建管理员时，`ADMIN_PASSWORD` 环境变量优先。直接开发使用 `koa-server/.env.local`，Compose 使用根 `.env`。角色按 `Role` 表配置。

已有数据库需在后台改密。使用旧版本或曾共享日志的环境请按[历史风险处置](../docs/setup.md#历史风险处置)排查和轮换。仅在本机隔离实例运行[测试](../docs/setup.md#本机测试)。

# jbskeleton 开发指南

先确认任务允许修改的目录，检查工作区已有改动。多人协作时只改自己负责的文件，保留其他人的修改。不要自动暂存、提交、推送或重置工作区。

## 新增业务模块

1. 阅读 [脚手架说明](docs/scaffold.md) 和当前字典实现 `koa-server/src/package/dict/controller.ts`、`jb-admin/src/views/sys/dict/`。明确字段、权限、数据可见范围及删除语义。
2. 从根目录运行 `npm run create product`，用实际模块名替换 `product`。只验证模板时在隔离副本中生成。已有模块直接修改，不覆盖重建。
3. 在 `koa-server/src/contracts/` 维护唯一的 JSON 类型定义。后台用 `import type` 从 `@contracts/*` 导入。新增字段同时更新 Zod、Mongoose、CRUD 白名单、表单提交和列表列配置。
4. 保持默认导出的 `controller.ts` 无参类和 `model.ts` 模型。由现有扫描器挂载和登记 API，沿用标准装饰器和直接导入，不增加 IOC、私有路由表或重复的 JS 入口。具体路径排在 `/:id` 前。
5. 复用 `JbPage`、`useFs`、`@/dict`、`@/plugin/request` 及 `modelRequests`。菜单 URL、路由 path、组件名和缓存名要对应。拦截器已返回业务数据。

## 接口边界

- 显式声明 `@Permission()`，对写入 body 使用 `@Validate(schema)`。角色菜单只控制可见性。按业务落实接口动作授权和每条记录的数据范围，包含详情、更新和删除。
- 仅开放需要的标量字段、筛选和排序。不要把请求对象传给数据库当条件或更新表达式。删除前逐个校验 ID 并拒绝空集合。不要让客户端写审计字段。
- 通过 `ctx.success` 和 `ctx.error` 响应，分页沿用 `items/currentPage/pageSize/totalNum/isMore`。控制器实例复用，请求状态只放在局部变量或 `ctx`。
- 保留旧模块现有行为。字典的无分页选项查询等业务特例留在业务控制器里。

## 验证和交付

在安装两端依赖的验证副本中运行 `npm run test:scaffold`、`npm --prefix koa-server run typecheck`、`npm --prefix koa-server run build` 和 `npm --prefix jb-admin run build`。后端运行编译产物，单独 typecheck 不会更新 dist。修改生成器后还要从空模块名空间生成一次，检查路由和菜单、前端构建、非法输入拒绝及重复生成保护。

测试使用隔离目录、临时回环端口和数据替身。不要读取或复制真实环境文件、凭据、数据和日志，不启动常驻服务或修改真实授权。交付时说明更改范围、验证命令、未验证的环节和跨模块依赖。

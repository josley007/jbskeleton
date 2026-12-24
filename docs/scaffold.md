# 从一个模块名生成前后端 CRUD

在仓库根目录运行。生成命令只依赖 Node.js 内置模块。编译和测试需要两端已安装开发依赖。

```sh
npm run create product
npm --prefix koa-server run typecheck
npm --prefix koa-server run build
npm --prefix jb-admin run build
npm run test:scaffold
```

生成器不启动服务、不连接数据库，也不改权限数据。后端下次启动时扫描模块并登记 API。后台页面路径为 `/business/product`，路由名与组件名均为 `BusinessProduct`。部署在 `/admin/` 时，浏览器访问 `/admin/business/product`。

## 文件和职责

| 位置 | 用途 |
| --- | --- |
| `koa-server/src/contracts/crud.ts` | 通用分页、记录和删除响应类型 |
| `koa-server/src/contracts/product.ts` | 两端直接引用的 ProductInput、ProductUpdate、ProductQuery、ProductRecord |
| `koa-server/src/package/product/model.ts` | 默认导出 Mongoose 模型，沿用默认连接。集合名固定为 `business_product`，避免自动复数化命中其他集合 |
| `koa-server/src/package/product/controller.ts` | 默认导出无参控制器类，直接导入模型，用 `createCrud` 组合五个方法 |
| `jb-admin/src/views/business/product/` | `api.ts` 适配请求，`crud.ts` 配置 FastCrud 列和字典，`index.vue` 挂载 JbPage 和列表 |
| `jb-admin/src/router/routes.ts`、`jb-admin/src/menu/index.ts` | 在现有导出数组末尾追加懒加载路由和一级菜单 |

`@contracts/*` 由 `jb-admin/tsconfig.app.json` 指向 `../koa-server/src/contracts/*`。浏览器端只用 `import type`。共享文件仅描述 JSON，日期和 ObjectId 均为字符串。不要从共享目录引入 Mongoose、Koa、Zod、数据库连接或环境变量。后端用 Zod 的 `satisfies z.ZodType<...>` 和 `RouteContext<...>` 对齐写入类型。

Docker 的 `admin-builder` 在 `/build` 执行 `yarn build` 前，只从后端复制 `koa-server/src/contracts/*.ts` 到 `/koa-server/src/contracts/`。未生成模块时已有 `crud.ts`，生成 `product` 后会一并复制 `product.ts`。独立构建前端时也要保留这一相对路径，契约文件放在该目录的第一层。

## 默认接口

接口前缀取自模块目录。所有方法声明 `@Permission()`。前端路由要求登录，菜单默认对登录用户可见。实际访问范围取决于 API 登记、角色动作与个人授权。当前新模块登记默认要求登录。需要细分授权时，按业务设置 API 的 `auth=1` 及对应授权，同时调整菜单的 `roles`。菜单隐藏无法替代接口权限，通用 CRUD 也不会自动隔离租户或所有者。

| 请求 | 输入 | 成功时的 data |
| --- | --- | --- |
| `GET /product` | 分页、筛选、排序参数 | `{ items, currentPage, pageSize, totalNum, isMore }` |
| `GET /product/:id` | 24 位十六进制 ObjectId | ProductRecord |
| `POST /product` | `{ "name": "茶", "status": "active" }` | 新记录 |
| `PUT /product` | 完整表单加 `_id`，不接受批量或空更新 | 更新后记录 |
| `DELETE /product?id=...` | 非空 ID，可逗号分隔或重复传 `id`，至多 100 个 | `{ deletedCount }` |

- `currentPage` 默认 1，范围 1–1,000,000。`pageSize` 默认 20，范围 1–100。沿用 `util/pageHelper.js` 的末页校正和 `_id` 次序。列表始终分页，无需字典专用的 `needPage`。
- `name` 做转义后的大小写不敏感子串匹配，`status` 精确匹配。空白筛选忽略，每个筛选词最多 128 字符。按 `orderProp` 指定 `name`、`status`、`createdAt` 或 `updatedAt`，`orderAsc=true` 升序，默认按创建时间倒序。示例为 `GET /product?currentPage=1&pageSize=20&name=tea&orderProp=name&orderAsc=true`。
- 写入的 `name` 去首尾空白后为 1–100 字符，`status` 允许 `active` 或 `inactive`。Zod 严格校验 body，CRUD 仅接收白名单标量，审计字段取自 `ctx.user`。读取仅返回业务字段、`_id` 和时间戳。
- 不接收客户端拼装的筛选对象、操作符、点路径、`orderBy`、`populate` 或 `skipPaging`。删除只按服务端构造的非空 `_id.$in` 执行物理删除。需要软删除或数据范围控制时，为相应方法实现业务逻辑。
- 响应沿用 `ctx.success` / `ctx.error`。参数错误返回业务码 400，权限失败为 401 或 403，详情和更新未命中为 404。前端请求拦截器已取出 `data`，FastCrud 使用 `src/main.ts` 的分页转换。编辑时仅提交业务字段及 `_id`。

## 安全生成与维护

模块名最长 48 字符，使用小写英文字母、数字和连字符，每段以字母开头，例如 `sales-order`。拒绝路径分隔符、设备名、首页接口保留名、含 `login` 的名称和 `-disable` 后缀。生成器检查目标、目录链接、模板及路由菜单冲突。导出数组应保持现有多行格式和尾逗号。已存在的模块、页面或契约不会覆盖，没有强制覆盖选项。

生成期间使用根目录 `.create.lock` 暂存并互斥。普通写入失败会逆序撤销，发现并发改动会保留并报告。多文件写入无法抵御断电或进程强杀。遇到残留锁时，先确认没有生成进程，按上表核对已有文件和两个注册项，保留人工改动，处理残留后再重试。

修改已有模块时，依次检查共享类型、Zod、模型、读写白名单、前端请求字段和列配置。新增模板放在 `scripts/create-templates/`。生成器不会回写已生成的模块。

`npm run test:scaffold` 在临时目录检查冲突、链接、并发锁、失败回滚及重复生成。集成测试编译新模块，通过本机随机端口验证扫描器、装饰器、分页和真实 Mongoose 查询构造。集合操作、API 登记、身份与授权数据使用测试替身，不加载真实服务配置、数据库连接和日志。前端完整构建请在包含生成结果的副本中另行执行。

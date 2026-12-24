# Koa 的 TypeScript 控制器

应用仍从 `koa-server/app.js` 启动。[扫描器](../koa-server/src/controller.js) 负责发现控制器、注册 Koa 路由和登记 API。新模块只需默认导出控制器类，无需 JS 适配文件或 IoC 容器。

## 接入一个模块

例如在 `koa-server/src/package/example/controller.ts` 写入以下内容，构建后即可注册 `POST /example`。

```ts
import { z } from 'zod';
import { Controller, Post, type RouteContext } from '../../core/routing';
import { Permission } from '../../core/permission';
import { Validate } from '../../core/validation';

const body = z.object({ label: z.string().trim().min(1) });

@Controller({ name: '示例', description: '校验示例' })
export default class ExampleController {
  @Post('/', '提交')
  @Permission()
  @Validate(body)
  async submit(ctx: RouteContext<z.output<typeof body>>) {
    ctx.success({ label: ctx.request.body.label });
  }
}
```

- 扫描器查看 `src/package/<name>/`。有 `controller.ts` 就读取 `dist/src/package/<name>/controller.js` 的默认导出，否则沿用 `controller/index.js`。同时存在时只注册 TS 版本。缺少编译产物或默认导出会在启动时报错，孤立的旧产物不会被扫描。
- 模型独立选择。优先加载同级 `model.ts` 的编译产物和默认导出，其次加载原 `model/index.js`。控制器可无参构造，也可用一个必选构造参数接收模型。没有模型时该参数为 `null`。实例由所有请求共享，请求状态保存在局部变量或 `ctx`。
- 目录名是 URL 前缀，`home` 没有前缀，`-disable` 目录在加载代码前跳过。保留原 JS 映射、`null` 通用 CRUD、模块名、动作名和声明顺序。具体路径放在参数路径前。重复调用扫描入口会复用同一份中间件。
- [路由装饰器](../koa-server/src/core/routing.ts) 支持 `@Get`、`@Post`、`@Put` 和 `@Delete`。第一个参数是模块内路径，默认 `/`，第二个参数是可选动作名。例如 `@Get('/tree', '部门树')` 生成 `部门树@GET /tree`。同一控制器内重复声明相同方法和路径会报错。

## 权限和请求体

[权限装饰器](../koa-server/src/core/permission.ts) 用于公开实例路由方法。原 `auth-decode` 和 `token-validate` 先处理身份，[权限中间件](../koa-server/src/middleware/permissions-filter.js) 按路由器匹配的模板和 HTTP 动作读取未废弃的 API 登记。例如 `GET /dict/d1` 查 `GET /dict/:id`，`HEAD` 复用 GET。无模型模块也按路径查找。显式授权在响应缓存前执行，路由入口复用本次请求中相同模板和动作的通过结果。

| 匹配结果 | `@Permission()` 的处理 |
| --- | --- |
| 要求授权（`auth=1`） | 登录且角色有对应的 `read`、`create`、`update`、`delete` 权限，或本人有指向受限 API 的 `Right` |
| 仅要求登录（`auth=2`） | 登录后可访问 |
| 允许匿名（`auth=0`） | 可匿名访问 |
| 没有有效登记 | 仅放行已登录的 `admin` 角色或由服务端 `ADMINS` 认定的管理员。匿名返回业务码 401，其他用户返回 403，即使白名单或角色默认动作允许也不能绕过 |

同一路径的 `DEL` 和 `DELETE` 登记都对应删除。冲突时按授权、登录、匿名的顺序从严处理。任一受限登记的合法个人授权都有效。扫描器仍登记 `DEL`，无需改库。未声明 `@Permission()` 的接口保留原白名单和未登记放行规则。装饰器不修改已有权限，也不会把已有的登录可访问接口自动改成仅限特定角色。

[校验装饰器](../koa-server/src/core/validation.ts) 在权限检查通过后调用 Zod 的 `safeParseAsync`。成功后用解析结果替换 `ctx.request.body`，不会合并原始字段。普通 `z.object` 会移除未声明字段。失败时返回 `{ code: 400, data: null, message: '请求参数无效' }`，不回显输入，不调用业务方法。使用 `z.output` 标注转换后的类型。查询参数、路径参数和上传文件不在这个装饰器的校验范围内。

## 字典迁移边界

[字典控制器](../koa-server/src/package/dict/controller.ts) 的五条路由都使用 `@Permission()`。沿用 JS 模型、查询工具、通用 CRUD 和原响应格式，业务错误仍通过 HTTP 200 响应体中的 `code` 表达。

| 请求 | 行为 |
| --- | --- |
| `GET /dict` | 沿用 `needPage` 真值判断。分页走 `baseGetAll`，否则仅返回 active 记录，按 type 和 order 升序排列 |
| `GET /dict/:id` | 原详情查询 |
| `POST /dict` | 允许单条或非空数组。标签去除首尾空格后须非空，数值或布尔型 value 转为字符串，数字字符串 order 转为数值 |
| `PUT /dict` | 允许部分更新，单条可通过 body 或 query 传 ID。批量时每条须含 `_id`。至少提供一个可写业务字段 |
| `DELETE /dict` | 兼容 query、body 中的 `id` 或 `_id`，支持逗号分隔和数组 |

写入只保留声明的字段，客户端传入的审计字段和数据库操作符不会进入通用 CRUD。列表的 `@Around` 等待 `next()` 完成，在 `finally` 向 `jbskeleton.dict.timing` 发布方法名和耗时，不发布请求、响应、令牌或异常内容。

## 编译与验证

在安装好开发依赖的 `koa-server` 下运行以下命令。

```sh
npm run typecheck
npm run build
node --test test/discovery.test.js test/routing.test.js test/aop.test.js test/controllers.test.js test/crud.test.js
```

TypeScript 5 使用标准装饰器、`strict` 和 CommonJS，不开启 `experimentalDecorators`。只编译 `src/**/*.ts` 到 `dist/src`。类型检查不刷新产物，直接运行 JS 入口或测试前先构建。部署保留源目录和编译产物。

扫描测试在临时目录构造 TS 和 JS 模块。字典测试通过本机随机端口运行真实扫描器、Koa 鉴权链、Zod 和通用 CRUD，替换持久层、令牌解码、配置和日志。测试检查权限拒绝时控制器及删除操作的调用次数、合法授权、冲突与废弃登记、批量校验和字段过滤。测试不启动应用服务，不验证真实 JWT 签名或线上权限数据。

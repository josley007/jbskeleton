# koa-server

jbskeleton 的 API 服务：Node.js 22 + Koa2 + MongoDB(Mongoose) + JWT。

> 完整说明在仓库根目录：
> - 架构与请求生命周期 → [`../docs/architecture.md`](../docs/architecture.md)
> - 安装、运行、部署 → [`../docs/setup.md`](../docs/setup.md)
> - **已知问题（含安全项）** → [`../docs/known-issues.md`](../docs/known-issues.md)
> - 加模块的完整规则 → [`../.claude/skills/koa-server-module/SKILL.md`](../.claude/skills/koa-server-module/SKILL.md)
> - 鉴权与权限 → [`../.claude/skills/jb-auth-permission/SKILL.md`](../.claude/skills/jb-auth-permission/SKILL.md)

## 命令

```bash
yarn install
yarn dev                                                  # nodemon 热重载，默认 16000
yarn smoke                                                # 冒烟测试（临时端口 + 临时库，自动清理）
yarn start                                                # pm2 启动（读 .env）
yarn add-model --name=order --title=订单 --desc=订单管理    # 生成模块骨架
```

## 30 秒上手

一个模块 = `src/package/<模块名>/` 一个文件夹，文件夹名就是接口前缀。

```
src/package/order/
├── controller/index.js   # 导出路由映射
├── model/index.js        # Mongoose schema
└── service/              # 可选，复杂逻辑
```

```js
// controller/index.js
module.exports = {
  name: '订单',
  description: '订单管理',
  '统计@GET /stats': stats,   // 具体路径要写在 /:id 前面
  'GET /': getAll,            // -> GET  /order
  'GET /:id': getById,        // -> GET  /order/:id
  'POST /': create,           // -> POST /order
  'PUT /': update,            // -> PUT  /order   （id 在 body 的 _id）
  'DEL /': del,               // -> DELETE /order?id=xxx
};
```

- **method 取 key 的前 4 个字符**：`GET `、`POST`、`PUT `、`DEL `（不是 `DELETE`）
- handler 写 `null` 就自动用 `src/baseController.js` 的默认 CRUD（要求有 `model/index.js`）
- 文件夹名 `home` 前缀为空；以 `-disable` 结尾的模块整个不注册
- 响应统一 `ctx.success(data)` / `ctx.error(400, '原因')`，HTTP 状态码恒为 200

免鉴权路径白名单在 `config/apiAccessConfig.js`；接口权限靠 `Api` / `Right` 两张表，
`Api` 记录在启动时自动登记。

## 首次登录

首次 `yarn dev` 会在 `koa-server/.env.local` 补齐缺失的随机凭据。Compose 在仓库根目录运行 `node init-compose.js`，使用根 `.env`。进程环境变量 `ADMIN_PASSWORD` 优先。仅在创建 `admin` 时使用该密码，已有账号请在后台改密或由授权管理员重置。

`yarn smoke` 在本机临时库中使用测试凭据，默认随机生成。请勿传入生产环境变量。详见[本机测试](../docs/setup.md#本机测试)和[历史风险处置](../docs/setup.md#历史风险处置)。

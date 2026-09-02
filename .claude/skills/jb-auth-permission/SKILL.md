---
name: jb-auth-permission
description: 处理 jbskeleton 的登录、JWT、接口权限、角色与数据隔离时使用——中间件链路、Api/Right/Role 三张表怎么配合、怎么放开匿名接口、怎么按人授权、以及脚手架自带的鉴权缺陷。改登录逻辑或遇到 401/403 时读它。
---

# 鉴权与权限

## 1. 请求要过的中间件链（`koa-server/app.js` 顺序）

```
logger → 错误兜底 → ctx.state → i18n → 静态 → response(ctx.success/ctx.error)
  → arrayQueryFormat → auth-decode → token-validate → permissions-filter → cacheQuery → controller
```

### auth-decode
从 `Authorization: Bearer <token>` 里**验签**并解出 payload（`jwt.verify`），挂到
`ctx.decoded` 和 `ctx.user`。payload 里有 `{ username, name, _id, role, exp }`。
签名不对或已过期时 `ctx.user` 是空对象，交给下一层拒掉。
另外把 `.env` 的 `ADMINS`（逗号分隔的用户名）命中者标成 `ctx.user.isAdmin = true`。

### token-validate
**没带 `Authorization` 头就直接放行**（交给下一层判断），带了则校验：
`exp` 未过期 → 账号还存在 → `status !== 'inactive'`，任一不满足回 401。

`.env` 里设 `SINGLE_SESSION=true` 会再加一层单点登录校验：配了 Redis 就比对
`__user_token__<id>`，没配则查 `Token` 表，只有最近一次登录签发的 token 有效。默认关闭。

### permissions-filter
按 `Api` 表决定放不放行：

1. `config/apiAccessConfig.js` 的白名单命中 → 直接放行
2. 按 `model`（URL 第一段）+ `method` 查 `Api` 记录，正则匹配路径；**查不到记录就放行**
3. `api.auth === 0` → 匿名可访问
4. 没登录（`decoded._id` 为空）→ `{ code: 401 }`
5. `api.auth === 2` → 登录即可（**新接口的默认值**）
6. `api.auth === 1` → 查 `Right` 表里有没有 (user, api) 这条授权，有则放行，否则 `{ code: 403 }`

## 2. 三张表

| 表 | 内容 | 谁写 |
|---|---|---|
| `Api` | 每个接口一条：`path` `method` `model` `actionName` `name` `auth` | **启动时自动扫描 controller 写入**（`src/package/api/service`） |
| `Right` | (user, api) 授权记录 | 人工/后台维护 |
| `Role` | `name` `title` `permission[]` | 启动时初始化 `admin` 和 `default` 两条 |

`Api` 记录在服务启动时自动生成，`auth` 默认 **2**（路径含 `login` 的给 0）。
已存在的记录只会更新 `name` / `description` / `actionName`，**`auth` 不会被覆盖**——
所以手工调过的权限重启不会丢，但改了路径会留下一条孤儿记录，需要手动清。

## 3. 常见需求怎么做

### 让一个接口匿名可访问

两种办法，按性质选：

- **登录/注册/回调这类天生公开的**：加进 `koa-server/config/apiAccessConfig.js` 的 `accepts`
  （现有：`POST /login`、`/register`、`/file`、`/miniapp/paymentnotify`）。这是硬编码白名单，
  连 `Api` 表都不查。
- **业务接口临时公开**：把 `Api` 表里对应记录的 `auth` 改成 `0`。

`deny` 列表优先级更高，用来把已经在白名单里的路径重新关上（现有 `GET /right`、`GET /token`）。

### 让一个接口只对部分人开放

把 `Api.auth` 改成 `1`，此时两条路都能放行：

- **按人授权**：给用户建 `Right` 记录（`{ api: apiId, user: accountId }`）
- **按角色授权**：让用户角色的 `Role.permission` 里含对应动作 ——
  `read` / `create` / `update` / `delete` 分别对应 `GET` / `POST` / `PUT` / `DEL`

角色权限是按 token 里的角色名实时查 `Role` 表的，改完 `Role.permission` 立刻生效，无需重新登录。

### 数据级隔离（每个人只看自己的数据）

权限中间件只管「能不能调这个接口」，不管「能看哪几条」。行级隔离在 controller 里做：

```js
async function getAll(ctx) {
  const scope = ctx.user.role === 'admin' ? {} : { createdBy: ctx.user._id };
  return baseController.baseGetAll(ctx, Model, scope);
}
```

### 前端侧

- token 存 cookie，`@/plugin/request` 拦截器自动加 `Authorization`。
- 收到 `code: 401` 自动清 cookie 跳 `/login`；`403` 弹「您没有该操作权限」。
- 路由守卫只拦 `meta.auth === true` 的路由，业务路由记得加。
- 按钮级权限没有现成方案，用 `useUserStore().userInfo` 自己判断后控制 `show`。

## 4. 账号体系

- `Account`：`username`（唯一）/ `phone` / `password`(bcrypt, `select: false`) / `name` /
  `role`(String, enum `['admin','user']`) / `department` / `status`(`pending|active|inactive`) /
  自增 `id` / 业务码 `uuid`。
- 首次启动自动建 **`admin` / `Sharing2@`**，角色 `admin`。上线前必须改密码。
- 相关接口都在 `src/package/home/controller`：
  `POST /login`、`POST /register`（**要求调用者是 admin**）、`POST /resetPwd`（返回随机新密码）、
  `POST /changePWD`、`POST /parseToken`。
- 密码有弱口令黑名单，改密码要求 ≥ 6 位。
- 登录成功写 `Token` 表（30 天）并清掉该用户旧记录；配了 Redis 也会写一份。

## 5. 登录角色白名单

`src/package/home/controller/index.js` 顶部：

```js
// 必须和 Account 模型 role 字段的 enum 保持一致
const LOGIN_ALLOWED_ROLES = ['admin', 'user'];
```

只有列在这里的角色能登录后台。**新项目加角色时，这里和 `Account` 模型的 enum 要一起改**，
两边对不上会出现「账号角色错误」——这个报错基本都是这个原因。

## 6. JWT 配置

- `JWT_SECRET` 是**必填项**，没配的话服务启动直接抛错退出（以前有个硬编码的默认密钥兜底，
  等于公开的签名密钥，已经去掉了）。每个项目用不同的随机长串。
- `decodeToken` 用的是 `jwt.verify`，签名不对、过期、格式错都返回 `null`，不会抛到调用方。
- token 有效期 30 天，在 `util/jwt.js` 的 `genToken` 里改。
- **换了 `JWT_SECRET` 就等于让所有已签发的 token 失效**，用户需要重新登录。

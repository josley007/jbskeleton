# 已知问题清单

脚手架自带的问题，**不是你写错了**。碰到相关模块前先看一眼；修好一条就在这里划掉。

按严重程度排序。

---

## 🔴 1. JWT 不校验签名（安全）

`koa-server/util/jwt.js`：

```js
const decoded = jwt.decode(token, secret);   // decode 只解码，secret 参数被忽略
```

`jsonwebtoken` 的 `decode` **不验签**。配合 `token-validate` 只检查「exp 未过期 + 账号存在
+ status 不是 inactive」，任何人都可以自己构造一个 payload 冒充任意用户。

内网/演示项目可以先放着，**对外网暴露前必须改成 `jwt.verify`**：

```js
function decodeToken(token) {
  if (!token) return null;
  try { return jwt.verify(token, secret); } catch (e) { return null; }
}
```

同时把 `.env` 的 `JWT_SECRET` 换成随机长串——`util/jwt.js` 里还有个硬编码的默认密钥兜底。

---

## 🔴 2. `role: 'user'` 的账号登不进后台

`src/package/home/controller/index.js` 的 `login` 里写死了：

```js
if (['admin', 'sale', 'vendor', 'stock', 'viewer'].indexOf(account.role) === -1) {
  ctx.error(400, '账号角色错误');
}
```

而 `Account` 模型的 enum 是 `['admin', 'user']`。两边只在 `admin` 上有交集。
新项目必须把这两处改成同一套角色，或删掉这个白名单判断。

---

## 🟠 3. `auth: 1` 的接口只认 `Right` 表

`permissions-filter` 里有一条「角色自带权限」的兜底：

```js
const { permission = [] } = decoded.role;
```

但 token 里的 `role` 是字符串（`'admin'`），对字符串解构拿到的 `permission` 永远是 `[]`。
所以 `Role.permission` 这个字段目前是摆设，`auth: 1` 实际只能靠 `Right` 表逐人授权。

想启用角色权限，得让 `Account.role` 指向 `Role` 表（改成 ObjectId + ref + autopopulate），
并同步改 `login` 里 `genToken` 传的 payload。

---

## 🟠 4. 单点登录校验是死代码

`src/middleware/token-validate.js`：

```js
// if (user.role !== 'admin') {
if (true) {
  ...
  await next();
  return;      // 后面基于 Redis / Token 表的校验永远走不到
}
```

登录时写进 `Token` 表和 Redis 的 token 没有被用于校验，**换设备登录不会踢掉旧 token**。
需要单点登录就把这个 `if (true)` 改回条件判断。

---

## 🟠 5. `skipPaging` 参数无效

`baseController.baseGetAll` 把 `skipPaging` 作为第 9 个参数传给 `pageHelper`：

```js
pageHelper(Model, query, currentPage, pageSize, orderBy, populate, [], false, skipPaging)
```

但 `util/pageHelper.js` 只声明了 8 个形参，第 9 个被丢掉了。
**想一次取全部数据只能传大的 `pageSize`**（如 `pageSize=10000`），
或者给 `pageHelper` 补上这个参数。

---

## 🟡 6. 前端没有启用自动导入

`package.json` 里装了 `unplugin-auto-import` 和 `unplugin-vue-components`，
但 `vite.config.ts` **没有注册这两个插件**。根目录的 `auto-imports.d.ts`、`components.d.ts`
是过期产物（后者还声明了已经不存在的 `HelloWorld.vue`）。

所以：**所有 `ref`、`computed`、`onMounted`、`ElMessage` 都必须显式 import**。
（Element Plus 组件是 `app.use(ElementPlus)` 全局注册的，标签可以直接写。）

要启用就在 `vite.config.ts` 里补插件配置；不启用就把那两个 `.d.ts` 和依赖删掉，二选一。

---

## 🟡 7. `baseController` 吞掉真实错误

所有 base 方法的 catch 都只回一句 `Invalid entity` / `Invalid id`。
接口 400 但看不出原因时，去看 `koa-server/logs/` 或 `yarn dev` 的终端输出，那里有真实堆栈。

---

## 🟡 8. `util/pdfmake` 占 98MB

`src/package/form` 的 PDF 导出内联了整个 pdfmake（含 4 个中文字体和 source map）。
不做动态表单/PDF 导出的话，删掉 `src/package/form/` 和 `util/pdfmake/` 能省 98MB。

---

## 🟡 9. `Api` 表会留下孤儿记录

接口路径在 `Api` 表里是启动时自动登记的，但**改了路径之后旧记录不会被清理**，
只会新增一条。权限配错时先去 `Api` 表看看是不是命中了旧记录。

---

## 🟢 10. 示例业务代码残留

不是 bug，但会误导后续开发：

- 前端 `src/views/task/`、`src/views/example/`、`src/stores/counter.ts`、
  `src/stores/common.ts` 的 `newTaskType`、`src/dict/index.ts` 里的
  `taskStatusDict` / `taskTypeDict` / `financeStatusDict`
- 前端 `src/views/sys/role/`、`src/views/sys/setting/` 是空目录，
  `routes.ts` 里对应的三条路由（角色/权限/设置）component 是注释掉的——**菜单点进去是空白页**
- 前端 `src/components/icons/`、`src/components/__tests__/HelloWorld.spec.ts`（引用的组件已不存在）
- 后端 `src/package/*-disable/` 三个模块

起新项目时按 `jb-init-project` skill 清理。

---

## 🟢 11. `PUT` 和 `DEL` 的 id 位置不一致

`basePut` 读 **body 里的 `_id`**，`baseDel` 读 **query 里的 `id`**。
前端用 `@/plugin/request` 的 `baseEdit` / `baseDel` 就不会踩到，手写请求时注意。

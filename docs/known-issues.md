# 已知问题清单

脚手架自带的问题。**动相关模块前先看一眼，别把坑当成自己写错了。**

---

# 一、已修复

以下问题已经在代码里改掉了，列在这里是为了说明「为什么这段代码长这样」。
想看具体改了什么：`git log` / `git diff <优化前的 commit>`。

| # | 问题 | 修法 |
|---|---|---|
| 1 | **JWT 不验签**：`util/jwt.js` 用 `jwt.decode`，`secret` 参数被忽略，任何人都能造 token 冒充用户 | 改用 `jwt.verify`；删掉硬编码的默认密钥，`JWT_SECRET` 缺失时启动直接报错 |
| 2 | **`role: 'user'` 登不进后台**：登录处写死 `['admin','sale','vendor','stock','viewer']`，和 `Account.role` 的 enum 对不上 | 提成 `LOGIN_ALLOWED_ROLES = ['admin','user']` 常量，和模型 enum 对齐 |
| 3 | **`Role.permission` 形同虚设**：`const { permission = [] } = decoded.role` 对字符串解构永远得到 `[]` | `permissions-filter` 里按角色名查 `Role` 表取 permission |
| 4 | **单点登录是死代码**：`token-validate` 里一个 `if (true)` 把 Redis / Token 表校验挡在后面 | 重写该中间件，单点登录改为 `SINGLE_SESSION=true` 显式开启 |
| 5 | **`skipPaging` 参数无效**：`baseGetAll` 传了 9 个参数，`pageHelper` 只声明 8 个 | `pageHelper` 补上该参数，为 true 时不加 limit/skip |
| 6 | **重复键判断恒为真**：`if (error.message.indexOf('duplicate key error'))`，找不到返回 -1 也是 truthy，导致新增失败一律报「无法插入重复数据」 | 改成 `> -1` |
| 7 | **批量 PUT 不等写入完成**：`basePut` / `baseMultiUpdate` 在 `forEach` 里发请求且不 `await`，接口先于写入返回 | 改成 `await Promise.all(...)` |
| 8 | **`baseMultiUpdate` 过滤条件写错**：`updateMany(row._id, ...)` 第一个参数必须是对象 | 改成 `{ _id: row._id }` |
| 9 | **`Model.remove` 已废弃**（mongoose 6 弃用、7 移除） | 改用 `deleteMany` |
| 10 | **错误全被吞掉**：所有 catch 只回一句 `Invalid entity` | 非生产环境返回真实错误信息，生产环境仍回通用文案 |
| 11 | **登录 IP 存不进去**：写的是 `loginIP`，schema 里是 `loginIp`，`strict:false` 让它悄悄多存了个字段 | 统一成 `loginIp` |
| 12 | **鉴权中间件响应结构不统一**：401/403 直接写 `ctx.body = { code, msg }`，字段是 `msg` 不是 `message` | 统一走 `ctx.error()` |
| 13 | **`yarn build` 跑不通（其一）**：`components/__tests__/HelloWorld.spec.ts` 引用了不存在的组件 | 删掉该测试和其它 Vue 模板残留 |
| 14 | **`yarn build` 跑不通（其二）**：三个组件用不带 `lang="ts"` 的 `<script>`，vue-tsc 报 TS6504 | `tsconfig.app.json` 打开 `allowJs` |
| 15 | **`yarn build` 跑不通（其三）**：`OptionsInput.vue` 引用的 `@/libs/externalApi` 从来不存在 | 按组件的调用契约补上该模块 |
| 16 | **依赖没声明**：`axios` / `lodash` / `dayjs` / `@element-plus/icons-vue` 源码里直接用，却只靠传递依赖 | 写进 `package.json` |
| 17 | **过期的自动导入残留**：`auto-imports.d.ts`、`components.d.ts` 是没启用的插件留下的（还声明了已删除的组件） | 删除，并移除两个没用上的 unplugin 依赖 |
| 18 | **菜单点进去空白页**：角色管理 / 权限管理 / 系统设置三条路由没有 component | 移除这三条路由和对应菜单项 |

## 由此带来的两个行为变化

- **`JWT_SECRET` 现在是必填**。没配的话服务启动就抛错退出（以前会静默使用一个公开的默认密钥）。
  `.env.development` 里已经有默认值；生产环境记得在 `.env` 里配。
- **老 token 全部失效**。改用 `verify` 之后，用旧密钥签发或伪造的 token 一律 401，需要重新登录。

---

# 二、仍然存在

## 🟡 1. `Api` 表会留下孤儿记录

接口路径在 `Api` 表里是启动时自动登记的，但**改了路径之后旧记录不会被清理**，只会新增一条。
权限配错时先去 `Api` 表看看是不是命中了旧记录。

## 🟡 2. `util/pdfmake` 占 98MB

`src/package/form` 的 PDF 导出内联了整个 pdfmake（含 4 个中文字体和 source map），
是整个仓库体积的大头。不做动态表单 / PDF 导出的话，删掉 `src/package/form/` 和
`util/pdfmake/` 即可。

## 🟡 3. 角色模型有两套

`Account.role` 是字符串枚举（`admin` / `user`），`Role` 是一张独立的表。
现在 `permissions-filter` 靠「角色名 → 查 Role 表」把两者接了起来，功能是通的，
但仍然是两套模型并存。要做完整 RBAC 的话，应该把 `Account.role` 改成
`ObjectId + ref: 'Role' + autopopulate`，并同步改 `login` 里 `genToken` 的 payload。

## 🟢 4. 示例业务代码残留

不是 bug，但会误导后续开发。起新项目时按 `jb-init-project` skill 清理：

- 前端 `src/views/task/`、`src/views/example/`、`src/stores/common.ts` 的 `newTaskType`、
  `src/dict/index.ts` 里的 `taskStatusDict` / `taskTypeDict` / `financeStatusDict`
- 后端 `src/package/*-disable/` 三个模块

## 🟢 5. `PUT` 和 `DEL` 的 id 位置不一致

`basePut` 读 **body 里的 `_id`**，`baseDel` 读 **query 里的 `id`**。属于历史约定，没有改
（改了会破坏已有调用方）。前端用 `@/plugin/request` 的 `baseEdit` / `baseDel` 就不会踩到。

## 🟢 6. 前端不启用自动导入

`vite.config.ts` 没有注册 `unplugin-auto-import` / `unplugin-vue-components`，
**这是有意保持的约定**：显式 import 对人和 agent 都更好读。过期的 `.d.ts` 残留已经删掉。
所有 `ref`、`onMounted`、`ElMessage` 都要显式 import。

## 🟢 7. 表单解析器会执行管理员写的代码

`src/libs/externalApi.ts` 的 `parseApiResponse` 用 `new Function` 执行「在线表格」里
管理员填写的解析器代码。信任级别 = 能进后台配表单的人。
不要把不受信任来源的解析器代码存进库里。

## 🟢 8. 前端首屏包偏大

`yarn build` 会提示 `index` 和 `tableView` 两个 chunk 超过 500KB（fast-crud + xlsx + exceljs）。
功能正常，介意的话用 `build.rollupOptions.output.manualChunks` 做拆包。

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
| 18 | **菜单点进去空白页**：角色管理 / 权限管理 / 系统设置三条路由没有 component | 补上角色管理页；权限管理 / 系统设置暂时移除路由和菜单 |
| 19 | **`Api` 表孤儿记录**：路径改名后旧记录留在库里干扰权限配置 | 启动时把没有对应路由的记录标记 `deprecated` 并排除出鉴权；只标记不删除，路径改回来自动恢复 |
| 20 | **角色有两套模型**：`Account.role` 的 enum、登录白名单、`Role` 表三处各说各话 | 统一到 `Role` 表：模型去掉 enum、删掉代码里的白名单、登录改查 `Role` 并新增 `canLoginAdmin` 字段；补上「角色管理」页面 |
| 21 | **`views/task` 是死代码**：调用后端根本不存在的 `/task` 接口，也没有路由和菜单引用它 | 删除 |
| 22 | **上个项目的业务枚举残留**：`taskStatusDict` / `taskTypeDict` / `financeStatusDict` / `stores/common.ts` / `getTaskTypeLabel`；代码生成器还在每个页面里塞一个没用的 `commonStore` | 一并清掉，生成器模板也改了 |
| 23 | **`accountDict` 永远返回空数组**：兜底请求那行被注释掉了 | 恢复：store 里没有数据时去拉一次 |
| 24 | **`PUT` / `DEL` 的 id 位置不一致**，写错就静默失败 | 两个方法都依次找 `body._id` → `body.id` → `:id` → `?id=`，找不到时明确报错 |
| 25 | **`util/pdfmake` 占 98MB**：包含 43MB 字体源文件、8MB source map 和没被引用的 min 版本（字体已经内嵌在 `vfs_fonts.js` 里） | 删掉冗余文件，98MB → 46MB（已验证中文 PDF 仍能正常生成） |
| 26 | **一条样式实际不生效**：`public.less` 里用了 Vue 2 的 `/deep/`，但这是全局样式没有 scoped 需要穿透，且会让 css 压缩器解析失败 | 去掉 `/deep/` |
| 27 | **首屏包偏大**：`xlsx` / `exceljs` / `vue-json-pretty` 混在页面 chunk 里 | `manualChunks` 拆成独立的懒加载 chunk：`tableView` 1058KB → 116KB，`LogList` 22KB → 6KB |

## 由此带来的两个行为变化

- **`JWT_SECRET` 现在是必填**。没配的话服务启动就抛错退出（以前会静默使用一个公开的默认密钥）。
  `.env.development` 里已经有默认值；生产环境记得在 `.env` 里配。
- **老 token 全部失效**。改用 `verify` 之后，用旧密钥签发或伪造的 token 一律 401，需要重新登录。

---

# 二、仍然存在

## 🟡 1. `util/pdfmake` 仍占 46MB

冗余文件已经清掉，剩下的大头是 `vfs_fonts.js`（43.7MB，中文字体的 base64 内嵌数据）和
`pdfmake.js`（2.9MB）。这是「PDF 里要能写中文」的必要成本。
**不做动态表单 / PDF 导出的话，删掉 `src/package/form/` 和 `util/pdfmake/` 就能全部省掉。**

> 注意：git 历史里还留着优化前那 98MB。介意仓库体积的话，分发时按
> `jb-init-project` 的做法用 robocopy 排除 `.git`，或者 `rm -rf .git && git init` 重开。

## 🟡 2. 权限管理 / 系统设置没有页面

`Api`（接口清单 + `auth` 等级）和 `Right`（按人授权）目前只能直接改库。
后端接口 `/api`、`/right` 都是现成的，要补页面按 `jb-admin-page` skill 的流程走。
系统设置页同理，目前没有对应的后端模型。

## 🟡 3. 角色用名字而不是 ObjectId 关联

`Account.role` 存的是 `Role.name` 字符串（自然键），不是 `ObjectId` 引用。
好处是 `ctx.user.role === 'admin'` 这类判断到处都能直接用、token 里也不用带整个角色对象；
代价是**角色改名会让已有账号失联**（所以「角色管理」页把 `name` 设成了创建后不可编辑）。
要做严格 RBAC 的话，把 `Account.role` 改成 `ObjectId + ref: 'Role' + autopopulate`，
同时改 `login` 的 `genToken` payload 和所有比较角色字符串的地方。

## 🟢 4. 示例代码

保留了两处，都是有用的参考，不是残留：

- 前端 `src/views/example/`：「在线表格」(JbExcel) 的功能演示
- 后端 `src/package/*-disable/`：小程序登录、会员、订单的参考实现，默认不注册

起新项目时按 `jb-init-project` skill 决定留不留。

## 🟢 5. 前端不启用自动导入

`vite.config.ts` 没有注册 `unplugin-auto-import` / `unplugin-vue-components`，
**这是有意保持的约定**：显式 import 对人和 agent 都更好读。
所有 `ref`、`onMounted`、`ElMessage`、图标都要显式 import。

## 🟢 6. 表单解析器会执行管理员写的代码

`src/libs/externalApi.ts` 的 `parseApiResponse` 用 `new Function` 执行「在线表格」里
管理员填写的解析器代码。信任级别 = 能进后台配表单的人。
不要把不受信任来源的解析器代码存进库里。

## 🟢 7. 入口 chunk 仍有 1.5MB

拆包之后入口还是 1576KB（gzip 511KB），主要是 element-plus + fast-crud，
它们在首屏布局里就要用到，拆出去也一样得下载。
刻意没有再拆 —— fast-crud 的 `ui-element` 包着 element-plus，硬拆容易踩初始化顺序问题。
真要优化，方向是 element-plus 按需引入。

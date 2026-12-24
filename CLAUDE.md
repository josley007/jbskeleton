# jbskeleton

Josley 的全栈脚手架。任何基于它的新项目，都由 `koa-server`（API）+ `jb-admin`（后台）两部分组成，
按需再加一个面向终端用户的客户端（Flutter / 小程序 / H5 / Electron，用官方模板另建目录）。

```
jbskeleton/
├── koa-server/     # Node.js + Koa2 + MongoDB(Mongoose) + JWT，提供 REST API
├── jb-admin/       # Vue3 + Vite + Element Plus + fast-crud，后台管理端
├── docs/           # 人读的手册（架构、安装、已知问题）
├── tasks/          # 开发过程中的计划 / 当前状态 / 历史
└── .claude/skills/ # 给 agent 的操作指引
```

## 先读哪个 skill

| 你要做的事 | 用这个 skill |
|---|---|
| 拿这套脚手架起一个新项目（改库名、清示例、定端口） | `jb-init-project` |
| 从零做一个完整业务功能（建模 → API → 后台页面） | `jb-feature` |
| 只在后端加/改一个模块、一个接口 | `koa-server-module` |
| 只在后台加/改一个页面、一条菜单 | `jb-admin-page` |
| 调 fast-crud 的列、搜索、表单、字典 | `fast-crud-columns` |
| 处理登录、token、接口权限、角色 | `jb-auth-permission` |

细节都在 skill 里，不要凭本文件的摘要写代码。

## 命令

```bash
# 后端（在 koa-server/ 下）
yarn install
yarn dev                                        # nodemon 热重载，默认 16000
yarn smoke                                      # 冒烟测试：临时端口+临时库跑一遍核心链路，自动清理
yarn add-model --name=order --title=订单 --desc=订单管理   # 生成模块骨架

# 前端（在 jb-admin/ 下）
yarn install
yarn dev                                        # vite，默认 5173
yarn build                                      # 产物在 dist/
node code_generator.js name=order p=business     # 生成页面骨架（参数不带 --）
yarn e2e                                        # 浏览器端到端冒烟

# 部署（在仓库根目录）
node init-compose.js                            # 在根 .env 补齐缺失的凭据
docker compose up -d --build                    # http://localhost:8080/admin/
```

**不要自己长跑 `yarn dev`。** 用户通常已经开着服务。要验证后端改动就用 `yarn smoke`：
它在临时端口和临时库上把服务跑起来，跑完自己退出并删库，不会干扰用户正在跑的进程。
前端改动用 `yarn type-check` / `yarn build` 验证。

## 每次动手前后

1. 开工前看 `tasks/plan.md`。没有就先写一份有序的 todo 清单（复杂的拆子项），再动手。
2. 一次只做一件事，做完在 `tasks/plan.md` 打勾。
3. 完成后更新 `tasks/current.md`（当前状态），追加到 `tasks/history.md`（做了什么、为什么这么定）。

## 必须记住的约定（细节见 skill）

- **响应体**：后端统一 `{ data, code, message }`，用 `ctx.success(data)` / `ctx.error(400, '原因')`。
  前端 axios 拦截器在 `code === 200` 时**直接返回 `res.data`**，其它 code 抛错并弹 ElMessage，
  所以前端拿到的就是业务数据本身，不要再 `.data.data`。
- **分页**：列表返回 `{ items, currentPage, pageSize, totalNum, isMore }`；
  查询参数是 `currentPage` / `pageSize`（不是 page/limit）。
- **路由注册**：后端不写路由表。`src/package/<模块名>/controller/index.js` 导出的
  `'中文动作名@METHOD /path': handler` 会被自动挂到 `/<模块名>` 前缀下；`home` 模块无前缀。
- **删除方法名是 `DEL` 不是 `DELETE`**（框架取 key 前 4 个字符当 method）。
- **前端不开自动导入**：`vite.config.ts` 没有注册 unplugin，这是有意保持的约定。
  所有 `ref`、`onMounted`、组件都要显式 `import`。
- 前端路径别名 `@` → `jb-admin/src`。
- 后端默认库 `mongodb://127.0.0.1:27017/jbskeleton`，端口 16000；前端 5173。
  **每个项目必须换独立库名。**
- 首次创建 `admin` 时优先用环境变量 `ADMIN_PASSWORD`。直接开发从 `koa-server/.env.local` 读取，Compose 从根 `.env` 注入。已有账号须在系统内改密。内置角色为 `admin`、`user`。
- 不打印、提交或转贴真实口令、密钥、令牌和原始响应。升级旧项目时按[历史风险处置](docs/setup.md#历史风险处置)轮换。

## 已知的坑

`docs/known-issues.md` 分两部分：**已修复**（73 条，说明这些代码为什么长这样）和
**仍然存在**（8 条，都是取舍不是 bug）。碰到相关模块前先看一眼，别把坑当成自己写错了。

**环境要求 Node 22+**（Node 20 已 EOL）。密码哈希用 `bcryptjs`，不需要任何原生模块编译。

**验证优先于读代码：**
- 后端 `cd koa-server && yarn smoke` 使用本机随机测试库和临时端口，结束后自动清理。
- 前端 `cd jb-admin && yarn e2e` 会写测试数据，只对本机隔离实例运行。检查控制台与请求失败时仅输出检查结果。端口与凭据选择见[本机测试](docs/setup.md#本机测试)。

`JWT_SECRET` 是必填项，轮换后旧令牌失效。

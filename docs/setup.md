# 安装与运行

## 环境要求

- Node.js **20+**（推荐用 nvm / nvm-windows 管理）
- yarn：`npm install -g yarn`
- MongoDB（本地装或用远程实例都行）
- Redis：**可选**，配了才启用 token 缓存和 GET 缓存

## 一键初始化

```powershell
# Windows
.\init.ps1
```
```bash
# macOS / Linux / WSL
chmod +x init.sh && ./init.sh
```

脚本会：检查 Node 版本 → 交互式问项目名/端口/数据库 → 写两个 `.env.development`
→ 安装前后端依赖 → 生成启动脚本。

## 手动初始化

```bash
# 1. 后端
cd koa-server
cp .env.development .env.development.bak   # 想留底的话
#   编辑 .env.development：MONGO_URL 换成本项目独立库名、PORT、JWT_SECRET 换随机串
yarn install

# 2. 前端
cd ../jb-admin
#   编辑 .env.development：VITE_APP_BASE_API 端口和后端对上
yarn install
```

## 启动

分两个终端跑：

```bash
cd koa-server && yarn dev     # 看到 Server started at port ===> 16000
cd jb-admin   && yarn dev     # http://localhost:5173/admin/
```

首次启动后端会自动建：

- 角色 `admin`（全权限）和 `default`
- 账号 **`admin` / `Sharing2@`** ← 登录后立刻改密码

## 构建与部署

```bash
cd jb-admin && yarn build              # 产物在 dist/
cp -r dist/* ../koa-server/public/admin/
cd ../koa-server && yarn start         # pm2 启动，读 .env
```

同域部署时把 `jb-admin/.env` 的 `VITE_APP_BASE_API` 留空。
也可以用自带的 `Dockerfile` / `docker-compose.yml` / `yarn build:docker`。

## 排查

| 现象 | 处理 |
|---|---|
| 启动报 `JWT_SECRET 未配置` | `.env` / `.env.development` 里必须有 `JWT_SECRET`，随便填个随机长串 |
| `Mongoose connection error` | MongoDB 没起，或 `MONGO_URL` 写错 |
| 前端请求全 404 | `VITE_APP_BASE_API` 的端口和后端 `PORT` 不一致 |
| 登录提示「账号角色错误」 | 账号的 `role` 不在 `LOGIN_ALLOWED_ROLES` 里，见 `jb-auth-permission` skill 第 5 节 |
| 登录后马上又跳回登录页 | `JWT_SECRET` 改过，旧 token 全部失效，重新登录即可 |
| 登录提示「密码过于简单」 | 弱口令黑名单，换个密码 |
| 接口 400 | 开发环境的 message 就是真实错误；完整堆栈在 `koa-server/logs/` 或终端 |
| 页面白屏、控制台报 `ref is not defined` | 本项目没启用自动导入，补 `import { ref } from 'vue'` |
| 端口被占用 | `netstat -ano \| findstr :16000`（Win）/ `lsof -i :16000` |
| 依赖装不上 | `yarn config set registry https://registry.npmmirror.com/` 后重试 |
| 装完还是缺包 | 删 `node_modules` 和 `yarn.lock` 重装 |

## 多项目并存

一台机器跑多个基于本脚手架的项目时，**三样东西必须错开**：

1. MongoDB 库名（`MONGO_URL` 结尾）
2. 后端 `PORT`
3. 前端 vite 端口（`vite.config.ts` 里加 `server: { port: 5174 }`）

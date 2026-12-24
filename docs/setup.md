# 安装与运行

## 环境要求

- Node.js **22.14.0+**（Node 20 已于 2026-04 EOL；@azure/storage-blob 等依赖也已要求 22+）。推荐用 nvm 管理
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

脚本会询问项目名、端口和数据库，写入 `koa-server/.env.local` 和 `jb-admin/.env.development`，安装依赖并生成启动脚本。请为每个项目选择独立数据库。自定义端口时使用生成的启动脚本。

## 手动初始化

1. 在 `koa-server` 和 `jb-admin` 中分别运行 `yarn install`。
2. 后端默认使用本机 MongoDB。需要自定义时，在首次启动前用编辑器创建 `koa-server/.env.local`，配置独立的 `MONGO_URL` 和 `PORT`。可参考 `koa-server/.env.development.example`，保留已有私有配置。
3. 在 `jb-admin/.env.development` 中将 `VITE_APP_BASE_API` 对准后端，关闭 `VITE_APP_MOCK`。所有 `VITE_*` 值都可能进入浏览器，切勿放入凭据。

## 启动与首次登录

启动 MongoDB，再从仓库根目录打开两个终端，各运行一行。

```bash
cd koa-server && yarn dev     # http://localhost:16000
cd jb-admin   && yarn dev     # http://localhost:5173/admin/
```

后端创建内置角色 `admin` 和 `user`。当数据库中没有 `admin` 账号时，服务使用 `ADMIN_PASSWORD` 创建它。**环境变量优先**，以首次创建账号时服务收到的值为准。没有固定密码。

| 运行方式 | 未通过环境变量提供时，在哪里查看初始密码和 JWT 签名密钥 |
|---|---|
| 直接开发 | `koa-server/.env.local`。初始化脚本或首次 `yarn dev` 会生成缺失的 `ADMIN_PASSWORD` 和 `JWT_SECRET` |
| Docker Compose | 仓库根目录 `.env`。运行 `node init-compose.js` 补齐缺项，再启动容器 |
| 独立生产进程 | 从密钥管理器注入或预先配置 `koa-server/.env`，生产进程不会生成凭据 |

在受信任的本机编辑器或密钥管理器中查看对应项。环境变量提供的值可能没有写入文件。不要把文件内容、终端截图或展开后的 Compose 配置贴到聊天、工单、测试输出或提交中。限制文件访问权限，分发项目时排除私有配置及其备份。

用 `admin` 登录后，从右上角账号菜单选择「修改密码」，将新密码存入密码管理器。**改环境变量、重新生成文件、重启或重建容器均不会更新已有账号的密码。** 如果文件与数据库不一致，请使用当前密码或请另一名授权管理员重置。不要删除数据库或数据卷来找回访问权。

## 部署（Docker 一体化）

前端构建产物打进后端镜像的 `public/admin`，app 同时提供 API 和后台。默认同时启动 MongoDB 和向量服务。团队需要 Agent 执行 Python 时，可以在同一台服务器启用[会话沙盒](session-sandbox.md)。

```bash
node init-compose.js          # 在仓库根目录运行，无需安装项目依赖
# 在本机编辑根 .env，确认 APP_PORT 和 DB_NAME
docker compose up -d --build
# 打开 http://localhost:8080/admin/，如已修改 APP_PORT 则使用实际端口
```

也可以用 Windows 的 `.\init.ps1 -Compose` 或 macOS / Linux 的 `bash init.sh --compose` 完成同一初始化步骤。重复运行保留已有的非空凭据，不会主动轮换。

仅有 Docker 的主机可在可信工作站先完成初始化，安全传送根 `.env`，或用部署系统注入独立随机值。若手工从 `.env.example` 创建根 `.env`，先确认文件不存在，再补齐两个必填项。Compose 将配置注入容器，缺少必填项时启动失败。

| 变量 | 说明 |
|---|---|
| `APP_PORT` | 宿主机端口，默认 8080 |
| `DB_NAME` | 数据库名，每个项目用独立的 |
| `JWT_SECRET` | 必填，每个环境独立的随机签名密钥 |
| `ADMIN_PASSWORD` | 必填，仅用于创建缺失的管理员账号，与签名密钥分开生成 |
| `COMPOSE_PROFILES` | 填 `sandbox` 启用本机沙盒 |
| `SANDBOX_TOKEN` | 启用沙盒时设置，至少 32 个字符的独立随机令牌 |
| `ADMINS` | 超级管理员用户名，逗号分隔 |
| `SINGLE_SESSION` | 单点登录开关 |
| `NPM_REGISTRY` | 构建时用的 npm 源，默认国内源 |

数据卷：`uploads`（上传文件）、`logs`、`mongodata`。
**上传目录不能挂在 `/app/public`** —— 那会把镜像里的 `public/admin`（前端产物）盖掉，
所以容器里用 `UPLOAD_DIR=/app/data/upload`，`app.js` 会把它一并挂到 `/public` 下对外提供。

常用命令：

```bash
docker compose logs -f app        # 看日志
docker compose up -d --build      # 改完代码重新发布
docker compose down               # 停止（数据卷保留）
```

### 网络受限时

国内网络下构建可能卡在拉基础镜像或装依赖，两处都能绕：

```bash
# 1. 拉不到 docker.io 的基础镜像：先通过镜像源拉下来打上本地 tag
docker pull docker.m.daocloud.io/library/node:22-alpine
docker tag  docker.m.daocloud.io/library/node:22-alpine node:22-alpine
docker pull docker.m.daocloud.io/library/node:22-slim
docker tag  docker.m.daocloud.io/library/node:22-slim  node:22-slim

# 2. npm 源：默认已经是 registry.npmmirror.com，要换官方源
docker compose build --build-arg NPM_REGISTRY=https://registry.yarnpkg.com
```

> 后端镜像用的是 Debian slim 而不是 alpine：`sharp` 在 glibc 上有官方预编译产物，
> alpine（musl）则可能要现场编译。密码哈希已经从 `bcrypt`（原生模块）换成
> `bcryptjs`（纯 JS），所以工具链依赖已经比以前轻很多。

## 不用 Docker 的话

```bash
cd jb-admin && yarn build                 # 产物在 dist/
cp -r dist/* ../koa-server/public/admin/
cd ../koa-server
# 首次启动前配置生产环境变量或 koa-server/.env，包含独立的数据库地址和两个必填项
npm i -g pm2                              # pm2 没有写进依赖，要全局装
yarn start                                # 读 .env，NODE_ENV=production
```

同域部署时把 `jb-admin/.env` 的 `VITE_APP_BASE_API` 留空即可。

## 本机测试

可先在 `jb-admin` 运行 `node --test e2e/local.test.mjs`。它用临时文件和模拟请求检查凭据选择与目标限制，无需启动服务。

以下集成测试仅对本机隔离的测试实例运行。地址限 `localhost`、`127.0.0.1` 或 `[::1]`。不要把生产密码、远程代理或转发到生产的端口用于测试。测试只报告检查结果，不输出响应、令牌、页面正文或截图。

- 在 `koa-server` 运行 `yarn smoke`。脚本自启后端，优先使用进程提供的 `ADMIN_PASSWORD`，缺省时生成一次性测试密码。测试库名随机，默认连接本机 27017，可通过 `TEST_MONGO_URL` 指定本机测试实例，其次使用进程的 `MONGO_URL`。默认测试端口为 16777，可用 `SMOKE_PORT` 修改。
- 在 `jb-admin` 运行 `yarn e2e`。需要已启动的本机测试前后端和 Chrome。测试会写入字典并创建普通用户，请使用可丢弃的库。默认前端为 `http://localhost:5173`，API 为 `http://localhost:16000`。自定义端口时同时设置 `BASE_URL` 和 `API_URL`，只填协议、主机和端口。
- 测本机 Compose 时将两个地址都设为 `http://localhost:8080`（按实际端口调整）。同源默认读根 `.env`，分端口默认读 `koa-server/.env.local`。特殊部署可设 `E2E_MODE=dev` 或 `E2E_MODE=compose`，两份文件不会互相回退。
- 管理员登录依次查找进程的 `ADMIN_PASSWORD`、兼容变量 `E2E_PWD`、对应文件中的 `ADMIN_PASSWORD`。已改密时用安全方式临时注入测试库的当前密码。设置其他 `E2E_USER` 时须单独提供 `E2E_PWD`。不要将密码写在命令行里。
- `yarn e2e:templates` 使用随机凭据、临时端口和独立测试库，另需本机向量服务。详见[模板回归](page-templates.md#回归验收)。

## 历史风险处置

旧版公开口令、曾提交的配置、登录与重置响应、请求日志、测试截图和 CI 产物都可能泄露凭据。即使当前文件已清理，旧提交、克隆和备份中仍可能留有副本。

升级前先核对旧版 `koa-server/.env.development` 中的数据库和端口设置，按需迁入 `koa-server/.env.local`。避免连到空库后误判为密码已重置。不要复制旧凭据。检查私有文件是否早已被 Git 跟踪，新增忽略规则不会移除已跟踪内容。

1. **先限制访问并保全证据。** 限制受影响服务、日志和制品的访问权限，记录时间段、环境和受影响账号。核查异常登录、提权、重置和数据访问，避免在处置记录中复制敏感值。
2. **逐环境轮换。** 在每个已有库中实际修改或由授权管理员重置管理员及受影响用户的密码，排查复用相同密码的其他系统。同步更新部署密钥和测试凭据。连接串、模型密钥、沙盒令牌等若有暴露，也要在签发端撤销并换新。
3. **撤销旧会话。** 如签名密钥、令牌或管理员访问权可能泄露，轮换 `JWT_SECRET`，同步所有实例并重启或重建，撤销相关会话和缓存。此操作会要求用户重新登录。验证旧密码与旧令牌均失效、新凭据可用。
4. **再处理历史副本。** 按留存和审计要求，由授权人员检查并脱敏或清理日志文件、数据库日志与令牌记录、备份、镜像、构建缓存、截图和 CI 产物。涉及 Git 历史时协调仓库管理员评估历史重写、分支、标签、派生仓库和旧克隆的处置。删除工作区文件或改写历史都无法替代轮换。

## 排查

| 现象 | 处理 |
|---|---|
| 缺少 `JWT_SECRET` 或 `ADMIN_PASSWORD` | 核对进程环境和对应文件，Compose 在仓库根目录运行 `node init-compose.js` 后重新创建容器 |
| `Mongoose connection error` | MongoDB 没起，或 `MONGO_URL` 写错 |
| 前端请求全 404 | `VITE_APP_BASE_API` 的端口和后端 `PORT` 不一致 |
| 登录提示角色未定义或不允许进后台 | 角色在 `Role` 表，`canLoginAdmin` 为 false 就不能登录。见 `jb-auth-permission` skill 第 5 节 |
| 登录后马上又跳回登录页 | `JWT_SECRET` 改过，旧 token 全部失效，重新登录即可 |
| 登录提示「密码过于简单」 | 弱口令黑名单，换个密码 |
| 接口 400 | 检查输入和接口约定，仅共享脱敏后的检查项及错误类别 |
| 页面白屏、控制台报 `ref is not defined` | 本项目没启用自动导入，补 `import { ref } from 'vue'` |
| 端口被占用 | `netstat -ano \| findstr :16000`（Win）/ `lsof -i :16000` |
| 依赖装不上 | `yarn config set registry https://registry.npmmirror.com/` 后重试 |
| 装完还是缺包 | 删 `node_modules` 和 `yarn.lock` 重装 |

## 多项目并存

一台机器跑多个基于本脚手架的项目时，**三样东西必须错开**：

1. MongoDB 库名（`MONGO_URL` 结尾）
2. 后端 `PORT`
3. 前端 vite 端口（`vite.config.ts` 里加 `server: { port: 5174 }`）

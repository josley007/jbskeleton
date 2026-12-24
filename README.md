# jbskeleton

Josley 的全栈开发脚手架，后端使用 **Koa 3**，管理后台使用 **Vue 3**。支持 [TypeScript 装饰器与切面](docs/typescript.md)，可[一键生成前后端 CRUD 模块](docs/scaffold.md)，并提供 [AI 开发指南](AGENTS.md)。

拿它起项目，agent 读 `.claude/skills/` 就知道这套代码的所有约定，不用每次从头解释。

```
jbskeleton/
├── CLAUDE.md              # agent 的总入口（约定速查 + skill 索引）
├── .claude/skills/        # 6 个 skill，按任务类型加载
├── docs/                  # 人读的手册
│   ├── architecture.md    #   架构、请求生命周期、目录说明
│   ├── setup.md           #   安装、运行、部署、排查
│   └── known-issues.md    #   已修复记录 + 仍然存在的取舍
├── koa-server/            # Node.js 22 + Koa 3 + TypeScript 5（兼容 JS）+ MongoDB + Redis + JWT
├── jb-admin/              # Vue 3 + Vite + Element Plus + fast-crud
└── tasks/                 # 开发计划 / 当前状态 / 历史
```

## 快速开始

```powershell
.\init.ps1        # Windows
```
```bash
bash init.sh      # macOS / Linux / WSL
```

初始化脚本会配置前后端并安装依赖。启动 MongoDB 后，在两个终端分别运行以下命令。若选择了自定义端口，请使用脚本生成的启动文件。

```bash
cd koa-server && yarn dev     # http://localhost:16000
cd jb-admin   && yarn dev     # http://localhost:5173/admin/
```

打开后台，用 `admin` 登录。**没有通用初始密码**。首次创建账号时优先使用后端进程的 `ADMIN_PASSWORD`，未设置时从本机 `koa-server/.env.local` 读取。初始化或首次开发启动会随机生成缺失的密码和 `JWT_SECRET`。请在本机编辑器中查看，首次登录后从顶栏修改密码。

使用 Docker Compose 时，在仓库根目录执行以下命令。初始化工具需要 Node.js，生成的凭据位于根目录 `.env`。环境变量仍然优先。

```bash
node init-compose.js
docker compose up -d --build
# http://localhost:8080/admin/
```

**已有数据库不会随配置修改或重启而重设密码。** 如果曾使用旧版或共享过日志，按[历史风险处置指南](docs/setup.md#历史风险处置)轮换凭据。安装、测试与排错见[运行手册](docs/setup.md)。

## 这套脚手架给了你什么

**后端**（`koa-server`）

- 约定式路由：`src/package/<模块>/controller/index.js` 导出什么，就注册什么，没有路由表
- `yarn add-model --name=order` 一条命令生成模块骨架，自带完整 CRUD
- 分页、模糊搜索、排序、关联展开全部内置（`baseController` + `searchQueryFormat`）
- 账号 / 角色 / 接口权限 / 数据字典 / 站内通知 / 请求日志 / 文件上传（本地 · COS · Azure）开箱即用
- `yarn smoke` 接口巡检：使用本机 MongoDB 随机临时库和独立端口，结束后清理
- 可选：Redis 缓存、定时任务、i18n、OpenAI 封装、微信小程序与支付

**前端**（`jb-admin`）

- 顶栏 + 侧边菜单 + 多标签页的完整后台布局
- fast-crud 驱动的列表页：列、搜索、增改表单、字典下拉都写在一个 `crud.ts` 里
- `node code_generator.js name=order` 生成列表与抽屉表单；加 `mode=page` 生成长正文、多附件的整页录入与编辑。[页面模板、样板入口和验收](docs/page-templates.md)
- axios 封装好了 token 注入、401 跳登录、统一错误提示
- 系统管理页面（用户、角色、权限、字典、日志）已经做好，菜单按角色过滤
- `yarn e2e` 前端端到端：只对本机测试环境运行，检查浏览器报错和失败请求，输出仅含检查结果。[测试配置](docs/setup.md#本机测试)
- `docker compose up -d --build` 在一台 Linux 服务器启动后台、API、MongoDB 和向量服务。在 `.env` 启用 `sandbox` profile 并设置令牌后，同一条命令会同时部署会话代码执行服务。[单机沙盒部署](docs/session-sandbox.md)

## 给 agent 的指引

| 任务 | skill |
|---|---|
| 用脚手架起新项目 | `jb-init-project` |
| 做一个完整业务功能 | `jb-feature` |
| 后端加模块 / 接口 | `koa-server-module` |
| 前端加页面 / 菜单 | `jb-admin-page` |
| 调列表页的列和表单 | `fast-crud-columns` |
| 登录、token、接口权限 | `jb-auth-permission` |

Claude Code 会按任务自动加载对应 skill。别的工具（Cursor、Codex 等）可以直接把
`CLAUDE.md` 和相关 skill 文件贴进上下文。

## 上线前必做

1. 为每个环境单独生成并妥善保存 `JWT_SECRET` 和 `ADMIN_PASSWORD`，确认私有配置未被打包或提交
2. 确认数据库中的管理员已改密，撤销可能泄露的会话
3. 每个项目用**独立的数据库名**
4. 按 `jb-init-project` 清掉示例代码
5. 过一遍 [known-issues.md](docs/known-issues.md) 的「仍然存在」部分

---

作者：Josley · 版本 0.1.0

业务模块可使用内置 Agent SDK 添加模型调用和业务工具。资料详情提供「AI 摘要」示例，接入步骤见 [业务 Agent](docs/business-agents.md)。

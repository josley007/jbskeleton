# 在业务模块使用 Agent

运行环境为 Node.js 22.14.0 或更高版本。Koa 服务包含团队的 Violoop Agent SDK。资料摘要等一次性任务使用内存会话。多轮聊天复用同一执行入口，按登录账号保存会话，下次打开即可继续。

## 运行资料摘要

在启动后端的操作系统账号下设置持久环境变量。Atlas Cloud 开发环境使用 `AGENT_BASE_URL=https://api.atlascloud.ai/v1`、`AGENT_MODEL=deepseek-ai/deepseek-v4.1-flash`，并将开发密钥填入 `AGENT_API_KEY`。Windows 可在「环境变量 → 用户变量」中设置；从新开的终端启动服务即可继承。Docker Compose 将这三个变量传给后端，修改后需重建容器，例如执行 `docker compose up -d --force-recreate app`。没有配置凭据时，其余业务功能仍可使用，摘要操作会提示配置。

打开「功能示例 → 资料管理」，进入有正文的记录并点击「AI 摘要」。模型接收当前显示的标题和正文，结果展示在弹窗内。关闭弹窗会取消当前请求。操作不下载附件，也不修改原始记录。

## 给新业务接入 Agent

Atlas Cloud 请求使用 SDK 的 Chat Completions 适配器。也可以通过 `AGENT_MODEL` 指定当前账号可调用的其他兼容模型。

在业务 controller 或 service 引入 `src/agent/run.js`，声明 Agent 的标识、指令和允许调用的工具。请求身份取自已认证的 Koa 上下文。模型、工具清单、业务权限和数据范围都由服务端决定。

```js
const { runBusinessAgent } = require('../../../agent/run');

async function draftReply(ctx, feedback) {
  const result = await runBusinessAgent({
    id: 'feedback-reply',
    instructions: '根据反馈原文写一段内部回复草稿，避免承诺交付日期。',
  }, {
    input: feedback.description,
    userId: ctx.user._id,
  });
  ctx.success({ text: result.text });
}
```

需要访问业务系统时，用 SDK 的 `defineTool` 和 `jsonSchema` 定义参数及执行函数，把工具放到上述定义的 `tools` 数组。执行函数内调用已有业务服务，复用当前用户的数据范围检查。可向 `runBusinessAgent` 传入 `context` 用于业务上下文，或传入服务端创建的 `model` 使用其他 SDK provider。调用返回 SDK 的完整执行结果，默认超时 60 秒。多轮会话的归属、存储与恢复实现位于 `koa-server/src/package/agent/chat/`。

整页或抽屉模块均可在生成器中开启资料摘要按钮：

```sh
node code_generator.js name=note p=business desc=业务笔记 mode=page agent=summary
```

已有页面可直接使用 `JbAgentSummary` 并传 `title`、`text` 字符串。接口为登录后的 `POST /agent/summary`，请求体为 `{ title, text }`，成功结果位于标准响应的 `data.text`。业务服务和后台任务可以直接调用后端入口。

## 多轮对话示例

登录后台，从「功能示例 → Agent」打开 `/admin/example/agent-chat`。选择「当前项目」即可在同一个页面使用项目工具或继续该项目的历史会话。旧的项目对话链接自动转到此入口。左侧可新建或切换会话，右上角选择下一条消息使用的模型。每条回复都显示实际使用的模型。窄屏下，会话列表切换为下拉选择器。

服务端按登录用户保存会话。每次成功回复会一起保存消息、模型和 SDK 会话状态。切换模型沿用当前会话的历史，新建会话则使用独立的上下文。失败时可以编辑原消息并重新发送。

| 接口 | 用途 |
| --- | --- |
| `GET /agent/models` | 返回服务端支持的模型，第一项为默认值 |
| `GET /agent/sessions` | 列出当前账号的会话，最近更新的排在前面 |
| `POST /agent/sessions` | 传入可选的 `model`，创建空会话 |
| `GET /agent/sessions/:id` | 读取会话版本及问答历史 |
| `POST /agent/sessions/:id/messages` | 传入 `text`、`model`、`version` 和 UUID v4 格式的 `requestId`，返回更新后的会话 |

对话页发送 `Accept: application/x-ndjson` 请求流式回复。每行是一条 JSON 事件。`delta` 追加正文，`tool` 表示正在调用工具，`reset` 表示丢弃本次尝试的临时正文。会话保存后，`done.data` 返回完整会话。`error` 或提前断流时，客户端重新读取会话确认这一轮是否已保存。普通 JSON 客户端仍可获取完整结果，重复请求和流开始前的错误也返回 JSON。

客户端使用同一个请求 ID 重试同一轮发送。版本冲突时重新读取会话，再提交新一轮消息。AtlasCloud 预览提供 DeepSeek V4.1 Flash 和 V3.2，凭据由服务端环境变量提供。

发送成功后，关页或刷新只会断开显示。重新打开会话会恢复进度，点「停止生成」可以取消当前运行。会话可以配置独立的 Python 工作空间，生成图片、PDF 和 PPTX。部署和隔离边界见[会话执行与沙盒](session-sandbox.md)。

## 项目工作区与会话存储

打开「功能示例 → 我的项目」，填写项目名称和目标。资料库可以录入原文，或从 UTF-8 TXT、Markdown 文件导入。知识库保存可编辑的条目，可点击来源回到原文。从资料页点击「请 Agent 整理为知识」，确认并发送预填消息后，项目 Agent 可以通过 SDK 工具阅读资料并写入带来源的知识。每轮写入使用会话与请求标识去重。Agent 数据访问由已登录账号及会话所属项目限定。

网页新建会话或直接发送第一条消息，都会自动保存到 MongoDB。服务端在同一次文档更新内提交问答和 SDK 状态，服务重启后可继续原会话。项目、资料和知识也保存在 MongoDB。Compose 使用 `mongodata` 卷保存数据库。

- `GET/POST /agent/projects` 列出或新建自己的项目。`GET /agent/projects/:project` 获取项目目标。
- `GET/POST /agent/projects/:project/entries` 查询目录或新建资料、知识。`GET/PUT /agent/projects/:project/entries/:entry` 读取或按版本编辑单条内容。
- `POST /agent/sessions` 支持可选的 `project` 和 `storage`。`GET /agent/sessions?project=<id>` 列出指定项目的会话，省略参数即可访问既有的个人对话。

### 资料库 RAG

项目资料写入时，服务端按文本边界切分为最多 420 个字符、相邻重叠 60 个字符的片段。Compose 内的 CPU 服务运行 BGE-small-zh-v1.5 的固定版本 ONNX 权重。每个片段的归一化稠密向量、位置、模型版本与原文在同一次 MongoDB 写入中保存。既有资料首次检索时补算向量，版本冲突时放弃过期计算结果。

每个问题用同一模型编码。本地 MongoDB 6 负责持久化，应用按项目遍历向量，以精确余弦相似度选出超过阈值的前四个片段，供聊天模型回答。默认阈值为 0.42，可通过 `RAG_MIN_SCORE` 调整。Agent 根据工具返回的片段回答问题，检索没有命中时返回空结果。资料向量化失败时保存报错，可以重试。

`docker compose up -d --build` 会构建并启动内网 embedding 服务，首次构建下载模型。也可以通过 `EMBEDDING_BASE_URL`、`EMBEDDING_MODEL` 和可选的 `EMBEDDING_API_KEY` 指向支持批量输入的 OpenAI 兼容 embedding 服务。更换权重时同步更新 `EMBEDDING_REVISION`，下次检索时会重算。端到端测试通过 `TEST_EMBEDDING_BASE_URL` 连接本机可达的模型服务。

对话记录随回答保存原文片段、条目 ID、版本及字符位置。展开编号可查看回答时的原文，点击链接可定位到资料中的高亮片段。资料经过编辑后，详情页提示版本已更新，历史回答保留原来的片段。

### 给 Agent 注册内置知识库工具

项目页的「Agent 知识库检索」默认开启，修改后在该项目的下一轮对话生效。模型按需调用 `search_knowledge({ query })`，使用向量搜索当前项目的知识库和资料库。对话记录保留实际检索问题、召回数量和片段引用。关闭该工具会从模型可用工具清单中移除它。

其他业务 Agent 也可以复用工具。每轮从已认证的业务上下文获取用户和项目，在项目启用工具时创建实例。工具执行时会复核项目归属和开关。

```js
const { createKnowledgeSearchTool } = require('../../../agent/knowledge');
const sources = [];
const searches = [];
const tools = project.knowledgeSearchEnabled === false ? [] : [
  createKnowledgeSearchTool({ projectId:project._id, userId:ctx.user._id, sources, searches }),
];
const result = await runBusinessAgent({ id:'project-assistant', instructions:'按需检索知识并引用编号。', tools },
  { input:question, userId:ctx.user._id });
```

### SDK 工具的注册位置

网页统一使用 Agent 入口。每轮发送时，服务端核对会话归属，再通过 `koa-server/src/agent/chat-tools.js` 组装工具清单交给 SDK。项目工具包含目录查询、原文读取、保存知识及可选的向量检索。前端可以选择项目，实际注册由服务端决定。

当前打包的 SDK 0.0.1 还导出 `createHistoryTools`，以及 Node 入口中的 `createNodeFileTools`、`createNodeSearchTools` 和 `createNodeTerminalTools`。这些工具工厂可供宿主按需接入。当前网页使用项目业务工具；终端工厂未注册。SDK 终端使用宿主进程的权限，`roots` 只限制初始目录。

## 依赖来源和验证

内部安装包来自 [BvioTech/violoop-agent-sdk 固定提交](https://github.com/BvioTech/violoop-agent-sdk/tree/d693368df43a7a129d57e6c69f6dbbccfb77e17e)。SDK 标记为 UNLICENSED。当前版本 `0.0.1` 使用 `koa-server/vendor/violoop-ai-agent-sdk-0.0.1.tgz` 安装，SHA-256 为 `6e68cc8e3cb92739e81c51f7a4488f8c028a65bb4182efe9cb79292cf1cb2161`。更新时从指定 SDK 提交执行 `npm ci` 和 `npm pack --workspace @violoop-ai/agent-sdk`，同步替换安装包、更新 yarn 锁文件和这里的来源信息。部署构建只需访问公共依赖源。

在 `koa-server` 运行 `node --test src/agent/run.test.js` 验证 SDK 调用业务工具。在 `jb-admin` 运行 `npm run e2e:templates` 验证登录、详情按钮和模型响应。端到端测试使用本地 HTTP 模型替身，不产生模型费用。

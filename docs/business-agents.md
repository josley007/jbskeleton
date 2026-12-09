# 在业务模块使用 Agent

运行环境为 Node.js 22.14.0 或更高版本。Koa 服务包含团队的 Violoop Agent SDK。每次业务动作创建一个独立 Agent，完成后关闭。适用于摘要、草稿生成或调用已注册业务工具的一次性任务。此入口使用内存会话。

## 运行资料摘要

在服务端设置 `AGENT_API_KEY` 和 `AGENT_MODEL`。模型默认 `gpt-4.1-mini`，使用 SDK 模型目录中的 OpenAI Chat Completions 模型。使用兼容服务时设置 `AGENT_BASE_URL`，例如服务的 `/v1` 地址。本机开发读取 `koa-server/.env.development`，Docker Compose 从根目录 `.env` 注入。重启服务后生效。没有配置凭据时，其余业务功能仍可使用，摘要操作会提示配置。

打开「功能示例 → 资料管理」，进入有正文的记录并点击「AI 摘要」。模型接收当前显示的标题和正文，结果展示在弹窗内。关闭弹窗会取消当前请求。操作不下载附件，也不修改原始记录。

## 给新业务接入 Agent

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

需要访问业务系统时，用 SDK 的 `defineTool` 和 `jsonSchema` 定义参数及执行函数，把工具放到上述定义的 `tools` 数组。执行函数内调用已有业务服务，复用当前用户的数据范围检查。可向 `runBusinessAgent` 传入 `context` 用于业务上下文，或传入服务端创建的 `model` 使用其他 SDK provider。调用返回 SDK 的完整执行结果，默认超时 60 秒。多轮持久会话需要单独设计会话归属、存储和恢复。

整页或抽屉模块均可在生成器中开启资料摘要按钮：

```sh
node code_generator.js name=note p=business desc=业务笔记 mode=page agent=summary
```

已有页面可直接使用 `JbAgentSummary` 并传 `title`、`text` 字符串。接口为登录后的 `POST /agent/summary`，请求体为 `{ title, text }`，成功结果位于标准响应的 `data.text`。业务服务和后台任务可以直接调用后端入口。

## 依赖来源和验证

内部安装包来自 [BvioTech/violoop-agent-sdk 固定提交](https://github.com/BvioTech/violoop-agent-sdk/tree/d693368df43a7a129d57e6c69f6dbbccfb77e17e)。SDK 标记为 UNLICENSED。当前版本 `0.0.1` 使用 `koa-server/vendor/violoop-ai-agent-sdk-0.0.1.tgz` 安装，SHA-256 为 `6e68cc8e3cb92739e81c51f7a4488f8c028a65bb4182efe9cb79292cf1cb2161`。更新时从指定 SDK 提交执行 `npm ci` 和 `npm pack --workspace @violoop-ai/agent-sdk`，同步替换安装包、更新 yarn 锁文件和这里的来源信息。部署构建只需访问公共依赖源。

在 `koa-server` 运行 `node --test src/agent/run.test.js` 验证 SDK 调用业务工具。在 `jb-admin` 运行 `npm run e2e:templates` 验证登录、详情按钮和模型响应。端到端测试使用本地 HTTP 模型替身，不产生模型费用。

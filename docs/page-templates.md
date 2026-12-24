# 后台页面模板

## 从已有样板开始

| 使用场景 | 可运行入口 | 编辑方式 |
| --- | --- | --- |
| 字典、枚举、短配置 | 系统管理 → 字典管理 | 列表筛选、行内查看、抽屉新增及编辑、确认删除。点击标签可单独打开详情。 |
| 包含长正文和多份附件的记录 | 功能示例 → 资料管理 | 独立的新建、详情和编辑地址。保存后打开实际记录，可用标题在顶栏的「已打开」中找回。 |

## 工作台布局

左侧按已获授权的模块分组，进入详情或编辑后继续高亮所属列表。窄屏从顶栏打开导航。顶栏「已打开」按记录标题切换页面，也可关闭页面。列表将筛选、表格和分页放在同一块面板，数据行在面板内滚动。

详情和整页编辑共用固定在内容区上方的操作栏。详情左列先展示附件小图和下载入口，再按原始换行展示完整正文。右列集中展示记录属性和时间。编辑页将文字输入和上传区分栏，窄屏按阅读顺序堆叠。短配置继续用抽屉编辑。

颜色、字号、间距与圆角取自 `src/assets/styles/variables.less`。公共面板与列表控件样式在 `src/assets/styles/workspace.css`，新页面用 `JbPage` 承载内容。

## 生成一个模块

在 `jb-admin` 下执行一条命令。选定模式后可按业务修改生成的源码。

```sh
node code_generator.js name=order p=business desc=订单 mode=page
```

短表单使用 `mode=drawer`，省略模式时也生成抽屉表单。命令默认写入 `src/views/business/order`，检测到同名目录会退出。上例生成 `/business/order`。将模块的路由数组加入路由汇总，再把列表地址加入对应菜单。

```ts
import { routes as orderRoutes } from '@/views/business/order/routes'
// src/router/routes.ts 的 routes 数组中加入 ...orderRoutes
```

| 文件 | 常用修改 |
| --- | --- |
| `crud.ts` | 配置列表列、搜索条件、排序、抽屉字段与行内操作。`modelRequests` 复用标准模型接口。 |
| `fields.ts` | 指定详情和整页表单的字段、标签及必填项。支持短文本、长正文、下拉选择、数字、日期和附件。选择项用 `options: [{ label, value }]`；数字保存为数值，日期保存为 `YYYY-MM-DD`。 |
| `*List.vue` | 在 `JbPage` 中使用 fast-crud。筛选和页码保留在页面缓存中。 |
| `*View.vue` | `JbRecordDetail` 一次展示已配置的字段。通过 `#field-字段名` 格式化字段，`#actions` 增加操作。 |
| `*Editor.vue` | 整页模式复用 `JbRecordEditor`，支持校验、保存反馈、失败重试和离开前放弃修改。 |
| `routes.ts` | 列表、详情及整页模式的 `new`、`:id/edit` 地址。列表路由名称与组件名称一致。 |

## 接入真实数据

后端使用同名模型。如需新建后端包，在 `koa-server` 执行 `node util/addModel.js --name=order --title=订单`，再按实际字段补模型约束和权限。现成的对照实现是 `koa-server/src/package/material`。

列表使用 `GET /order`，返回业务数据中的 `items / currentPage / totalNum / pageSize`。详情使用 `GET /order/:id`。创建用 `POST /order`，编辑用 `PUT /order` 并在请求体带 `_id`，保存成功返回含 `_id` 的记录。删除用 `DELETE /order?id=…`。界面仅提交可编辑字段，经手人由服务端从登录会话取得。

附件字段是 `{ name, path, type, size }[]`。选中时生成本地预览，按保存后逐个上传至 `POST /file?asAttachment=1`；本地存储保留原始字节，记录保存返回的相对路径。某次保存失败后，在同一表单重试会复用已经上传成功的文件。移除附件只修改当前记录的引用。本样板使用已有的 `/public` 资源目录，适用于允许通过资源链接访问的材料；有逐文件权限要求的项目需接入鉴权下载。

## 回归验收

在 `jb-admin` 运行 `npm run build` 和 `npm run e2e:templates`。模板回归需要本机 Chrome 和 MongoDB，默认连接本机 27017；可用 `TEST_MONGO_URL` 和 `TEST_EMBEDDING_BASE_URL` 指定本机测试库实例和本机向量服务。脚本生成一次性管理员密码和签名密钥，创建独立随机库、临时上传目录及临时服务端口，并在结束时清理。

重点走一遍第二页进入详情再返回、长文本和多附件保存、图片预览与原文件下载、修改未保存时离开、失败后重试，以及窄窗口下的顶部操作。项目接入自己的字段与权限后，再用实际岗位账号复测。

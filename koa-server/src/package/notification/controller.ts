import { Controller, Delete, Get, Post, Put, type RouteContext } from '../../core/routing';

type Owner = { user: string };
type Unread = Owner & { status: 'unread' };
type ById = Owner & { _id: string };
type MarkRead = { status: 'read'; readAt: Date };
type MessageBody = { user?: string | string[]; [field: string]: unknown };
type Message = Owner & { createdBy: string | null; updatedBy: string | null };

interface NotificationModel {
  countDocuments(query: Unread): PromiseLike<number>;
  findOne(query: ById): PromiseLike<object | null>;
  insertMany(docs: Message[]): PromiseLike<object[]>;
  updateMany(query: Unread, change: MarkRead): PromiseLike<{ modifiedCount: number }>;
  findOneAndUpdate(
    query: ById, change: MarkRead, options: { returnDocument: 'after' },
  ): PromiseLike<object | null>;
}

const model: NotificationModel = require('../../../../src/package/notification/model');
const base: {
  baseGetAll(ctx: RouteContext, model: NotificationModel, scope: Owner): Promise<void>;
  baseDel(ctx: RouteContext, model: NotificationModel): Promise<void>;
} = require('../../../../src/baseController');
const guards: {
  authentication(ctx: RouteContext): Promise<{ _id: string }>;
  isAdmin(ctx: RouteContext): boolean;
} = require('../../../../util/intercepters');

async function ownScope(ctx: RouteContext): Promise<Owner> {
  const user = await guards.authentication(ctx);
  return { user: user._id };
}

@Controller({ name: '通知', description: '站内通知' })
export default class NotificationController {
  @Get('/count/unread', '未读数量')
  async unreadCount(ctx: RouteContext) {
    const count = await model.countDocuments({ ...await ownScope(ctx), status: 'unread' });
    ctx.success({ count });
  }

  @Get('/')
  async getAll(ctx: RouteContext) {
    return base.baseGetAll(ctx, model, await ownScope(ctx));
  }

  @Get('/:id')
  async getById(ctx: RouteContext) {
    const record = await model.findOne({ _id: ctx.params.id, ...await ownScope(ctx) });
    if (!record) return ctx.error(404, '通知不存在');
    ctx.success(record);
  }

  @Post('/')
  async create(ctx: RouteContext) {
    guards.isAdmin(ctx);
    const { user, ...rest } = ctx.request.body as MessageBody;
    const receivers = Array.isArray(user) ? user : user ? [user] : [];
    if (!receivers[0]) return ctx.error(400, '缺少接收人 user');
    const sender = ctx.user._id || null;
    const records = await model.insertMany(receivers.map((uid) => ({
      ...rest, user: uid, createdBy: sender, updatedBy: sender,
    })));
    ctx.success(records);
  }

  @Put('/read/all', '全部已读')
  async readAll(ctx: RouteContext) {
    const result = await model.updateMany(
      { ...await ownScope(ctx), status: 'unread' },
      { status: 'read', readAt: new Date() },
    );
    ctx.success({ modified: result.modifiedCount || 0 });
  }

  @Put('/:id/read', '标记已读')
  async readOne(ctx: RouteContext) {
    const record = await model.findOneAndUpdate(
      { _id: ctx.params.id, ...await ownScope(ctx) },
      { status: 'read', readAt: new Date() },
      { returnDocument: 'after' },
    );
    if (!record) return ctx.error(404, '通知不存在');
    ctx.success(record);
  }

  @Delete('/')
  async del(ctx: RouteContext) {
    await guards.authentication(ctx);
    return base.baseDel(ctx, model);
  }
}

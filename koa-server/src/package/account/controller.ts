import { Controller, Delete, Get, Put, type RouteContext } from '../../core/routing';

const profileFields = ['name', 'nickname', 'avatar', 'phone', 'gender', 'age', 'birthday'] as const;
type Profile = Partial<Record<typeof profileFields[number], unknown>>;
interface AccountModel {
  findById(id: string | undefined): PromiseLike<{ toObject(): Record<string, unknown> } | null>;
  findByIdAndUpdate(
    id: string | undefined, data: Profile | { lastActiveDate: Date }, options: { returnDocument: 'after' },
  ): PromiseLike<unknown>;
}

type Action = (ctx: RouteContext, model: AccountModel) => Promise<void>;
const base: {
  baseGetAll(ctx: RouteContext, model: AccountModel, filter: Record<string, unknown>): Promise<void>;
  baseGetById: Action;
  basePut: Action;
  baseDel: Action;
} = require('../../../../src/baseController');
const model: AccountModel = require('../../../../src/package/account/model');
const guards: { isAdmin(ctx: RouteContext): boolean } = require('../../../../util/intercepters');

@Controller({ name: '系统账号', description: '系统账号' })
export default class AccountController {
  @Get('/')
  async getAll(ctx: RouteContext) {
    guards.isAdmin(ctx);
    const { search } = ctx.query;
    const filter = search ? {
      $or: ['username', 'name', 'phone'].map((field) => ({
        [field]: { $regex: search, $options: 'i' },
      })),
    } : {};
    return base.baseGetAll(ctx, model, filter);
  }

  @Get('/mine', '我的信息')
  async getSelfInfo(ctx: RouteContext) {
    const { _id } = ctx.user;
    await model.findByIdAndUpdate(_id, { lastActiveDate: new Date() }, { returnDocument: 'after' });
    const account = await model.findById(_id);
    if (!account) throw new Error('Account not found');
    ctx.success({ ...account.toObject() });
  }

  @Get('/:id')
  async getById(ctx: RouteContext) {
    guards.isAdmin(ctx);
    return base.baseGetById(ctx, model);
  }

  @Put('/mine', '更新我的信息')
  async updateSelf(ctx: RouteContext) {
    const { _id } = ctx.user;
    const body = ctx.request.body as Profile;
    const data: Profile = {};
    for (const key of profileFields) {
      const value = body[key];
      if (value !== undefined && value !== null && value !== '') data[key] = value;
    }
    if (!Object.keys(data).length) return ctx.error(400, '没有需要更新的字段');
    const result = await model.findByIdAndUpdate(_id, data, { returnDocument: 'after' });
    ctx.success(result);
  }

  @Put('/')
  async update(ctx: RouteContext) {
    guards.isAdmin(ctx);
    // 密码只能通过 /resetPwd 或 /changePWD 修改。
    const body = ctx.request.body as { password?: unknown; confirmPassword?: unknown };
    delete body.password;
    delete body.confirmPassword;
    return base.basePut(ctx, model);
  }

  @Delete('/')
  async del(ctx: RouteContext) {
    guards.isAdmin(ctx);
    return base.baseDel(ctx, model);
  }
}

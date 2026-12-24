import { Controller, Delete, Get, Post, Put, type RouteContext } from '../../core/routing';

type Action = (ctx: RouteContext, model: object) => Promise<void>;
const base: {
  baseGetAll: Action;
  baseGetById: Action;
  basePost: Action;
  basePut: Action;
  baseDel: Action;
} = require('../../../../src/baseController');
const model: object = require('../../../../src/package/role/model');

@Controller({ name: '角色', description: '账号角色' })
export default class RoleController {
  @Get('/')
  getAll(ctx: RouteContext) {
    return base.baseGetAll(ctx, model);
  }

  @Get('/:id')
  getById(ctx: RouteContext) {
    return base.baseGetById(ctx, model);
  }

  @Post('/')
  create(ctx: RouteContext) {
    return base.basePost(ctx, model);
  }

  @Put('/')
  update(ctx: RouteContext) {
    return base.basePut(ctx, model);
  }

  @Delete('/')
  del(ctx: RouteContext) {
    return base.baseDel(ctx, model);
  }
}

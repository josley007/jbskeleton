import { Controller, Delete, Get, type RouteContext } from '../../core/routing';

type Action = (ctx: RouteContext, model: object) => Promise<void>;
const base: {
  baseGetAll: Action;
  baseGetById: Action;
  baseDel: Action;
} = require('../../../../src/baseController');
const model: object = require('../../../../src/package/token/model');

@Controller({ name: '访问令牌', description: '访问令牌' })
export default class TokenController {
  @Get('/')
  getAll(ctx: RouteContext) {
    return base.baseGetAll(ctx, model);
  }

  @Get('/:id')
  getById(ctx: RouteContext) {
    return base.baseGetById(ctx, model);
  }

  @Delete('/')
  del(ctx: RouteContext) {
    return base.baseDel(ctx, model);
  }
}

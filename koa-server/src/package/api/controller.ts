import { Controller, Delete, Get, Put, type RouteContext } from '../../core/routing';

type Action = (ctx: RouteContext, model: object) => Promise<void>;
const base: {
  baseGetAll: Action;
  basePut: Action;
  baseDel: Action;
} = require('../../../../src/baseController');
const model: object = require('../../../../src/package/api/model');

@Controller({ name: 'API配置', description: 'API接口权限管理' })
export default class ApiController {
  @Get('/')
  getAll(ctx: RouteContext) {
    return base.baseGetAll(ctx, model);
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

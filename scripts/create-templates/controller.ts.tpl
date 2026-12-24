import { z } from 'zod';
import type { __Entity__Input, __Entity__Update } from '../../contracts/__name__';
import { createCrud } from '../../core/crud';
import { Permission } from '../../core/permission';
import { Controller, Delete, Get, Post, Put, type RouteContext } from '../../core/routing';
import { Validate } from '../../core/validation';
import model from './model';

const create = z.strictObject({
  name: z.string().trim().min(1).max(100),
  status: z.enum(['active', 'inactive']),
}) satisfies z.ZodType<__Entity__Input>;
const update = create.extend({
  _id: z.string().regex(/^[a-f\d]{24}$/i),
}) satisfies z.ZodType<__Entity__Update>;

const crud = createCrud(model, {
  writable: ['name', 'status'],
  filters: { name: 'contains', status: 'exact' },
  sortable: ['name', 'status', 'createdAt', 'updatedAt'],
});

@Controller({ name: '__Entity__管理' })
export default class __Entity__Controller {
  @Get('/')
  @Permission()
  async getAll(ctx: RouteContext) {
    return crud.list(ctx);
  }

  @Get('/:id')
  @Permission()
  async getById(ctx: RouteContext) {
    return crud.detail(ctx);
  }

  @Post('/')
  @Permission()
  @Validate(create)
  async create(ctx: RouteContext<__Entity__Input>) {
    return crud.create(ctx);
  }

  @Put('/')
  @Permission()
  @Validate(update)
  async update(ctx: RouteContext<__Entity__Update>) {
    return crud.update(ctx);
  }

  @Delete('/')
  @Permission()
  @Validate(z.strictObject({}).optional())
  async del(ctx: RouteContext) {
    return crud.remove(ctx);
  }
}

import { channel } from 'node:diagnostics_channel';
import { z } from 'zod';
import { Around } from '../../core/aop';
import { Permission } from '../../core/permission';
import { Controller, Delete, Get, Post, Put, type RouteContext } from '../../core/routing';
import { Validate } from '../../core/validation';

type Query = Record<string, unknown>;
interface DictModel {
  find(query: Query): {
    sort(order: Record<string, 1 | -1>): PromiseLike<unknown[]>;
  };
}

// 这些公共 JS 工具仍在原目录，运行时从 dist/src/package/dict 解析。
type BaseAction = (ctx: RouteContext, model: DictModel) => Promise<void>;
const base: Record<'baseGetAll' | 'baseGetById' | 'basePost' | 'basePut' | 'baseDel', BaseAction>
  = require('../../../../src/baseController');
const searchQueryFormat: (ctx: RouteContext, model: DictModel) => Query
  = require('../../../../util/searchQueryFormat');

const id = z.string().trim().min(1);
const fields = z.object({
  label: z.string().trim().min(1),
  value: z.union([z.string(), z.number(), z.boolean()]).transform(String).optional(),
  type: z.string().optional(),
  order: z.union([z.number(), z.string().trim().min(1)]).pipe(z.coerce.number()).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  description: z.string().nullish(),
});
const create = fields.extend({ _id: id.optional() });
const insert = z.union([create, z.array(create).min(1)]);
const changes = fields.partial().extend({ _id: id.optional(), id: id.optional() });
const hasChanges = (row: z.output<typeof changes>) => Object.keys(row).some((key) => key in fields.shape);
const update = z.union([
  changes.refine(hasChanges),
  z.array(changes.extend({ _id: id }).refine(hasChanges)).min(1),
]);
const ids = z.union([id, z.array(id).min(1)]);
const remove = z.object({ id: ids.optional(), _id: ids.optional() }).default({});
const timing = channel('jbskeleton.dict.timing');

@Controller({ name: '字典' })
export default class DictController {
  constructor(private readonly model: DictModel) {}

  @Get('/')
  @Permission()
  @Around(async (invocation, next) => {
    const start = performance.now();
    try {
      return await next();
    } finally {
      timing.publish({ method: invocation.method, durationMs: performance.now() - start });
    }
  })
  async getAll(ctx: RouteContext) {
    if (ctx.query.needPage) return base.baseGetAll(ctx, this.model);
    const query = searchQueryFormat(ctx, this.model);
    const result = await this.model.find({ ...query, status: 'active' }).sort({ type: 1, order: 1 });
    ctx.success(result);
  }

  @Get('/:id')
  @Permission()
  async getById(ctx: RouteContext) {
    return base.baseGetById(ctx, this.model);
  }

  @Post('/')
  @Permission()
  @Validate(insert)
  async create(ctx: RouteContext<z.output<typeof insert>>) {
    return base.basePost(ctx, this.model);
  }

  @Put('/')
  @Permission()
  @Validate(update)
  async update(ctx: RouteContext<z.output<typeof update>>) {
    return base.basePut(ctx, this.model);
  }

  @Delete('/')
  @Permission()
  @Validate(remove)
  async del(ctx: RouteContext<z.output<typeof remove>>) {
    return base.baseDel(ctx, this.model);
  }
}

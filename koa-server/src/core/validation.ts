import type { ZodType } from 'zod';
import type { RouteContext } from './routing';

export function Validate<Body>(schema: ZodType<Body>) {
  return function <This, Args extends unknown[]>(
    method: (this: This, ctx: RouteContext<Body>, ...args: Args) => Promise<void> | void,
  ) {
    return async function (this: This, ctx: RouteContext, ...args: Args) {
      const parsed = await schema.safeParseAsync(ctx.request.body);
      if (!parsed.success) {
        ctx.error(400, '请求参数无效');
        return;
      }
      ctx.request.body = parsed.data;
      return method.call(this, ctx as RouteContext<Body>, ...args);
    };
  };
}

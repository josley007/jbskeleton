import type { Handler, RouteContext } from './routing';

const protectedMethods = new WeakSet<object>();
const protectedRoutes = new WeakSet<Handler>();

// 初始化时标记最终方法，装饰器叠加顺序不影响路由最外层的鉴权。
export function Permission() {
  return function <This extends object, Body>(
    _method: Handler<Body>, context: ClassMethodDecoratorContext<This, Handler<Body>>,
  ) {
    if (context.static || context.private) throw new Error('Expected a public instance method');
    context.addInitializer(function () {
      protectedMethods.add(context.access.get(this));
    });
  };
}

export function bindRoute(instance: object, handler: Handler): Handler {
  const bound = handler.bind(instance);
  if (!protectedMethods.has(handler)) return bound;
  const { requirePermission }: {
    requirePermission(ctx: RouteContext): Promise<boolean>;
  } = require('../../../src/middleware/permissions-filter');
  const guarded: Handler = async (ctx, next) => {
    if (await requirePermission(ctx)) return bound(ctx, next);
  };
  protectedRoutes.add(guarded);
  return guarded;
}

export function requiresPermission(handler: Handler) {
  return protectedRoutes.has(handler);
}

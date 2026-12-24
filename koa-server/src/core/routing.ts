import type { RouterContext } from '@koa/router';
import type { Next } from 'koa';
import { bindRoute } from './permission';

export type RouteContext<Body = unknown> = RouterContext<Record<string, unknown>, {
  user: { _id?: string; role?: string; isAdmin?: boolean };
  success(data?: unknown, code?: number, message?: string): void;
  error(code?: number, message?: string): void;
}> & { request: { body: Body } };

export type Handler<Body = unknown> = (ctx: RouteContext<Body>, next: Next) => unknown;
type ControllerOptions = { name: string; description?: string };
type RoutePath = `/${string}`;
type Route = { key: string; signature: string; handler: Handler };

const controllers = new WeakMap<object, ControllerOptions>();
const routes = new WeakMap<object, Route[]>();

export function Controller(options: ControllerOptions) {
  return (target: abstract new (...args: never[]) => object) => {
    controllers.set(target.prototype, options);
  };
}

function route(method: 'GET' | 'POST' | 'PUT' | 'DEL') {
  return (path: RoutePath = '/', action = '') => {
    if (!path.startsWith('/') || path.includes('@') || /[@/]/.test(action)) {
      throw new Error('Invalid controller route or action');
    }
    const signature = `${method} ${path.length > 1 ? path.replace(/\/$/, '') : path}`;
    const key = action ? `${action}@${signature}` : signature;

    return function <This extends object, Body>(
      _value: Handler<Body>, context: ClassMethodDecoratorContext<This, Handler<Body>>,
    ) {
      if (context.static || context.private) throw new Error('Expected a public instance method');
      context.addInitializer(function () {
        const entries = routes.get(this) ?? [];
        if (entries.some((entry) => entry.signature === signature)) {
          throw new Error(`Duplicate route: ${signature}`);
        }
        // 实例初始化时再取最终方法，保留 @Around 等装饰器的包装和 this。
        // 映射统一交给 Koa，具体 body 类型由方法上的 @Validate 在调用前校验。
        entries.push({ key, signature, handler: context.access.get(this) as Handler });
        routes.set(this, entries);
      });
    };
  };
}

export const Get = route('GET');
export const Post = route('POST');
export const Put = route('PUT');
export const Delete = route('DEL');

// 只生成 src/controller.js 的旧格式映射，前缀、Api 登记和挂载仍由原扫描器负责。
export function controllerMapping(instance: object) {
  const options = controllers.get(Object.getPrototypeOf(instance));
  if (!options) throw new Error('Missing @Controller');
  const mapping: Record<string, string | Handler> = {
    name: options.name,
    description: options.description ?? '',
  };
  for (const { key, handler } of routes.get(instance) ?? []) mapping[key] = bindRoute(instance, handler);
  return mapping;
}

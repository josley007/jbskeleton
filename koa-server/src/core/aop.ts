/** Per-call data available to advice. Nothing is logged or retained by the library. */
export interface Invocation<This = unknown, Args extends unknown[] = unknown[]> {
  readonly target: This;
  readonly method: string;
  readonly args: Readonly<Args>;
}

type Method<This, Args extends unknown[], Result> =
  (this: This, ...args: Args) => Promise<Result>;

type Decorator<This, Args extends unknown[], Result> = (
  method: Method<This, Args, Result>,
  context: ClassMethodDecoratorContext<This, Method<This, Args, Result>>,
) => Method<This, Args, Result>;

// The generic signature lets a shared decorator preserve each method's exact
// types. The concrete signature provides contextual types for inline advice.
type Reusable<This, Args extends unknown[], Result> = (<T extends This, A extends Args, R extends Result>(
  method: Method<T, A, R>,
  context: ClassMethodDecoratorContext<T, Method<T, A, R>>,
) => Method<T, A, R>) & Decorator<This, Args, Result>;

/** The outermost decorator enters first. Advice may skip next or call it once. */
export function Around<This, Args extends unknown[], Result>(
  advice: <R extends Result>(invocation: Invocation<This, Args>, next: () => Promise<R>) => Promise<R>,
): Reusable<This, Args, Result>;
export function Around<This, Args extends unknown[], Result>(
  advice: (invocation: Invocation<This, Args>, next: () => Promise<Result>) => Promise<Result>,
): Decorator<This, Args, Result>;
export function Around<This, Args extends unknown[], Result>(
  advice: (invocation: Invocation<This, Args>, next: () => Promise<Result>) => Promise<Result>,
): Decorator<This, Args, Result> {
  return (method, context) => {
    const name = String(context.name);
    return async function (this: This, ...args: Args) {
      let called = false;
      const next = async () => {
        if (called) throw new Error('next() called multiple times');
        called = true;
        return method.apply(this, args);
      };
      return advice({ target: this, method: name, args }, next);
    };
  };
}

export function Before<This, Args extends unknown[], Result>(
  advice: (invocation: Invocation<This, Args>) => unknown,
): Reusable<This, Args, Result> {
  return Around<This, Args, Result>(async (invocation, next) => {
    await advice(invocation);
    return next();
  });
}

export function AfterReturning<This, Args extends unknown[], Result>(
  advice: (invocation: Invocation<This, Args>, result: Result) => unknown,
): Reusable<This, Args, Result> {
  return Around<This, Args, Result>(async (invocation, next) => {
    const result = await next();
    await advice(invocation, result);
    return result;
  });
}

export function AfterThrowing<This, Args extends unknown[], Result>(
  advice: (invocation: Invocation<This, Args>, error: unknown) => unknown,
): Reusable<This, Args, Result> {
  return Around<This, Args, Result>(async (invocation, next) => {
    try {
      return await next();
    } catch (error) {
      await advice(invocation, error);
      throw error;
    }
  });
}

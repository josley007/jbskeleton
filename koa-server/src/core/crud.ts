import type { Model } from 'mongoose';
import type { Page, DeleteResult } from '../contracts/crud';
import type { RouteContext } from './routing';

type Sort = Record<string, 1 | -1>;
type Filter = Record<string, string | RegExp>;
type Field<T> = Extract<keyof T, string>;

export interface CrudOptions<T> {
  writable: readonly Field<T>[];
  filters: Partial<Record<Field<T>, 'exact' | 'contains'>>;
  sortable: readonly (Field<T> | 'createdAt' | 'updatedAt')[];
}

// JS helpers stay in koa-server/util. This file runs from dist/src/core.
const pageHelper: (
  model: unknown, filter: Filter, currentPage: number, pageSize: number,
  sort: Sort, populate: never[], fields: string[],
) => Promise<Page<unknown>> = require('../../../util/pageHelper');

const reserved = new Set([
  'id', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy',
  'currentPage', 'pageSize', 'orderProp', 'orderAsc', 'prototype',
]);

class InvalidInput extends Error {}

function check(valid: unknown): asserts valid {
  if (!valid) throw new InvalidInput();
}

function object(value: unknown): asserts value is Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value)
    && [Object.prototype, null].includes(Object.getPrototypeOf(value)));
}

function id(value: unknown): string {
  check(typeof value === 'string' && /^[a-f\d]{24}$/i.test(value));
  return value;
}

function positive(value: unknown, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  check(typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number(value) <= max);
  return Number(value);
}

async function respond(ctx: RouteContext, run: () => Promise<unknown>) {
  try {
    const result = await run();
    if (result == null) ctx.error(404, '记录不存在');
    else ctx.success(result);
  } catch (error) {
    if (error instanceof InvalidInput) ctx.error(400, '请求参数不合法');
    else if (error instanceof Error && error.name === 'ValidationError') ctx.error(400, '字段校验失败');
    else if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      ctx.error(400, '无法插入重复数据');
    } else ctx.error(500, '数据操作失败');
  }
}

/** Flat scalar fields only. No caller-supplied Mongo filters, projections or update operators. */
export function createCrud<T extends object>(model: Model<T>, options: CrudOptions<T>) {
  const writable = new Set<string>(options.writable);
  const filters = new Map(Object.entries(options.filters));
  const sortable = new Set<string>(options.sortable);
  const fields = ['_id', ...writable, 'createdAt', 'updatedAt'];
  if (!writable.size || [...writable].some((key) => !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)
    || reserved.has(key) || Object.hasOwn(Object.prototype, key))
    || [...sortable].some((key) => !fields.includes(key))
    || [...filters].some(([key, mode]) => !writable.has(key) || (mode !== 'exact' && mode !== 'contains'))) {
    throw new Error('Invalid CRUD field policy');
  }

  function input(ctx: RouteContext, update: boolean) {
    const { body } = ctx.request;
    object(body);
    if (update) check(Object.hasOwn(body, '_id'));
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(body)) {
      if (update && key === '_id') continue;
      check(writable.has(key) && (typeof value === 'string' || typeof value === 'boolean'
        || (typeof value === 'number' && Number.isFinite(value))));
      data[key] = value;
    }
    check(Object.keys(data).length > 0);
    const actor = ctx.user?._id ?? null;
    if (!update) data.createdBy = actor;
    data.updatedBy = actor;
    return { data, key: update ? id(body._id) : undefined };
  }

  return {
    list: (ctx: RouteContext) => respond(ctx, async () => {
      object(ctx.query);
      const { currentPage, pageSize, orderProp, orderAsc, ...terms } = ctx.query;
      const filter: Filter = {};
      for (const [key, value] of Object.entries(terms)) {
        check(filters.has(key) && typeof value === 'string' && value.length <= 128);
        if (!value.trim()) continue;
        filter[key] = filters.get(key) === 'contains'
          ? new RegExp(value.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i')
          : value.trim();
      }
      let sort: Sort = { createdAt: -1 };
      if (orderProp !== undefined) {
        check(typeof orderProp === 'string' && sortable.has(orderProp));
        check(orderAsc === undefined || orderAsc === 'true' || orderAsc === 'false');
        sort = { [orderProp]: orderAsc === 'true' ? 1 : -1 };
      } else check(orderAsc === undefined);
      return pageHelper(model, filter, positive(currentPage, 1, 1_000_000),
        positive(pageSize, 20, 100), sort, [], fields);
    }),

    detail: (ctx: RouteContext) => respond(ctx, async () =>
      model.findById(id(ctx.params.id), fields)),

    create: (ctx: RouteContext) => respond(ctx, async () => {
      const { data } = input(ctx, false);
      const record = await new model(data).save();
      return Object.fromEntries(fields.map((key) => [key, record.get(key)]));
    }),

    update: (ctx: RouteContext) => respond(ctx, async () => {
      const { key, data } = input(ctx, true);
      return model.findByIdAndUpdate(key, { $set: data }, {
        returnDocument: 'after', runValidators: true, projection: fields.join(' '),
      });
    }),

    remove: (ctx: RouteContext) => respond(ctx, async (): Promise<DeleteResult> => {
      object(ctx.query);
      const raw = ctx.query.id;
      check(Object.keys(ctx.query).length === 1 && Object.hasOwn(ctx.query, 'id')
        && (typeof raw === 'string' || Array.isArray(raw)));
      const values = Array.isArray(raw) ? raw : raw.split(',');
      check(values.length > 0 && values.length <= 100);
      const ids = [...new Set(Array.from(values, id))];
      const { deletedCount } = await model.deleteMany({ _id: { $in: ids } });
      return { deletedCount };
    }),
  };
}

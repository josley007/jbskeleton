import type { Types } from 'mongoose';
import { Controller, Delete, Get, Post, Put, type RouteContext } from '../../core/routing';

type Id = string | Types.ObjectId;
interface Department {
  _id: Id;
  name?: string;
  parent?: Id | null;
  children?: Department[];
}
interface DepartmentBody {
  name?: string;
  parent?: string | null;
  level?: number;
}
interface DocumentWithParent {
  _id: Id;
  parent?: { path: string } | null;
  path: Id;
  save(): Promise<unknown>;
}
type Lean<T> = { lean(): PromiseLike<T> };
interface DepartmentModel {
  new (data: DepartmentBody): { _id: Id; save(): Promise<unknown> };
  find(query: { parent?: Id }): Lean<Department[]>;
  findById(id: Id): Lean<Department | null> & {
    populate(field: 'parent'): PromiseLike<DocumentWithParent | null>;
    populate(field: 'leader'): Lean<object | null>;
  };
  deleteOne(query: { _id: Id }): PromiseLike<{ acknowledged: boolean; deletedCount: number }>;
  updateOne(query: { _id: Id }, data: { leader?: string | null }): PromiseLike<unknown>;
}

const Model: DepartmentModel = require('../../../../src/package/department/model');
const Account: {
  find(query: { department: Id }): Lean<object[]>;
  findById(id: Id): Lean<object | null>;
  updateMany(query: { _id: { $in: string[] } }, data: { department: Id }): PromiseLike<unknown>;
  updateOne(query: { _id: Id }, data: { department: null }): PromiseLike<unknown>;
} = require('../../../../src/package/account/model');
type Action = (ctx: RouteContext, model: DepartmentModel) => Promise<void>;
const base: {
  baseGetAll: Action;
  baseGetById: Action;
  basePut: Action;
  baseDel: Action;
} = require('../../../../src/baseController');

async function deleteNodeAndChildren(_id: Id, visited = new Set<string>()): Promise<void> {
  const key = String(_id);
  if (visited.has(key)) throw new Error('部门层级存在循环');
  visited.add(key);
  const children = await Model.find({ parent: _id }).lean();
  for (const child of children) await deleteNodeAndChildren(child._id, visited);
  const result = await Model.deleteOne({ _id });
  if (!result.acknowledged || result.deletedCount !== 1) throw new Error('部门删除失败');
}

// 旧映射没有单独声明名称，扫描器使用目录名登记。
@Controller({ name: 'department' })
export default class DepartmentController {
  @Get('/')
  getAll(ctx: RouteContext) {
    return base.baseGetAll(ctx, Model);
  }

  @Get('/tree')
  async getTreeData(ctx: RouteContext) {
    const rows = (await Model.find({}).lean()).filter((item) => item.name);
    const tree: Department[] = [];
    const children = new Map<string, Department[]>();
    for (const item of rows) {
      item.children = [];
      children.set(String(item._id), item.children);
    }
    for (const item of rows) {
      const siblings = item.parent && children.get(String(item.parent));
      if (siblings) siblings.push(item);
      else tree.push(item);
    }
    ctx.success(tree);
  }

  @Get('/:id/members')
  async getMembers(ctx: RouteContext) {
    const { id } = ctx.params;
    if (!id) return ctx.error(400, '部门id不能为空');
    ctx.success(await Account.find({ department: id }).lean());
  }

  @Post('/:id/members')
  async addMember(ctx: RouteContext) {
    const { id } = ctx.params;
    const { members = [] } = ctx.request.body as { members?: string[] };
    if (!id) return ctx.error(400, '部门id不能为空');
    if (!await Model.findById(id).lean()) return ctx.error(400, '部门不存在');
    await Account.updateMany({ _id: { $in: members } }, { department: id });
    ctx.success();
  }

  @Post('/:id/leader')
  async setLeader(ctx: RouteContext) {
    const { id } = ctx.params;
    const { leader } = ctx.request.body as { leader?: string | null };
    if (!id) return ctx.error(400, '部门id不能为空');
    if (!await Model.findById(id).populate('leader').lean()) return ctx.error(400, '部门不存在');
    if (leader && !await Account.findById(leader).lean()) return ctx.error(400, '用户不存在');
    await Model.updateOne({ _id: id }, { leader });
    ctx.success();
  }

  @Get('/:id')
  getById(ctx: RouteContext) {
    return base.baseGetById(ctx, Model);
  }

  @Post('/')
  async createDepartment(ctx: RouteContext) {
    const { name, parent, level } = ctx.request.body as DepartmentBody;
    if (!name) return ctx.error(400, '部门名称不能为空');
    const dept = new Model({ name, parent, level });
    await dept.save();
    const record = await Model.findById(dept._id).populate('parent');
    if (!record) throw new Error('Department not found after save');
    record.path = record.parent ? `${record.parent.path}/${record._id}` : record._id;
    await record.save();
    ctx.success(record);
  }

  @Put('/')
  update(ctx: RouteContext) {
    return base.basePut(ctx, Model);
  }

  @Delete('/')
  del(ctx: RouteContext) {
    return base.baseDel(ctx, Model);
  }

  @Delete('/node/:id')
  async deleteNode(ctx: RouteContext) {
    const { id } = ctx.params;
    if (!id) return ctx.error(400, '部门id不能为空');
    if (!await Model.findById(id).lean()) return ctx.error(400, '部门不存在');
    await deleteNodeAndChildren(id);
    ctx.success();
  }

  @Delete('/members/:id')
  async removeMember(ctx: RouteContext) {
    const { id } = ctx.params;
    if (!id) return ctx.error(400, '成员id不能为空');
    await Account.updateOne({ _id: id }, { department: null });
    ctx.success();
  }
}

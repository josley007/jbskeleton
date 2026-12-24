import type { File } from 'formidable';
import { Controller, Get, Post, type RouteContext } from '../../core/routing';

type Key = RouteContext['query'][string];
interface Storage {
  checkExist(key: Key): Promise<boolean>;
  getPublicUrl(key: Key): Promise<string>;
}
interface Upload {
  isAssetTypeInImage(): boolean;
  exec(): Promise<{ fileValue: string }>;
  cosUpload(): Promise<string>;
  azureUpload?(): Promise<string>;
}

const AzureService: new () => Storage = require('../../../../util/uploader/azureService');
const Uploader: new (options: { file: File; asAttachment: boolean }) => Upload =
  require('../../../../util/uploader');
const model: {
  create(data: { fileName: string | null; fileValue: string; user?: string }): Promise<unknown>;
} = require('../../../../src/package/file/model');
const log: { error(error: unknown): void } = require('../../../../util/log');

@Controller({ name: '文件资源', description: '文件资源' })
export default class FileController {
  @Get('/', '查询')
  async getByKey(ctx: RouteContext) {
    const { key } = ctx.query;
    const storage = new AzureService();
    if (!await storage.checkExist(key)) return ctx.error(404, 'File not found');
    ctx.success(await storage.getPublicUrl(key));
  }

  @Post('/', '上传')
  async upload(ctx: RouteContext) {
    const request = ctx.request as RouteContext['request'] & { files?: { file?: File | File[] } };
    const file = request.files?.file;
    if (!file || Array.isArray(file)) return ctx.error(400, '请选择一个文件');
    const { isImg, type = 'local' } = ctx.query;
    const asAttachment = type === 'local' && ctx.query.asAttachment === '1';
    const uploader = new Uploader({ file, asAttachment });
    if (isImg && !uploader.isAssetTypeInImage()) return ctx.error(400, 'Image only');
    try {
      let fileValue: string;
      if (type === 'local') fileValue = (await uploader.exec()).fileValue;
      else if (type === 'cos') fileValue = await uploader.cosUpload();
      else if (type === 'azure') {
        if (!uploader.azureUpload) throw new Error('Azure upload unavailable');
        fileValue = await uploader.azureUpload();
      } else return ctx.error(400, '未知存储类型');
      await model.create({ fileName: file.originalFilename, fileValue, user: ctx.user._id });
      ctx.success(fileValue);
    } catch (error) {
      log.error(error);
      ctx.error(400, '文件上传失败');
    }
  }
}

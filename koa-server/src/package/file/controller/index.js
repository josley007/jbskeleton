const AzureService = require('../../../../util/uploader/azureService');
const Uploader = require('../../../../util/uploader');
const Model = require('../model');
const log = require('../../../../util/log');

async function upload(ctx, next) {
  const file = ctx.request.files?.file;
  if (!file || Array.isArray(file)) return ctx.error(400, '请选择一个文件');
  const { isImg, type = 'local' } = ctx.query;
  const asAttachment = type === 'local' && ctx.query.asAttachment === '1';
  const uploader = new Uploader({ file, asAttachment });
  if (isImg) {
    const isValidImg = uploader.isAssetTypeInImage();
    if (!isValidImg) {
      ctx.error(400, 'Image only');
      return;
    }
  }
  try {
    let fileValue;
    if (type === 'local') fileValue = (await uploader.exec()).fileValue;
    else if (type === 'cos') fileValue = await uploader.cosUpload();
    else if (type === 'azure') fileValue = await uploader.azureUpload();
    else return ctx.error(400, '未知存储类型');
    await Model.create({ fileName: file.originalFilename, fileValue, user: ctx.user._id });
    ctx.success(fileValue);
  } catch (error) {
    log.error(error);
    ctx.error(400, '文件上传失败');
  }
}

async function getByKey(ctx, next) {
  const { key } = ctx.query;
  const azureService = new AzureService();
  const exist = await azureService.checkExist(key);
  if (!exist) {
    ctx.error(404, 'File not found');
    return;
  }
  const url = await azureService.getPublicUrl(key);
  ctx.success(url);
}

module.exports = {
  // 实体描述
  name: '文件资源',
  description: '文件资源',
  // 实体接口 [[name]:[method] [path]]: [Function]
  '查询@GET /': getByKey,
  '上传@POST /': upload,
};

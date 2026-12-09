const fs = require('fs');
const { randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const path = require('path');
const sharp = require('sharp');
const log = require('../log');
const cosService = require('./cosService');

const fileLinkPrefix = process.env.PUBLIC_URL || '';

class upload {
  constructor({
    file, topDirName = '', fileType = '', compressImage = true, asAttachment = false,
  }) {
    this.file = file;
    this.filePath = file.filepath;
    this.fileType = fileType;
    this.asAttachment = asAttachment;
    this.topDirName = asAttachment ? 'attachments' : topDirName || this.getType();
    this.compressImage = compressImage && !asAttachment;
    this.getYYmm();
  }

  getYYmm() {
    const date = new Date();
    const year = `${date.getFullYear()}`;
    let month = date.getMonth() + 1;
    month = month >= 10 ? month : `0${month}`;
    this.dateDir = `${year}${month}`;
  }

  isAssetTypeInImage() {
    return (
      ['png', 'jpg', 'jpeg', 'bmp', 'gif', 'webp', 'psd', 'svg', 'tiff', 'heic'].indexOf(
        this.getType().toLowerCase(),
      ) !== -1
    );
  }

  getType() {
    const ext = path.extname(this.file.originalFilename || '').slice(1);
    return /^[a-z0-9]+$/i.test(ext) ? ext : 'bin';
  }

  handleFileDir() {
    // 上传根目录默认就是 public/（本地开发不变）。
    // 容器部署时用 UPLOAD_DIR 指到数据卷：上传文件原本直接落在 public 下，
    // 数据卷如果挂到 /app/public 会把镜像里的 public/admin（前端产物）整个盖掉。
    const uploadRoot = process.env.UPLOAD_DIR || path.join(__dirname, '../../public');
    const dir = path.join(uploadRoot, this.topDirName);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const dateDir = path.join(dir, this.dateDir);
    if (!fs.existsSync(dateDir)) fs.mkdirSync(dateDir, { recursive: true });
    return dateDir;
  }

  // save file locally
  async exec() {
    if (this.fileType && this.fileType !== this.getType()) throw new Error('File type invalid');
    const filename = `${randomUUID()}.${this.asAttachment ? 'bin' : this.getType()}`;
    const storeFilePath = path.join(this.handleFileDir(), filename);
    const fileValue = `${this.topDirName}/${this.dateDir}/${filename}`;
    try {
      if (this.compressImage && this.isAssetTypeInImage()) {
        await sharp(this.filePath).jpeg({ quality: 60 }).toFile(storeFilePath);
      } else {
        await pipeline(fs.createReadStream(this.filePath), fs.createWriteStream(storeFilePath));
      }
      return { fileValue, filepath: storeFilePath };
    } catch (error) {
      await fs.promises.rm(storeFilePath, { force: true });
      throw error;
    }
  }

  // save file to cos
  async cosUpload() {
    const key = `${this.topDirName}/${this.dateDir}/${encodeURIComponent(this.file.originalFilename)}`;
    console.log(key);
    return new Promise((resolve, reject) => {
      cosService.upload({
        key,
        filePath: this.filePath,
      }).then((ret) => resolve(ret)).catch(reject);
    });
  }
}

module.exports = upload;

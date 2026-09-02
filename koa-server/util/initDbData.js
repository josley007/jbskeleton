const Account = require('../src/package/account/model');
const Role = require('../src/package/role/model');
// 引入hash密码加密
const crypt = require('./cryptPWD');
const log = require('./log');

async function initRole() {
  // default Role
  const defaultRole = await Role.findOne({ name: 'default' });
  if (!defaultRole) {
    const model = new Role({
      name: 'default',
      title: '普通用户',
      permission: [],
      default: 1,
    });
    const result = await model.save();
    log.info(`Init default role => ${result._id}`);
  }
  // admin role
  const admin = await Role.findOne({ name: 'admin' });
  if (!admin) {
    const adminModel = new Role({
      name: 'admin',
      title: '系统管理员',
      permission: ['read', 'update', 'delete', 'create'],
      default: 1,
    });
    const result = await adminModel.save();
    log.info(`Init admin role => ${result._id}`);
  }
}

async function initAdmin() {
  const admin = await Account.findOne({ username: 'admin' });
  if (!admin) {
    const password = 'Sharing2@';
    const model = new Account({
      username: 'admin',
      password: crypt.hashPWD(password),
      name: 'Admin',
      role: 'admin',
    });
    const result = await model.save();
    log.info(`Init default account => admin:${password}`);
  }
}

module.exports = async () => {
  await initRole();
  await initAdmin();
};

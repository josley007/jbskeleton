const Role = require('../src/package/role/model');

export default async function validateRole(ctx) {
  let { role } = ctx.decoded;
  if (!role) return false;
  role = await Role.findById(role);
  if (!role) return false;
}

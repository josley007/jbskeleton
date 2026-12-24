const { controllerMapping } = require('../../../../dist/src/core/routing');
const { default: Controller } = require('../../../../dist/src/package/notification/controller');

module.exports = controllerMapping(new Controller());

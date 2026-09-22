/* e2e 脚本跑在 Node 里，不是浏览器环境 */
module.exports = {
  env: {
    node: true,
    browser: false,
  },
  rules: {
    'no-console': 'off',
  },
}

/**
 * 管理员认证中间件
 * 验证请求头中的管理员口令
 */

// 硬编码的管理员口令
const ADMIN_PASSWORD = 'SALI123';

/**
 * 验证管理员口令的中间件
 * 从请求头的 x-admin-password 字段获取口令
 */
const requireAdmin = (req, res, next) => {
  const password = req.headers['x-admin-password'];

  if (!password) {
    return res.status(401).json({
      success: false,
      message: '缺少管理员口令'
    });
  }

  if (password !== ADMIN_PASSWORD) {
    return res.status(403).json({
      success: false,
      message: '管理员口令错误'
    });
  }

  // 口令验证通过，继续处理请求
  next();
};

/**
 * 验证管理员口令的辅助函数（用于登录验证）
 */
const verifyAdminPassword = (password) => {
  return password === ADMIN_PASSWORD;
};

module.exports = {
  requireAdmin,
  verifyAdminPassword,
  ADMIN_PASSWORD // 导出供参考（生产环境可移除）
};

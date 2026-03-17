/**
 * SALI在线考试系统 - 后端服务器
 * Express + SQLite3
 */

const express = require('express');
const cors = require('cors');
const path = require('path');

// 导入路由
const questionRoutes = require('./routes/questionRoutes');
const examRoutes = require('./routes/examRoutes');
const recordRoutes = require('./routes/recordRoutes');
const uploadRoutes = require('./routes/uploadRoutes');

// 初始化Express应用
const app = express();
const PORT = process.env.PORT || 3000;

// 中间件配置
app.use(cors()); // 允许跨域请求
app.use(express.json({ limit: '10mb' })); // 解析JSON请求体
app.use(express.urlencoded({ extended: true, limit: '10mb' })); // 解析URL编码请求体

// 静态文件服务（前端部署）
app.use(express.static(path.join(__dirname, 'public')));

// API路由
app.use('/api/questions', questionRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/records', recordRoutes);
app.use('/api/upload', uploadRoutes);

/**
 * 管理员登录验证
 * POST /api/admin/login
 * Body: { password: "SALI123" }
 */
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  const { verifyAdminPassword } = require('./middleware/authMiddleware');

  if (verifyAdminPassword(password)) {
    res.json({
      success: true,
      message: '管理员验证成功'
    });
  } else {
    res.status(401).json({
      success: false,
      message: '管理员口令错误'
    });
  }
});

/**
 * 健康检查端点
 * GET /api/health
 */
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'SALI考试系统后端运行正常',
    timestamp: new Date().toISOString()
  });
});

/**
 * 获取系统统计信息
 * GET /api/stats
 */
app.get('/api/stats', async (req, res) => {
  try {
    const { query } = require('./config/database');

    // 获取各统计数量
    const [questionCount, examCount, recordCount] = await Promise.all([
      query('SELECT COUNT(*) as count FROM questions').then(r => r[0].count),
      query('SELECT COUNT(*) as count FROM exams').then(r => r[0].count),
      query('SELECT COUNT(*) as count FROM records').then(r => r[0].count)
    ]);

    // 获取题库数量
    const bankCount = await query(`
      SELECT COUNT(DISTINCT question_bank_name) as count FROM questions
    `).then(r => r[0].count);

    // 获取最近的考试记录
    const recentRecords = await query(`
      SELECT student_name, final_score, submitted_at
      FROM records
      ORDER BY submitted_at DESC
      LIMIT 5
    `);

    res.json({
      success: true,
      data: {
        questionCount,
        bankCount,
        examCount,
        recordCount,
        recentRecords
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取统计信息失败',
      error: error.message
    });
  }
});

// 404处理
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: '请求的资源不存在'
  });
});

// 错误处理中间件
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);

  // Multer文件上传错误
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      message: '文件大小超过限制（最大10MB）'
    });
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({
      success: false,
      message: '文件字段名称错误'
    });
  }

  res.status(500).json({
    success: false,
    message: err.message || '服务器内部错误'
  });
});

// 启动服务器
app.listen(PORT, async () => {
  console.log('='.repeat(50));
  console.log('SALI在线考试系统后端');
  console.log('='.repeat(50));
  console.log(`服务器运行在: http://localhost:${PORT}`);
  console.log(`API文档: http://localhost:${PORT}/api/health`);
  console.log('='.repeat(50));

  // 初始化测试数据（仅首次）
  const { initData } = require('./init-data');
  await initData();
});

module.exports = app;

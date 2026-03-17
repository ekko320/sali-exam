/**
 * 文件上传路由
 * 处理Word文档上传并解析题目
 */

const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { requireAdmin } = require('../middleware/authMiddleware');
const { parseWordDocument } = require('../utils/questionParser');
const { run } = require('../config/database');

// 配置multer文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // 生成唯一文件名
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'questions-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    // 只允许上传Word文档
    const allowedTypes = [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
      'application/msword' // .doc
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('只支持上传Word文档（.doc或.docx格式）'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024 // 限制10MB
  }
});

/**
 * 上传Word文档并解析题目
 * POST /api/upload/questions
 * Form Data: file (Word文档), bankName (目标题库名)
 */
router.post('/questions', requireAdmin, upload.single('file'), async (req, res) => {
  let uploadedFile = null;

  try {
    // 检查文件是否存在
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '请上传Word文档'
      });
    }

    // 获取目标题库名
    const bankName = req.body.bankName || '默认题库';

    uploadedFile = req.file;

    // 读取文件buffer
    const buffer = await fs.readFile(uploadedFile.path);

    // 解析Word文档
    const questions = await parseWordDocument(buffer);

    if (questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: '文档中未找到有效题目，请检查格式是否符合要求'
      });
    }

    // 统计题目类型
    const fillBlankCount = questions.filter(q => q.type === 'fill_blank').length;
    const shortAnswerCount = questions.filter(q => q.type === 'short_answer').length;

    // 插入数据库
    const insertPromises = questions.map(q => {
      return run(
        `INSERT INTO questions (question_bank_name, question_type, question_text, answer, keywords)
         VALUES (?, ?, ?, ?, ?)`,
        [
          bankName,
          q.type,
          q.question,
          q.answer,
          q.keywords || ''
        ]
      );
    });

    await Promise.all(insertPromises);

    // 删除临时文件
    await fs.unlink(uploadedFile.path).catch(() => {});

    res.json({
      success: true,
      data: {
        bankName,
        totalQuestions: questions.length,
        fillBlankCount,
        shortAnswerCount,
        questions: questions.slice(0, 5) // 返回前5道作为预览
      },
      message: `成功导入${questions.length}道题目到题库"${bankName}"`
    });
  } catch (error) {
    // 删除临时文件（如果存在）
    if (uploadedFile) {
      fs.unlink(uploadedFile.path).catch(() => {});
    }

    res.status(500).json({
      success: false,
      message: '文件上传或解析失败',
      error: error.message
    });
  }
});

/**
 * 获取Word文档格式说明
 * GET /api/upload/format-guide
 */
router.get('/format-guide', (req, res) => {
  res.json({
    success: true,
    data: {
      title: 'Word文档题目格式说明',
      formats: [
        {
          type: 'fill_blank',
          name: '填空题',
          description: '每题2分，答案精确匹配',
          format: [
            '填空题：题目内容________（下划线表示填空位置）',
            '答案：标准答案'
          ],
          examples: [
            {
              question: '填空题：中国的首都是________',
              answer: '答案：北京'
            },
            {
              question: '填空题：JavaScript中用于声明变量的关键字是________和________',
              answer: '答案：var,let'
            }
          ]
        },
        {
          type: 'short_answer',
          name: '简答题',
          description: '每题10分，根据关键词匹配评分',
          format: [
            '简答题：题目内容',
            '答案：标准答案（多个关键词用分号或逗号分隔）',
            '关键词：关键词1；关键词2；关键词3（可选，不填则自动从答案提取）'
          ],
          examples: [
            {
              question: '简答题：请简述React的主要特点',
              answer: '答案：组件化；虚拟DOM；单向数据流',
              keywords: '关键词：组件化；虚拟DOM；单向数据流'
            },
            {
              question: '简答题：什么是闭包？',
              answer: '答案：闭包是指函数能够访问其词法作用域外的变量，即使该函数在其词法作用域外执行'
            }
          ]
        }
      ],
      notes: [
        '题目必须以"填空题："或"简答题："开头',
        '答案必须以"答案："开头',
        '每道题目之间空一行，便于区分',
        '填空题的下划线可以用多个"_"或"（）"表示',
        '简答题的关键词用中文或英文分号、逗号分隔均可',
        '建议一份文档只包含一种类型的题目，便于管理'
      ],
      sampleDocument: `填空题：中国的首都是________
答案：北京

填空题：JavaScript中用于声明变量的关键字是________
答案：var

简答题：请简述React的主要特点
答案：组件化；虚拟DOM；单向数据流
关键词：组件化；虚拟DOM；单向数据流`
    }
  });
});

module.exports = router;

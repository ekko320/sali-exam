/**
 * 试卷生成和考试路由
 * 提供试卷生成、获取试卷题目等功能
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { requireAdmin } = require('../middleware/authMiddleware');
const { query, run, get } = require('../config/database');

/**
 * 生成试卷（管理员）
 * POST /api/exams/generate
 * Body: { bankNames: ["题库1", "题库2"] }
 *
 * 规则：从选中的题库中随机抽取30道填空题和4道简答题
 * 返回：唯一的种子码（UUID）
 */
router.post('/generate', requireAdmin, async (req, res) => {
  try {
    const { bankNames } = req.body;

    if (!bankNames || !Array.isArray(bankNames) || bankNames.length === 0) {
      return res.status(400).json({
        success: false,
        message: '请选择至少一个题库'
      });
    }

    // 构建查询条件
    const placeholders = bankNames.map(() => '?').join(',');
    const bankParams = [...bankNames];

    // 获取填空题
    const fillBlankQuestions = await query(
      `SELECT id FROM questions
       WHERE question_bank_name IN (${placeholders})
       AND question_type = 'fill_blank'
       ORDER BY RANDOM()`,
      bankParams
    );

    // 获取简答题
    const shortAnswerQuestions = await query(
      `SELECT id FROM questions
       WHERE question_bank_name IN (${placeholders})
       AND question_type = 'short_answer'
       ORDER BY RANDOM()`,
      bankParams
    );

    // 检查题目数量是否足够
    if (fillBlankQuestions.length < 30) {
      return res.status(400).json({
        success: false,
        message: `填空题数量不足：需要30道，当前只有${fillBlankQuestions.length}道`
      });
    }

    if (shortAnswerQuestions.length < 4) {
      return res.status(400).json({
        success: false,
        message: `简答题数量不足：需要4道，当前只有${shortAnswerQuestions.length}道`
      });
    }

    // 随机抽取题目
    const selectedFillBlankIds = fillBlankQuestions
      .slice(0, 30)
      .map(q => q.id);

    const selectedShortAnswerIds = shortAnswerQuestions
      .slice(0, 4)
      .map(q => q.id);

    const allQuestionIds = [...selectedFillBlankIds, ...selectedShortAnswerIds];

    // 生成种子码（UUID）
    const seedCode = uuidv4();

    // 保存试卷到数据库
    await run(
      `INSERT INTO exams (seed_code, question_banks, question_ids)
       VALUES (?, ?, ?)`,
      [
        seedCode,
        JSON.stringify(bankNames),
        JSON.stringify(allQuestionIds)
      ]
    );

    res.json({
      success: true,
      data: {
        seedCode,
        fillBlankCount: 30,
        shortAnswerCount: 4,
        questionBanks: bankNames
      },
      message: '试卷生成成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '生成试卷失败',
      error: error.message
    });
  }
});

/**
 * 获取试卷内容（用于考试）
 * GET /api/exams/:seedCode
 * 不需要管理员权限，学生访问
 */
router.get('/:seedCode', async (req, res) => {
  try {
    const { seedCode } = req.params;

    // 查询试卷
    const exam = await get(
      'SELECT * FROM exams WHERE seed_code = ? AND is_active = 1',
      [seedCode]
    );

    if (!exam) {
      return res.status(404).json({
        success: false,
        message: '试卷不存在或已失效'
      });
    }

    // 解析题目ID列表
    const questionIds = JSON.parse(exam.question_ids);

    // 获取题目详情（按原始顺序）
    const placeholders = questionIds.map(() => '?').join(',');
    const questions = await query(
      `SELECT id, question_type, question_text
       FROM questions
       WHERE id IN (${placeholders})
       ORDER BY CASE id ${questionIds.map((id, index) => `WHEN ${id} THEN ${index}`).join(' ')} END`,
      questionIds
    );

    res.json({
      success: true,
      data: {
        seedCode: exam.seed_code,
        questionBanks: JSON.parse(exam.question_banks),
        questions: questions
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取试卷失败',
      error: error.message
    });
  }
});

/**
 * 获取所有已生成的试卷列表（管理员）
 * GET /api/exams
 */
router.get('/', requireAdmin, async (req, res) => {
  try {
    const exams = await query(`
      SELECT
        e.id,
        e.seed_code,
        e.question_banks,
        e.created_at,
        e.is_active,
        COUNT(r.id) as taken_count
      FROM exams e
      LEFT JOIN records r ON e.seed_code = r.seed_code
      GROUP BY e.id
      ORDER BY e.created_at DESC
    `);

    const formattedExams = exams.map(exam => ({
      id: exam.id,
      seedCode: exam.seed_code,
      questionBanks: JSON.parse(exam.question_banks),
      createdAt: exam.created_at,
      isActive: Boolean(exam.is_active),
      takenCount: exam.taken_count
    }));

    res.json({
      success: true,
      data: formattedExams
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取试卷列表失败',
      error: error.message
    });
  }
});

/**
 * 使试卷失效（管理员）
 * PUT /api/exams/:seedCode/deactivate
 */
router.put('/:seedCode/deactivate', requireAdmin, async (req, res) => {
  try {
    const { seedCode } = req.params;

    await run(
      'UPDATE exams SET is_active = 0 WHERE seed_code = ?',
      [seedCode]
    );

    res.json({
      success: true,
      message: '试卷已失效'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '操作失败',
      error: error.message
    });
  }
});

/**
 * 删除试卷（管理员）
 * DELETE /api/exams/:seedCode
 */
router.delete('/:seedCode', requireAdmin, async (req, res) => {
  try {
    const { seedCode } = req.params;

    // 检查是否有考试记录
    const records = await query(
      'SELECT COUNT(*) as count FROM records WHERE seed_code = ?',
      [seedCode]
    );

    if (records[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: '该试卷已有考试记录，无法删除'
      });
    }

    await run('DELETE FROM exams WHERE seed_code = ?', [seedCode]);

    res.json({
      success: true,
      message: '试卷已删除'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除试卷失败',
      error: error.message
    });
  }
});

module.exports = router;

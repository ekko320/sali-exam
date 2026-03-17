/**
 * 题库管理路由
 * 提供题目的增删查查功能
 */

const express = require('express');
const router = express.Router();
const { requireAdmin } = require('../middleware/authMiddleware');
const { query, run, get } = require('../config/database');
const { validateQuestion } = require('../utils/questionParser');

/**
 * 获取所有题库名称
 * GET /api/questions/banks
 */
router.get('/banks', requireAdmin, async (req, res) => {
  try {
    const banks = await query(`
      SELECT DISTINCT question_bank_name
      FROM questions
      ORDER BY question_bank_name
    `);

    // 获取每个题库的题目数量
    const banksWithCount = await Promise.all(
      banks.map(async (bank) => {
        const countResult = await query(
          `SELECT COUNT(*) as count, question_type
           FROM questions
           WHERE question_bank_name = ?
           GROUP BY question_type`,
          [bank.question_bank_name]
        );

        const fillBlankCount = countResult.find(r => r.question_type === 'fill_blank')?.count || 0;
        const shortAnswerCount = countResult.find(r => r.question_type === 'short_answer')?.count || 0;

        return {
          name: bank.question_bank_name,
          fillBlankCount,
          shortAnswerCount,
          totalCount: fillBlankCount + shortAnswerCount
        };
      })
    );

    res.json({
      success: true,
      data: banksWithCount
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取题库列表失败',
      error: error.message
    });
  }
});

/**
 * 获取指定题库的所有题目
 * GET /api/questions/bank/:bankName
 */
router.get('/bank/:bankName', requireAdmin, async (req, res) => {
  try {
    const { bankName } = req.params;
    const { type } = req.query; // 可选：按题目类型筛选

    let sql = `
      SELECT id, question_bank_name, question_type, question_text, answer, keywords
      FROM questions
      WHERE question_bank_name = ?
    `;
    const params = [bankName];

    if (type) {
      sql += ' AND question_type = ?';
      params.push(type);
    }

    sql += ' ORDER BY id';

    const questions = await query(sql, params);

    res.json({
      success: true,
      data: questions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取题目失败',
      error: error.message
    });
  }
});

/**
 * 创建新题库并添加题目
 * POST /api/questions/bank
 * Body: { bankName, questions: [{ type, question, answer, keywords }] }
 */
router.post('/bank', requireAdmin, async (req, res) => {
  try {
    const { bankName, questions } = req.body;

    if (!bankName || !questions || !Array.isArray(questions)) {
      return res.status(400).json({
        success: false,
        message: '参数错误：需要题库名称和题目数组'
      });
    }

    // 验证所有题目
    const validationResults = questions.map(q => validateQuestion({
      type: q.type,
      question: q.question,
      answer: q.answer
    }));

    const invalidQuestions = validationResults.filter(r => !r.valid);
    if (invalidQuestions.length > 0) {
      return res.status(400).json({
        success: false,
        message: '题目格式验证失败',
        errors: invalidQuestions.map(r => r.error)
      });
    }

    // 批量插入题目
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

    res.json({
      success: true,
      message: `成功创建题库"${bankName}"并添加${questions.length}道题目`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建题库失败',
      error: error.message
    });
  }
});

/**
 * 手动添加单道题目到指定题库
 * POST /api/questions
 * Body: { bankName, type, question, answer, keywords }
 */
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { bankName, type, question, answer, keywords } = req.body;

    // 验证题目格式
    const validation = validateQuestion({ type, question, answer });
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    const result = await run(
      `INSERT INTO questions (question_bank_name, question_type, question_text, answer, keywords)
       VALUES (?, ?, ?, ?, ?)`,
      [bankName, type, question, answer, keywords || '']
    );

    res.json({
      success: true,
      message: '题目添加成功',
      data: { id: result.id }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '添加题目失败',
      error: error.message
    });
  }
});

/**
 * 更新题目
 * PUT /api/questions/:id
 */
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { type, question, answer, keywords } = req.body;

    // 验证题目格式
    const validation = validateQuestion({ type, question, answer });
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    await run(
      `UPDATE questions
       SET question_type = ?, question_text = ?, answer = ?, keywords = ?
       WHERE id = ?`,
      [type, question, answer, keywords || '', id]
    );

    res.json({
      success: true,
      message: '题目更新成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新题目失败',
      error: error.message
    });
  }
});

/**
 * 删除题目
 * DELETE /api/questions/:id
 */
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    await run('DELETE FROM questions WHERE id = ?', [id]);

    res.json({
      success: true,
      message: '题目删除成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除题目失败',
      error: error.message
    });
  }
});

/**
 * 删除整个题库
 * DELETE /api/questions/bank/:bankName
 */
router.delete('/bank/:bankName', requireAdmin, async (req, res) => {
  try {
    const { bankName } = req.params;

    const result = await run(
      'DELETE FROM questions WHERE question_bank_name = ?',
      [bankName]
    );

    res.json({
      success: true,
      message: `题库"${bankName}"已删除，共删除${result.changes}道题目`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除题库失败',
      error: error.message
    });
  }
});

module.exports = router;

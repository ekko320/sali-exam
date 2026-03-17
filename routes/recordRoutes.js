/**
 * 考试记录路由
 * 处理考试提交、成绩查询、手动批改等功能
 */

const express = require('express');
const router = express.Router();
const { requireAdmin } = require('../middleware/authMiddleware');
const { query, run, get } = require('../config/database');
const { gradeExam, applyManualAdjustments } = require('../utils/answerGrader');

/**
 * 提交考试答案并自动批改
 * POST /api/records/submit
 * Body: { seedCode, studentName, answers: ["答案1", "答案2", ...] }
 */
router.post('/submit', async (req, res) => {
  try {
    const { seedCode, studentName, answers } = req.body;

    // 验证必填字段
    if (!seedCode || !studentName || !answers) {
      return res.status(400).json({
        success: false,
        message: '缺少必填字段'
      });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        success: false,
        message: '答案必须是数组格式'
      });
    }

    // 获取试卷信息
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

    // 解析题目ID
    const questionIds = JSON.parse(exam.question_ids);

    // 检查答案数量是否匹配
    if (answers.length !== questionIds.length) {
      return res.status(400).json({
        success: false,
        message: `答案数量不匹配：需要${questionIds.length}个答案`
      });
    }

    // 获取题目详情
    const placeholders = questionIds.map(() => '?').join(',');
    const questions = await query(
      `SELECT id, question_type, question_text, answer, keywords
       FROM questions
       WHERE id IN (${placeholders})
       ORDER BY CASE id ${questionIds.map((id, index) => `WHEN ${id} THEN ${index}`).join(' ')} END`,
      questionIds
    );

    // 自动批改
    const gradeResult = gradeExam(questions, answers);

    // 构建题目得分详情
    const questionScores = gradeResult.questionResults.map(q => ({
      questionId: q.questionId,
      score: q.score,
      maxScore: q.maxScore
    }));

    // 保存考试记录
    const result = await run(
      `INSERT INTO records (seed_code, student_name, answers, scores, total_score, final_score)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        seedCode,
        studentName,
        JSON.stringify(answers),
        JSON.stringify(questionScores),
        gradeResult.totalScore,
        gradeResult.totalScore
      ]
    );

    // 返回批改结果
    res.json({
      success: true,
      data: {
        recordId: result.id,
        studentName,
        totalScore: gradeResult.totalScore,
        maxScore: 100, // 30*2 + 4*10 = 100
        questionResults: gradeResult.questionResults,
        summary: gradeResult.summary
      },
      message: '考试提交成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '提交考试失败',
      error: error.message
    });
  }
});

/**
 * 获取所有考试记录（管理员）
 * GET /api/records
 */
router.get('/', requireAdmin, async (req, res) => {
  try {
    const { seedCode, studentName } = req.query;

    let sql = `
      SELECT
        r.id,
        r.seed_code,
        r.student_name,
        r.total_score,
        r.final_score,
        r.submitted_at,
        e.question_banks
      FROM records r
      JOIN exams e ON r.seed_code = e.seed_code
      WHERE 1=1
    `;
    const params = [];

    if (seedCode) {
      sql += ' AND r.seed_code = ?';
      params.push(seedCode);
    }

    if (studentName) {
      sql += ' AND r.student_name LIKE ?';
      params.push(`%${studentName}%`);
    }

    sql += ' ORDER BY r.submitted_at DESC';

    const records = await query(sql, params);

    const formattedRecords = records.map(record => ({
      id: record.id,
      seedCode: record.seed_code,
      studentName: record.student_name,
      totalScore: record.total_score,
      finalScore: record.final_score,
      submittedAt: record.submitted_at,
      questionBanks: JSON.parse(record.question_banks)
    }));

    res.json({
      success: true,
      data: formattedRecords
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取考试记录失败',
      error: error.message
    });
  }
});

/**
 * 获取单条考试记录详情（管理员）
 * GET /api/records/:id
 */
router.get('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const record = await get(
      'SELECT * FROM records WHERE id = ?',
      [id]
    );

    if (!record) {
      return res.status(404).json({
        success: false,
        message: '记录不存在'
      });
    }

    // 获取试卷题目
    const exam = await get(
      'SELECT question_ids FROM exams WHERE seed_code = ?',
      [record.seed_code]
    );

    const questionIds = JSON.parse(exam.question_ids);
    const placeholders = questionIds.map(() => '?').join(',');
    const questions = await query(
      `SELECT id, question_type, question_text, answer, keywords
       FROM questions
       WHERE id IN (${placeholders})
       ORDER BY CASE id ${questionIds.map((qid, index) => `WHEN ${qid} THEN ${index}`).join(' ')} END`,
      questionIds
    );

    // 解析答案和得分
    const answers = JSON.parse(record.answers);
    const scores = JSON.parse(record.scores);
    const manualAdjustments = record.manual_adjustments ? JSON.parse(record.manual_adjustments) : null;

    // 组合详细结果
    const detailedResults = questions.map((q, index) => ({
      questionId: q.id,
      questionType: q.question_type,
      questionText: q.question_text,
      studentAnswer: answers[index] || '',
      correctAnswer: q.answer,
      keywords: q.keywords,
      score: scores[index]?.score || 0,
      maxScore: q.question_type === 'fill_blank' ? 2 : 10,
      manuallyAdjusted: manualAdjustments && manualAdjustments[q.id] !== undefined
    }));

    res.json({
      success: true,
      data: {
        recordId: record.id,
        seedCode: record.seed_code,
        studentName: record.student_name,
        totalScore: record.total_score,
        finalScore: record.final_score,
        submittedAt: record.submitted_at,
        questions: detailedResults,
        hasManualAdjustments: !!manualAdjustments
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取记录详情失败',
      error: error.message
    });
  }
});

/**
 * 手动批改并修正分数（管理员）
 * PUT /api/records/:id/adjust
 * Body: { adjustments: { questionId1: newScore1, questionId2: newScore2, ... } }
 */
router.put('/:id/adjust', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { adjustments } = req.body;

    if (!adjustments || typeof adjustments !== 'object') {
      return res.status(400).json({
        success: false,
        message: '调整参数格式错误'
      });
    }

    // 获取原始记录
    const record = await get('SELECT * FROM records WHERE id = ?', [id]);
    if (!record) {
      return res.status(404).json({
        success: false,
        message: '记录不存在'
      });
    }

    // 解析原始分数
    const originalScores = JSON.parse(record.scores);

    // 计算新分数
    let newTotalScore = 0;
    const adjustedScores = originalScores.map(s => {
      const adjustedScore = adjustments[s.questionId];
      if (adjustedScore !== undefined) {
        newTotalScore += adjustedScore;
        return {
          ...s,
          originalScore: s.score,
          score: adjustedScore
        };
      }
      newTotalScore += s.score;
      return s;
    });

    // 更新记录
    await run(
      `UPDATE records
       SET scores = ?, manual_adjustments = ?, final_score = ?
       WHERE id = ?`,
      [
        JSON.stringify(adjustedScores),
        JSON.stringify(adjustments),
        newTotalScore,
        id
      ]
    );

    res.json({
      success: true,
      data: {
        finalScore: newTotalScore,
        adjustedScores
      },
      message: '分数已更新'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新分数失败',
      error: error.message
    });
  }
});

/**
 * 获取错题分析（管理员）
 * GET /api/records/analysis/:seedCode
 */
router.get('/analysis/:seedCode', requireAdmin, async (req, res) => {
  try {
    const { seedCode } = req.params;

    // 获取该试卷的所有记录
    const records = await query(
      'SELECT answers, scores FROM records WHERE seed_code = ?',
      [seedCode]
    );

    if (records.length === 0) {
      return res.json({
        success: true,
        data: {
          totalRecords: 0,
          analysis: []
        }
      });
    }

    // 获取试卷题目
    const exam = await get(
      'SELECT question_ids FROM exams WHERE seed_code = ?',
      [seedCode]
    );
    const questionIds = JSON.parse(exam.question_ids);

    // 获取题目详情
    const placeholders = questionIds.map(() => '?').join(',');
    const questions = await query(
      `SELECT id, question_type, question_text, answer
       FROM questions
       WHERE id IN (${placeholders})
       ORDER BY CASE id ${questionIds.map((qid, index) => `WHEN ${qid} THEN ${index}`).join(' ')} END`,
      questionIds
    );

    // 分析每道题的正确率
    const analysis = questions.map((q, index) => {
      let correctCount = 0;
      const maxScore = q.question_type === 'fill_blank' ? 2 : 10;

      records.forEach(record => {
        const scores = JSON.parse(record.scores);
        if (scores[index] && scores[index].score >= maxScore) {
          correctCount++;
        }
      });

      return {
        questionId: q.id,
        questionType: q.question_type,
        questionText: q.question_text,
        correctAnswer: q.answer,
        totalCount: records.length,
        correctCount,
        correctRate: (correctCount / records.length * 100).toFixed(1)
      };
    });

    res.json({
      success: true,
      data: {
        totalRecords: records.length,
        analysis
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取错题分析失败',
      error: error.message
    });
  }
});

/**
 * 删除考试记录（管理员）
 * DELETE /api/records/:id
 */
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    await run('DELETE FROM records WHERE id = ?', [id]);

    res.json({
      success: true,
      message: '记录已删除'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除记录失败',
      error: error.message
    });
  }
});

module.exports = router;

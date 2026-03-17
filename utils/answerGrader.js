/**
 * 答案批改工具
 * 填空题：精确匹配
 * 简答题：关键词匹配（使用natural库的Jaro-Winkler距离算法）
 */

const natural = require('natural');

// 使用Jaro-Winkler距离算法进行字符串相似度比较
const { JaroWinklerDistance } = natural;

/**
 * 批改填空题答案
 * 规则：精确匹配，忽略大小写和空格
 * @param {string} studentAnswer - 学生答案
 * @param {string} correctAnswer - 正确答案
 * @returns {Object} - { isCorrect: boolean, similarity: number }
 */
function gradeFillBlank(studentAnswer, correctAnswer) {
  // 标准化：转小写、去除首尾空格、去除多余空格
  const normalize = (str) =>
    str.toLowerCase().trim().replace(/\s+/g, ' ');

  const normalizedStudent = normalize(studentAnswer || '');
  const normalizedCorrect = normalize(correctAnswer || '');

  // 精确匹配
  const isCorrect = normalizedStudent === normalizedCorrect;

  // 计算相似度（用于参考）
  const similarity = natural.JaroWinklerDistance(normalizedStudent, normalizedCorrect);

  return {
    isCorrect,
    similarity: Math.round(similarity * 100) / 100
  };
}

/**
 * 批改简答题答案
 * 规则：关键词匹配，使用Jaro-Winkler距离算法
 * @param {string} studentAnswer - 学生答案
 * @param {string} correctAnswer - 正确答案
 * @param {string} keywords - 关键词（分号分隔）
 * @returns {Object} - { score: number, matchedKeywords: Array, details: Array }
 */
function gradeShortAnswer(studentAnswer, correctAnswer, keywords = '') {
  // 标准化学生答案
  const normalizedStudent = (studentAnswer || '')
    .toLowerCase()
    .trim()
    .replace(/[，。、；：！？""''（）【】《》,.\/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
    .replace(/\s+/g, ' ');

  // 解析关键词列表
  const keywordList = (keywords || correctAnswer)
    .split(/[;；,，]/)
    .map(k => k.trim().toLowerCase())
    .filter(k => k.length > 0);

  if (keywordList.length === 0) {
    // 没有关键词，使用整体相似度评分
    const similarity = natural.JaroWinklerDistance(
      normalizedStudent,
      correctAnswer.toLowerCase().replace(/[^\w\s\u4e00-\u9fa5]/g, ' ')
    );
    return {
      score: Math.round(similarity * 10),
      matchedKeywords: [],
      details: [{ keyword: correctAnswer, found: similarity > 0.5, similarity }]
    };
  }

  // 检查每个关键词
  const matchedKeywords = [];
  const details = [];

  for (const keyword of keywordList) {
    // 使用Jaro-Winkler距离检查关键词是否在学生答案中出现
    const similarity = natural.JaroWinklerDistance(normalizedStudent, keyword);
    const found = similarity > 0.7; // 相似度阈值70%

    if (found) {
      matchedKeywords.push(keyword);
    }

    details.push({
      keyword,
      found,
      similarity: Math.round(similarity * 100) / 100
    });
  }

  // 计算得分：匹配关键词数量 / 总关键词数量 * 10
  const score = Math.round((matchedKeywords.length / keywordList.length) * 10);

  return {
    score: Math.max(0, Math.min(10, score)), // 确保分数在0-10之间
    matchedKeywords,
    details,
    totalKeywords: keywordList.length
  };
}

/**
 * 批改整套试卷
 * @param {Array} questions - 题目数组
 * @param {Array} studentAnswers - 学生答案数组
 * @returns {Object} - { totalScore: number, questionResults: Array }
 */
function gradeExam(questions, studentAnswers) {
  let totalScore = 0;
  const questionResults = [];

  questions.forEach((question, index) => {
    const studentAnswer = studentAnswers[index] || '';
    let result;

    if (question.question_type === 'fill_blank') {
      // 填空题：每题2分
      const gradeResult = gradeFillBlank(studentAnswer, question.answer);
      result = {
        questionId: question.id,
        questionType: 'fill_blank',
        questionText: question.question_text,
        studentAnswer,
        correctAnswer: question.answer,
        isCorrect: gradeResult.isCorrect,
        score: gradeResult.isCorrect ? 2 : 0,
        maxScore: 2,
        details: gradeResult
      };
    } else {
      // 简答题：每题10分
      const gradeResult = gradeShortAnswer(
        studentAnswer,
        question.answer,
        question.keywords
      );
      result = {
        questionId: question.id,
        questionType: 'short_answer',
        questionText: question.question_text,
        studentAnswer,
        correctAnswer: question.answer,
        score: gradeResult.score,
        maxScore: 10,
        details: gradeResult
      };
    }

    totalScore += result.score;
    questionResults.push(result);
  });

  return {
    totalScore,
    questionResults,
    summary: {
      totalQuestions: questions.length,
      correctCount: questionResults.filter(r => r.score === r.maxScore).length,
      partialCount: questionResults.filter(r => r.score > 0 && r.score < r.maxScore).length,
      wrongCount: questionResults.filter(r => r.score === 0).length
    }
  };
}

/**
 * 应用手动分数调整
 * @param {Object} originalResult - 原始批改结果
 * @param {Object} adjustments - 调整项 { questionId: newScore }
 * @returns {Object} - 调整后的结果
 */
function applyManualAdjustments(originalResult, adjustments) {
  const adjustedResults = originalResult.questionResults.map(result => {
    const adjustedScore = adjustments[result.questionId];
    if (adjustedScore !== undefined) {
      return {
        ...result,
        originalScore: result.score,
        score: adjustedScore,
        manuallyAdjusted: true
      };
    }
    return result;
  });

  // 重新计算总分
  const newTotalScore = adjustedResults.reduce((sum, r) => sum + r.score, 0);

  return {
    ...originalResult,
    questionResults: adjustedResults,
    totalScore: newTotalScore
  };
}

module.exports = {
  gradeFillBlank,
  gradeShortAnswer,
  gradeExam,
  applyManualAdjustments
};

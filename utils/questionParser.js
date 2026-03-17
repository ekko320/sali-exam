/**
 * Word文档题目解析工具
 * 使用mammoth.js解析Word文档，提取填空题和简答题
 */

const mammoth = require('mammoth');

/**
 * Word文档格式说明：
 *
 * 【填空题格式】
 * 填空题：题目内容________（表示填空位置）
 * 答案：标准答案
 *
 * 【简答题格式】
 * 简答题：题目内容
 * 答案：标准答案（可以包含多个关键词，用分号或逗号分隔）
 *
 * 【示例】
 * 填空题：中国的首都是________
 * 答案：北京
 *
 * 填空题：JavaScript中用于声明变量的关键字是________和________
 * 答案：var,let
 *
 * 简答题：请简述React的主要特点
 * 答案：组件化；虚拟DOM；单向数据流
 */

/**
 * 解析Word文档buffer，提取题目
 * @param {Buffer} buffer - Word文件的buffer
 * @returns {Array} - 解析出的题目数组
 */
async function parseWordDocument(buffer) {
  try {
    // 使用mammoth提取Word文档的纯文本内容
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value;

    // 按行分割文本
    const lines = text.split('\n').map(line => line.trim()).filter(line => line);

    const questions = [];
    let currentQuestion = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // 检测填空题开头
      if (line.startsWith('填空题：') || line.startsWith('填空题目：')) {
        // 保存上一个题目（如果有）
        if (currentQuestion && currentQuestion.answer) {
          questions.push(currentQuestion);
        }

        const questionText = line.replace(/^(填空题：|填空题目：)/, '').trim();
        currentQuestion = {
          type: 'fill_blank',
          question: questionText,
          answer: '',
          keywords: ''
        };
      }
      // 检测简答题开头
      else if (line.startsWith('简答题：') || line.startsWith('简答题目：')) {
        // 保存上一个题目（如果有）
        if (currentQuestion && currentQuestion.answer) {
          questions.push(currentQuestion);
        }

        const questionText = line.replace(/^(简答题：|简答题目：)/, '').trim();
        currentQuestion = {
          type: 'short_answer',
          question: questionText,
          answer: '',
          keywords: ''
        };
      }
      // 检测答案行
      else if (line.startsWith('答案：') || line.startsWith('标准答案：')) {
        if (currentQuestion) {
          const answer = line.replace(/^(答案：|标准答案：)/, '').trim();
          currentQuestion.answer = answer;

          // 对于简答题，提取关键词（用分号、逗号或空格分隔）
          if (currentQuestion.type === 'short_answer') {
            currentQuestion.keywords = extractKeywords(answer);
          }
        }
      }
      // 检测关键词行（可选格式）
      else if (line.startsWith('关键词：')) {
        if (currentQuestion) {
          currentQuestion.keywords = line.replace(/^关键词：/, '').trim();
        }
      }
    }

    // 保存最后一个题目
    if (currentQuestion && currentQuestion.answer) {
      questions.push(currentQuestion);
    }

    return questions;
  } catch (error) {
    throw new Error(`文档解析失败: ${error.message}`);
  }
}

/**
 * 从答案中提取关键词
 * @param {string} answer - 答案文本
 * @returns {string} - 关键词（用分号分隔）
 */
function extractKeywords(answer) {
  // 移除标点符号，保留中文、英文、数字
  const cleaned = answer
    .replace(/[，。、；：！？""''（）【】《》,.;:!?\"\'\(\)\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 按空格分割，过滤掉单字（通常不是关键词）
  const keywords = cleaned
    .split(' ')
    .filter(word => word.length >= 2)
    .join(';');

  return keywords || cleaned;
}

/**
 * 验证题目格式是否正确
 * @param {Object} question - 题目对象
 * @returns {Object} - { valid: boolean, error: string }
 */
function validateQuestion(question) {
  if (!question.question || question.question.trim().length === 0) {
    return { valid: false, error: '题目内容不能为空' };
  }

  if (!question.answer || question.answer.trim().length === 0) {
    return { valid: false, error: '答案不能为空' };
  }

  if (!['fill_blank', 'short_answer'].includes(question.type)) {
    return { valid: false, error: '题目类型必须是填空题或简答题' };
  }

  // 填空题检查是否包含填空标记
  if (question.type === 'fill_blank') {
    if (!question.question.includes('_') && !question.question.includes('（）')) {
      return { valid: false, error: '填空题应包含下划线或括号作为填空标记' };
    }
  }

  return { valid: true, error: null };
}

module.exports = {
  parseWordDocument,
  extractKeywords,
  validateQuestion
};

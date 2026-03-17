/**
 * 批量添加测试题目
 */
const fs = require('fs');
const path = require('path');
const { run } = require('./config/database');

const questions = require('./test-questions.json');

async function addQuestions() {
  console.log(`开始添加 ${questions.length} 道题目...`);

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    try {
      await run(
        `INSERT INTO questions (question_bank_name, question_type, question_text, answer, keywords)
         VALUES (?, ?, ?, ?, ?)`,
        [q.bankName, q.type, q.question, q.answer, q.keywords || '']
      );
      console.log(`[${i + 1}/${questions.length}] 添加成功: ${q.question.substring(0, 30)}...`);
    } catch (error) {
      console.error(`[${i + 1}/${questions.length}] 添加失败:`, error.message);
    }
  }

  console.log('\n题目添加完成！');

  // 统计题库
  const stats = await run(`
    SELECT
      question_type,
      COUNT(*) as count
    FROM questions
    WHERE question_bank_name = '测试题库'
    GROUP BY question_type
  `);

  console.log('\n题库统计:');
  console.log(stats);
}

addQuestions().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('错误:', err);
  process.exit(1);
});

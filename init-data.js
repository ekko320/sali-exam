/**
 * 初始化测试数据
 * 用于首次部署时创建题库和测试试卷
 */

const { v4: uuidv4 } = require('uuid');
const { run, query } = require('./config/database');

async function initData() {
  try {
    console.log('开始初始化测试数据...');

    // 检查是否已有数据
    const existingQuestions = await query('SELECT COUNT(*) as count FROM questions');
    if (existingQuestions[0].count > 0) {
      console.log('数据库已有数据，跳过初始化');
      return;
    }

    // 插入测试题目
    const questions = [
      // 填空题 (30道)
      { type: 'fill_blank', q: 'JavaScript中用于声明变量的关键字是________和________', a: 'var,let' },
      { type: 'fill_blank', q: 'HTML的全称是________语言', a: '超文本标记' },
      { type: 'fill_blank', q: 'CSS用于控制网页的________', a: '样式' },
      { type: 'fill_blank', q: 'JavaScript是一种________语言', a: '脚本' },
      { type: 'fill_blank', q: 'DOM的全称是________', a: '文档对象模型' },
      { type: 'fill_blank', q: 'JSON的全称是JavaScript对象________', a: '表示法' },
      { type: 'fill_blank', q: 'HTTP的默认端口是________', a: '80' },
      { type: 'fill_blank', q: 'HTTPS的默认端口是________', a: '443' },
      { type: 'fill_blank', q: 'MySQL是一种________数据库', a: '关系型' },
      { type: 'fill_blank', q: 'Node.js基于________引擎运行', a: 'V8' },
      { type: 'fill_blank', q: 'Promise有三种状态：pending、fulfilled和________', a: 'rejected' },
      { type: 'fill_blank', q: 'async函数返回的是一个________对象', a: 'Promise' },
      { type: 'fill_blank', q: 'React使用________语法来扩展JS功能', a: 'JSX' },
      { type: 'fill_blank', q: 'npm的全称是Node ________ Manager', a: 'Package' },
      { type: 'fill_blank', q: 'Git是一种________控制系统', a: '版本' },
      { type: 'fill_blank', q: 'URL的全称是统一资源________', a: '定位符' },
      { type: 'fill_blank', q: 'API的全称是________编程接口', a: '应用程序' },
      { type: 'fill_blank', q: 'REST是一种软件________风格', a: '架构' },
      { type: 'fill_blank', q: 'SQL用于________数据库', a: '查询' },
      { type: 'fill_blank', q: 'CSS中display属性用于设置元素的________类型', a: '显示' },
      { type: 'fill_blank', q: 'HTML中用于创建链接的标签是________', a: '<a>' },
      { type: 'fill_blank', q: 'JavaScript中用于调试的常用方法是console.________', a: 'log' },
      { type: 'fill_blank', q: '数组常用方法中，push用于向数组________元素', a: '添加' },
      { type: 'fill_blank', q: '数组常用方法中，pop用于从数组________元素', a: '删除' },
      { type: 'fill_blank', q: 'null表示一个________值', a: '空' },
      { type: 'fill_blank', q: 'undefined表示变量已被声明但未被________', a: '赋值' },
      { type: 'fill_blank', q: '===运算符进行________比较', a: '严格' },
      { type: 'fill_blank', q: '==运算符进行________比较', a: '宽松' },
      { type: 'fill_blank', q: 'let和const声明的变量具有________作用域', a: '块级' },
      { type: 'fill_blank', q: 'function关键字用于声明________', a: '函数' },
      // 简答题 (8道)
      { type: 'short_answer', q: '请简述JavaScript中let和const的区别', a: 'let声明的变量可以重新赋值，const声明的常量不能重新赋值', k: 'let;const;重新赋值;常量' },
      { type: 'short_answer', q: '请简述什么是闭包', a: '闭包是指函数能够访问其词法作用域外的变量，即使函数在其词法作用域外执行', k: '闭包;函数;作用域;变量' },
      { type: 'short_answer', q: '请列举至少三种JavaScript数据类型', a: '基本数据类型包括字符串、数字、布尔值、null、undefined、Symbol；引用类型包括对象、数组等', k: '数据类型;字符串;数字;布尔值;对象;数组' },
      { type: 'short_answer', q: '请简述Promise的作用', a: 'Promise用于处理异步操作，可以避免回调地狱，使异步代码更易读和维护', k: 'Promise;异步;回调' },
      { type: 'short_blank', q: '什么是DOM', a: 'DOM是文档对象模型，它将HTML文档呈现为树形结构，允许JavaScript通过API动态访问和修改文档的内容、结构和样式', k: 'DOM;文档对象模型;HTML;树形结构' },
      { type: 'short_answer', q: '请简述GET和POST请求的区别', a: 'GET用于请求数据，参数在URL中；POST用于提交数据，参数在请求体中。GET有缓存，POST没有', k: 'GET;POST;请求;URL;请求体' },
      { type: 'short_answer', q: '什么是事件冒泡', a: '事件冒泡是指事件从最内层元素开始，逐层向上传播到父元素的过程', k: '事件冒泡;传播;父元素' },
      { type: 'short_answer', q: '请简述React的虚拟DOM概念', a: '虚拟DOM是React在内存中维护的DOM树副本，通过对比虚拟DOM的变化来高效更新真实DOM，提高性能', k: 'React;虚拟DOM;内存;性能' }
    ];

    for (const item of questions) {
      await run(
        `INSERT INTO questions (question_bank_name, question_type, question_text, answer, keywords)
         VALUES (?, ?, ?, ?, ?)`,
        ['测试题库', item.type, item.q, item.a, item.k || '']
      );
    }

    console.log(`已插入 ${questions.length} 道题目`);

    // 生成测试试卷
    const fillBlankIds = await query(`SELECT id FROM questions WHERE question_type = 'fill_blank' LIMIT 30`);
    const shortAnswerIds = await query(`SELECT id FROM questions WHERE question_type = 'short_answer' LIMIT 4`);

    const allIds = [...fillBlankIds.map(q => q.id), ...shortAnswerIds.map(q => q.id)];
    const seedCode = uuidv4();

    await run(
      'INSERT INTO exams (seed_code, question_banks, question_ids) VALUES (?, ?, ?)',
      [seedCode, JSON.stringify(['测试题库']), JSON.stringify(allIds)]
    );

    console.log('测试试卷已生成');
    console.log('种子码:', seedCode);

    console.log('数据初始化完成！');
  } catch (error) {
    console.error('初始化数据失败:', error);
  }
}

module.exports = { initData };

// 如果直接运行此文件
if (require.main === module) {
  initData().then(() => process.exit(0));
}

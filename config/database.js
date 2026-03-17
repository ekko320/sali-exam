/**
 * SQLite数据库配置
 * 管理三个核心表：题库表、试卷表、考试记录表
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 数据库文件路径（Railway使用/data目录实现持久化）
const dbPath = process.env.RAILWAY_VOLUME_MOUNT_PATH
  ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'database.sqlite')
  : path.join(__dirname, '../database.sqlite');

// 创建数据库连接
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('数据库连接失败:', err.message);
  } else {
    console.log('已连接到SQLite数据库');
    initTables();
  }
});

/**
 * 初始化数据库表结构
 */
function initTables() {
  // 题库表 - 存储所有题目
  db.run(`CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_name TEXT NOT NULL,
    question_type TEXT NOT NULL CHECK(question_type IN ('fill_blank', 'short_answer')),
    question_text TEXT NOT NULL,
    answer TEXT NOT NULL,
    keywords TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (err) console.error('创建questions表失败:', err);
    else console.log('questions表已就绪');
  });

  // 试卷表 - 存储生成的试卷
  db.run(`CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seed_code TEXT UNIQUE NOT NULL,
    question_banks TEXT NOT NULL,
    question_ids TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT 1
  )`, (err) => {
    if (err) console.error('创建exams表失败:', err);
    else console.log('exams表已就绪');
  });

  // 考试记录表 - 存储考试结果
  db.run(`CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seed_code TEXT NOT NULL,
    student_name TEXT NOT NULL,
    answers TEXT NOT NULL,
    scores TEXT NOT NULL,
    total_score REAL DEFAULT 0,
    manual_adjustments TEXT,
    final_score REAL DEFAULT 0,
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (seed_code) REFERENCES exams(seed_code)
  )`, (err) => {
    if (err) console.error('创建records表失败:', err);
    else console.log('records表已就绪');
  });
}

/**
 * 数据库查询封装 - Promise版本
 */
const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

const run = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
};

const get = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

module.exports = {
  db,
  query,
  run,
  get
};

# SALI考试系统 - Railway部署指南

## 快速部署步骤

### 1. 注册Railway账号
访问: https://railway.app/new
- 使用GitHub账号登录（推荐）
- 或使用邮箱注册

### 2. 创建新项目
1. 点击 "New Project" 或 "Deploy from GitHub repo"
2. 选择 "Deploy from GitHub CLI"

### 3. 连接GitHub仓库
如果代码还没推送到GitHub：

```bash
# 初始化git仓库
cd C:/Users/gxy18/online-exam-backend
git init
git add .
git commit -m "Initial commit"

# 在GitHub创建新仓库后，执行：
git remote add origin https://github.com/你的用户名/sali-exam.git
git branch -M main
git push -u origin main
```

### 4. 在Railway部署
1. 在Railway点击 "New Project" → "Deploy from GitHub repo"
2. 选择你的仓库
3. Railway会自动检测Node.js项目并开始部署

### 5. 配置持久化存储（重要！）
部署完成后：
1. 进入项目设置
2. 点击 "Volumes" 标签
3. 创建新Volume：
   - Name: `data`
   - Mount Path: `/data`
4. 重启项目

### 6. 获取访问地址
部署完成后，Railway会提供一个公网地址：
```
https://你的项目名.up.railway.app
```

这就是你的考试系统地址，可以直接分享给他人！

---

## 本地测试
```bash
cd C:/Users/gxy18/online-exam-backend
npm install
npm start
```
访问: http://localhost:3000

---

## 管理员信息
- 口令: `SALI123`
- 测试种子码: 首次启动会自动生成

---

## 注意事项
1. Railway免费额度：$5/月
2. 需要保持项目活跃，长期不使用会被暂停
3. 数据库文件存储在Railway Volume中，重启不会丢失

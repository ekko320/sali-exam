/**
 * SALI考试系统 - 前端逻辑
 * 使用Axios调用后端API
 */

// API基础URL（自动检测环境）
const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:3000/api'
  : window.location.origin + '/api';

// 全局状态
const state = {
  adminToken: null,
  currentExam: null,
  currentQuestionIndex: 0,
  answers: [],
  questions: [],
  timerInterval: null,
  startTime: null
};

// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', function() {
  // ==================== 页面导航 ====================

  /**
   * 显示指定页面
   */
  window.showPage = function(pageName) {
    // 隐藏所有页面
    document.querySelectorAll('.page').forEach(page => {
      page.classList.remove('active');
    });

    // 显示目标页面
    const targetPage = document.getElementById(`page-${pageName}`);
    if (targetPage) {
      targetPage.classList.add('active');
    }

    // 更新导航按钮状态
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.remove('active');
      if (btn.dataset.page === pageName) {
        btn.classList.add('active');
      }
    });
  };

  // 导航按钮事件监听
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      showPage(btn.dataset.page);
    });
  });

  // ==================== 首页功能 ====================

  /**
   * 加载首页统计数据
   */
  async function loadStats() {
    try {
      const response = await axios.get(`${API_BASE}/stats`);
      if (response.data.success) {
        const stats = response.data.data;
        document.getElementById('stat-questions').textContent = stats.questionCount || 0;
        document.getElementById('stat-exams').textContent = stats.examCount || 0;
        document.getElementById('stat-records').textContent = stats.recordCount || 0;
      }
    } catch (error) {
      console.error('加载统计数据失败:', error);
    }
  }

  // 页面加载时获取统计数据
  loadStats();

  // ==================== 考试功能 ====================

  /**
   * 考试登录表单处理
   */
  document.getElementById('exam-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const seedCode = document.getElementById('seed-code').value.trim();
    const studentName = document.getElementById('student-name').value.trim();

    if (!seedCode || !studentName) {
      showToast('请填写完整信息', 'error');
      return;
    }

    try {
      // 获取试卷内容
      const response = await axios.get(`${API_BASE}/exams/${seedCode}`);

      if (response.data.success) {
        state.currentExam = {
          seedCode,
          studentName
        };
        state.questions = response.data.data.questions;
        state.answers = new Array(state.questions.length).fill('');
        state.currentQuestionIndex = 0;

        // 显示考试界面
        document.getElementById('exam-login').style.display = 'none';
        document.getElementById('exam-taking').style.display = 'block';

        // 渲染题目
        renderQuestions();

        // 启动计时器
        startTimer();

        // 更新进度
        updateProgress();
      }
    } catch (error) {
      showToast(error.response?.data?.message || '获取试卷失败，请检查种子码', 'error');
    }
  });

  /**
   * 渲染所有题目
   */
  function renderQuestions() {
    const container = document.getElementById('questions-container');
    container.innerHTML = '';

    state.questions.forEach((q, index) => {
      const questionDiv = document.createElement('div');
      questionDiv.className = 'question-item';
      questionDiv.id = `question-${index}`;

      const typeLabel = q.question_type === 'fill_blank' ? '填空题 (2分)' : '简答题 (10分)';

      // 处理填空题的下划线显示
      let displayText = q.question_text;
      if (q.question_type === 'fill_blank') {
        displayText = displayText.replace(/_{3,}/g, '<span class="blank">______</span>');
        displayText = displayText.replace(/[（）]/g, '<span class="blank">（）</span>');
      }

      questionDiv.innerHTML = `
        <div class="question-header">
          <span class="question-number">第 ${index + 1} 题</span>
          <span class="question-type">${typeLabel}</span>
        </div>
        <div class="question-text">${displayText}</div>
        <textarea
          class="answer-textarea"
          id="answer-${index}"
          placeholder="请输入您的答案..."
          oninput="saveAnswer(${index}, this.value)"
        ></textarea>
      `;

      container.appendChild(questionDiv);
    });

    // 显示第一题
    showQuestion(0);

    // 更新题目总数
    document.getElementById('total-questions').textContent = state.questions.length;
  }

  /**
   * 显示指定题目
   */
  function showQuestion(index) {
    // 隐藏所有题目
    document.querySelectorAll('.question-item').forEach(item => {
      item.classList.remove('active');
    });

    // 显示目标题目
    const targetQuestion = document.getElementById(`question-${index}`);
    if (targetQuestion) {
      targetQuestion.classList.add('active');
      state.currentQuestionIndex = index;

      // 聚焦到答案输入框
      const textarea = document.getElementById(`answer-${index}`);
      if (textarea) {
        textarea.focus();
      }
    }
  }

  /**
   * 保存答案
   */
  window.saveAnswer = function(index, value) {
    state.answers[index] = value;
    updateProgress();
  };

  /**
   * 上一题
   */
  window.prevQuestion = function() {
    if (state.currentQuestionIndex > 0) {
      showQuestion(state.currentQuestionIndex - 1);
    }
  };

  /**
   * 下一题
   */
  window.nextQuestion = function() {
    if (state.currentQuestionIndex < state.questions.length - 1) {
      showQuestion(state.currentQuestionIndex + 1);
    }
  };

  /**
   * 更新答题进度
   */
  function updateProgress() {
    const answeredCount = state.answers.filter(a => a.trim().length > 0).length;
    const totalCount = state.questions.length;
    const progress = (answeredCount / totalCount) * 100;

    document.getElementById('answered-count').textContent = answeredCount;
    document.getElementById('progress-fill').style.width = `${progress}%`;
  }

  /**
   * 启动计时器
   */
  function startTimer() {
    state.startTime = new Date();

    state.timerInterval = setInterval(() => {
      const now = new Date();
      const diff = Math.floor((now - state.startTime) / 1000);

      const hours = Math.floor(diff / 3600);
      const minutes = Math.floor((diff % 3600) / 60);
      const seconds = diff % 60;

      document.getElementById('exam-timer').textContent =
        `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }, 1000);
  }

  /**
   * 提交试卷
   */
  window.submitExam = async function() {
    // 检查是否有未作答的题目
    const unansweredCount = state.answers.filter(a => a.trim().length === 0).length;

    if (unansweredCount > 0) {
      if (!confirm(`还有 ${unansweredCount} 道题未作答，确定要提交吗？`)) {
        return;
      }
    }

    try {
      const response = await axios.post(`${API_BASE}/records/submit`, {
        seedCode: state.currentExam.seedCode,
        studentName: state.currentExam.studentName,
        answers: state.answers
      });

      if (response.data.success) {
        // 停止计时器
        clearInterval(state.timerInterval);

        // 显示结果
        showExamResult(response.data.data);
      }
    } catch (error) {
      showToast(error.response?.data?.message || '提交失败', 'error');
    }
  };

  /**
   * 显示考试结果
   */
  function showExamResult(result) {
    document.getElementById('exam-taking').style.display = 'none';
    document.getElementById('exam-result').style.display = 'block';

    document.getElementById('result-score').textContent = result.totalScore;

    // 显示详细结果
    const detailsDiv = document.getElementById('result-details');
    detailsDiv.innerHTML = `
      <h4>答题详情</h4>
      <div class="result-summary">
        <p>答对: ${result.summary.correctCount} 题</p>
        <p>部分正确: ${result.summary.partialCount} 题</p>
        <p>错误: ${result.summary.wrongCount} 题</p>
      </div>
    `;
  }

  /**
   * 重置考试状态
   */
  window.resetExam = function() {
    state.currentExam = null;
    state.questions = [];
    state.answers = [];
    state.currentQuestionIndex = 0;

    document.getElementById('exam-result').style.display = 'none';
    document.getElementById('exam-login').style.display = 'block';
    document.getElementById('exam-login-form').reset();

    showPage('home');
  };

  // ==================== 管理员功能 ====================

  /**
   * 管理员登录
   */
  document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const password = document.getElementById('admin-password').value;

    try {
      const response = await axios.post(`${API_BASE}/admin/login`, { password });

      if (response.data.success) {
        state.adminToken = password;

        document.getElementById('admin-login').style.display = 'none';
        document.getElementById('admin-panel').style.display = 'grid';

        // 加载管理员数据
        loadAdminData();
      }
    } catch (error) {
      showToast(error.response?.data?.message || '登录失败', 'error');
    }
  });

  /**
   * 管理员退出登录
   */
  window.adminLogout = function() {
    state.adminToken = null;
    document.getElementById('admin-panel').style.display = 'none';
    document.getElementById('admin-login').style.display = 'block';
    document.getElementById('admin-login-form').reset();
    showToast('已退出管理员登录', 'success');
  };

  /**
   * 加载管理员面板数据
   */
  function loadAdminData() {
    loadDashboardStats();
    loadBankList();
    loadRecords();
  }

  /**
   * 切换管理员面板
   */
  document.querySelectorAll('.sidebar-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      // 更新按钮状态
      document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // 切换面板
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      const targetPanel = document.getElementById(`panel-${btn.dataset.panel}`);
      if (targetPanel) {
        targetPanel.classList.add('active');
      }

      // 加载对应数据
      switch (btn.dataset.panel) {
        case 'dashboard':
          loadDashboardStats();
          break;
        case 'questions':
          loadBankList();
          loadFormatGuide();
          break;
        case 'generate':
          loadGenerateBanks();
          break;
        case 'records':
          loadRecords();
          break;
      }
    });
  });

  /**
   * 切换标签页
   */
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      // 更新按钮状态
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // 切换内容
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      const targetTab = document.getElementById(`tab-${btn.dataset.tab}`);
      if (targetTab) {
        targetTab.classList.add('active');
      }
    });
  });

  /**
   * 加载仪表板统计
   */
  function loadDashboardStats() {
    axios.get(`${API_BASE}/stats`)
      .then(response => {
        if (response.data.success) {
          const stats = response.data.data;
          const container = document.getElementById('dashboard-stats');

          container.innerHTML = `
            <div class="hero-stats">
              <div class="stat-card">
                <i class="fas fa-book"></i>
                <span>${stats.questionCount || 0}</span>
                <p>题目总数</p>
              </div>
              <div class="stat-card">
                <i class="fas fa-folder"></i>
                <span>${stats.bankCount || 0}</span>
                <p>题库数量</p>
              </div>
              <div class="stat-card">
                <i class="fas fa-file-alt"></i>
                <span>${stats.examCount || 0}</span>
                <p>试卷数量</p>
              </div>
              <div class="stat-card">
                <i class="fas fa-clipboard-list"></i>
                <span>${stats.recordCount || 0}</span>
                <p>考试记录</p>
              </div>
            </div>
          `;
        }
      })
      .catch(error => console.error('加载统计失败:', error));
  }

  /**
   * 加载题库列表
   */
  function loadBankList() {
    axios.get(`${API_BASE}/questions/banks`, {
      headers: { 'x-admin-password': state.adminToken }
    })
    .then(response => {
      if (response.data.success) {
        const banks = response.data.data;

        // 更新datalist
        const datalistOptions = banks.map(b => `<option value="${b.name}">`).join('');
        document.getElementById('bank-list').innerHTML = datalistOptions;
        document.getElementById('bank-list2').innerHTML = datalistOptions;

        // 更新题库管理列表
        const container = document.getElementById('bank-list-container');
        if (banks.length === 0) {
          container.innerHTML = '<p style="text-align: center; color: var(--text-muted);">暂无题库，请先添加题目</p>';
        } else {
          container.innerHTML = banks.map(bank => `
            <div class="bank-item">
              <div class="bank-info">
                <h4>${bank.name}</h4>
                <div class="bank-stats">
                  填空题: ${bank.fillBlankCount} | 简答题: ${bank.shortAnswerCount} | 总计: ${bank.totalCount}
                </div>
              </div>
              <div class="bank-actions">
                <button class="btn btn-danger" onclick="deleteBank('${bank.name}')">
                  <i class="fas fa-trash"></i> 删除
                </button>
              </div>
            </div>
          `).join('');
        }
      }
    })
    .catch(error => console.error('加载题库失败:', error));
  }

  /**
   * 加载格式说明
   */
  function loadFormatGuide() {
    axios.get(`${API_BASE}/upload/format-guide`)
      .then(response => {
        if (response.data.success) {
          const container = document.getElementById('format-guide');

          container.innerHTML = `
            <p><strong>填空题格式：</strong></p>
            <code>填空题：题目内容________
答案：标准答案</code>

            <p><strong>简答题格式：</strong></p>
            <code>简答题：题目内容
答案：完整答案
关键词：关键词1；关键词2；关键词3</code>

            <p style="margin-top: 10px; color: var(--text-muted);">
              <i class="fas fa-info-circle"></i> 注意：题目必须以"填空题："或"简答题："开头，答案必须以"答案："开头
            </p>
          `;
        }
      })
      .catch(error => console.error('加载格式说明失败:', error));
  }

  /**
   * 文件上传处理
   */
  document.getElementById('upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const bankName = document.getElementById('upload-bank-name').value.trim();
    const fileInput = document.getElementById('upload-file');
    const file = fileInput.files[0];

    if (!bankName) {
      showToast('请输入题库名称', 'error');
      return;
    }

    if (!file) {
      showToast('请选择要上传的文件', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('bankName', bankName);

    try {
      const response = await axios.post(`${API_BASE}/upload/questions`, formData, {
        headers: {
          'x-admin-password': state.adminToken,
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.success) {
        showToast(response.data.message, 'success');
        document.getElementById('upload-form').reset();
        loadBankList();
      }
    } catch (error) {
      showToast(error.response?.data?.message || '上传失败', 'error');
    }
  });

  /**
   * 手动添加题目
   */
  document.getElementById('manual-question-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = {
      bankName: document.getElementById('manual-bank-name').value.trim(),
      type: document.getElementById('manual-question-type').value,
      question: document.getElementById('manual-question-text').value.trim(),
      answer: document.getElementById('manual-answer').value.trim(),
      keywords: document.getElementById('manual-keywords').value.trim()
    };

    try {
      const response = await axios.post(`${API_BASE}/questions`, data, {
        headers: { 'x-admin-password': state.adminToken }
      });

      if (response.data.success) {
        showToast('题目添加成功', 'success');
        document.getElementById('manual-question-form').reset();
        loadBankList();
      }
    } catch (error) {
      showToast(error.response?.data?.message || '添加失败', 'error');
    }
  });

  // 题目类型切换时显示/隐藏关键词输入
  document.getElementById('manual-question-type').addEventListener('change', (e) => {
    const keywordsGroup = document.getElementById('keywords-group');
    keywordsGroup.style.display = e.target.value === 'short_answer' ? 'block' : 'none';
  });

  /**
   * 删除题库
   */
  window.deleteBank = async function(bankName) {
    if (!confirm(`确定要删除题库"${bankName}"吗？此操作不可恢复！`)) {
      return;
    }

    try {
      const response = await axios.delete(`${API_BASE}/questions/bank/${encodeURIComponent(bankName)}`, {
        headers: { 'x-admin-password': state.adminToken }
      });

      if (response.data.success) {
        showToast(response.data.message, 'success');
        loadBankList();
      }
    } catch (error) {
      showToast(error.response?.data?.message || '删除失败', 'error');
    }
  };

  /**
   * 加载生成试卷的题库列表
   */
  function loadGenerateBanks() {
    axios.get(`${API_BASE}/questions/banks`, {
      headers: { 'x-admin-password': state.adminToken }
    })
    .then(response => {
      if (response.data.success) {
        const banks = response.data.data;
        const container = document.getElementById('generate-bank-list');

        if (banks.length === 0) {
          container.innerHTML = '<p style="color: var(--text-muted);">暂无题库，请先添加题目</p>';
        } else {
          container.innerHTML = banks.map(bank => `
            <label class="bank-checkbox">
              <input type="checkbox" value="${bank.name}" onchange="this.parentElement.classList.toggle('checked', this.checked)">
              ${bank.name}
            </label>
          `).join('');
        }
      }
    })
    .catch(error => console.error('加载题库失败:', error));
  }

  /**
   * 生成试卷
   */
  window.generateExam = async function() {
    const checkboxes = document.querySelectorAll('#generate-bank-list input[type="checkbox"]:checked');
    const bankNames = Array.from(checkboxes).map(cb => cb.value);

    if (bankNames.length === 0) {
      showToast('请至少选择一个题库', 'error');
      return;
    }

    try {
      const response = await axios.post(`${API_BASE}/exams/generate`, { bankNames }, {
        headers: { 'x-admin-password': state.adminToken }
      });

      if (response.data.success) {
        showToast('试卷生成成功！', 'success');

        // 显示生成的试卷
        const exam = response.data.data;
        const container = document.getElementById('generated-exams');

        const examCard = document.createElement('div');
        examCard.className = 'exam-card';
        examCard.innerHTML = `
          <div class="exam-card-header">
            <div>
              <h4>新生成试卷</h4>
              <p>题库: ${exam.questionBanks.join(', ')}</p>
            </div>
            <div class="seed-code">${exam.seedCode}</div>
          </div>
          <p>填空题: ${exam.fillBlankCount} | 简答题: ${exam.shortAnswerCount}</p>
        `;

        container.insertBefore(examCard, container.firstChild);
      }
    } catch (error) {
      showToast(error.response?.data?.message || '生成失败', 'error');
    }
  };

  /**
   * 加载考试记录
   */
  function loadRecords() {
    const search = document.getElementById('record-search')?.value || '';
    axios.get(`${API_BASE}/records`, {
      headers: { 'x-admin-password': state.adminToken },
      params: { studentName: search }
    })
    .then(response => {
      if (response.data.success) {
        const records = response.data.data;
        const container = document.getElementById('records-list');

        if (records.length === 0) {
          container.innerHTML = '<p style="text-align: center; color: var(--text-muted);">暂无考试记录</p>';
          return;
        }

        container.innerHTML = records.map(record => `
          <div class="record-card">
            <div class="record-info">
              <h4>${record.studentName}</h4>
              <div class="record-meta">
                种子码: ${record.seedCode}<br>
                提交时间: ${new Date(record.submittedAt).toLocaleString('zh-CN')}
              </div>
            </div>
            <div class="record-score">
              <div class="score">${record.finalScore}</div>
              <small>/ 100</small>
              <button class="btn btn-secondary" style="margin-top: 10px;" onclick="viewRecordDetail(${record.id})">
                <i class="fas fa-eye"></i> 详情
              </button>
            </div>
          </div>
        `).join('');
      }
    })
    .catch(error => console.error('加载记录失败:', error));
  }

  /**
   * 查看考试记录详情
   */
  window.viewRecordDetail = async function(recordId) {
    try {
      const response = await axios.get(`${API_BASE}/records/${recordId}`, {
        headers: { 'x-admin-password': state.adminToken }
      });

      if (response.data.success) {
        const record = response.data.data;

        let content = `
          <div style="margin-bottom: 20px;">
            <p><strong>学生:</strong> ${record.studentName}</p>
            <p><strong>种子码:</strong> ${record.seedCode}</p>
            <p><strong>总分:</strong> ${record.finalScore} / 100</p>
            ${record.hasManualAdjustments ? '<p style="color: var(--warning);"><i class="fas fa-edit"></i> 已手动调整分数</p>' : ''}
          </div>
          <div style="max-height: 400px; overflow-y: auto;">
        `;

        record.questions.forEach((q, index) => {
          const typeLabel = q.questionType === 'fill_blank' ? '填空题' : '简答题';
          const maxScore = q.questionType === 'fill_blank' ? 2 : 10;

          content += `
            <div style="padding: 15px; background: var(--bg-light); border-radius: var(--radius); margin-bottom: 10px;">
              <p><strong>第${index + 1}题 (${typeLabel})</strong> - 得分: ${q.score}/${maxScore}</p>
              <p style="color: var(--text-secondary); margin: 5px 0;">${q.questionText}</p>
              <p><strong>学生答案:</strong> ${q.studentAnswer || '(未作答)'}</p>
              <p><strong>正确答案:</strong> ${q.correctAnswer}</p>
              ${q.manuallyAdjusted ? '<span style="color: var(--warning);"><i class="fas fa-edit"></i> 已手动批改</span>' : ''}
            </div>
          `;
        });

        content += '</div>';

        showModal('考试详情', content, [{
          text: '关闭',
          class: 'btn-secondary',
          onclick: 'closeModal()'
        }]);
      }
    } catch (error) {
      showToast(error.response?.data?.message || '加载详情失败', 'error');
    }
  };

  // ==================== 通用功能 ====================

  /**
   * 显示提示框
   */
  function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type} show`;

    setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  }

  /**
   * 显示模态框
   */
  function showModal(title, content, buttons = []) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = content;

    const footer = document.getElementById('modal-footer');
    footer.innerHTML = buttons.map(btn => `
      <button class="btn ${btn.class || 'btn-secondary'}" onclick="${btn.onclick}">
        ${btn.text}
      </button>
    `).join('');

    document.getElementById('modal').style.display = 'flex';
  }

  /**
   * 关闭模态框
   */
  window.closeModal = function() {
    document.getElementById('modal').style.display = 'none';
  };

  // 点击模态框外部关闭
  document.getElementById('modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') {
      closeModal();
    }
  });

  // ESC键关闭模态框
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
    }
  });
});

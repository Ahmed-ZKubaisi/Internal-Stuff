const TOPICS = { end1: 'End 1', end2: 'End 2', end3: 'End 3' };
const STORAGE_KEY = 'medquiz_excluded';
const LANGUAGE_KEY = 'medquiz_language';

const translations = {
  en: {
    badge: 'Clinical review',
    title: 'MedQuiz',
    subtitle: 'A simple set of past-end exam MCQs for med students and friends.',
    start: 'Start quiz',
    language: 'Language',
    included: 'Included banks',
    options: 'Session options',
    randomize: 'Randomize questions',
    limit: 'Limit',
    hint: 'You can skip a question next time and it will be removed from future sessions.',
    menu: 'Menu',
    question: 'Question',
    of: 'of',
    skip: 'Skip this question next time',
    sessionComplete: 'Session complete!',
    total: 'Total',
    correct: 'Correct',
    wrong: 'Wrong',
    review: 'Review wrong answers now?',
    noBanks: 'Please start a fresh quiz session.',
    noQuestions: 'No questions were available for the selected banks.',
    noSelection: 'It includes a collection of previous MCQs from End exams.'
  },
  ar: {
    badge: 'مراجعة سريرية',
    title: 'مد كيوز',
    subtitle: 'مجموعة بسيطة من أسئلة MCQ من امتحانات End للطلبة والأصدقاء.',
    start: 'ابدأ الاختبار',
    language: 'اللغة',
    included: 'البنوك المضمّنة',
    options: 'خيارات الجلسة',
    randomize: 'ترتيب الأسئلة عشوائيًا',
    limit: 'الحد',
    hint: 'يمكنك تخطي سؤال في المرة القادمة وسيتم إزالته من الجلسات المستقبلية.',
    menu: 'القائمة',
    question: 'السؤال',
    of: 'من',
    skip: 'تخطي هذا السؤال في المرة القادمة',
    sessionComplete: 'انتهت الجلسة!',
    total: 'الإجمالي',
    correct: 'الصحيح',
    wrong: 'الخاطئ',
    review: 'هل تريد مراجعة الأسئلة الخاطئة الآن؟',
    noBanks: 'يرجى بدء جلسة اختبار جديدة.',
    noQuestions: 'لا توجد أسئلة متاحة في البنوك المختارة.',
    noSelection: 'تتضمن مجموعة من أسئلة MCQ السابقة من امتحانات End.'
  }
};

const state = {
  mode: 'mcq',
  randomize: true,
  limit: 0,
  selectedTopics: Object.keys(TOPICS),
  pool: [],
  idx: 0,
  current: null,
  wrong: [],
  markExcl: false,
  answered: false,
  excluded: new Set(),
  currentView: 'menu',
  language: 'en'
};

function t(key) {
  return (translations[state.language] && translations[state.language][key]) || translations.en[key] || key;
}

function hashQuestion(q) {
  const seed = `${q.q || ''}|${q.a || ''}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function loadExcluded() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

function loadLanguage() {
  try {
    const raw = localStorage.getItem(LANGUAGE_KEY);
    return raw === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

function saveExcluded() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.excluded]));
}

function saveLanguage() {
  localStorage.setItem(LANGUAGE_KEY, state.language);
}

function applyLanguage() {
  document.documentElement.lang = state.language;
  document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  document.title = state.language === 'ar' ? 'مد كيوز' : 'MedQuiz';
}

async function loadQuestions(topic) {
  const url = `MedQuiz/${topic}/questions.json`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return data.filter((q) => q && q.q && q.a);
}

function renderApp() {
  const app = document.getElementById('app');
  applyLanguage();

  if (state.currentView === 'menu') {
    app.innerHTML = `
      <div class="card hero-card">
        <header class="hero-header">
          <div>
            <div class="badge">${t('badge')}</div>
            <h1>${t('title')}</h1>
          </div>
          <div class="hero-actions">
            <button class="btn-secondary" id="langBtn">${state.language === 'en' ? 'العربية' : 'English'}</button>
            <button class="btn-primary" id="startBtn">${t('start')}</button>
          </div>
        </header>

        <div class="info-grid">
          <div class="info-card">
            <h3>${t('included')}</h3>
            <div class="chip-row">
              ${Object.entries(TOPICS).map(([key, label]) => `<span class="chip">${label}</span>`).join('')}
            </div>
            <p class="small">${t('noSelection')}</p>
          </div>

          <div class="info-card">
            <h3>${t('options')}</h3>
            <label class="toggle-item">
              <input type="checkbox" id="randomize" ${state.randomize ? 'checked' : ''} />
              <span>${t('randomize')}</span>
            </label>
            <label class="toggle-item">
              <span>${t('limit')}</span>
              <input type="number" id="limit" min="0" value="${state.limit}" />
            </label>
          </div>
        </div>

        <p class="small">${t('hint')}</p>
        <div class="footer-credit">Website by Ahmed Zeyad Al-Kubaisi</div>
      </div>
    `;

    document.getElementById('startBtn').onclick = startSession;
    document.getElementById('langBtn').onclick = () => {
      state.language = state.language === 'en' ? 'ar' : 'en';
      saveLanguage();
      renderApp();
    };
    document.getElementById('randomize').onchange = (e) => {
      state.randomize = e.target.checked;
    };
    document.getElementById('limit').onchange = (e) => {
      state.limit = Number(e.target.value || 0);
    };
    return;
  }

  if (state.currentView === 'quiz') {
    app.innerHTML = `
      <div class="card question-card">
        <header class="quiz-header">
          <div>
            <div class="badge">MCQ</div>
            <h2>${t('question')} ${state.idx}/${state.pool.length}</h2>
          </div>
          <button class="btn-danger" id="menuBtn">${t('menu')}</button>
        </header>

        <div class="progress-bar" aria-hidden="true">
          <div class="progress-fill" style="width:${(state.idx / Math.max(state.pool.length, 1)) * 100}%"></div>
        </div>

        <div class="question-text">${state.current.q}</div>
        <div id="options"></div>
        <div class="row" style="margin-top:12px">
          <label class="checkbox-item"><input type="checkbox" id="skipBox" ${state.markExcl ? 'checked' : ''} /> <span>${t('skip')}</span></label>
        </div>
      </div>
    `;

    document.getElementById('menuBtn').onclick = () => {
      state.currentView = 'menu';
      renderApp();
    };

    const skipBox = document.getElementById('skipBox');
    if (skipBox) {
      skipBox.onchange = (e) => {
        state.markExcl = e.target.checked;
      };
    }

    renderMCQ();
  }
}

function renderMCQ() {
  const optionsEl = document.getElementById('options');
  if (!optionsEl) return;
  const correct = state.current.a;
  const wrong = (state.current.wrong || []).slice(0, 3);
  const options = [correct, ...wrong].sort(() => Math.random() - 0.5);
  optionsEl.innerHTML = options.map((opt) => `
    <button class="option-btn" data-option="${opt}">${opt}</button>
  `).join('');
  optionsEl.querySelectorAll('button').forEach((btn) => {
    btn.onclick = () => answerMCQ(btn, btn.getAttribute('data-option'));
  });
}

function answerMCQ(btn, chosen) {
  if (state.answered) return;
  state.answered = true;
  const correct = state.current.a;
  const buttons = document.querySelectorAll('.option-btn');
  buttons.forEach((b) => {
    const opt = b.getAttribute('data-option');
    if (opt === correct) {
      b.classList.add('correct');
    } else if (opt === chosen) {
      b.classList.add('wrong');
    }
    b.disabled = true;
  });
  if (chosen !== correct) {
    state.wrong.push(state.current);
  }
  window.setTimeout(nextQuestion, 1200);
}

function nextQuestion() {
  if (state.markExcl && state.current) {
    state.excluded.add(hashQuestion(state.current));
    saveExcluded();
  }
  state.markExcl = false;
  state.answered = false;

  if (state.idx >= state.pool.length) {
    finishSession();
    return;
  }

  state.current = state.pool[state.idx];
  state.idx += 1;
  renderApp();
}

async function startSession() {
  const selected = state.selectedTopics;
  if (!selected.length) {
    alert(t('noBanks'));
    return;
  }

  const pool = [];
  const seen = new Set();
  for (const topic of selected) {
    const questions = await loadQuestions(topic);
    for (const q of questions) {
      const h = hashQuestion(q);
      if (!state.excluded.has(h) && !seen.has(h)) {
        seen.add(h);
        pool.push(q);
      }
    }
  }

  if (!pool.length) {
    alert(t('noQuestions'));
    return;
  }

  if (state.randomize) pool.sort(() => Math.random() - 0.5);
  if (state.limit > 0 && state.limit < pool.length) pool.splice(state.limit);

  state.pool = pool;
  state.idx = 0;
  state.wrong = [];
  state.current = null;
  state.currentView = 'quiz';
  nextQuestion();
}

function finishSession() {
  const total = state.pool.length;
  const wrong = state.wrong.length;
  const right = total - wrong;
  const summary = `${t('sessionComplete')}\n\n${t('total')}: ${total}\n${t('correct')}: ${right}\n${t('wrong')}: ${wrong}`;
  const review = confirm(`${summary}\n\n${t('review')}`);
  if (review && state.wrong.length) {
    state.pool = [...state.wrong, ...state.pool.filter((q) => !state.wrong.includes(q))];
    state.wrong = [];
    state.idx = 0;
    state.currentView = 'quiz';
    nextQuestion();
  } else {
    state.currentView = 'menu';
    renderApp();
  }
}

function init() {
  state.language = loadLanguage();
  state.excluded = loadExcluded();
  renderApp();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(console.error);
    });
  }
}

init();

const TOPICS = { end1: 'End 1', end2: 'End 2', end3: 'End 3' };
const STORAGE_KEY = 'medquiz_excluded';

const state = {
  mode: 'flashcard',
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
  currentView: 'menu'
};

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

function saveExcluded() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.excluded]));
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
  if (state.currentView === 'menu') {
    app.innerHTML = `
      <div class="card">
        <header>
          <div>
            <div class="badge">Clinical Review</div>
            <h1>MedQuiz</h1>
          </div>
          <button class="btn-primary" id="startBtn">Start</button>
        </header>

        <div class="toggle-row">
          <button class="${state.mode === 'flashcard' ? 'btn-primary' : ''}" data-mode="flashcard">Flashcard</button>
          <button class="${state.mode === 'mcq' ? 'btn-primary' : ''}" data-mode="mcq">MCQ</button>
        </div>

        <div class="checkbox-list" id="topics"></div>

        <div class="row">
          <label><input type="checkbox" id="randomize" ${state.randomize ? 'checked' : ''} /> Randomize</label>
          <label>Limit <input type="number" id="limit" min="0" value="${state.limit}" style="width:70px" /></label>
        </div>

        <p class="small">Tap “Skip this question next time” to exclude it from future sessions.</p>
      </div>
    `;

    const topicsEl = document.getElementById('topics');
    topicsEl.innerHTML = Object.entries(TOPICS).map(([key, label]) => `
      <label class="checkbox-item">
        <input type="checkbox" value="${key}" ${state.selectedTopics.includes(key) ? 'checked' : ''} />
        <span>${label}</span>
      </label>
    `).join('');

    document.getElementById('startBtn').onclick = startSession;
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.onclick = () => {
        state.mode = btn.getAttribute('data-mode');
        renderApp();
      };
    });
    document.getElementById('randomize').onchange = (e) => {
      state.randomize = e.target.checked;
    };
    document.getElementById('limit').onchange = (e) => {
      state.limit = Number(e.target.value || 0);
    };
    topicsEl.querySelectorAll('input').forEach((cb) => {
      cb.onchange = () => {
        const values = [...topicsEl.querySelectorAll('input:checked')].map((x) => x.value);
        state.selectedTopics = values;
      };
    });
    return;
  }

  if (state.currentView === 'quiz') {
    app.innerHTML = `
      <div class="card question-card">
        <header>
          <div>
            <div class="badge">${state.mode === 'flashcard' ? 'Flashcard' : 'MCQ'}</div>
            <h2>Question ${state.idx}/${state.pool.length}</h2>
          </div>
          <button class="btn-danger" id="menuBtn">Menu</button>
        </header>
        <div class="question-text">${state.current.q}</div>
        ${state.mode === 'flashcard' ? `
          <div class="answer-box" id="answerBox">${state.revealed ? state.current.a : ''}</div>
          <div class="row">
            <label><input type="checkbox" id="skipBox" ${state.markExcl ? 'checked' : ''} /> Skip this question next time</label>
          </div>
          <div class="row" style="margin-top:12px">
            <button class="btn-primary" id="actionBtn">${state.revealed ? 'Next' : 'Reveal Answer'}</button>
          </div>
        ` : `
          <div id="options"></div>
          <div class="row" style="margin-top:10px">
            <label><input type="checkbox" id="skipBox" ${state.markExcl ? 'checked' : ''} /> Skip this question next time</label>
          </div>
        `}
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

    if (state.mode === 'flashcard') {
      const actionBtn = document.getElementById('actionBtn');
      actionBtn.onclick = () => {
        if (!state.revealed) {
          state.revealed = true;
          renderApp();
        } else {
          nextQuestion();
        }
      };
    } else {
      renderMCQ();
    }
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
  state.revealed = false;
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
    alert('Please select at least one question bank.');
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
    alert('No questions found for the selected banks.');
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
  const summary = `Session complete!\n\nTotal: ${total}\nCorrect: ${right}\nWrong: ${wrong}`;
  const review = confirm(`${summary}\n\nReview wrong answers now?`);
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
  state.excluded = loadExcluded();
  renderApp();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(console.error);
    });
  }
}

init();

(function () {
  'use strict';

  const screens = {};
  let currentScreen = 'home';

  function $(id) { return document.getElementById(id); }

  function showScreen(id) {
    Object.keys(screens).forEach(key => {
      screens[key].classList.toggle('active', key === id);
    });
    currentScreen = id;
  }

  // Initialize screens
  ['home', 'wordbook', 'wordbook-select', 'game-screen', 'chat-screen'].forEach(id => {
    screens[id] = $(id);
  });

  // ---- Home Screen ----
  function renderHome() {
    const count = Wordbook.count();
    $('wordbook-count').textContent = count;
    showScreen('home');
  }

  // ---- Wordbook View ----
  function renderWordbook() {
    const words = Wordbook.getAll();
    const container = $('wordbook-list');
    const empty = $('wordbook-empty');

    if (words.length === 0) {
      container.style.display = 'none';
      empty.style.display = 'block';
      $('wordbook-start-btn').disabled = true;
      return;
    }
    container.style.display = 'grid';
    empty.style.display = 'none';
    $('wordbook-start-btn').disabled = false;

    container.innerHTML = words.map(w => `
      <div class="word-card" data-en="${w.en}">
        <div class="word-card-en">${w.en}</div>
        <div class="word-card-cn">${w.cn}</div>
        <button class="word-card-remove" data-en="${w.en}">✕</button>
      </div>
    `).join('');

    container.querySelectorAll('.word-card-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        Wordbook.remove(btn.dataset.en);
        renderWordbook();
        updateNavCounts();
      });
    });
  }

  // ---- Word Selection ----
  function renderWordSelect() {
    const book = Wordbook.getAll();
    const container = $('word-select-list');
    const searchVal = ($('word-search')?.value || '').toLowerCase();
    const catFilter = $('word-category-filter')?.value || 'all';

    let filtered = IELTS_WORDS;
    if (catFilter !== 'all') {
      filtered = filtered.filter(w => w.category === catFilter);
    }
    if (searchVal) {
      filtered = filtered.filter(w =>
        w.en.toLowerCase().includes(searchVal) ||
        w.cn.includes(searchVal)
      );
    }

    const categories = [...new Set(IELTS_WORDS.map(w => w.category))];
    const catFilterEl = $('word-category-filter');
    if (catFilterEl) {
      const current = catFilterEl.value;
      catFilterEl.innerHTML = '<option value="all">All Categories</option>' +
        categories.map(c => `<option value="${c}">${c.charAt(0).toUpperCase() + c.slice(1)}</option>`).join('');
      catFilterEl.value = current;
    }

    container.innerHTML = filtered.map(w => {
      const inBook = book.some(b => b.en === w.en);
      return `
        <div class="word-select-item ${inBook ? 'selected' : ''}" data-en="${w.en}">
          <div class="word-select-info">
            <span class="word-select-en">${w.en}</span>
            <span class="word-select-cn">${w.cn}</span>
          </div>
          <div class="word-select-cat">${w.category}</div>
          <button class="word-select-toggle ${inBook ? 'remove' : 'add'}">
            ${inBook ? '✓' : '+'}
          </button>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.word-select-toggle').forEach(btn => {
      const item = btn.closest('.word-select-item');
      const en = item.dataset.en;
      btn.addEventListener('click', () => {
        const word = IELTS_WORDS.find(w => w.en === en);
        Wordbook.toggle(word);
        renderWordSelect();
        updateNavCounts();
      });
    });

    $('selected-count').textContent = Wordbook.count();
  }

  // ---- Game Screen ----
  function startGame(mode) {
    const words = Wordbook.getAll();
    if (words.length === 0) {
      alert('Please add words to your wordbook first!');
      return;
    }

    showScreen('game-screen');
    $('question-overlay').classList.remove('active');
    $('gameover-overlay').classList.remove('active');
    $('game-start-info').classList.add('active');

    setTimeout(() => {
      $('game-start-info').classList.remove('active');
      Game.init($('game-canvas'), handleGameEvent);
      Game.start(mode, words);
    }, 1500);
  }

  function handleGameEvent(type, data) {
    if (type === 'question') {
      showQuestion(data);
    } else if (type === 'gameover') {
      showGameOver(data);
    } else if (type === 'answered') {
      $('question-overlay').classList.remove('active');
    }
  }

  function showQuestion(q) {
    const overlay = $('question-overlay');
    const promptEl = $('question-prompt');
    const optionsEl = $('question-options');
    const modeLabel = Game.mode === 'en2cn' ? 'English → 中文' : '中文 → English';

    $('question-mode').textContent = modeLabel;
    promptEl.textContent = q.prompt;
    optionsEl.innerHTML = '';

    q.options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'question-option';
      btn.textContent = opt;
      btn.addEventListener('click', () => {
        // Disable all buttons
        optionsEl.querySelectorAll('.question-option').forEach(b => b.disabled = true);
        // Highlight correct/wrong
        if (opt === q.answer) {
          btn.classList.add('correct');
        } else {
          btn.classList.add('wrong');
          // Show correct answer
          optionsEl.querySelectorAll('.question-option').forEach(b => {
            if (b.textContent === q.answer) b.classList.add('correct');
          });
        }
        setTimeout(() => {
          Game.answerQuestion(opt);
          overlay.classList.remove('active');
        }, 200);
      });
      optionsEl.appendChild(btn);
    });

    overlay.classList.add('active');

    // Reset timer bar
    const fill = $('question-timer-fill');
    if (fill) fill.style.width = '100%';
  }

  // Update question timer bar every frame during question
  function updateQuestionTimer() {
    const fill = $('question-timer-fill');
    if (!fill) return;
    const q = Game.getQuestion();
    if (q && q.timeLeft !== undefined) {
      const pct = (q.timeLeft / 900) * 100;
      fill.style.width = Math.max(0, pct) + '%';
    }
  }

  // Hook into game loop for timer updates
  const origGameLoop = Game.gameLoop;
  Game.gameLoop = function() {
    origGameLoop.call(Game);
    if (Game.state === 'question') updateQuestionTimer();
  };

  function showGameOver(data) {
    $('gameover-overlay').classList.add('active');
    $('final-score').textContent = data.score;
    $('final-score-dup').textContent = data.score;
    $('final-distance').textContent = data.distance;
    $('final-learned').textContent = `${data.learned}/${data.total}`;

    // Points breakdown
    const pts = data.points || { distance: 0, catch: 0, answer: 0, comboBonus: 0 };
    $('breakdown-distance').textContent = pts.distance;
    $('breakdown-catch').textContent = pts.catch;
    $('breakdown-answer').textContent = pts.answer;
    $('breakdown-combo').textContent = pts.comboBonus;

    const pct = data.total > 0 ? Math.round(data.learned / data.total * 100) : 0;
    const msg = pct >= 80 ? 'SpongeBob is proud of you! 🌟' :
               pct >= 50 ? 'Good job, keep practicing! 💪' :
               'Keep trying, you\'ll get better! 🧽';
    $('final-message').textContent = msg;

    Game.stop();
  }

  // ---- Navigation ----
  function updateNavCounts() {
    $('nav-count').textContent = Wordbook.count();
    $('selected-count').textContent = Wordbook.count();
    $('wordbook-count').textContent = Wordbook.count();
  }

  // ---- Event Listeners ----
  document.addEventListener('DOMContentLoaded', () => {
    // Navigation
    $('nav-home').addEventListener('click', renderHome);
    $('nav-wordbook').addEventListener('click', () => { renderWordbook(); showScreen('wordbook'); });
    $('nav-add').addEventListener('click', () => { renderWordSelect(); showScreen('wordbook-select'); });

    // Home buttons
    $('start-en2cn').addEventListener('click', () => startGame('en2cn'));
    $('start-cn2en').addEventListener('click', () => startGame('cn2en'));

    // Wordbook buttons
    $('wordbook-start-btn').addEventListener('click', renderHome);
    $('wordbook-clear-btn').addEventListener('click', () => {
      if (confirm('Clear all words from wordbook?')) {
        Wordbook.clear();
        renderWordbook();
        updateNavCounts();
      }
    });

    // Word select
    $('word-search').addEventListener('input', renderWordSelect);
    $('word-category-filter').addEventListener('change', renderWordSelect);

    // Game Over
    $('replay-btn').addEventListener('click', () => {
      $('gameover-overlay').classList.remove('active');
      startGame(Game.mode);
    });
    $('home-btn').addEventListener('click', () => {
      $('gameover-overlay').classList.remove('active');
        Game.stop();
      renderHome();
    });

    // Chat
    SpongeBobChat.init();
    $('nav-chat').addEventListener('click', () => showScreen('chat-screen'));
    $('chat-close-btn').addEventListener('click', renderHome);

    // Audio toggle
    $('audio-toggle').addEventListener('click', () => {
      const enabled = AudioManager.toggle();
      $('audio-toggle').textContent = enabled ? '🔊' : '🔇';
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (currentScreen === 'game-screen') {
        // Handle question input with number keys
        if (Game.state === 'question') {
          const num = parseInt(e.key);
          if (num >= 1 && num <= 4) {
            const options = $('question-options');
            const btns = options.querySelectorAll('.question-option');
            if (btns[num - 1] && !btns[num - 1].disabled) {
              btns[num - 1].click();
            }
          }
        }
      }
    });

    // Initial render
    renderHome();
    updateNavCounts();

    // Add jellyfish decorations to home screen
    createHomeJellyfish();
  });

  function createHomeJellyfish() {
    const container = $('home-jellyfish');
    if (!container) return;
    for (let i = 0; i < 6; i++) {
      const j = document.createElement('div');
      j.className = 'deco-jellyfish';
      j.style.left = `${10 + Math.random() * 80}%`;
      j.style.top = `${10 + Math.random() * 70}%`;
      j.style.animationDelay = `${Math.random() * 3}s`;
      j.style.animationDuration = `${2.5 + Math.random() * 2}s`;
      j.style.fontSize = `${20 + Math.random() * 20}px`;
      j.textContent = '🪼';
      container.appendChild(j);
    }
  }
})();

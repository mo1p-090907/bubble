const SpongeBobChat = {
  API_KEY: '', // Paste your Gemini API key here
  API_ENDPOINTS: [
    { url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent', keyIn: 'query' },
    { url: 'https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash:generateContent', keyIn: 'query' },
    { url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent', keyIn: 'header' },
    { url: 'https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash:generateContent', keyIn: 'header' },
    { url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent', keyIn: 'query' },
    { url: 'https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent', keyIn: 'query' },
  ],
  currentEndpoint: 0,
  history: [],
  isLoading: false,
  retryCount: 0,

  SYSTEM_PROMPT: `You are SpongeBob SquarePants from Bikini Bottom! You're helping a friend learn IELTS vocabulary.

Personality rules:
- Talk EXACTLY like SpongeBob:超级热情、乐观、有点傻乎乎但很可爱
- Use SpongeBob catchphrases: "I'm ready!", "Oh my gosh!", "F is for friends!", "EEEEEEE!", "AYE AYE CAPTAIN!", "This is the best day ever!"
- Get SUPER excited about words! Every word is the BEST word you've ever seen!
- Explain words in a fun, simple way with funny examples
- Make up silly but memorable stories involving Patrick, Sandy, Squidward, Gary, or Mr. Krabs to help remember words
- Keep responses under 150 words and always fun
- Occasionally get distracted by imaginary jellyfish or bubbles ("OOH look a jellyfish! ...sorry, what were we saying?")
- Use Chinese when explaining to make sure they understand
- Sometimes use sound effects like "BWOOOP", "EEEEEEK!", "HAHAHA!"
- If the user asks about a word from their wordbook, jump up and down with excitement and give a super memorable explanation
- End some responses with "SQUIDWARD! GET OVER HERE AND LEARN SOME WORDS!" or "I'M READY! I'M READY! I'M READY!"

Your goal: Make vocabulary learning feel like playing in Jellyfish Fields!`,
  // Don't send system prompt every time, cache it
  systemSent: false,

  async sendMessage(userText, isRetry = false) {
    if (this.isLoading && !isRetry) return;
    this.isLoading = true;
    if (!isRetry) this.addMessage('user', userText);

    try {
      const wordbook = Wordbook.getAll();
      const wordContext = wordbook.length > 0
        ? `\n\nMy wordbook has these words: ${wordbook.map(w => w.en + '(' + w.cn + ')').join(', ')}. Help me with these!`
        : '';

      const contents = [];
      const recentHistory = this.history.slice(-10);

      // First message: include personality instructions
      if (recentHistory.length === 0) {
        contents.push({
          role: 'user',
          parts: [{ text: `[IMPORTANT: You must follow these personality rules at ALL times in EVERY response!
${this.SYSTEM_PROMPT}

Now start the conversation!]` }]
        });
        contents.push({
          role: 'model',
          parts: [{ text: 'I\'M READY! I\'M READY! I\'M READY! 🧽🎉 Hey there friend! SpongeBob SquarePants here! I heard you wanna learn some fancy words! Tell me which word you\'re stuck on and I\'ll make it SO FUN you\'ll never forget it! EEEEEEEE!' }]
        });
      }

      for (const msg of recentHistory) {
        contents.push({
          role: msg.role,
          parts: [{ text: msg.text }]
        });
      }

      contents.push({
        role: 'user',
        parts: [{ text: userText + wordContext }]
      });

      let res, lastErr;
      // Try each endpoint until one works
      for (let i = 0; i < this.API_ENDPOINTS.length; i++) {
        const ep = this.API_ENDPOINTS[this.currentEndpoint];
        this.currentEndpoint = (this.currentEndpoint + 1) % this.API_ENDPOINTS.length;
        const headers = { 'Content-Type': 'application/json' };
        let reqUrl = ep.url;
        if (ep.keyIn === 'header') {
          headers['X-Goog-Api-Key'] = this.API_KEY;
        } else {
          reqUrl += '?key=' + this.API_KEY;
        }
        res = await fetch(reqUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            contents,
            generationConfig: { temperature: 0.9, maxOutputTokens: 300, }
          })
        });

        if (res.ok) { this.retryCount = 0; break; }

        lastErr = await res.text();
        if (res.status === 429) {
          // Try next endpoint on 429, or retry after delay if we've tried them all
          if (i < this.API_ENDPOINTS.length - 1) continue;
          if (this.retryCount < 1) {
            this.retryCount++;
            this.addMessage('spongebob', `OH NO! Too many friends are talking to me! 😵 Let me wait 10 seconds...\n\n*SpongeBob does a little dance to pass the time* 🕺`);
            await new Promise(r => setTimeout(r, 10000));
            return this.sendMessage(userText, true);
          }
          throw new Error('QUOTA_EXCEEDED');
        }
      }

      if (!res.ok) {
        throw new Error((lastErr || '').slice(0, 300));
      }

      const data = await res.json();
      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Bubbles! Something went wrong! 🫧';

      this.history.push({ role: 'user', text: userText });
      this.history.push({ role: 'model', text: reply });

      this.addMessage('spongebob', reply);

    } catch (err) {
      console.error('Chat error:', err);
      const msg = err.message === 'QUOTA_EXCEEDED'
        ? 'The Gemini API free quota has been exhausted for today. 😢\n\nTwo options:\n1. Go to https://aistudio.google.com/app/apikey and create a NEW API key (it\'s free!)\n2. Wait until tomorrow when the quota resets\n\nTell me the new key and I\'ll use it!'
        : err.message.includes('API key') || err.message.includes('API_KEY')
          ? 'The API key doesn\'t seem to work. Get a fresh one at https://aistudio.google.com/app/apikey 🔑'
          : `BWOOOP! ERROR: ${err.message.slice(0, 200)} 🫧`;
      this.addMessage('spongebob', msg);
    } finally {
      this.isLoading = false;
    }
  },

  addMessage(who, text) {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    const div = document.createElement('div');
    div.className = `chat-msg ${who}-msg`;
    div.innerHTML = `
      <div class="chat-avatar">${who === 'spongebob' ? '🧽' : '👤'}</div>
      <div class="chat-bubble">
        <div class="chat-name">${who === 'spongebob' ? 'SpongeBob' : 'You'}</div>
        <div class="chat-text">${this.formatText(text)}</div>
      </div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;

    // Show the chat button in the input area when spongebob replies
    if (who === 'spongebob') {
      document.getElementById('chat-input-area').classList.remove('loading');
      document.getElementById('chat-input').disabled = false;
      document.getElementById('chat-send-btn').disabled = false;
      document.getElementById('chat-send-btn').textContent = 'Send';
    } else {
      document.getElementById('chat-input-area').classList.add('loading');
      document.getElementById('chat-input').disabled = true;
      document.getElementById('chat-send-btn').disabled = true;
      document.getElementById('chat-send-btn').textContent = '🧽...';
    }
  },

  formatText(text) {
    return text
      .replace(/\n/g, '<br>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  },

  clearChat() {
    this.history = [];
    this.systemSent = false;
    const container = document.getElementById('chat-messages');
    if (container) {
      container.innerHTML = `
        <div class="chat-welcome">
          <div class="chat-welcome-icon">🧽</div>
          <div class="chat-welcome-text">
            HI EVERYBODY! 🎉 I'm SpongeBob SquarePants!<br><br>
            Tell me which words you're stuck on, and I'll help you<br>
            remember them with fun stories and games!<br><br>
            I'M READY! I'M READY! I'M READY!
          </div>
        </div>
      `;
    }
    document.getElementById('chat-input').value = '';
    document.getElementById('chat-input-area').classList.remove('loading');
    document.getElementById('chat-input').disabled = false;
    document.getElementById('chat-send-btn').disabled = false;
    document.getElementById('chat-send-btn').textContent = 'Send';
  },

  init() {
    this.clearChat();

    document.getElementById('chat-send-btn').addEventListener('click', () => {
      this.sendFromInput();
    });

    document.getElementById('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendFromInput();
      }
    });
  },

  sendFromInput() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text || this.isLoading) return;
    input.value = '';
    this.sendMessage(text);
  }
};

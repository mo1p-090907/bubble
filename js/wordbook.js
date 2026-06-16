const Wordbook = {
  KEY: 'bubbles_wordbook',

  getAll() {
    const data = localStorage.getItem(this.KEY);
    return data ? JSON.parse(data) : [];
  },

  save(words) {
    localStorage.setItem(this.KEY, JSON.stringify(words));
  },

  add(word) {
    const list = this.getAll();
    if (!list.find(w => w.en === word.en)) {
      list.push(word);
      this.save(list);
    }
    return list;
  },

  remove(en) {
    const list = this.getAll().filter(w => w.en !== en);
    this.save(list);
    return list;
  },

  toggle(word) {
    const list = this.getAll();
    const idx = list.findIndex(w => w.en === word.en);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.push(word);
    }
    this.save(list);
    return list;
  },

  has(en) {
    return this.getAll().some(w => w.en === en);
  },

  count() {
    return this.getAll().length;
  },

  clear() {
    localStorage.removeItem(this.KEY);
  },
};

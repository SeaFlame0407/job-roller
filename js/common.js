/* =========================================================
 * 共用 UI：頂部導覽、音效、結果面板、錯誤提示、複製、Toast
 * ========================================================= */
(function (root) {
  'use strict';
  var D = root.FF.data, store = root.FF.store, solver = root.FF.solver;
  var doc = root.document;

  // ---------- DOM 小工具 ----------
  function h(tag, attrs, children) {
    var e = doc.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { e.style.setProperty(s, v[s]); });
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) {
      if (c == null || c === false) return;
      e.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
    });
    return e;
  }
  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---------- 音效（WebAudio 合成，無外部檔案） ----------
  var Sfx = {
    ctx: null,
    muted: false,
    ensure: function () {
      if (this.muted) return null;
      try {
        if (!this.ctx) {
          var AC = root.AudioContext || root.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { return null; }
      return this.ctx;
    },
    tone: function (freq, dur, opts) {
      var c = this.ensure(); if (!c) return;
      opts = opts || {};
      var t0 = c.currentTime + (opts.delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = opts.type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
      var vol = opts.vol == null ? 0.15 : opts.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.05);
    },
    noise: function (dur, opts) {
      var c = this.ensure(); if (!c) return;
      opts = opts || {};
      var len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = buf; f.type = 'bandpass';
      var t0 = c.currentTime + (opts.delay || 0);
      f.frequency.setValueAtTime(opts.from || 400, t0);
      f.frequency.exponentialRampToValueAtTime(opts.to || 2400, t0 + dur);
      g.gain.value = opts.vol || 0.12;
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(t0);
    },
    tick: function () { this.tone(1400, 0.04, { type: 'square', vol: 0.05 }); },
    step: function () { this.tone(520, 0.08, { type: 'triangle', vol: 0.12, to: 680 }); },
    flip: function () { this.noise(0.18, { from: 900, to: 3000, vol: 0.18 }); },
    dice: function () { for (var i = 0; i < 6; i++) this.tone(300 + Math.random() * 500, 0.04, { type: 'square', vol: 0.05, delay: i * 0.07 }); },
    whoosh: function (dur) { this.noise(dur || 1.2, { from: 200, to: 3200, vol: 0.1 }); },
    charge: function (dur) { this.tone(110, dur, { type: 'sawtooth', vol: 0.05, to: 880 }); this.whoosh(dur); },
    chime: function (role) {
      var base = { tank: 392, healer: 523.25, melee: 440, ranged: 493.88, caster: 587.33 }[role] || 440;
      var self = this;
      [1, 1.25, 1.5, 2].forEach(function (m, i) { self.tone(base * m, 0.6, { type: 'triangle', vol: 0.12, delay: i * 0.09 }); });
    },
    fanfare: function () {
      var self = this;
      [523, 659, 784, 1046, 784, 1046].forEach(function (f, i) { self.tone(f, 0.35, { type: 'triangle', vol: 0.12, delay: i * 0.12 }); });
    },
    error: function () { this.tone(220, 0.25, { type: 'square', vol: 0.08 }); this.tone(160, 0.35, { type: 'square', vol: 0.08, delay: 0.15 }); }
  };

  // ---------- 狀態 ----------
  var state = store.load();
  Sfx.muted = state.muted;

  // ---------- 頂部導覽 ----------
  var MODES = [
    { key: 'wheel',  href: 'wheel.html',  name: '轉盤抽籤' },
    { key: 'cards',  href: 'cards.html',  name: '翻牌抽籤' },
    { key: 'summon', href: 'summon.html', name: '魔法陣召喚' },
    { key: 'ladder', href: 'ladder.html', name: '阿彌陀籤' }
  ];
  function mountTopbar(activeKey) {
    var bar = $('#topbar'); if (!bar) return;
    var soundBtn = h('button', { class: 'icon-btn', type: 'button', title: '音效開關', 'aria-label': '音效開關' });
    // 主題切換（明亮 / 黑暗），狀態由 FF.theme 管理
    var themeBtn = h('button', { class: 'icon-btn theme-btn', type: 'button' }, [
      h('span', { class: 'ic-moon', 'aria-hidden': 'true', text: '🌙' }), h('span', { class: 'ic-sun', 'aria-hidden': 'true', text: '☀️' })
    ]);
    function paintTheme() {
      var dark = root.FF.theme && root.FF.theme.get() === 'dark';
      var label = dark ? '切換為明亮主題' : '切換為黑暗主題';
      themeBtn.title = label; themeBtn.setAttribute('aria-label', label);
      themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    }
    paintTheme();
    themeBtn.addEventListener('click', function () { if (root.FF.theme) root.FF.theme.toggle(); });
    root.addEventListener('themechange', paintTheme);
    function paintSound() { soundBtn.textContent = Sfx.muted ? '🔇' : '🔊'; }
    paintSound();
    soundBtn.addEventListener('click', function () {
      Sfx.muted = !Sfx.muted; state.muted = Sfx.muted;
      var s = store.load(); s.muted = Sfx.muted; store.save(s);
      paintSound(); if (!Sfx.muted) Sfx.chime('healer');
    });
    bar.appendChild(h('a', { class: 'brand', href: 'index.html' }, [
      h('span', { class: 'brand-crystal', 'aria-hidden': 'true' }), h('span', { class: 'brand-text', text: '命運水晶 · 職業分配' })
    ]));
    var nav = h('nav', { class: 'topnav' }, [h('a', { href: 'index.html', class: activeKey === 'home' ? 'on' : null, text: '首頁' })]
      .concat(MODES.map(function (m) { return h('a', { href: m.href, class: activeKey === m.key ? 'on' : null, text: m.name }); })));
    bar.appendChild(nav);
    if (root.FF.theme) bar.appendChild(themeBtn);
    bar.appendChild(soundBtn);
  }

  // ---------- 職業小元件 ----------
  function jobBadge(jobId, size) {
    var j = D.JOB_MAP[jobId];
    return h('img', { class: 'job-icon', src: D.jobIcon(jobId), alt: j.name, width: size || 40, height: size || 40, draggable: 'false' });
  }
  function roleTag(roleId) {
    var r = D.ROLES[roleId];
    return h('span', { class: 'role-tag', style: { '--rc': r.color, '--rs': r.soft } }, [r.name]);
  }

  // ---------- 結果面板 ----------
  // revealed: 已揭曉的 playerId 集合（Set）；傳入 'all' 代表全部揭曉
  function renderTeam(container, result, revealed) {
    container.innerHTML = '';
    if (!result) { container.hidden = true; return; }
    container.hidden = false;
    if (!result.ok) { renderError(container, result.reasons); return; }
    var all = revealed === 'all';
    var count = all ? result.team.length : result.team.filter(function (e) { return revealed && revealed.has(e.playerId); }).length;
    var done = count === result.team.length;
    var head = h('div', { class: 'result-head' }, [
      h('h2', { text: done ? '完整隊伍結果' : '隊伍揭曉中…' }),
      h('span', { class: 'result-meta', text: result.size + ' 人副本 · 已揭曉 ' + count + '/' + result.team.length })
    ]);
    var grid = h('div', { class: 'team-grid' });
    result.team.forEach(function (e) {
      var shown = all || (revealed && revealed.has(e.playerId));
      var role = D.ROLES[e.role], job = D.JOB_MAP[e.jobId];
      grid.appendChild(h('div', { class: 'team-row' + (shown ? ' shown' : ''), style: shown ? { '--rc': role.color, '--rs': role.soft } : null }, [
        shown ? jobBadge(e.jobId, 40) : h('div', { class: 'job-icon placeholder', text: '?' }),
        h('div', { class: 'team-info' }, [
          h('div', { class: 'team-name', text: e.name }),
          h('div', { class: 'team-job', text: shown ? job.name : '？？？' })
        ]),
        h('span', { class: 'slot-tag', text: shown ? e.slot : '未揭曉' })
      ]));
    });
    container.appendChild(head);
    container.appendChild(grid);
  }

  function renderError(container, reasons) {
    container.innerHTML = '';
    container.hidden = false;
    container.appendChild(h('div', { class: 'error-box', role: 'alert' }, [
      h('h2', { text: '⚠ 無法完成分配' }),
      h('ul', null, reasons.map(function (r) { return h('li', { text: r }); })),
      h('a', { class: 'btn btn-ghost', href: 'index.html#setup', text: '前往玩家設定調整' })
    ]));
  }

  function resultText(result) {
    if (!result || !result.ok) return '';
    var lines = ['【FF14 隨機職業分配】' + result.size + ' 人副本'];
    result.team.forEach(function (e) {
      lines.push(e.slot + '｜' + e.name + '｜' + D.JOB_MAP[e.jobId].name + '（' + D.ROLES[e.role].name + '）');
    });
    return lines.join('\n');
  }

  function copyText(text) {
    function fallback() {
      var ta = h('textarea', { style: { position: 'fixed', left: '-9999px' } });
      ta.value = text; doc.body.appendChild(ta); ta.select();
      var ok = false; try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); return ok;
    }
    if (root.navigator.clipboard && root.isSecureContext) {
      return root.navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }

  function copyResult(result) {
    if (!result || !result.ok) { toast('還沒有可複製的結果，請先抽籤'); return; }
    copyText(resultText(result)).then(function (ok) { toast(ok ? '已複製隊伍結果到剪貼簿 ✔' : '複製失敗，請手動選取結果文字'); });
  }

  // ---------- Toast ----------
  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('#toast');
    if (!t) { t = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); doc.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
  }

  // ---------- 圖片預載（Canvas 用） ----------
  var imgCache = {};
  function loadImage(src) {
    if (imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise(function (res) {
      var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src;
    });
    return imgCache[src];
  }

  /** 每個玩法頁共用：讀取最新設定並抽籤，結果必通過 validate */
  function draw(opts) {
    state = store.load();
    var r = solver.solve(state, opts);
    if (r.ok) {
      var errs = solver.validate(state, r);
      if (errs.length) { r = { ok: false, reasons: ['內部檢查失敗：' + errs.join('；')] }; }
    }
    return r;
  }

  function participants() { return store.load().players.filter(function (p) { return p.active !== false; }); }

  /** 設定摘要文字（顯示在玩法頁） */
  function summaryLine() {
    var s = store.load();
    var n = s.players.filter(function (p) { return p.active !== false; }).length;
    return s.mode + ' 人副本 · 參加玩家 ' + n + ' 位 · ' + (s.uniqueJobs ? '職業不重複' : '允許重複職業');
  }

  /** 玩家順序列（已揭曉顯示職業圖示） */
  function renderQueue(el, result, revealed, currentId) {
    el.innerHTML = '';
    var list = (result && result.ok) ? result.team.slice().sort(function (a, b) { return a.seat - b.seat; })
      : participants().map(function (p, i) { return { playerId: p.id, name: (p.name || '').trim() || ('玩家' + (i + 1)) }; });
    list.forEach(function (e) {
      var done = revealed && revealed.has(e.playerId);
      var role = done ? D.ROLES[e.role] : null;
      el.appendChild(h('span', {
        class: 'queue-chip' + (done ? ' done' : '') + (currentId === e.playerId ? ' current' : ''),
        style: role ? { '--rc': role.color, '--rs': role.soft } : null
      }, [done ? h('img', { src: D.jobIcon(e.jobId), alt: '' }) : h('span', { class: 'dot', text: '?' }), e.name]));
    });
  }

  /** 揭曉文字 */
  function banner(el, entry) {
    var role = D.ROLES[entry.role], job = D.JOB_MAP[entry.jobId];
    el.innerHTML = '';
    el.style.setProperty('--rc', role.color);
    el.style.setProperty('--rs', role.soft);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    el.appendChild(h('span', { class: 'who', text: entry.name + ' 的命運是…' }));
    el.appendChild(h('span', { class: 'what', text: entry.slot + ' · ' + job.name }));
  }
  function bannerText(el, text) { el.innerHTML = ''; el.classList.remove('pop'); el.appendChild(h('span', { class: 'who', text: text })); }

  function reducedMotion() {
    return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  root.FF.ui = {
    h: h, $: $, sleep: sleep, sfx: Sfx, MODES: MODES,
    mountTopbar: mountTopbar, jobBadge: jobBadge, roleTag: roleTag,
    renderTeam: renderTeam, renderError: renderError, resultText: resultText,
    copyResult: copyResult, copyText: copyText, toast: toast, loadImage: loadImage,
    draw: draw, participants: participants, renderQueue: renderQueue, banner: banner, bannerText: bannerText, summaryLine: summaryLine, reducedMotion: reducedMotion,
    getState: function () { return store.load(); }
  };
})(window);

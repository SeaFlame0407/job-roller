/* 玩法 C：魔法陣召喚 */
(function () {
  'use strict';
  var D = FF.data, ui = FF.ui, h = ui.h, $ = ui.$, sfx = ui.sfx;
  ui.mountTopbar('summon');
  $('#summary').textContent = ui.summaryLine();

  var stage = $('#stage'), circle = $('#circle'), svg = $('#sigil'), orbit = $('#orbit');
  var core = $('#core'), flashEl = $('#flash'), shockEl = $('#shock');
  var queueEl = $('#queue'), bannerEl = $('#banner'), resultEl = $('#result');
  var btnStart = $('#btnStart'), btnAuto = $('#btnAuto');
  var DEFAULT_COLORS = { light: '#c9a98a', dark: '#8b7cc0' };   // 明亮：奶茶色／黑暗：低飽和紫
  function defaultColor() { return DEFAULT_COLORS[FF.theme && FF.theme.get() === 'dark' ? 'dark' : 'light']; }
  var GOLD = defaultColor();

  var result = null, revealed = new Set(), order = [], cursor = 0, busy = false, auto = false, token = 0;

  // ---------- 魔法陣 SVG ----------
  var NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function poly(n, r, step, rot) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = rot + (i * step % n) / n * Math.PI * 2;
      pts.push((200 + Math.cos(a) * r).toFixed(1) + ',' + (200 + Math.sin(a) * r).toFixed(1));
    }
    return pts.join(' ');
  }
  var rings = {};
  (function buildSigil() {
    var defs = s('defs', {}, svg);
    s('path', { id: 'runePath', d: 'M200,200 m-181,0 a181,181 0 1,1 362,0 a181,181 0 1,1 -362,0' }, defs);
    rings.a = s('g', {}, svg);
    s('circle', { cx: 200, cy: 200, r: 192, class: 'ln' }, rings.a);
    s('circle', { cx: 200, cy: 200, r: 170, class: 'ln' }, rings.a);
    var t = s('text', { class: 'rune' }, rings.a);
    var tp = s('textPath', { href: '#runePath' }, t);
    tp.textContent = 'ᚠᚢᚦᚨᚱᚲᚷᚹ ✦ ᚺᚾᛁᛃᛇᛈᛉᛊ ✦ ᛏᛒᛖᛗᛚᛜᛞᛟ ✦ ᚠᚢᚦᚨᚱᚲᚷᚹ ✦ ᚺᚾᛁᛃᛇᛈᛉᛊ ✦ ᛏᛒᛖᛗᛚᛜᛞᛟ ✦';
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * Math.PI * 2;
      s('circle', { cx: 200 + Math.cos(a) * 170, cy: 200 + Math.sin(a) * 170, r: 5, class: 'ln' }, rings.a);
    }
    rings.b = s('g', {}, svg);
    s('polygon', { points: poly(3, 165, 1, -Math.PI / 2), class: 'ln' }, rings.b);
    s('polygon', { points: poly(3, 165, 1, Math.PI / 2), class: 'ln' }, rings.b);
    s('circle', { cx: 200, cy: 200, r: 118, class: 'ln' }, rings.b);
    rings.c = s('g', {}, svg);
    s('polygon', { points: poly(8, 112, 3, 0), class: 'ln thin' }, rings.c);
    s('circle', { cx: 200, cy: 200, r: 82, class: 'ln' }, rings.c);
    s('circle', { cx: 200, cy: 200, r: 74, class: 'ln thin' }, rings.c);
  })();

  // ---------- 旋轉與粒子主迴圈 ----------
  var speed = 0.25, angle = 0, orbitIcons = [], last = performance.now();
  var fx = $('#fx'), fctx = fx.getContext('2d'), parts = [], spawnRate = 0, spawnAcc = 0, color = GOLD;
  function resizeFx() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = stage.clientWidth * d; fx.height = stage.clientHeight * d;
    fctx.setTransform(d, 0, 0, d, 0, 0);
  }
  function center() {
    var sr = stage.getBoundingClientRect(), cr = circle.getBoundingClientRect();
    return { x: cr.left - sr.left + cr.width / 2, y: cr.top - sr.top + cr.height / 2, r: cr.width / 2 };
  }
  function spawn(n, outward) {
    var c = center();
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      if (outward) {
        var sp = 60 + Math.random() * 120;
        parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: 1.4 + Math.random() * 0.8, size: 1.5 + Math.random() * 2, color: color, mode: 'out' });
      } else {
        var r = c.r * (0.55 + Math.random() * 0.3);
        parts.push({ a: a, r: r, cx: c.x, cy: c.y, life: 1, decay: 0.9 + Math.random() * 0.6, size: 1 + Math.random() * 1.8, color: color, mode: 'in' });
      }
    }
  }
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    angle += speed * dt;
    var deg = angle * 180 / Math.PI;
    rings.a.setAttribute('transform', 'rotate(' + deg.toFixed(2) + ' 200 200)');
    rings.b.setAttribute('transform', 'rotate(' + (-deg * 0.6).toFixed(2) + ' 200 200)');
    rings.c.setAttribute('transform', 'rotate(' + (deg * 1.4).toFixed(2) + ' 200 200)');
    // 環繞圖示
    var n = orbitIcons.length, R = circle.clientWidth * 0.5;
    for (var i = 0; i < n; i++) {
      var a = angle * 0.8 + i / n * Math.PI * 2;
      orbitIcons[i].style.left = (R + Math.cos(a) * R * 0.86) + 'px';
      orbitIcons[i].style.top = (R + Math.sin(a) * R * 0.86) + 'px';
    }
    // 粒子
    // spawnRate = 每秒粒子數（只在魔法陣內緩慢飄向中心）
    if (spawnRate > 0) { spawnAcc += spawnRate * dt; while (spawnAcc >= 1) { spawn(1); spawnAcc--; } }
    fctx.clearRect(0, 0, stage.clientWidth, stage.clientHeight);
    fctx.globalCompositeOperation = 'source-over';
    for (var k = parts.length - 1; k >= 0; k--) {
      var p = parts[k];
      p.life -= p.decay * dt;
      if (p.life <= 0) { parts.splice(k, 1); continue; }
      var x, y;
      if (p.mode === 'in') { p.r *= 1 - 1.4 * dt; p.a += 3 * dt; x = p.cx + Math.cos(p.a) * p.r; y = p.cy + Math.sin(p.a) * p.r; }
      else { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; x = p.x; y = p.y; }
      fctx.globalAlpha = Math.max(0, p.life) * 0.7;
      fctx.fillStyle = p.color;
      fctx.beginPath(); fctx.arc(x, y, p.size, 0, Math.PI * 2); fctx.fill();
    }
    fctx.globalAlpha = 1; fctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  }

  // ---------- 召喚流程 ----------
  function setColor(c) { color = c; stage.style.setProperty('--sc', c); }
  function playerJobs(id) {
    var p = ui.participants().filter(function (x) { return x.id === id; })[0];
    return p ? p.jobs.slice() : [];
  }
  function setOrbit(jobs) {
    orbit.innerHTML = '';
    var isz = Math.max(24, Math.min(40, Math.round(circle.clientWidth * (jobs.length > 14 ? 0.075 : 0.09))));
    orbitIcons = jobs.map(function (id) {
      var img = h('img', { class: 'orb-icon', src: D.jobIcon(id), alt: D.JOB_MAP[id].name, 'data-job': id,
        style: { '--isz': isz + 'px', '--rc': D.ROLES[D.JOB_MAP[id].role].color } });
      orbit.appendChild(img); return img;
    });
  }
  function setCoreName(name) {
    core.innerHTML = '';
    core.appendChild(h('div', { class: 'core-name', text: name }));
  }
  function preparePlayer(i) {
    var e = order[i];
    setColor(defaultColor());
    setOrbit(playerJobs(e.playerId));
    setCoreName(e.name);
    ui.renderQueue(queueEl, result, revealed, e.playerId);
  }

  function updateButtons() {
    var ok = result && result.ok, done = ok && cursor >= order.length;
    btnStart.disabled = busy || done; btnAuto.disabled = done || auto;
    btnStart.textContent = !ok ? '開始召喚' : done ? '全部召喚完成 ✔' : (revealed.size ? '召喚下一位：' : '開始召喚：') + order[cursor].name;
  }

  function summonCurrent() {
    if (busy || !result || !result.ok || cursor >= order.length) return;
    var e = order[cursor], myToken = token, role = D.ROLES[e.role];
    var fast = ui.reducedMotion();
    preparePlayer(cursor);
    busy = true; updateButtons();
    stage.classList.add('charging');
    ui.bannerText(bannerEl, '魔力匯聚中… 正在為 ' + e.name + ' 召喚');
    var CHARGE = fast ? 600 : 1800;
    sfx.charge(CHARGE / 1000);
    spawnRate = 12;
    var t0 = performance.now();
    // 職業圖示輪流閃爍，逐漸變慢，最後停在結果
    var hl = 0, nextAt = 0, n = orbitIcons.length;
    var targetIdx = orbitIcons.findIndex(function (im) { return im.dataset.job === e.jobId; });
    var colorShifted = false;
    function step(now) {
      if (myToken !== token) return;
      var t = Math.min(1, (now - t0) / CHARGE);
      speed = 0.25 + 3.5 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 1 * t;
      spawnRate = 12 + 28 * t;
      if (!colorShifted && t > 0.55) { colorShifted = true; setColor(role.color); }
      if (now >= nextAt && t < 1) {
        orbitIcons.forEach(function (im) { im.classList.remove('hl'); });
        hl = (hl + 1 + FF.solver.randInt(Math.max(1, n - 1))) % n;
        if (t > 0.85) hl = targetIdx;
        if (orbitIcons[hl]) orbitIcons[hl].classList.add('hl');
        sfx.tick();
        nextAt = now + 70 + 260 * t * t;
      }
      if (t < 1) { requestAnimationFrame(step); return; }
      // 召喚！
      spawnRate = 0; speed = 0.6;
      stage.classList.remove('charging');
      orbitIcons.forEach(function (im, i) { im.classList.toggle('hl', i === targetIdx); im.classList.toggle('dim', i !== targetIdx); });
      flashEl.classList.remove('go'); shockEl.classList.remove('go'); void flashEl.offsetWidth;
      flashEl.classList.add('go'); shockEl.classList.add('go');
      spawn(fast ? 8 : 24, true);
      sfx.whoosh(0.4); sfx.chime(e.role);
      core.innerHTML = '';
      core.appendChild(h('div', { class: 'summoned' }, [
        h('img', { src: D.jobIcon(e.jobId), alt: D.JOB_MAP[e.jobId].name }),
        h('div', { class: 'jn', text: D.JOB_MAP[e.jobId].name }),
        h('div', { class: 'sl', text: e.name + ' · ' + e.slot })
      ]));
      revealed.add(e.playerId);
      ui.banner(bannerEl, e);
      ui.renderTeam(resultEl, result, revealed);
      cursor++;
      ui.renderQueue(queueEl, result, revealed, cursor < order.length ? order[cursor].playerId : null);
      busy = false;
      if (cursor >= order.length) { auto = false; setTimeout(function () { if (myToken === token) { sfx.fanfare(); ui.toast('全員召喚完成！'); } }, 400); }
      updateButtons();
      if (auto && cursor < order.length) {
        ui.sleep(1000).then(function () { if (myToken === token) summonCurrent(); });
      }
    }
    requestAnimationFrame(step);
  }

  function newDraw() {
    token++; busy = false; auto = false;
    stage.classList.remove('charging'); spawnRate = 0; speed = 0.25;
    result = ui.draw(); revealed = new Set(); cursor = 0;
    $('#summary').textContent = ui.summaryLine();
    if (!result.ok) {
      sfx.error(); ui.renderTeam(resultEl, result);
      setOrbit([]); setCoreName('無法召喚'); setColor('#c97b7b');
      ui.bannerText(bannerEl, '無法完成分配，請查看下方原因');
      updateButtons(); return false;
    }
    order = result.team.slice().sort(function (a, b) { return a.seat - b.seat; });
    ui.renderTeam(resultEl, result, revealed);
    preparePlayer(0);
    updateButtons();
    return true;
  }

  btnStart.addEventListener('click', function () {
    if (!result || !result.ok) { if (!newDraw()) return; }
    summonCurrent();
  });
  btnAuto.addEventListener('click', function () {
    if (!result || !result.ok) { if (!newDraw()) return; }
    auto = true; updateButtons();
    if (!busy) summonCurrent();
  });
  $('#btnReroll').addEventListener('click', function () { if (newDraw()) { ui.toast('已重新產生隨機結果'); summonCurrent(); } });
  $('#btnCopy').addEventListener('click', function () {
    if (result && result.ok && revealed.size < result.team.length) { ui.toast('還有玩家未召喚，請先全部揭曉再複製'); return; }
    ui.copyResult(result);
  });

  window.addEventListener('resize', resizeFx);
  // 切換主題時，若魔法陣仍是預設色就跟著換（已召喚出的定位色保留）
  window.addEventListener('themechange', function () {
    if (color === DEFAULT_COLORS.light || color === DEFAULT_COLORS.dark) setColor(defaultColor());
  });
  setColor(color);
  resizeFx();
  var ps = ui.participants();
  if (ps.length) { setOrbit(ps[0].jobs); setCoreName((ps[0].name || '').trim() || '玩家1'); }
  ui.renderQueue(queueEl, null, null, null);
  requestAnimationFrame(loop);
})();

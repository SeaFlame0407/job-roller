/* 玩法 A：轉盤抽籤
 * 結果先由 FF.solver 決定，轉盤只負責計算停止角度、把結果「轉」出來。 */
(function () {
  'use strict';
  var D = FF.data, ui = FF.ui, $ = ui.$, sfx = ui.sfx;
  ui.mountTopbar('wheel');
  $('#summary').textContent = ui.summaryLine();

  var canvas = $('#wheel'), ctx = canvas.getContext('2d'), wrap = canvas.parentElement;
  var queueEl = $('#queue'), bannerEl = $('#banner'), resultEl = $('#result');
  var btnStart = $('#btnStart'), btnAuto = $('#btnAuto');

  var result = null, revealed = new Set(), order = [], cursor = 0;
  var segs = [], rot = 0, spinning = false, auto = false, winner = -1, hubText = '命運之輪', lightsOn = 0;
  var icons = {};
  var token = 0; // 重新抽籤時讓舊動畫失效

  // ---------- 繪製 ----------
  var size = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = wrap.clientWidth;
    canvas.width = size * dpr; canvas.height = size * dpr;
    paint();
  }
  function mix(hex, toHex, f) {
    var p = function (h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    var A = p(hex), B = p(toHex);
    return 'rgb(' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * f); }).join(',') + ')';
  }
  var FONT = '"Nunito","Noto Sans TC","Microsoft JhengHei",sans-serif';
  // 畫布無法直接使用 CSS 變數，依主題選擇色票
  var PALETTE = {
    light: { rim: '#f3ece1', rimLine: '#e2d6c6', base: '#ffffff', empty: '#f6f1ea', sep: '#ffffff', text: '#4a3f37', dotA: '#ffffff', dotB: '#d8c4ad', hubLine: '#ebe2d6', tintA: 0, tintB: 0.22, win: 0.55 },
    dark:  { rim: '#1f1e30', rimLine: '#34324c', base: '#191927', empty: '#222133', sep: '#191927', text: '#ebe7f3', dotA: '#8b7cc0', dotB: '#3d3a57', hubLine: '#3d3a57', tintA: 0.18, tintB: 0.3, win: 0.6 }
  };
  function pal() { return PALETTE[FF.theme && FF.theme.get() === 'dark' ? 'dark' : 'light']; }
  window.addEventListener('themechange', function () { paint(); });
  function paint() {
    if (!size || size < 40) return;   // 尚未排版（寬度為 0）時不繪製
    var W = size, R = W / 2, cx = R, cy = R, rIn = R * 0.9, P = pal(), dark = P === PALETTE.dark;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, W);

    // 外框：奶油色圓環 + 小圓點
    ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, Math.PI * 2); ctx.fillStyle = P.rim; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = P.rimLine; ctx.stroke();

    var n = segs.length || 1, a = Math.PI * 2 / n;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    for (var i = 0; i < n; i++) {
      var s = segs[i];
      var start = -Math.PI / 2 + i * a, end = start + a;
      var role = s ? D.ROLES[D.JOB_MAP[s].role] : null;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rIn, start, end); ctx.closePath();
      var baseCol = dark ? P.base : role && role.soft;
      ctx.fillStyle = role ? mix(baseCol, role.color, i % 2 ? P.tintA : P.tintB) : P.empty;
      ctx.fill();
      if (i === winner && role) { ctx.fillStyle = mix(baseCol, role.color, P.win); ctx.fill(); }
      ctx.strokeStyle = P.sep; ctx.lineWidth = 2; ctx.stroke();
      if (s && icons[s]) {
        var mid = start + a / 2, ir = rIn * 0.72, is = Math.min(rIn * 0.22, a * ir * 0.78);
        ctx.save();
        ctx.rotate(mid + Math.PI / 2);
        ctx.translate(0, -ir);
        ctx.drawImage(icons[s], -is / 2, -is / 2, is, is);
        if (n <= 12) {
          ctx.fillStyle = P.text; ctx.font = '700 ' + Math.max(10, Math.round(R * 0.05)) + 'px ' + FONT;
          ctx.textAlign = 'center'; ctx.fillText(D.JOB_MAP[s].name, 0, is / 2 + R * 0.065);
        }
        ctx.restore();
      }
    }
    ctx.restore();

    var dots = 20;
    for (var b = 0; b < dots; b++) {
      var ang = b / dots * Math.PI * 2;
      ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * (R * 0.952), cy + Math.sin(ang) * (R * 0.952), R * 0.014, 0, Math.PI * 2);
      ctx.fillStyle = (b + lightsOn) % 2 ? P.dotA : P.dotB; ctx.fill();
    }

    // 中心
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.19, 0, Math.PI * 2);
    ctx.fillStyle = dark ? P.empty : '#ffffff'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = P.hubLine; ctx.stroke();
    ctx.fillStyle = P.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var fs = Math.round(R * (hubText.length > 5 ? 0.055 : 0.075));
    ctx.font = '800 ' + fs + 'px ' + FONT;
    ctx.fillText(hubText.length > 8 ? hubText.slice(0, 7) + '…' : hubText, cx, cy);
    ctx.textBaseline = 'alphabetic';
  }

  // ---------- 轉盤內容 ----------
  function playerJobs(playerId) {
    var p = ui.participants().filter(function (x) { return x.id === playerId; })[0];
    return p ? p.jobs.slice() : [];
  }
  function buildSegments(jobs) {
    // 依定位排序，太少時重複填滿，讓轉盤看起來飽滿
    jobs = jobs.slice().sort(function (x, y) { return D.JOBS.indexOf(D.JOB_MAP[x]) - D.JOBS.indexOf(D.JOB_MAP[y]); });
    var out = jobs.slice();
    while (out.length && out.length < 8) out = out.concat(jobs);
    return out;
  }
  function loadIcons() {
    return Promise.all(D.JOBS.map(function (j) {
      return ui.loadImage(D.jobIcon(j.id)).then(function (img) { icons[j.id] = img; });
    }));
  }

  // ---------- 旋轉 ----------
  function spinTo(targetJob, myToken) {
    return new Promise(function (resolve) {
      var n = segs.length, a = Math.PI * 2 / n;
      var hits = []; segs.forEach(function (s, i) { if (s === targetJob) hits.push(i); });
      var idx = hits[FF.solver.randInt(hits.length)];
      var jitter = (FF.solver.random() - 0.5) * a * 0.6;
      var base = -(idx + 0.5) * a + jitter;
      var turns = ui.reducedMotion() ? 1 : 4 + FF.solver.randInt(2);
      var from = rot;
      var target = base + Math.ceil((from - base) / (Math.PI * 2)) * Math.PI * 2 + turns * Math.PI * 2;
      var dur = ui.reducedMotion() ? 600 : 2600 + FF.solver.randInt(600);
      var t0 = performance.now(), lastSeg = -1, lastTick = 0;
      winner = -1; spinning = true; wrap.classList.add('spinning');
      sfx.whoosh(0.6);
      function frame(now) {
        if (myToken !== token) { spinning = false; wrap.classList.remove('spinning'); return; }
        var t = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - t, 4);
        rot = from + (target - from) * e;
        var under = Math.floor((((-rot) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / a);
        if (under !== lastSeg) { lastSeg = under; if (now - lastTick > 35) { sfx.tick(); lastTick = now; } }
        lightsOn = Math.floor(now / 160) % 2;
        paint();
        if (t < 1) requestAnimationFrame(frame);
        else {
          spinning = false; wrap.classList.remove('spinning');
          winner = idx; paint(); resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  // ---------- 流程 ----------
  function preparePlayer(i) {
    var e = order[i];
    segs = buildSegments(playerJobs(e.playerId));
    hubText = e.name; winner = -1;
    ui.renderQueue(queueEl, result, revealed, e.playerId);
    paint();
  }

  function updateButtons() {
    var done = result && result.ok && cursor >= order.length;
    if (!result || !result.ok) { btnStart.textContent = '開始抽籤'; btnStart.disabled = spinning; btnAuto.disabled = false; return; }
    btnStart.disabled = spinning || done;
    btnAuto.disabled = done || auto;
    btnStart.textContent = done ? '全部抽完 ✔' : (revealed.size ? '抽下一位：' + order[cursor].name : '開始抽籤：' + order[cursor].name);
  }

  function newDraw() {
    token++;
    auto = false; spinning = false; wrap.classList.remove('spinning');
    result = ui.draw();
    revealed = new Set(); cursor = 0;
    $('#summary').textContent = ui.summaryLine();
    if (!result.ok) {
      sfx.error();
      ui.renderTeam(resultEl, result);
      ui.bannerText(bannerEl, '無法完成分配，請查看下方原因');
      segs = []; hubText = '無法分配'; paint();
      updateButtons();
      return false;
    }
    order = result.team.slice().sort(function (a, b) { return a.seat - b.seat; });
    ui.renderTeam(resultEl, result, revealed);
    preparePlayer(0);
    ui.bannerText(bannerEl, '轉盤上是 ' + order[0].name + ' 勾選的職業');
    updateButtons();
    return true;
  }

  function spinCurrent() {
    if (spinning || !result || !result.ok || cursor >= order.length) return Promise.resolve();
    var e = order[cursor], myToken = token;
    if (hubText !== e.name) preparePlayer(cursor);
    ui.bannerText(bannerEl, e.name + ' 的轉盤旋轉中…');
    updateButtons();
    return spinTo(e.jobId, myToken).then(function () {
      if (myToken !== token) return;
      revealed.add(e.playerId);
      sfx.chime(e.role);
      ui.banner(bannerEl, e);
      ui.renderTeam(resultEl, result, revealed);
      cursor++;
      ui.renderQueue(queueEl, result, revealed, cursor < order.length ? order[cursor].playerId : null);
      if (cursor >= order.length) { sfx.fanfare(); ui.toast('隊伍已全部揭曉！'); auto = false; }
      updateButtons();
      if (auto && cursor < order.length) {
        return ui.sleep(650).then(function () {
          if (myToken !== token) return;
          preparePlayer(cursor);
          return spinCurrent();
        });
      }
      if (cursor < order.length) setTimeout(function () { if (myToken === token && !spinning) preparePlayer(cursor); }, 900);
    });
  }

  btnStart.addEventListener('click', function () {
    if (!result || !result.ok) { if (!newDraw()) return; }
    spinCurrent();
  });
  btnAuto.addEventListener('click', function () {
    if (!result || !result.ok) { if (!newDraw()) return; }
    auto = true; updateButtons();
    if (!spinning) spinCurrent();
  });
  $('#btnReroll').addEventListener('click', function () { if (newDraw()) { ui.toast('已重新產生隨機結果'); spinCurrent(); } });
  $('#btnCopy').addEventListener('click', function () {
    if (result && result.ok && revealed.size < result.team.length) { ui.toast('還有玩家未揭曉，請先抽完再複製'); return; }
    ui.copyResult(result);
  });

  // 初始畫面：顯示第一位玩家的轉盤預覽
  window.addEventListener('resize', resize);
  loadIcons().then(function () {
    var ps = ui.participants();
    if (ps.length) { segs = buildSegments(ps[0].jobs); hubText = (ps[0].name || '').trim() || '玩家1'; }
    ui.renderQueue(queueEl, null, null, null);
    resize();
  });
  resize();
})();

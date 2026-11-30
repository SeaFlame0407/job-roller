/* 玩法 D：命運阿彌陀籤（鬼腳圖）
 *
 * 兩套邏輯分開：
 *   - FF.amida  ：只負責產生梯子、追蹤路線（不知道職業）
 *   - FF.solver ：只負責合法的玩家→定位/職業分配（不知道梯子）
 * 本檔把兩者組合：玩家從起點 s 出發，沿梯子抵達終點 e = trace(s).end，
 * 終點 e 揭曉的就是 solver 替該玩家產生的結果。因此每個終點恰好對應一位玩家，
 * 也絕不會出現玩家沒練的職業。光點動畫直接沿著 trace() 回傳的轉折點移動。
 */
(function () {
  'use strict';
  var D = FF.data, ui = FF.ui, h = ui.h, $ = ui.$, sfx = ui.sfx, amida = FF.amida;
  ui.mountTopbar('ladder');

  var PLAYER_COLORS = ['#e3a5a5', '#8db3d8', '#94bd9a', '#d9b46e', '#ac9bd6', '#e6a883', '#7fbdb6', '#b99c88'];
  var VB_H = 1000;
  var NS = 'http://www.w3.org/2000/svg';

  var boardEl = $('#ladderBoard'), topsEl = $('#tops'), endsEl = $('#ends'), fieldEl = $('#field'), svg = $('#ladderSvg');
  var pickEl = $('#pickPlayers'), pickTitle = $('#pickTitle'), bannerEl = $('#banner'), resultEl = $('#result');
  var btnSeq = $('#btnSeq'), btnAll = $('#btnAll');

  var N = 0, players = [], colorOf = {};
  var ladder = null, result = null;
  var starts = [];               // starts[line] = playerId | null
  var selected = null;
  var revealed = new Set(), running = new Set(), endOwner = {};
  var batch = false, token = 0;
  var gLines, gRungs, gTrails;

  function s(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function X(line) { return (line + 0.5) * 100; }
  function nameOf(pid) { var p = players.filter(function (x) { return x.id === pid; })[0]; return p ? p.name : '?'; }
  function locked() { return revealed.size > 0 || running.size > 0; }
  function allPicked() { return N > 0 && starts.every(function (x) { return x; }); }

  // ---------- 初始化 / 重設 ----------
  function loadPlayers() {
    var st = ui.getState();
    N = st.mode;
    players = ui.participants().map(function (p, i) { return { id: p.id, name: (p.name || '').trim() || ('玩家' + (i + 1)) }; });
    colorOf = {};
    players.forEach(function (p, i) { colorOf[p.id] = PLAYER_COLORS[i % PLAYER_COLORS.length]; });
    $('#summary').textContent = ui.summaryLine();
  }

  function newLadder() { ladder = amida.generate(N); var e = amida.validate(ladder); if (e.length) throw new Error('梯子不合法：' + e.join(',')); }
  function newResult() { result = ui.draw(); }
  function resetReveal() {
    token++; batch = false;
    revealed = new Set(); running = new Set(); endOwner = {};
  }

  // ---------- 繪製 ----------
  function drawLadder() {
    svg.innerHTML = '';
    svg.setAttribute('viewBox', '0 0 ' + (N * 100) + ' ' + VB_H);
    gLines = s('g', {}, svg); gRungs = s('g', {}, svg); gTrails = s('g', {}, svg);
    for (var i = 0; i < N; i++) s('line', { class: 'v-line', 'data-line': i, x1: X(i), x2: X(i), y1: 0, y2: VB_H }, gLines);
    ladder.rungs.forEach(function (r) {
      s('line', { class: 'rung', x1: X(r.gap), x2: X(r.gap + 1), y1: r.y * VB_H, y2: r.y * VB_H }, gRungs);
    });
    Array.prototype.forEach.call(fieldEl.querySelectorAll('.orb'), function (o) { o.remove(); });
    boardEl.style.setProperty('--n', N);
    boardEl.classList.toggle('n8', N >= 8);
  }

  function paintLines() {
    Array.prototype.forEach.call(gLines.querySelectorAll('.v-line'), function (l) {
      var pid = starts[Number(l.dataset.line)];
      l.classList.toggle('chosen', !!pid);
      if (pid) l.style.setProperty('--pc', colorOf[pid]); else l.style.removeProperty('--pc');
    });
  }

  function renderTops() {
    topsEl.innerHTML = '';
    for (var i = 0; i < N; i++) (function (line) {
      var pid = starts[line];
      var btn = h('button', {
        type: 'button', class: 'top-node' + (pid ? ' taken' : '') + (pid && running.has(pid) ? ' running' : ''),
        style: pid ? { '--pc': colorOf[pid] } : null,
        'aria-label': '起點 ' + (line + 1) + (pid ? '：' + nameOf(pid) : '（空）'),
        disabled: (locked() && (!pid || revealed.has(pid) || running.has(pid) || !allPicked() || !result || !result.ok)) ? true : null
      }, [h('span', { class: 'tn-num', text: '起點 ' + (line + 1) }), h('span', { class: 'tn-name', text: pid ? nameOf(pid) : '選擇' })]);
      btn.addEventListener('click', function () { onTopClick(line); });
      btn.addEventListener('mouseenter', function () { hoverLine(line, true); });
      btn.addEventListener('mouseleave', function () { hoverLine(line, false); });
      topsEl.appendChild(btn);
    })(i);
  }
  function hoverLine(line, on) {
    var l = gLines && gLines.querySelector('[data-line="' + line + '"]');
    if (l) l.classList.toggle('hover', on);
  }

  function renderEnds() {
    endsEl.innerHTML = '';
    for (var e = 0; e < N; e++) {
      var pid = endOwner[e];
      if (pid && revealed.has(pid)) {
        var en = result.byPlayer[pid], role = D.ROLES[en.role], job = D.JOB_MAP[en.jobId];
        endsEl.appendChild(h('div', { class: 'end-node revealed', style: { '--rc': role.color, '--rs': role.soft } }, [
          h('img', { src: D.jobIcon(en.jobId), alt: job.name }),
          h('span', { class: 'en-job', text: job.name }),
          h('span', { class: 'en-slot', text: en.slot }),
          h('span', { class: 'en-player', text: en.name })
        ]));
      } else {
        endsEl.appendChild(h('div', { class: 'end-node' }, [h('span', { class: 'q', text: '?' }), h('span', { text: '終點 ' + (e + 1) })]));
      }
    }
  }

  function renderPick() {
    pickEl.innerHTML = '';
    players.forEach(function (p) {
      var line = starts.indexOf(p.id);
      var chip = h('button', {
        type: 'button', class: 'pick-chip' + (selected === p.id ? ' sel' : '') + (line >= 0 ? ' assigned' : ''),
        style: { '--pc': colorOf[p.id] }, disabled: locked() ? true : null, 'aria-pressed': selected === p.id ? 'true' : 'false'
      }, [h('span', { class: 'pdot', text: Array.from(p.name)[0] || '?' }), p.name, h('span', { class: 'pline', text: line >= 0 ? '→ 起點 ' + (line + 1) : '未選' })]);
      chip.addEventListener('click', function () { if (!locked()) { selected = p.id; renderAll(); } });
      pickEl.appendChild(chip);
    });
    var left = players.filter(function (p) { return starts.indexOf(p.id) < 0; }).length;
    if (!result || !result.ok) pickTitle.textContent = '目前設定無法完成分配，請先調整玩家設定';
    else if (locked()) pickTitle.textContent = '③ 揭曉中…（點上方已選的起點，可單獨揭曉該玩家）';
    else if (left) pickTitle.textContent = '① 點選玩家，再點上方的起點（還有 ' + left + ' 位未選）' + (selected ? '　目前選擇：' + nameOf(selected) : '');
    else pickTitle.textContent = '② 路線已選好！按「依序揭曉」或「同時揭曉全部」，也可以直接點起點單獨揭曉';
  }

  function updateButtons() {
    var ok = result && result.ok, done = ok && revealed.size === N;
    btnSeq.disabled = !ok || !allPicked() || done || batch;
    btnAll.disabled = !ok || !allPicked() || done || batch;
    $('#btnRandomPick').disabled = locked() || !ok || allPicked();
    $('#btnClearPick').disabled = running.size > 0;
  }

  function renderAll() {
    renderPick(); renderTops(); paintLines(); renderEnds(); updateButtons();
    if (result && !result.ok) ui.renderTeam(resultEl, result);
    else if (result) ui.renderTeam(resultEl, result, revealed);
  }

  // ---------- 選擇路線 ----------
  function nextUnassigned() {
    var p = players.filter(function (x) { return starts.indexOf(x.id) < 0; })[0];
    return p ? p.id : null;
  }
  function onTopClick(line) {
    if (!result || !result.ok) { sfx.error(); return; }
    var pid = starts[line];
    // 揭曉階段，或全部選好且沒有正在調整的玩家：點起點 = 單獨揭曉該玩家
    if (locked() || (allPicked() && pid && !selected)) {
      if (pid && allPicked() && !revealed.has(pid) && !running.has(pid)) runPlayer(pid);
      return;
    }
    if (!selected) {
      if (pid) { selected = pid; renderAll(); } else ui.toast('請先點選一位玩家');
      return;
    }
    if (pid === selected) { starts[line] = null; renderAll(); return; }   // 再點一次 = 取消
    var old = starts.indexOf(selected);
    if (old >= 0) starts[old] = pid || null;   // 點到別人的起點 = 兩人交換（或對方變回未選）
    starts[line] = selected;
    sfx.step();
    selected = nextUnassigned();
    renderAll();
  }

  // ---------- 揭曉動畫：沿實際路線移動 ----------
  function runPlayer(pid) {
    if (revealed.has(pid) || running.has(pid)) return Promise.resolve();
    var line = starts.indexOf(pid);
    if (line < 0) return Promise.resolve();
    var myToken = token;
    var tr = amida.trace(ladder, line);
    var entry = result.byPlayer[pid];
    endOwner[tr.end] = pid;
    running.add(pid);
    renderPick(); renderTops(); updateButtons();

    var color = colorOf[pid];
    var W = fieldEl.clientWidth, H = fieldEl.clientHeight;
    var pts = tr.points.map(function (p) { return { vx: X(p.line), vy: p.y * VB_H, px: (p.line + 0.5) / N * W, py: p.y * H, pct: { x: (p.line + 0.5) / N * 100, y: p.y * 100 } }; });
    var segLen = [], total = 0;
    for (var i = 1; i < pts.length; i++) { var d = Math.hypot(pts[i].px - pts[i - 1].px, pts[i].py - pts[i - 1].py); segLen.push(d); total += d; }
    var speed = ui.reducedMotion() ? 4000 : 520;  // px / 秒
    var dur = Math.max(400, Math.min(2200, total / speed * 1000));

    var trail = s('polyline', { class: 'trail', points: '' }, gTrails); trail.style.setProperty('--pc', color);
    var flow = s('polyline', { class: 'trail-flow', points: '' }, gTrails);
    var orb = h('div', { class: 'orb', style: { '--pc': color } }); fieldEl.appendChild(orb);
    sfx.whoosh(Math.min(2, dur / 1000));

    return new Promise(function (resolve) {
      var t0 = performance.now(), lastSeg = 0;
      function frame(now) {
        if (myToken !== token) { orb.remove(); resolve(); return; }
        var dist = Math.min(total, (now - t0) / dur * total);
        var acc = 0, k = 0;
        while (k < segLen.length - 1 && acc + segLen[k] < dist) { acc += segLen[k]; k++; }
        var f = segLen[k] ? (dist - acc) / segLen[k] : 1;
        var a = pts[k], b = pts[k + 1];
        var cx = a.pct.x + (b.pct.x - a.pct.x) * f, cy = a.pct.y + (b.pct.y - a.pct.y) * f;
        orb.style.left = cx + '%'; orb.style.top = cy + '%';
        if (k !== lastSeg) { lastSeg = k; if (a.vy === b.vy) sfx.tick(); }   // 進入橫線時「叮」一聲
        var list = pts.slice(0, k + 1).map(function (p) { return p.vx + ',' + p.vy; });
        list.push((a.vx + (b.vx - a.vx) * f) + ',' + (a.vy + (b.vy - a.vy) * f));
        var str = list.join(' ');
        trail.setAttribute('points', str); flow.setAttribute('points', str);
        if (dist < total) { requestAnimationFrame(frame); return; }
        // 抵達底部
        orb.classList.add('arrived');
        setTimeout(function () { orb.remove(); }, 380);
        running.delete(pid); revealed.add(pid);
        sfx.chime(entry.role);
        ui.banner(bannerEl, entry);
        renderAll();
        if (revealed.size === N) { sfx.fanfare(); ui.toast('所有路線都已抵達終點，隊伍完成！'); }
        resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  function runSequential() {
    if (!ready()) return;
    var myToken = token; batch = true; updateButtons();
    ui.bannerText(bannerEl, '光點沿著梯子前進中…');
    var order = starts.filter(function (pid) { return !revealed.has(pid) && !running.has(pid); });
    order.reduce(function (p, pid) {
      return p.then(function () { if (myToken === token) return runPlayer(pid).then(function () { return ui.sleep(200); }); });
    }, Promise.resolve()).then(function () { if (myToken === token) { batch = false; updateButtons(); } });
  }
  function runAll() {
    if (!ready()) return;
    var myToken = token; batch = true; updateButtons();
    ui.bannerText(bannerEl, '光點沿著梯子前進中…');
    Promise.all(starts.filter(function (pid) { return !revealed.has(pid); }).map(function (pid) { return runPlayer(pid); }))
      .then(function () { if (myToken === token) { batch = false; updateButtons(); } });
  }
  function ready() {
    if (!result || !result.ok) { sfx.error(); ui.renderTeam(resultEl, result); return false; }
    if (!allPicked()) { ui.toast('還有玩家沒有選擇路線'); return false; }
    return true;
  }

  // ---------- 按鈕 ----------
  btnSeq.addEventListener('click', runSequential);
  btnAll.addEventListener('click', runAll);
  $('#btnRandomPick').addEventListener('click', function () {
    if (locked()) return;
    var free = []; starts.forEach(function (x, i) { if (!x) free.push(i); });
    var rest = FF.solver.shuffle(players.filter(function (p) { return starts.indexOf(p.id) < 0; }).map(function (p) { return p.id; }));
    free.forEach(function (line, i) { starts[line] = rest[i] || null; });
    selected = null; sfx.dice(); renderAll();
  });
  $('#btnClearPick').addEventListener('click', function () {
    var hadReveal = locked();
    resetReveal(); svgClearTrails();
    starts = starts.map(function () { return null; });
    selected = nextUnassigned();
    if (hadReveal) newResult();   // 已揭曉過就重新抽籤，避免重選時沿用已知結果
    ui.bannerText(bannerEl, '路線已清除，請重新選擇');
    renderAll();
  });
  $('#btnNewLadder').addEventListener('click', function () {
    var hadReveal = locked();
    resetReveal(); newLadder(); if (hadReveal) newResult();
    drawLadder(); sfx.whoosh(0.6);
    ui.bannerText(bannerEl, '新的梯子已生成' + (hadReveal ? '，職業也已重新抽籤' : '') + '（保留玩家的起點選擇）');
    ui.toast('已重新產生梯子');
    renderAll();
  });
  $('#btnReroll').addEventListener('click', function () {
    resetReveal(); svgClearTrails(); newResult();
    if (result.ok) { ui.toast('已重新抽籤（保留梯子與起點）'); ui.bannerText(bannerEl, '職業已重新抽籤，按「依序揭曉」或「同時揭曉全部」'); }
    else { sfx.error(); ui.bannerText(bannerEl, '無法完成分配，請查看下方原因'); }
    renderAll();
  });
  $('#btnCopy').addEventListener('click', function () {
    if (result && result.ok && revealed.size < N) { ui.toast('還有路線未抵達終點，請先全部揭曉再複製'); return; }
    ui.copyResult(result);
  });
  function svgClearTrails() {
    if (gTrails) gTrails.innerHTML = '';
    Array.prototype.forEach.call(fieldEl.querySelectorAll('.orb'), function (o) { o.remove(); });
  }

  // ---------- 啟動 ----------
  loadPlayers();
  newLadder();
  newResult();
  starts = new Array(N).fill(null);
  selected = nextUnassigned();
  drawLadder();
  if (!result.ok) ui.bannerText(bannerEl, '無法完成分配，請查看下方原因');
  renderAll();
})();

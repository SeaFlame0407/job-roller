/* 首頁：玩家設定 */
(function () {
  'use strict';
  var D = FF.data, store = FF.store, ui = FF.ui, h = ui.h, $ = ui.$;
  var state = store.load();
  ui.mountTopbar('home');

  var listEl = $('#players'), statusEl = $('#status');
  var expanded = new Set();   // 只存在畫面中的展開狀態，不寫入 localStorage
  var statusTimer = null;

  function persist(rerender) {
    store.save(state);
    if (rerender) render();
    clearTimeout(statusTimer);
    statusTimer = setTimeout(updateStatus, 120);
  }

  function updateStatus() {
    var r = FF.solver.solve(state);
    statusEl.innerHTML = '';
    if (r.ok) {
      statusEl.className = 'status-line';
      statusEl.textContent = '✔ 可以組成 ' + state.mode + ' 人隊伍（' + r.combos + ' 種定位組合），選一個玩法開始抽籤吧';
    } else {
      statusEl.className = 'status-line bad';
      statusEl.appendChild(h('strong', { text: '⚠ 目前無法完成分配：' }));
      statusEl.appendChild(h('ul', null, r.reasons.map(function (x) { return h('li', { text: x }); })));
    }
  }

  // 切換人數時，自動調整「參加」人數
  function adjustActive() {
    var size = state.mode;
    var act = state.players.filter(function (p) { return p.active; });
    if (act.length > size) act.slice(size).forEach(function (p) { p.active = false; });
    else if (act.length < size) {
      state.players.filter(function (p) { return !p.active; }).slice(0, size - act.length).forEach(function (p) { p.active = true; });
    }
  }

  function paintTop() {
    Array.prototype.forEach.call(document.querySelectorAll('.seg button'), function (b) {
      b.classList.toggle('on', Number(b.dataset.mode) === state.mode);
    });
    $('#uniqueJobs').checked = state.uniqueJobs;
  }

  function playerCard(p, idx) {
    var open = expanded.has(p.id);
    var card = h('div', { class: 'player-card' + (p.active ? '' : ' inactive') + (open ? ' open' : ''), 'data-id': p.id });
    var count = h('span', { class: 'count' });
    // 收合時顯示的定位摘要（每個定位已選幾個職業）
    var summaryEl = h('div', { class: 'role-summary' });
    function paintCount() {
      count.textContent = '已選 ' + p.jobs.length + ' / ' + D.JOBS.length;
      summaryEl.innerHTML = '';
      D.ROLE_ORDER.forEach(function (rid) {
        var r = D.ROLES[rid], all = D.jobsByRole(rid), n = all.filter(function (j) { return p.jobs.indexOf(j.id) >= 0; }).length;
        summaryEl.appendChild(h('span', { class: 'rs-chip' + (n ? '' : ' zero'), style: { '--rc': r.color, '--rs': r.soft }, title: r.name }, [r.name.replace('輸出', '') + ' ' + n]));
      });
    }
    paintCount();
    var toggleBtn = h('button', { class: 'expand-btn', type: 'button', 'aria-expanded': open ? 'true' : 'false', text: open ? '收合' : '編輯職業' });
    toggleBtn.addEventListener('click', function () {
      open = !open;
      if (open) expanded.add(p.id); else expanded.delete(p.id);
      card.classList.toggle('open', open);
      toggleBtn.textContent = open ? '收合' : '編輯職業';
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    var nameInput = h('input', { class: 'player-name', type: 'text', maxlength: '20', value: p.name, placeholder: '玩家' + (idx + 1), 'aria-label': '玩家名稱' });
    nameInput.addEventListener('input', function () { p.name = nameInput.value; persist(false); });

    var activeBox = h('input', { type: 'checkbox' }); activeBox.checked = p.active;
    activeBox.addEventListener('change', function () { p.active = activeBox.checked; card.classList.toggle('inactive', !p.active); persist(false); });

    card.appendChild(h('div', { class: 'player-top' }, [
      h('span', { class: 'player-num', text: String(idx + 1) }),
      nameInput,
      h('label', { class: 'switch', title: '是否參加本次抽籤' }, [activeBox, '參加']),
      h('button', { class: 'btn btn-danger btn-sm', type: 'button', title: '刪除玩家', 'aria-label': '刪除玩家', text: '✕', onclick: function () {
        if (!confirm('確定刪除「' + (p.name || '玩家' + (idx + 1)) + '」？')) return;
        state.players = state.players.filter(function (x) { return x !== p; });
        persist(true);
      } })
    ]));
    card.appendChild(h('div', { class: 'player-sum' }, [summaryEl, toggleBtn]));
    var body = h('div', { class: 'player-body' });

    var boxes = [];
    function setAll(on, role) {
      boxes.forEach(function (b) { if (!role || D.JOB_MAP[b.value].role === role) b.checked = on; });
      sync();
    }
    function sync() {
      p.jobs = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      paintCount(); persist(false);
    }

    body.appendChild(h('div', { class: 'player-tools' }, [
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: '全選', onclick: function () { setAll(true); } }),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: '全部取消', onclick: function () { setAll(false); } }),
      count
    ]));

    D.ROLE_ORDER.forEach(function (rid) {
      var role = D.ROLES[rid];
      var row = h('div', { class: 'job-row' });
      D.jobsByRole(rid).forEach(function (j) {
        var cb = h('input', { type: 'checkbox', value: j.id, 'aria-label': j.name });
        cb.checked = p.jobs.indexOf(j.id) >= 0;
        cb.addEventListener('change', sync);
        boxes.push(cb);
        row.appendChild(h('label', { class: 'job-toggle', title: j.name + '（' + j.en + '）', style: { '--rc': role.color } }, [
          cb, h('img', { src: D.jobIcon(j.id), alt: '', width: 38, height: 38, draggable: 'false' })
        ]));
      });
      body.appendChild(h('div', { class: 'role-block' }, [
        h('div', { class: 'role-label', style: { '--rc': role.color } }, [
          role.name,
          h('button', { type: 'button', text: '切換', onclick: function () {
            var anyOff = boxes.some(function (b) { return D.JOB_MAP[b.value].role === rid && !b.checked; });
            setAll(anyOff, rid);
          } })
        ]),
        row
      ]));
    });
    card.appendChild(body);
    return card;
  }

  function render() {
    paintTop();
    listEl.innerHTML = '';
    state.players.forEach(function (p, i) { listEl.appendChild(playerCard(p, i)); });
    if (!state.players.length) listEl.appendChild(h('p', { class: 'summary', text: '目前沒有玩家，請按「新增玩家」。' }));
  }

  Array.prototype.forEach.call(document.querySelectorAll('.seg button'), function (b) {
    b.addEventListener('click', function () { state.mode = Number(b.dataset.mode); adjustActive(); persist(true); });
  });
  $('#uniqueJobs').addEventListener('change', function (e) { state.uniqueJobs = e.target.checked; persist(false); });
  $('#addPlayer').addEventListener('click', function () {
    if (state.players.length >= 16) { ui.toast('最多 16 位玩家'); return; }
    var p = store.newPlayer('', []);
    p.active = state.players.filter(function (x) { return x.active; }).length < state.mode;
    state.players.push(p); expanded.add(p.id); persist(true);
    var inputs = listEl.querySelectorAll('.player-name'); inputs[inputs.length - 1].focus();
  });
  $('#allOn').addEventListener('click', function () { state.players.forEach(function (p) { p.jobs = D.JOBS.map(function (j) { return j.id; }); }); persist(true); });
  $('#allOff').addEventListener('click', function () { state.players.forEach(function (p) { p.jobs = []; }); persist(true); });
  $('#resetAll').addEventListener('click', function () {
    if (!confirm('確定重置所有玩家與職業設定？')) return;
    var muted = state.muted; state = store.defaults(); state.muted = muted; persist(true);
  });

  render();
  updateStatus();
})();

/* 玩法 B：翻牌抽籤 */
(function () {
  'use strict';
  var D = FF.data, ui = FF.ui, h = ui.h, $ = ui.$, sfx = ui.sfx;
  ui.mountTopbar('cards');
  $('#summary').textContent = ui.summaryLine();

  var deck = $('#deck'), bannerEl = $('#banner'), resultEl = $('#result');
  var result = null, revealed = new Set(), shown = new Set(), token = 0, busy = false;
  // revealed：已點擊翻牌；shown：翻牌動畫完成、已顯示在結果面板

  function backFace(name) {
    return h('div', { class: 'face back' }, [
      h('div', { class: 'sigil' }),
      h('div', { class: 'bname', text: name }),
      h('div', { class: 'hint', text: '點擊翻牌' })
    ]);
  }

  function frontFace(e) {
    var role = D.ROLES[e.role], job = D.JOB_MAP[e.jobId];
    return h('div', { class: 'face front' }, [
      h('div', { class: 'slot', text: e.slot }),
      h('img', { class: 'role-wm', src: D.roleIcon(e.role), alt: '' }),
      h('img', { class: 'big', src: D.jobIcon(e.jobId), alt: job.name, draggable: 'false' }),
      h('div', { class: 'jname', text: job.name }),
      h('div', { class: 'jen', text: job.en.toUpperCase() }),
      ui.roleTag(e.role),
      h('div', { class: 'pname', text: e.name })
    ]);
  }

  // 尚未發牌：只顯示背面（不可翻）
  function renderIdle() {
    deck.innerHTML = '';
    ui.participants().forEach(function (p, i) {
      var c = h('div', { class: 'fcard idle' }, [h('div', { class: 'card-inner' }, [backFace((p.name || '').trim() || '玩家' + (i + 1))])]);
      c.querySelector('.hint').textContent = '等待發牌';
      c.addEventListener('click', function () { deal(); });
      deck.appendChild(c);
    });
  }

  function renderDeck() {
    deck.innerHTML = '';
    var seats = result.team.slice().sort(function (a, b) { return a.seat - b.seat; });
    seats.forEach(function (e, i) {
      var role = D.ROLES[e.role];
      var card = h('div', {
        class: 'fcard dealing', tabindex: '0', role: 'button', 'aria-label': e.name + ' 的命運卡，點擊翻牌',
        'data-id': e.playerId, style: { '--rc': role.color, '--rs': role.soft, 'animation-delay': (i * 0.06) + 's', '--dx': ((i % 4) - 1.5) * -40 + 'px' }
      }, [
        h('div', { class: 'card-inner' }, [backFace(e.name), frontFace(e)]),
        h('div', { class: 'burst' })
      ]);
      card.addEventListener('click', function () { flip(e, card); });
      card.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); flip(e, card); } });
      card.addEventListener('animationend', function (ev) { if (ev.animationName === 'deal') card.classList.remove('dealing'); });
      deck.appendChild(card);
    });
  }

  function flip(e, card, quiet) {
    if (revealed.has(e.playerId) || busy) return;
    revealed.add(e.playerId);
    card.classList.add('flipped');
    card.setAttribute('aria-label', e.name + '：' + e.slot + ' ' + D.JOB_MAP[e.jobId].name);
    sfx.flip();
    var myToken = token;
    setTimeout(function () {
      if (myToken !== token) return;
      shown.add(e.playerId);
      if (!quiet) { sfx.chime(e.role); ui.banner(bannerEl, e); }
      ui.renderTeam(resultEl, result, shown);
      if (shown.size === result.team.length) {
        sfx.fanfare(); ui.bannerText(bannerEl, '全部命運卡已揭曉！'); ui.toast('隊伍已全部揭曉！');
      }
    }, 300);
  }

  function deal() {
    if (busy) return;
    token++;
    var hadCards = deck.querySelector('.fcard.flipped');
    function go() {
      result = ui.draw();
      revealed = new Set(); shown = new Set();
      $('#summary').textContent = ui.summaryLine();
      if (!result.ok) {
        sfx.error(); renderIdle(); ui.renderTeam(resultEl, result);
        ui.bannerText(bannerEl, '無法完成分配，請查看下方原因'); busy = false; return;
      }
      renderDeck();
      sfx.whoosh(0.7);
      ui.renderTeam(resultEl, result, shown);
      ui.bannerText(bannerEl, '點擊任一張卡牌翻開，或按「一次揭曉全部」');
      $('#btnStart').textContent = '重新發牌';
      busy = false;
    }
    busy = true;
    if (hadCards) {
      // 先把翻開的牌蓋回去，再發新牌，避免新結果在翻回過程中被看見
      Array.prototype.forEach.call(deck.querySelectorAll('.fcard'), function (c) { c.classList.remove('flipped'); });
      sfx.flip();
      setTimeout(go, 500);
    } else go();
  }

  function revealAll() {
    if (!result || !result.ok) { deal(); if (!result || !result.ok) return; }
    var cards = Array.prototype.slice.call(deck.querySelectorAll('.fcard'));
    var pending = cards.filter(function (c) { return !revealed.has(c.dataset.id); });
    var myToken = token;
    pending.forEach(function (c, i) {
      setTimeout(function () {
        if (myToken !== token) return;
        flip(result.byPlayer[c.dataset.id], c, i < pending.length - 1);
      }, 120 + i * 140);
    });
  }

  $('#btnStart').addEventListener('click', deal);
  $('#btnAll').addEventListener('click', revealAll);
  $('#btnReroll').addEventListener('click', function () { deal(); ui.toast('已重新產生隨機結果'); });
  $('#btnCopy').addEventListener('click', function () {
    if (result && result.ok && shown.size < result.team.length) { ui.toast('還有卡牌未翻開，請先全部揭曉再複製'); return; }
    ui.copyResult(result);
  });

  renderIdle();
})();

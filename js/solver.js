/* =========================================================
 * 抽籤演算法（四種玩法共用）
 * 1. 依隊伍模板（4 人 / 8 人）列舉「所有」合法的 玩家→定位 組合。
 * 2. 隨機打亂後逐一嘗試指派職業（只從玩家勾選的職業中選，可選擇職業不重複）。
 * 3. 若無解，以 Hall 定理逐一檢查定位需求，回報明確原因。
 * 動畫只負責「揭曉」solve() 的結果，不會影響結果本身。
 * ========================================================= */
(function (root) {
  'use strict';
  var D = root.FF.data;

  // ---------- 亂數：優先使用 crypto ----------
  function cryptoRandom() {
    var c = root.crypto;
    if (c && c.getRandomValues) {
      var a = new Uint32Array(1);
      c.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }
  function randInt(n, rng) { return Math.floor((rng || cryptoRandom)() * n); }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1, rng);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------- 隊伍模板 ----------
  // slots: 每一種「位置類型」可接受哪些定位
  function template(size) {
    if (size === 4) {
      return {
        size: 4,
        counts: { tank: 1, healer: 1, dps: 2 },
        mins: { melee: 0, ranged: 0, caster: 0 },
        slots: [
          { key: 'tank',   label: '坦克', count: 1, accepts: ['tank'] },
          { key: 'healer', label: '治療', count: 1, accepts: ['healer'] },
          { key: 'dps',    label: 'DPS',  count: 2, accepts: D.DPS_ROLES }
        ]
      };
    }
    if (size === 8) {
      return {
        size: 8,
        counts: { tank: 2, healer: 2, dps: 4 },
        mins: { melee: 1, ranged: 1, caster: 1 },
        slots: [
          { key: 'tank',   label: '坦克',       count: 2, accepts: ['tank'] },
          { key: 'healer', label: '治療',       count: 2, accepts: ['healer'] },
          { key: 'melee',  label: '近戰輸出',   count: 1, accepts: ['melee'] },
          { key: 'ranged', label: '物理遠程',   count: 1, accepts: ['ranged'] },
          { key: 'caster', label: '魔法遠程',   count: 1, accepts: ['caster'] },
          { key: 'flex',   label: 'DPS 彈性位', count: 1, accepts: D.DPS_ROLES }
        ]
      };
    }
    throw new Error('不支援的隊伍人數：' + size);
  }

  function displayName(p, idx) {
    var n = (p.name || '').trim();
    return n || ('玩家' + (idx + 1));
  }

  // 玩家在各定位可用的職業
  function jobsByRoleOf(player) {
    var out = {};
    (player.jobs || []).forEach(function (id) {
      var j = D.JOB_MAP[id];
      if (!j) return;
      (out[j.role] = out[j.role] || []).push(id);
    });
    return out;
  }

  // ---------- 列舉所有合法的 玩家→定位 組合 ----------
  function enumerateRoleAssignments(players, tpl, fixed) {
    fixed = fixed || {};
    var results = [];
    var n = players.length;
    var cur = new Array(n);
    var cnt = { tank: 0, healer: 0, melee: 0, ranged: 0, caster: 0 };
    var options = players.map(function (p) {
      if (fixed[p.id]) return [fixed[p.id].role];
      var byRole = jobsByRoleOf(p);
      return D.ROLE_ORDER.filter(function (r) { return byRole[r] && byRole[r].length; });
    });

    function dpsCount() { return cnt.melee + cnt.ranged + cnt.caster; }

    (function rec(i) {
      if (i === n) {
        if (cnt.tank !== tpl.counts.tank || cnt.healer !== tpl.counts.healer || dpsCount() !== tpl.counts.dps) return;
        if (cnt.melee < tpl.mins.melee || cnt.ranged < tpl.mins.ranged || cnt.caster < tpl.mins.caster) return;
        results.push(cur.slice());
        return;
      }
      var opts = options[i];
      for (var k = 0; k < opts.length; k++) {
        var r = opts[k];
        if (r === 'tank' && cnt.tank >= tpl.counts.tank) continue;
        if (r === 'healer' && cnt.healer >= tpl.counts.healer) continue;
        if (D.DPS_ROLES.indexOf(r) >= 0 && dpsCount() >= tpl.counts.dps) continue;
        cnt[r]++; cur[i] = r;
        rec(i + 1);
        cnt[r]--;
      }
    })(0);
    return results;
  }

  // ---------- 在指定定位下指派職業（隨機回溯） ----------
  function assignJobs(players, roles, uniqueJobs, fixed, rng) {
    var n = players.length;
    var chosen = new Array(n);
    var used = {};
    var pools = players.map(function (p, i) {
      if (fixed[p.id]) return [fixed[p.id].jobId];
      return shuffle(jobsByRoleOf(p)[roles[i]] || [], rng);
    });
    // 固定的職業先佔用
    players.forEach(function (p, i) { if (fixed[p.id]) { chosen[i] = fixed[p.id].jobId; used[chosen[i]] = true; } });
    // 選擇少的玩家先處理，加快回溯
    var order = [];
    for (var i = 0; i < n; i++) if (!fixed[players[i].id]) order.push(i);
    order.sort(function (a, b) { return pools[a].length - pools[b].length; });

    function rec(k) {
      if (k === order.length) return true;
      var idx = order[k];
      var pool = pools[idx];
      for (var t = 0; t < pool.length; t++) {
        var j = pool[t];
        if (uniqueJobs && used[j]) continue;
        chosen[idx] = j; used[j] = true;
        if (rec(k + 1)) return true;
        delete used[j];
      }
      return false;
    }
    return rec(0) ? chosen : null;
  }

  // ---------- 無解原因（Hall 定理檢查） ----------
  function diagnose(players, tpl) {
    var reasons = [];
    var names = players.map(displayName);
    var empty = players.filter(function (p) { return !(p.jobs && p.jobs.length); });
    if (empty.length) {
      reasons.push('以下玩家尚未勾選任何職業：' + empty.map(function (p) { return names[players.indexOf(p)]; }).join('、'));
    }
    var canFill = players.map(function (p) {
      var byRole = jobsByRoleOf(p);
      return tpl.slots.map(function (s) {
        return s.accepts.some(function (r) { return byRole[r] && byRole[r].length; });
      });
    });
    var S = tpl.slots.length;
    var failing = [];
    var masks = [];
    for (var m = 1; m < (1 << S); m++) masks.push(m);
    masks.sort(function (a, b) { return popcount(a) - popcount(b); });
    masks.forEach(function (mask) {
      if (failing.some(function (f) { return (f & mask) === f; })) return; // 已有更小的失敗集合
      var need = 0, labels = [];
      for (var s = 0; s < S; s++) if (mask & (1 << s)) { need += tpl.slots[s].count; labels.push(tpl.slots[s].label); }
      var cands = [];
      players.forEach(function (p, i) {
        for (var s = 0; s < S; s++) if ((mask & (1 << s)) && canFill[i][s]) { cands.push(names[i]); return; }
      });
      if (cands.length < need) {
        failing.push(mask);
        var who = cands.length ? '（' + cands.join('、') + '）' : '';
        if (labels.length === 1) {
          reasons.push('需要 ' + need + ' 名「' + labels[0] + '」，但只有 ' + cands.length + ' 位玩家勾選了可擔任的職業' + who + '。');
        } else {
          reasons.push('「' + labels.join(' + ') + '」合計需要 ' + need + ' 人，但能擔任其中任一位置的玩家只有 ' +
            cands.length + ' 位' + who + '；每位玩家只能佔一個位置。');
        }
      }
    });
    return reasons;
  }
  function popcount(x) { var c = 0; while (x) { c += x & 1; x >>= 1; } return c; }

  // ---------- 位置標籤 ----------
  var SLOT_ORDER = ['tank', 'healer', 'melee', 'ranged', 'caster', 'flex', 'dps'];
  // fixed：已揭曉玩家保留原本的位置標籤（fixed[pid].slot），避免重抽後標籤跳動
  function labelSlots(entries, tpl, rng, fixed) {
    fixed = fixed || {};
    var byRole = {};
    entries.forEach(function (e) { (byRole[e.role] = byRole[e.role] || []).push(e); });
    function prev(e) { return fixed[e.playerId] && fixed[e.playerId].slot; }
    function numbered(list, key, label) {
      list = shuffle(list || [], rng);
      var labels = list.length > 1 ? list.map(function (_, i) { return label + ' ' + (i + 1); }) : [label];
      var free = labels.slice(), pending = [];
      list.forEach(function (e) {
        var k = free.indexOf(prev(e));
        if (k >= 0) { e.slot = free[k]; free.splice(k, 1); } else pending.push(e);
      });
      pending.forEach(function (e) { e.slot = free.shift(); });
      list.forEach(function (e) { e.slotKey = key; e.order = SLOT_ORDER.indexOf(key) * 10 + labels.indexOf(e.slot); });
    }
    numbered(byRole.tank, 'tank', '坦克');
    numbered(byRole.healer, 'healer', '治療');
    if (tpl.size === 4) {
      var dps = [].concat(byRole.melee || [], byRole.ranged || [], byRole.caster || []);
      numbered(dps, 'dps', 'DPS');
    } else {
      var extras = [];
      D.DPS_ROLES.forEach(function (r) {
        var list = shuffle(byRole[r] || [], rng);
        var tplSlot = tpl.slots.filter(function (s) { return s.key === r; })[0];
        // 優先：原本就是此位置的已揭曉玩家 > 未揭曉玩家 > 原本在彈性位的已揭曉玩家
        function rank(e) { var p = prev(e); return p === tplSlot.label ? 0 : (p ? 2 : 1); }
        list.sort(function (a, b) { return rank(a) - rank(b); });
        list.forEach(function (e, i) {
          if (i === 0) { e.slotKey = r; e.slot = tplSlot.label; e.order = SLOT_ORDER.indexOf(r) * 10; }
          else extras.push(e);
        });
      });
      extras.forEach(function (e, i) { e.slotKey = 'flex'; e.slot = 'DPS 彈性位'; e.order = SLOT_ORDER.indexOf('flex') * 10 + i; });
    }
  }

  /**
   * solve(state, opts)
   *  state: { players:[{id,name,active,jobs:[]}], mode:4|8, uniqueJobs:bool }
   *  opts.fixed: { playerId: { role, jobId, slot? } } 已揭曉、需保留的結果（命運爬格子「重抽」用）
   *  opts.rng: 自訂亂數（測試用）
   * 回傳 { ok:true, team, byPlayer, combos } 或 { ok:false, reasons:[] }
   */
  function solve(state, opts) {
    opts = opts || {};
    var rng = opts.rng || cryptoRandom;
    var fixed = opts.fixed || {};
    var size = Number(state.mode) === 4 ? 4 : 8;
    var tpl = template(size);
    var players = (state.players || []).filter(function (p) { return p.active !== false; });

    if (players.length !== size) {
      return { ok: false, size: size, reasons: [
        size + ' 人副本需要剛好 ' + size + ' 位參加玩家，目前勾選參加的有 ' + players.length + ' 位。請到玩家設定調整「參加」。'
      ] };
    }

    // 已揭曉且位於「DPS 彈性位」的玩家：同定位必須還有另一人佔據該定位，標籤才不會改變
    if (size === 8) {
      var mins = { melee: tpl.mins.melee, ranged: tpl.mins.ranged, caster: tpl.mins.caster };
      Object.keys(fixed).forEach(function (id) {
        var f = fixed[id];
        if (f.slot === 'DPS 彈性位' && mins[f.role] != null) mins[f.role] = Math.max(mins[f.role], 2);
      });
      tpl.mins = mins;
    }
    var combos = enumerateRoleAssignments(players, tpl, fixed);
    if (!combos.length) {
      var reasons = diagnose(players, tpl);
      if (Object.keys(fixed).length) reasons.push('（已揭曉的玩家結果被保留，因此剩餘位置無法再重新分配。）');
      if (!reasons.length) reasons.push('找不到符合定位需求的組合，請檢查玩家勾選的職業。');
      return { ok: false, size: size, reasons: reasons };
    }

    var uniqueJobs = state.uniqueJobs !== false;
    // 惰性 Fisher–Yates：隨機挑一個定位組合嘗試，失敗才換下一個
    for (var k = 0; k < combos.length; k++) {
      var pick = k + randInt(combos.length - k, rng);
      var tmp = combos[k]; combos[k] = combos[pick]; combos[pick] = tmp;
      var roles = combos[k];
      var jobs = assignJobs(players, roles, uniqueJobs, fixed, rng);
      if (!jobs) continue;
      var team = players.map(function (p, i) {
        return { playerId: p.id, name: displayName(p, i), role: roles[i], jobId: jobs[i], seat: i };
      });
      labelSlots(team, tpl, rng, fixed);
      var byPlayer = {};
      team.forEach(function (e) { byPlayer[e.playerId] = e; });
      team.sort(function (a, b) { return a.order - b.order; });
      return { ok: true, size: size, team: team, byPlayer: byPlayer, combos: combos.length, createdAt: Date.now() };
    }
    return { ok: false, size: size, reasons: [
      '定位人數可以湊齊，但在「職業不重複」的限制下找不到合法組合（例如多位玩家能擔任的同定位職業只有同一個）。',
      '可以讓相關玩家多勾選幾個職業，或在玩家設定中關閉「職業不重複」。'
    ] };
  }

  /** 驗證結果是否完全合法（測試與執行期自我檢查用） */
  function validate(state, result) {
    var errs = [];
    var size = Number(state.mode) === 4 ? 4 : 8;
    var tpl = template(size);
    var players = state.players.filter(function (p) { return p.active !== false; });
    if (result.team.length !== size) errs.push('人數錯誤');
    var seen = {}, jobsSeen = {}, cnt = { tank: 0, healer: 0, melee: 0, ranged: 0, caster: 0 };
    result.team.forEach(function (e) {
      var p = players.filter(function (x) { return x.id === e.playerId; })[0];
      if (!p) errs.push('不存在的玩家 ' + e.playerId);
      if (seen[e.playerId]) errs.push('玩家重複 ' + e.name);
      seen[e.playerId] = true;
      if (p && p.jobs.indexOf(e.jobId) < 0) errs.push(e.name + ' 未勾選 ' + e.jobId);
      if (D.JOB_MAP[e.jobId].role !== e.role) errs.push('定位與職業不符 ' + e.jobId);
      if (state.uniqueJobs !== false && jobsSeen[e.jobId]) errs.push('職業重複 ' + e.jobId);
      jobsSeen[e.jobId] = true;
      cnt[e.role]++;
    });
    if (cnt.tank !== tpl.counts.tank) errs.push('坦克數量 ' + cnt.tank);
    if (cnt.healer !== tpl.counts.healer) errs.push('治療數量 ' + cnt.healer);
    if (cnt.melee + cnt.ranged + cnt.caster !== tpl.counts.dps) errs.push('DPS 數量錯誤');
    D.DPS_ROLES.forEach(function (r) { if (cnt[r] < tpl.mins[r]) errs.push(r + ' 不足'); });
    return errs;
  }

  root.FF.solver = { solve: solve, validate: validate, template: template, shuffle: shuffle, randInt: randInt, random: cryptoRandom };
})(typeof window !== 'undefined' ? window : globalThis);

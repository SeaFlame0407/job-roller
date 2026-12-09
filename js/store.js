/* =========================================================
 * localStorage 保存：玩家名單、職業勾選、副本人數、選項
 * ========================================================= */
(function (root) {
  'use strict';
  var D = root.FF.data;
  var KEY = 'ff14-job-roller:v1';
  var ALL = D.JOBS.map(function (j) { return j.id; });

  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function newPlayer(name, jobs) {
    return { id: uid(), name: name || '', active: true, jobs: (jobs || ALL).slice() };
  }

  function defaults() {
    var names = ['光之戰士', '拉拉菲爾', '貓魅族', '敖龍族', '精靈族', '鮫人族', '維埃拉', '硌獅族'];
    return {
      version: 1,
      mode: 8,
      uniqueJobs: true,
      muted: false,
      players: names.map(function (n) { return newPlayer(n); })
    };
  }

  function sanitize(s) {
    var d = defaults();
    if (!s || typeof s !== 'object') return d;
    var out = {
      version: 1,
      mode: Number(s.mode) === 4 ? 4 : 8,
      uniqueJobs: s.uniqueJobs !== false,
      muted: !!s.muted,
      players: Array.isArray(s.players) ? s.players.filter(Boolean).map(function (p) {
        return {
          id: typeof p.id === 'string' && p.id ? p.id : uid(),
          name: String(p.name == null ? '' : p.name).slice(0, 20),
          active: p.active !== false,
          jobs: Array.isArray(p.jobs) ? p.jobs.filter(function (j, i, a) { return D.JOB_MAP[j] && a.indexOf(j) === i; }) : []
        };
      }) : d.players
    };
    return out;
  }

  function load() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(KEY);
      if (!raw) { var d = defaults(); save(d); return d; } // 立即保存，確保玩家 id 穩定
      return sanitize(JSON.parse(raw));
    } catch (e) {
      return defaults();
    }
  }

  function save(state) {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- 匯出 / 匯入（分享玩家名單與職業） ---------- */
  var EXPORT_APP = 'ff14-job-roller';
  var MAX_PLAYERS = 16;

  function normName(n) { return String(n == null ? '' : n).trim(); }

  // 只匯出名稱與職業（不含 id / 參加狀態等本機設定）
  function exportPlayers(state) {
    return {
      app: EXPORT_APP,
      version: 1,
      exportedAt: new Date().toISOString(),
      players: state.players.map(function (p) { return { name: p.name, jobs: p.jobs.slice() }; })
    };
  }

  // 解析匯入檔：接受本工具匯出的格式，或直接是玩家陣列
  function parseImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('檔案不是有效的 JSON'); }
    var list = Array.isArray(data) ? data : (data && Array.isArray(data.players) ? data.players : null);
    if (!list) throw new Error('檔案裡找不到玩家資料');
    var seen = Object.create(null), out = [];
    list.forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      var name = normName(p.name).slice(0, 20);
      if (!name) return;                        // 沒名字無法比對，略過
      var jobs = Array.isArray(p.jobs) ? p.jobs.filter(function (j, i, a) { return D.JOB_MAP[j] && a.indexOf(j) === i; }) : [];
      if (seen[name] != null) out[seen[name]].jobs = jobs; // 檔案內重複名稱：以後面的為準
      else { seen[name] = out.length; out.push({ name: name, jobs: jobs }); }
    });
    if (!out.length) throw new Error('檔案裡沒有任何有名字的玩家');
    return out;
  }

  // 合併：名稱相同 → 覆蓋職業；目前名單裡、檔案沒有的玩家 → 不動；檔案裡的新名稱 → 新增
  function mergeImport(state, imported) {
    var r = { updated: [], added: [], skipped: [] };
    imported.forEach(function (ip) {
      var hit = state.players.filter(function (p) { return normName(p.name) === ip.name; });
      if (hit.length) {
        hit.forEach(function (p) { p.jobs = ip.jobs.slice(); });
        r.updated.push(ip.name);
      } else if (state.players.length < MAX_PLAYERS) {
        var np = newPlayer(ip.name, ip.jobs);
        np.active = state.players.filter(function (x) { return x.active; }).length < state.mode;
        state.players.push(np);
        r.added.push(ip.name);
      } else {
        r.skipped.push(ip.name);
      }
    });
    return r;
  }

  root.FF.store = { KEY: KEY, load: load, save: save, defaults: defaults, newPlayer: newPlayer, sanitize: sanitize,
    MAX_PLAYERS: MAX_PLAYERS, exportPlayers: exportPlayers, parseImport: parseImport, mergeImport: mergeImport };
})(typeof window !== 'undefined' ? window : globalThis);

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

  root.FF.store = { KEY: KEY, load: load, save: save, defaults: defaults, newPlayer: newPlayer, sanitize: sanitize };
})(typeof window !== 'undefined' ? window : globalThis);

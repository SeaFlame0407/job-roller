/* =========================================================
 * 阿彌陀籤（鬼腳圖）路線生成與追蹤 —— 與職業分配完全無關的純邏輯
 *
 * ladder = { n, rows, rungs: [{ gap, row, y }] }
 *   n     垂直線數量
 *   gap   橫線連接第 gap 與 gap+1 條垂直線
 *   y     0~1 之間的高度（0 = 頂端）
 * 規則：同一 row 中，相鄰的兩個 gap 不能同時有橫線（同一高度不會有兩條橫線共用端點），
 * 因此每條路線都唯一確定，且起點→終點必定是一對一（排列）。
 * ========================================================= */
(function (root) {
  'use strict';

  var TOP = 0.07, BOTTOM = 0.93;

  function rand(rng) { return (rng || (root.FF && root.FF.solver ? root.FF.solver.random : Math.random))(); }

  function generate(n, opts) {
    opts = opts || {};
    var rng = opts.rng;
    if (n < 2) throw new Error('至少需要 2 條路線');
    var rows = opts.rows || (n <= 4 ? 9 : 14);
    var prob = opts.prob == null ? 0.5 : opts.prob;
    var minPerGap = opts.minPerGap == null ? 2 : opts.minPerGap;
    var grid = [];                       // grid[row][gap] = true/false
    for (var r = 0; r < rows; r++) {
      grid.push([]);
      for (var g = 0; g < n - 1; g++) {
        var blocked = g > 0 && grid[r][g - 1];
        grid[r].push(!blocked && rand(rng) < prob);
      }
    }
    // 每個間隔至少 minPerGap 條橫線，讓路線充分交錯。
    // 若某列被左右鄰居擋住，且鄰居的橫線數量仍有餘裕，就把鄰居那條移走再放。
    var counts = [];
    for (g = 0; g < n - 1; g++) counts.push(grid.reduce(function (s, row) { return s + (row[g] ? 1 : 0); }, 0));
    for (g = 0; g < n - 1; g++) {
      var tries = 0;
      while (counts[g] < minPerGap && tries++ < 400) {
        r = Math.floor(rand(rng) * rows);
        if (grid[r][g]) continue;
        var L = g > 0 && grid[r][g - 1], R = g < n - 2 && grid[r][g + 1];
        if ((L && counts[g - 1] <= minPerGap) || (R && counts[g + 1] <= minPerGap)) continue;
        if (L) { grid[r][g - 1] = false; counts[g - 1]--; }
        if (R) { grid[r][g + 1] = false; counts[g + 1]--; }
        grid[r][g] = true; counts[g]++;
      }
    }
    var step = (BOTTOM - TOP) / rows;
    var rungs = [];
    for (r = 0; r < rows; r++) {
      for (g = 0; g < n - 1; g++) {
        if (!grid[r][g]) continue;
        var jitter = (rand(rng) - 0.5) * step * 0.5;   // 高度稍微錯落，看起來更像手繪梯子
        rungs.push({ gap: g, row: r, y: TOP + (r + 0.5) * step + jitter });
      }
    }
    rungs.sort(function (a, b) { return a.y - b.y; });
    return { n: n, rows: rows, rungs: rungs };
  }

  /** 從某個起點往下追蹤，回傳終點與經過的轉折點（points: [{line, y}]） */
  function trace(ladder, start) {
    var line = start, y = 0, points = [{ line: line, y: 0 }];
    for (var i = 0; i < ladder.rungs.length; i++) {
      var rg = ladder.rungs[i];
      if (rg.y <= y) continue;
      if (rg.gap === line || rg.gap === line - 1) {
        var other = rg.gap === line ? line + 1 : line - 1;
        points.push({ line: line, y: rg.y });
        points.push({ line: other, y: rg.y });
        line = other; y = rg.y;
      }
    }
    points.push({ line: line, y: 1 });
    return { start: start, end: line, points: points };
  }

  function permutation(ladder) {
    var out = [];
    for (var s = 0; s < ladder.n; s++) out.push(trace(ladder, s).end);
    return out;
  }

  /** 檢查梯子是否合法：無共用端點、路線一對一、每條路線都能抵達底部 */
  function validate(ladder) {
    var errs = [];
    var byRow = {};
    ladder.rungs.forEach(function (r) {
      if (r.gap < 0 || r.gap > ladder.n - 2) errs.push('橫線超出範圍');
      if (!(r.y > 0 && r.y < 1)) errs.push('橫線高度錯誤');
      (byRow[r.row] = byRow[r.row] || []).push(r.gap);
    });
    Object.keys(byRow).forEach(function (row) {
      var gaps = byRow[row].slice().sort(function (a, b) { return a - b; });
      for (var i = 1; i < gaps.length; i++) if (gaps[i] - gaps[i - 1] < 2) errs.push('第 ' + row + ' 列橫線共用端點');
    });
    // 不同列的橫線若高度相同又相鄰，也會造成歧義
    for (var i = 1; i < ladder.rungs.length; i++) {
      var a = ladder.rungs[i - 1], b = ladder.rungs[i];
      if (a.y === b.y && Math.abs(a.gap - b.gap) < 2) errs.push('同高度橫線相鄰');
    }
    var perm = permutation(ladder);
    var seen = {};
    perm.forEach(function (e) {
      if (e < 0 || e >= ladder.n) errs.push('終點超出範圍');
      if (seen[e]) errs.push('終點重複 ' + e);
      seen[e] = true;
    });
    for (var s = 0; s < ladder.n; s++) {
      var p = trace(ladder, s).points;
      if (p[p.length - 1].y !== 1) errs.push('路線 ' + s + ' 未抵達底部');
      for (var k = 1; k < p.length; k++) {
        if (p[k].y < p[k - 1].y) errs.push('路線 ' + s + ' 往上走');
        if (p[k].line !== p[k - 1].line && (Math.abs(p[k].line - p[k - 1].line) !== 1 || p[k].y !== p[k - 1].y)) errs.push('路線 ' + s + ' 非法橫移');
      }
    }
    return errs;
  }

  root.FF = root.FF || {};
  root.FF.amida = { generate: generate, trace: trace, permutation: permutation, validate: validate };
})(typeof window !== 'undefined' ? window : globalThis);

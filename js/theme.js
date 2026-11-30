/* =========================================================
 * 明亮 / 黑暗主題
 * - 於 <head> 同步載入，在畫面繪製前套用主題，避免閃白。
 * - 主題選擇獨立存放在 localStorage 'ff14-job-roller:theme'，
 *   不影響玩家設定資料（'ff14-job-roller:v1'）。
 * - 尚未選擇過時，跟隨系統的深色模式設定。
 * ========================================================= */
(function (root) {
  'use strict';
  var KEY = 'ff14-job-roller:theme';
  var html = root.document.documentElement;

  function stored() {
    try { var t = root.localStorage.getItem(KEY); return t === 'dark' || t === 'light' ? t : null; } catch (e) { return null; }
  }
  function system() {
    return root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function apply(t) { html.setAttribute('data-theme', t); }
  function get() { return html.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

  var animTimer = null;
  function set(t, opts) {
    if (t !== 'dark' && t !== 'light') return;
    if (!(opts && opts.instant)) {
      // 切換時短暫加上過渡效果，平時不影響其他動畫
      html.classList.add('theme-anim');
      clearTimeout(animTimer);
      animTimer = setTimeout(function () { html.classList.remove('theme-anim'); }, 450);
    }
    apply(t);
    try { root.localStorage.setItem(KEY, t); } catch (e) { /* 無法保存時仍可切換 */ }
    var ev;
    try { ev = new CustomEvent('themechange', { detail: { theme: t } }); } catch (e) { ev = root.document.createEvent('CustomEvent'); ev.initCustomEvent('themechange', false, false, { theme: t }); }
    root.dispatchEvent(ev);
  }

  apply(stored() || system());

  // 使用者沒有手動選擇時，跟著系統切換
  if (root.matchMedia) {
    var mq = root.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function () { if (!stored()) { apply(system()); root.dispatchEvent(new CustomEvent('themechange', { detail: { theme: get() } })); } };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
  }

  root.FF = root.FF || {};
  root.FF.theme = { KEY: KEY, get: get, set: set, toggle: function () { set(get() === 'dark' ? 'light' : 'dark'); } };
})(window);

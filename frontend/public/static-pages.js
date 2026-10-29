// The public pages (/about, /privacy, /terms) carry both languages; this shows
// one. Same storage key as the app (src/core/i18n/locale.ts).
(function () {
  var KEY = 'bc.lang';
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage unavailable */ }
  var lang = saved === 'en' || saved === 'zh' ? saved : /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
  function set(l) {
    lang = l;
    root.dataset.lang = l;
    root.lang = l === 'zh' ? 'zh-CN' : 'en';
  }
  set(lang);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.sp-switch [data-lang]');
    if (!b) return;
    set(b.getAttribute('data-lang'));
    try { localStorage.setItem(KEY, lang); } catch { /* storage unavailable */ }
  });
})();

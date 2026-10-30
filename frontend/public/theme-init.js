// Runs before React to avoid a light flash for dark-mode users.
// Keep the storage key in sync with src/providers/ThemeProvider.tsx (KEY).
(function () {
  var pref = 'system';
  try { pref = localStorage.getItem('bc.theme') || 'system'; } catch { /* storage unavailable */ }
  var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // scripts run: hide the no-JavaScript fallback in #root (see static-pages.ts)
  document.documentElement.classList.add('js');
})();

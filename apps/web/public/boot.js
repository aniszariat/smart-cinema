// Runs before the app, as a plain script (allowed by the strict Content Security Policy, unlike an
// inline one): applies the saved theme and the URL's language and direction at once, so the
// first paint is already right. The app takes over from src/app/preferences.ts.
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem('sc-theme');
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
  } catch {
    // storage blocked: dark theme
  }
  var lang = location.pathname.split('/')[1];
  if (lang === 'fr' || lang === 'ar' || lang === 'en' || lang === 'de') {
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }
})();

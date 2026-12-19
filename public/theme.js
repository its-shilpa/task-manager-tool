// Runs before React so there is no light/dark flash.
try {
  var saved = localStorage.getItem('taskflow.theme');
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}

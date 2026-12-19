// Runs before React so there is no light/dark flash.
try {
  var saved = localStorage.getItem('taskflow.theme');
  var dark = saved !== 'light'; // dark is the default
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}

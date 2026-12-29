// Apply the saved theme before the first paint, even while the backend wakes.
try {
  document.documentElement.dataset.bsTheme = localStorage.getItem('tally.theme') === 'dark' ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.bsTheme = 'light';
}

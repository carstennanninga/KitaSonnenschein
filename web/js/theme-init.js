// Runs in <head> before the first paint: applies the saved appearance so the page does not flash. Logic mirrors darstellung.js.
(function () {
  try {
    var w = localStorage.getItem('kita.darstellung');
    if (w === 'hell' || w === 'dunkel') document.documentElement.setAttribute('data-theme', w === 'hell' ? 'light' : 'dark');
  } catch (e) { /* storage not available: follow the device */ }
})();

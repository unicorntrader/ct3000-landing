/* Folk theme: on blog posts, put the body in a two-column grid with a
   sticky "On this page" list (built from the post's h2s) and a trial card. */
(function () {
  var body = document.querySelector('.article-body');
  if (!body) return;
  var hs = body.querySelectorAll('h2');
  var grid = document.createElement('div');
  grid.className = 'article-grid';
  body.parentNode.insertBefore(grid, body);
  grid.appendChild(body);
  var aside = document.createElement('aside');
  aside.className = 'article-aside';
  var html = '';
  if (hs.length > 1) {
    html += '<nav class="toc"><b>On this page</b>';
    hs.forEach(function (h, i) {
      if (!h.id) h.id = 's-' + (i + 1);
      html += '<a href="#' + h.id + '">' + h.textContent + '</a>';
    });
    html += '</nav>';
  }
  html += '<div class="side-cta"><p>CoTrader syncs your IBKR trades and builds your journal for you.</p>' +
          '<a href="https://cotrader3000.com/subscribe">Start free trial</a></div>';
  aside.innerHTML = html;
  grid.appendChild(aside);
  var links = aside.querySelectorAll('.toc a');
  if (!links.length || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); });
    });
  }, { rootMargin: '0px 0px -70% 0px' });
  hs.forEach(function (h) { io.observe(h); });
})();

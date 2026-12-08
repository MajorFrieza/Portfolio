// Highlights the menu link for the section currently on screen.
(function () {
  var links = document.querySelectorAll('.topnav ul a');
  var map = {};
  links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
  map['more-projects'] = map['projects'];
  if (!('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      links.forEach(function (a) { a.removeAttribute('aria-current'); });
      var a = map[e.target.id];
      if (a) a.setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach(function (s) { io.observe(s); });
})();

// Opens a screenshot full size when its thumbnail is clicked.
// Without JavaScript, the link simply opens the image in a new page.
(function () {
  if (typeof HTMLDialogElement !== 'function') return;
  var dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.innerHTML =
    '<img alt="">' +
    '<div class="bar"><p></p>' +
    '<button type="button" data-step="-1" aria-label="Previous screenshot">&larr;</button>' +
    '<button type="button" data-step="1" aria-label="Next screenshot">&rarr;</button>' +
    '<button type="button" data-close>Close</button></div>';
  document.body.appendChild(dlg);
  var img = dlg.querySelector('img');
  var caption = dlg.querySelector('p');
  var links = [];
  var index = 0;

  function show(i) {
    index = (i + links.length) % links.length;
    var a = links[index];
    img.src = a.getAttribute('href');
    img.alt = a.querySelector('img').alt;
    caption.textContent = a.dataset.caption + ' (' + (index + 1) + ' of ' + links.length + ')';
  }

  document.querySelectorAll('.gallery a').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      links = Array.prototype.slice.call(a.closest('.gallery').querySelectorAll('a'));
      show(links.indexOf(a));
      dlg.showModal();
    });
  });

  dlg.addEventListener('click', function (e) {
    var step = e.target.getAttribute('data-step');
    if (step) show(index + Number(step));
    else if (e.target.hasAttribute('data-close') || e.target === dlg) dlg.close();
  });

  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') show(index + 1);
    if (e.key === 'ArrowLeft') show(index - 1);
  });

  dlg.addEventListener('close', function () { img.removeAttribute('src'); });
})();

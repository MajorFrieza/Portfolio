// Everything interactive except the particle wave (that is hero.js). Each numbered block below is a
// function that runs once on its own, so you can read, change or delete one without touching the rest:
//   1. Sections (routing)   2. Phone drawer    3. Theme    4. Clock    5. Music
//   6. Project cards        7. Experience timeline   8. Screenshot viewer   9. Search (Ctrl+K)

// localStorage can be blocked (private windows, strict settings), and then even reading it throws
// an error. These two helpers swallow that error, so the page works and just doesn't remember.
function readSetting(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function saveSetting(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* not remembered, nothing else breaks */ }
}

// ---- 1. Sections: show one at a time, chosen by the #hash in the address -------------------------
// Every link to a section is a plain link such as href="#about". Clicking one changes the hash, the
// browser fires "hashchange", and show() below reacts. The Back and Forward buttons change the hash
// too, so they work without any extra code.
(function () {
  var root = document.documentElement;
  var links = Array.prototype.slice.call(document.querySelectorAll('.sidebar a'));
  var order = links.map(function (a) { return a.getAttribute('href').slice(1); });   // ['introduction', 'about', ...]
  var active = null;   // id of the section on screen
  var seen = {};       // sections already shown once, so their entrance plays only the first time

  function show() {
    var id = location.hash.slice(1);
    if (order.indexOf(id) === -1) id = order[0];   // no hash, or an unknown one: Introduction
    var first = active === null;
    if (id === active) return;
    active = id;

    order.forEach(function (name, i) {
      // styles.css hides every section without is-active.
      document.getElementById(name).classList.toggle('is-active', name === id);
      if (name === id) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    });
    root.classList.remove('deep-link');   // set in index.html when the page opens on another section

    // The first time a section opens, its title, cards and skill icons come in (see "Entrances" in styles.css).
    if (!seen[id]) {
      seen[id] = true;
      var entering = document.getElementById(id);
      entering.classList.add('is-entering');
      setTimeout(function () { entering.classList.remove('is-entering'); }, 2500);
    }

    if (first) return;
    root.classList.add('has-switched');   // turns on the fade, which the first view doesn't need
    window.scrollTo(0, 0);
    // Move the keyboard focus too: the link that was clicked may have just been hidden.
    document.getElementById(id).focus({ preventScroll: true });
  }

  // Lets a section receive focus from code, and gives screen readers its name.
  links.forEach(function (a, i) {
    var section = document.getElementById(order[i]);
    section.tabIndex = -1;
    section.setAttribute('aria-label', a.textContent);
  });

  // Each skill icon gets its place in the list, so they can come in one after another.
  document.querySelectorAll('.skill').forEach(function (skill, i) { skill.style.setProperty('--i', i); });

  // Without this, the browser would also try to restore an old scroll position on Back and Forward.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', show);
  show();

  // Left and right arrow keys: previous and next section.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;         // Alt+Left is the browser's Back
    if (document.querySelector('dialog[open]')) return;                   // project, screenshot or search open
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;   // typing
    var next = order[order.indexOf(active) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;                                                    // already at the first or last one
    e.preventDefault();
    location.hash = next;   // fires "hashchange", exactly like clicking a link
  });

  // "Skip to content" must not change the hash, or it would switch sections.
  document.querySelector('.skip').addEventListener('click', function (e) {
    e.preventDefault();
    document.getElementById(active).focus();
  });
})();

// ---- 2. Phone drawer: the menu button slides the sidebar in -------------------------------------
(function () {
  var button = document.querySelector('.menu-button');
  var sidebar = document.querySelector('.sidebar');
  var shade = document.querySelector('.drawer-shade');
  var main = document.querySelector('main');

  function setOpen(open) {
    sidebar.classList.toggle('is-open', open);
    shade.hidden = !open;
    main.inert = open;   // the page behind can't be clicked or tabbed into while the drawer is open
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close sections menu' : 'Open sections menu');
  }
  function isOpen() { return sidebar.classList.contains('is-open'); }

  button.addEventListener('click', function () { setOpen(!isOpen()); });
  shade.addEventListener('click', function () { setOpen(false); });
  sidebar.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) { setOpen(false); button.focus(); }
  });
  window.addEventListener('hashchange', function () { if (isOpen()) setOpen(false); });   // Back button, arrow keys
  // Turning a tablet sideways can switch to the desktop layout: don't leave the page locked.
  window.addEventListener('resize', function () {
    if (isOpen() && getComputedStyle(button).display === 'none') setOpen(false);
  });
})();

// ---- 3. Theme: dark or light --------------------------------------------------------------------
// The small script at the top of index.html has already set data-theme on <html>. styles.css has a
// list of colours for each value, so changing that one attribute recolours the whole page.
(function () {
  var root = document.documentElement;
  var button = document.querySelector('.theme-button');
  var themeColor = document.querySelector('meta[name="theme-color"]');
  var system = window.matchMedia('(prefers-color-scheme: light)');

  function apply(theme) {
    root.setAttribute('data-theme', theme);
    var label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    button.setAttribute('aria-label', label);
    button.title = label;
    // Colours the browser's own bar on phones.
    themeColor.content = getComputedStyle(root).getPropertyValue('--paper').trim();
    // Tells hero.js to recolour the wave.
    document.dispatchEvent(new CustomEvent('themechange'));
  }

  button.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    saveSetting('theme', next);
    apply(next);
  });
  // Follow the system setting if it changes, unless the visitor has chosen a theme here.
  system.addEventListener('change', function () {
    if (!readSetting('theme')) apply(system.matches ? 'light' : 'dark');
  });
  apply(root.getAttribute('data-theme'));
})();

// ---- 4. Clock: the time in Malaysia, wherever the visitor is ------------------------------------
(function () {
  var hm = document.querySelector('.clock .hm');
  var sec = document.querySelector('.clock .sec');
  var format = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit'
  });

  function tick() {
    var text = format.format(new Date());   // for example "14:05:09"
    hm.textContent = text.slice(0, 5);
    sec.textContent = text.slice(5);        // hidden on phones, where space is tight
    // Wait exactly until the next full second, so the clock never drifts or skips.
    setTimeout(tick, 1000 - Date.now() % 1000);
  }
  tick();
})();

// ---- 5. Music: off until the visitor turns it on ------------------------------------------------
(function () {
  var SRC = 'media/music.mp3';
  var VOLUME = 0.2;   // 0 = silent, 1 = full
  var button = document.querySelector('.music-button');
  var audio = null;   // created on the first play, so the file isn't downloaded for everyone else

  function show(playing, label) {
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function play() {
    if (!audio) {
      audio = new Audio(SRC);
      audio.loop = true;
      audio.volume = VOLUME;
    }
    audio.play().then(function () {
      saveSetting('music', 'on');
      show(true, 'Pause music');
    }).catch(function (error) {
      // NotAllowedError: the browser wants a click first. AbortError: paused again while loading.
      // Anything else means the file is missing or can't be played.
      var harmless = error.name === 'NotAllowedError' || error.name === 'AbortError';
      if (!harmless) audio = null;   // try the file again next time
      show(false, harmless ? 'Play music' : 'Music is not available');
    });
  }

  function pause() {
    audio.pause();
    saveSetting('music', 'off');
    show(false, 'Play music');
  }

  button.addEventListener('click', function () {
    if (audio && !audio.paused) pause();
    else play();
  });

  // Someone who left the music on last time gets it back at their first click or key press.
  // It can't start sooner: browsers block sound until the visitor does something on the page.
  if (readSetting('music') === 'on') {
    var resume = function (e) {
      document.removeEventListener('click', resume);
      document.removeEventListener('keydown', resume);
      if (!button.contains(e.target)) play();   // the button handles its own clicks
    };
    document.addEventListener('click', resume);
    document.addEventListener('keydown', resume);
  }
})();

// ---- 6. Project cards ---------------------------------------------------------------------------
// index.html holds each full write up once. For every project this moves the write up into a window
// (<dialog>) and leaves a short card behind, made from the same title, subtitle and first paragraph.
// styles.css cuts the paragraph to two lines. Without JavaScript, the full write ups simply show.
(function () {
  if (typeof HTMLDialogElement !== 'function') return;

  document.querySelectorAll('.project-grid').forEach(function (grid) {
    grid.querySelectorAll('.project').forEach(function (card, i) {
      card.style.setProperty('--i', i);   // its place in the grid, so the cards come in one after another
      var title = card.querySelector('h3');
      var context = card.querySelector('.context');
      var summary = card.querySelector('p:not(.context)');
      var name = title.textContent;

      // The short version: copies, so the originals can move into the window.
      var short = [title.cloneNode(true), context.cloneNode(true), summary.cloneNode(true)];
      short[1].title = context.textContent;   // the full subtitle on hover, in case it is still cut off
      short[2].className = 'summary';

      // The picture on top: the project's cover (data-cover on the article), or if it has none,
      // the first screenshot in its gallery. Projects with neither get a plain box with their
      // first letter, so cards in a row still line up. The gallery keeps the real screenshots.
      var cover = card.getAttribute('data-cover');
      var shot = card.querySelector('.gallery img');
      var thumb = document.createElement('div');
      thumb.className = 'thumb';
      if (cover || shot) {
        // A new image, not a copy: copying one starts its download straight away, even while
        // Projects is hidden. Setting loading before src makes it wait until the card is near the screen.
        var picture = document.createElement('img');
        picture.loading = 'lazy';
        picture.width = cover ? 1200 : shot.getAttribute('width');
        picture.height = cover ? 675 : shot.getAttribute('height');
        picture.alt = '';   // decoration here; the description stays on the one in the gallery
        picture.src = cover || shot.getAttribute('src');
        thumb.appendChild(picture);
      } else {
        thumb.textContent = name.charAt(0);
        thumb.setAttribute('aria-hidden', 'true');
      }
      short.unshift(thumb);

      var dialog = document.createElement('dialog');
      dialog.className = 'project-window';
      dialog.setAttribute('aria-label', name);
      dialog.innerHTML = '<div class="window-bar"><button type="button">Close</button></div>' +
        '<div class="project-full"></div>';
      var full = dialog.querySelector('.project-full');
      while (card.firstChild) full.appendChild(card.firstChild);
      document.body.appendChild(dialog);

      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'learn-more';
      more.textContent = 'Learn more';
      more.setAttribute('aria-label', 'Learn more about ' + name);
      short.concat(more).forEach(function (el) { card.appendChild(el); });

      more.addEventListener('click', function () {
        dialog.showModal();
        dialog.scrollTop = 0;
      });
      dialog.querySelector('.window-bar button').addEventListener('click', function () { dialog.close(); });
      // A click on the dialog itself, not on something inside it, is a click on the dark area around it.
      dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    });
    grid.classList.add('is-cards');
  });
})();

// ---- 7. Experience timeline ---------------------------------------------------------------------
// The line and the dots are drawn in styles.css ("Experience timeline"). This part does two jobs:
//  1. Measures where each dot is, so the line starts at the first dot and ends at the last one.
//  2. Works out when the growing line reaches each dot, and gives that job's card a delay (--at),
//     so the card comes in just as the line gets there. Its bullets follow, 50 ms apart (--n).
(function () {
  var section = document.getElementById('experience');
  var timeline = section && section.querySelector('.timeline');
  if (!timeline) return;
  var DRAW = 800;   // how long the line takes to draw, in ms. Keep in step with draw-line in styles.css.
  var jobs = Array.prototype.slice.call(timeline.querySelectorAll('.job'));

  // A logo that fails to load is removed, so the box shows its letter instead.
  timeline.querySelectorAll('.logo img').forEach(function (img) {
    function drop() { img.remove(); }
    if (img.complete && img.naturalWidth === 0) drop();
    else img.addEventListener('error', drop);
  });

  // Each bullet's place in its list.
  jobs.forEach(function (job) {
    job.querySelectorAll('.points li').forEach(function (li, n) { li.style.setProperty('--n', n); });
  });

  function measure() {
    if (!section.classList.contains('is-active')) return;   // hidden sections have no size to measure
    // offsetTop ignores the slide-in movement, so these are the resting positions.
    var dots = jobs.map(function (job) {
      var logo = job.querySelector('.logo');
      return job.offsetTop + logo.offsetTop + logo.offsetHeight / 2;   // the middle of the logo
    });
    var first = dots[0], length = dots[dots.length - 1] - first;
    timeline.style.setProperty('--line-top', first + 'px');
    timeline.style.setProperty('--line-length', length + 'px');
    // The line grows at a steady speed, so it reaches a dot at the same fraction of
    // DRAW as the dot's fraction of the line's length.
    jobs.forEach(function (job, i) {
      var at = length ? Math.round(DRAW * (dots[i] - first) / length) : 0;
      job.style.setProperty('--at', at + 'ms');
    });
  }

  // The section-switching code runs first and adds is-entering. This runs straight after,
  // in the same moment, so the delays are set before the browser starts the animations.
  measure();
  window.addEventListener('hashchange', measure);
  window.addEventListener('resize', measure);   // titles wrap differently on a new width
})();

// ---- 8. Screenshot viewer -----------------------------------------------------------------------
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

// ---- 9. Search: Ctrl+K or Cmd+K filters the sections and jumps to one ---------------------------
(function () {
  var dialog = document.querySelector('.search');
  var opener = document.querySelector('.search-button');
  if (typeof HTMLDialogElement !== 'function') { opener.hidden = true; return; }

  var input = dialog.querySelector('input');
  var list = dialog.querySelector('ul');
  var empty = dialog.querySelector('.search-empty');
  var shown = [];      // the sections matching right now
  var selected = 0;    // which of them is highlighted

  if (/Mac|iPhone|iPad/.test(navigator.platform)) opener.querySelector('kbd').textContent = '\u2318 K';

  // Build the list from the sidebar, so there is only one list of sections to maintain. The headings
  // inside each section count too: typing "Selera" finds Projects.
  var sections = Array.prototype.map.call(document.querySelectorAll('.sidebar a'), function (link) {
    var section = document.querySelector(link.getAttribute('href'));
    var headings = Array.prototype.map.call(section.querySelectorAll('h2, h3'), function (h) { return h.textContent; });
    return { name: link.textContent, link: link, headings: headings };
  });

  function filter() {
    var query = input.value.trim().toLowerCase();
    function matches(text) { return text.toLowerCase().indexOf(query) !== -1; }

    shown = [];
    sections.forEach(function (s) {
      if (matches(s.name)) shown.push({ section: s, hint: '' });
      else {
        var heading = s.headings.filter(matches)[0];
        if (heading) shown.push({ section: s, hint: heading });
      }
    });

    list.textContent = '';
    shown.forEach(function (match, i) {
      var item = document.createElement('li');
      item.id = 'search-result-' + i;
      item.setAttribute('role', 'option');
      item.textContent = match.section.name;
      if (match.hint) {
        var hint = document.createElement('small');
        hint.textContent = match.hint;
        item.appendChild(hint);
      }
      item.addEventListener('click', function () { go(i); });
      item.addEventListener('pointermove', function () { select(i); });
      list.appendChild(item);
    });
    list.hidden = !shown.length;
    empty.hidden = !!shown.length;
    select(0);
  }

  // The cursor stays in the text box; aria-activedescendant tells screen readers which item is picked.
  function select(i) {
    selected = i;
    Array.prototype.forEach.call(list.children, function (item, n) {
      item.setAttribute('aria-selected', String(n === i));
    });
    if (list.children[i]) {
      input.setAttribute('aria-activedescendant', list.children[i].id);
      list.children[i].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function go(i) {
    if (!shown[i]) return;
    // Close every open window (a project may be open underneath), then use the real sidebar link.
    document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
    shown[i].section.link.click();
  }

  function open() {
    if (dialog.open) return;
    input.value = '';
    filter();
    dialog.showModal();
    input.focus();
  }

  opener.addEventListener('click', open);
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();   // stop the browser's own Ctrl+K
      if (dialog.open) dialog.close();
      else open();
    }
  });

  input.addEventListener('input', filter);
  input.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var step = e.key === 'ArrowDown' ? 1 : -1;
      if (shown.length) select((selected + step + shown.length) % shown.length);   // wraps around
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(selected);
    }
  });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
})();

// Motion and interaction for the portfolio. No dependencies.
(function () {
  'use strict';
  var body = document.body;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Lock the screen height for sizing (see --lock-h in style.css). Only a width change (a rotation) updates it,
  // so mobile toolbars sliding in and out while scrolling never resize the work.
  (function () {
    var lockW = 0;
    var lock = function () {
      if (Math.abs(window.innerWidth - lockW) < 2) return;
      lockW = window.innerWidth;
      document.documentElement.style.setProperty('--lock-h', window.innerHeight + 'px');
    };
    lock();
    window.addEventListener('resize', lock);
    window.addEventListener('orientationchange', function () { setTimeout(function () { lockW = 0; lock(); }, 300); });
  })();
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var hasIO = 'IntersectionObserver' in window;

  /* ---------- Reveal on scroll: fades, split letters, image wipes ---------- */
  // Once the letters have animated in, put plain text back so the font's kerning applies (e.g. "Yo").
  function unsplit(el) {
    $$('.split', el).forEach(function (sp) {
      var sr = sp.nextElementSibling;
      if (sr && sr.classList.contains('sr')) { sp.textContent = sr.textContent; }
    });
  }
  // Letter boxes can't kern, so before they animate, nudge each letter to where the
  // properly kerned text would put it. The swap back to plain text then causes no jump.
  function kernSplit(sp) {
    var sr = sp.nextElementSibling;
    if (!sr || !sr.classList.contains('sr') || !sp.querySelector('.ch')) return;
    var words = $$('.w', sp);
    var ghost = document.createElement('span');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:pre;pointer-events:none';
    ghost.textContent = sr.textContent;
    sp.parentNode.appendChild(ghost);
    var node = ghost.firstChild, offset = 0, range = document.createRange();
    words.forEach(function (w) {
      var chs = $$('.ch', w);
      chs.forEach(function (c) { c.style.marginLeft = ''; });
      var x0 = null, prev = 0;
      chs.forEach(function (c, k) {
        range.setStart(node, offset + k); range.setEnd(node, offset + k + 1);
        var plain = range.getBoundingClientRect().left;
        var boxed = c.getBoundingClientRect().left;
        if (k === 0) { x0 = [plain, boxed]; return; }
        var shift = (plain - x0[0]) - (boxed - x0[1]);
        var step = shift - prev;
        if (Math.abs(step) > 0.2) c.style.marginLeft = step.toFixed(2) + 'px';
        prev = shift;
      });
      offset += chs.length + 1; // the following space
    });
    ghost.remove();
  }
  function kernAll() { $$('[data-split-in]:not(.is-in) .split').forEach(kernSplit); }
  // Start title animations only once the real fonts are in (capped so nothing waits long);
  // otherwise on slower phones the letters rise in a fallback font and then visibly swap.
  var fontsReady = new Promise(function (resolve) {
    if (!document.fonts || !document.fonts.ready) return resolve();
    document.fonts.ready.then(resolve);
    setTimeout(resolve, 1500);
  }).then(kernAll);
  window.addEventListener('resize', kernAll);
  function revealTitle(el) {
    fontsReady.then(function () { el.classList.add('is-in'); finishSplit(el); });
  }
  function finishSplit(el) {
    var n = el.querySelectorAll('.ch').length;
    setTimeout(function () { el.classList.add('is-done'); unsplit(el); }, 1150 + n * 35);
  }
  var revealEls = $$('[data-reveal], [data-split-in], [data-wipe]');
  if (hasIO && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        if (en.target.hasAttribute('data-split-in')) revealTitle(en.target);
        else en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
    revealEls.forEach(function (el) { io.observe(el); });
    // Anything already on the first screen at load reveals right away (not only once 10% up from the bottom).
    requestAnimationFrame(function () {
      var vh = window.innerHeight;
      revealEls.forEach(function (el) {
        if (el.classList.contains('is-in') || el.hasAttribute('data-split-in')) return;
        var r = el.getBoundingClientRect();
        if (r.top < vh - 8 && r.bottom > 0) { el.classList.add('is-in'); io.unobserve(el); }
      });
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in', 'is-done'); unsplit(el); });
  }
  // The opening screen animates in on load rather than waiting for the scroll trigger.
  var hero = document.querySelector('.home-hero');
  if (hero) requestAnimationFrame(function () {
    hero.classList.add('is-in');
    $$('[data-reveal], [data-split-in]', hero).forEach(function (el) {
      if (el.hasAttribute('data-split-in')) revealTitle(el);
      else el.classList.add('is-in');
    });
    // The Selected work strip belongs to the opening screen too: show it on load, just after the name.
    var strip = document.querySelector('.strip[data-reveal]');
    if (strip) { strip.style.setProperty('--d', '0.45s'); strip.classList.add('is-in'); }
  });
  // Stagger the index rows as they arrive.
  $$('.index-row').forEach(function (r, i) { r.style.setProperty('--d', (i % 6) * 0.06 + 's'); });

  /* ---------- Background shifts to cream while a cream section is centred ---------- */
  var themed = $$('[data-theme="cream"]');
  if (themed.length && hasIO) {
    var live = new Set();
    var tio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) live.add(en.target); else live.delete(en.target); });
      body.classList.toggle('theme-cream', live.size > 0);
    }, { rootMargin: '-45% 0px -45% 0px' });
    themed.forEach(function (el) { tio.observe(el); });
  }

  /* ---------- Rotating words (the rest of the line follows the current word) ---------- */
  $$('.rotator').forEach(function (rot) {
    var words = $$('span', rot), i = 0;
    if (!words.length) return;
    words[0].classList.add('is-on');
    var fit = function (w) { rot.style.width = w.offsetWidth + 'px'; };
    var refit = function () { fit(words[i]); };
    refit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
    window.addEventListener('resize', refit);
    if (reduce || words.length < 2) return;
    setInterval(function () {
      var cur = words[i], next = words[(i + 1) % words.length];
      cur.classList.remove('is-on'); cur.classList.add('is-off');
      next.classList.add('is-on');
      fit(next);
      setTimeout(function () {
        // Jump the old word back below the line with no transition, so it never slides through view.
        cur.style.transition = 'none';
        cur.classList.remove('is-off');
        void cur.offsetWidth;
        cur.style.transition = '';
      }, 850);
      i = (i + 1) % words.length;
    }, 2400);
  });

  /* ---------- Header hides on scroll down ---------- */
  var header = document.querySelector('.site-header');
  var lastY = window.scrollY;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    if (header) header.classList.toggle('is-hidden', y > lastY && y > 240);
    lastY = y;
  }, { passive: true });

  /* ---------- Selected work strip: auto-scrolls, loops, swipe/drag to take over ---------- */
  var reel = document.querySelector('.reel');
  var strip = null;
  if (reel) {
    var cards = $$('.reel-card', reel);
    var half = cards.length / 2;
    strip = { pos: 0, hold: 0, hover: false, loop: 0 };
    var originals = cards.slice(0, half);
    var measure = function () {
      strip.loop = cards[half] ? cards[half].offsetLeft - cards[0].offsetLeft : 0;
      // The loop needs at least one full set of extra cards beyond the visible width;
      // with few projects or a wide screen, add hidden copies until there is enough strip.
      var guard = 0;
      while (strip.loop > 0 && reel.scrollWidth - reel.clientWidth < strip.loop + 2 && guard++ < 8) {
        originals.forEach(function (c) {
          var copy = c.cloneNode(true);
          copy.setAttribute('aria-hidden', 'true');
          copy.tabIndex = -1;
          copy.querySelectorAll('img').forEach(function (im) { im.alt = ''; im.style.viewTransitionName = 'none'; });
          reel.appendChild(copy);
        });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    var pause = function (ms) { strip.hold = performance.now() + ms; };
    reel.addEventListener('mouseenter', function () { strip.hover = true; });
    reel.addEventListener('mouseleave', function () { strip.hover = false; });
    reel.addEventListener('focusin', function () { pause(4000); });
    reel.addEventListener('touchstart', function () { pause(3000); }, { passive: true });
    reel.addEventListener('wheel', function () { pause(2500); }, { passive: true });
    reel.addEventListener('keydown', function (ev) {
      var w = cards[0] ? cards[0].offsetWidth + 32 : 240;
      if (ev.key === 'ArrowRight') { ev.preventDefault(); pause(4000); reel.scrollBy({ left: w, behavior: 'smooth' }); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); pause(4000); reel.scrollBy({ left: -w, behavior: 'smooth' }); }
    });

    // Mouse drag (touch swipes natively).
    var down = false, moved = 0, startX = 0, startLeft = 0;
    reel.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType !== 'mouse' || ev.button !== 0) return;
      down = true; moved = 0; startX = ev.clientX; startLeft = reel.scrollLeft; pause(1e9);
    });
    window.addEventListener('pointermove', function (ev) {
      if (!down) return;
      var dx = ev.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) reel.classList.add('is-dragging');
      reel.scrollLeft = startLeft - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false; pause(1500);
      setTimeout(function () { reel.classList.remove('is-dragging'); }, 0);
    });
    reel.addEventListener('click', function (ev) {
      if (moved > 4) { ev.preventDefault(); ev.stopPropagation(); moved = 0; }
    }, true);
  }

  /* ---------- Scroll-linked motion: hero exit, work strip, marquee ---------- */
  var heroInner = document.querySelector('.hero-inner');
  var marquees = reduce ? [] : $$('.marquee').map(function (m) {
    m.classList.add('is-js');
    return { track: m.querySelector('.marquee-track'), x: 0, dir: -1, half: 0 };
  });
  var prevY = window.scrollY, vel = 0;
  function frame() {
    var y = window.scrollY, vh = window.innerHeight;
    vel = lerp(vel, y - prevY, 0.15);
    prevY = y;
    if (heroInner && y < vh * 1.2) heroInner.style.setProperty('--out', clamp(y / vh, 0, 1).toFixed(3));
    if (strip && strip.loop > 0) {
      // Adopt any manual scroll, then drift and wrap around seamlessly.
      if (Math.abs(reel.scrollLeft - strip.pos) > 2) strip.pos = reel.scrollLeft;
      if (!strip.hover && performance.now() > strip.hold && y < vh) strip.pos += 1.1;
      if (strip.pos >= strip.loop) strip.pos -= strip.loop;
      if (strip.pos < 0) strip.pos += strip.loop;
      reel.scrollLeft = strip.pos;
    }
    marquees.forEach(function (m) {
      if (!m.half) m.half = m.track.scrollWidth / 2;
      if (Math.abs(vel) > 0.5) m.dir = vel > 0 ? -1 : 1;
      m.x += m.dir * (1.5 + Math.min(Math.abs(vel) * 0.35, 18));
      if (m.x <= -m.half) m.x += m.half;
      if (m.x > 0) m.x -= m.half;
      m.track.style.transform = 'translate3d(' + m.x.toFixed(1) + 'px,0,0)';
    });
    requestAnimationFrame(frame);
  }
  if (!reduce) requestAnimationFrame(frame);

  /* ---------- Index filter ---------- */
  var chips = $$('.chip');
  var rows = $$('.index-row');
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var f = chip.dataset.filter, shown = 0;
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      rows.forEach(function (r) {
        var show = f === '*' || r.dataset.category === f;
        r.classList.add('is-in');
        r.classList.toggle('is-out', !show);
        r.classList.remove('pop');
        if (show && !reduce) {
          void r.offsetWidth; // restart the entrance animation
          r.style.setProperty('--pd', Math.min(shown, 8) * 0.04 + 's');
          r.classList.add('pop');
        }
        if (show) shown++;
      });
    });
  });

  /* ---------- Number counters ---------- */
  var counters = $$('[data-count]');
  if (counters.length && hasIO && !reduce) {
    counters.forEach(function (c) { c.textContent = '0'; });
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        cio.unobserve(en.target);
        var el = en.target, end = parseFloat(el.dataset.count), t0 = performance.now(), dur = 1800;
        (function run(now) {
          var t = Math.min(1, (now - t0) / dur);
          el.textContent = Math.round(end * (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)));
          if (t < 1) requestAnimationFrame(run);
        })(t0);
      });
    }, { threshold: 0.5 });
    counters.forEach(function (c) { cio.observe(c); });
  }

  /* ---------- Scroll cue: appears after the opening animates in, leaves on the first scroll ---------- */
  var cue = document.querySelector('.scroll-cue');
  if (cue) {
    var dropCue = function () {
      if (window.scrollY > 40) { cue.classList.add('is-gone'); window.removeEventListener('scroll', dropCue); }
    };
    // Only show it when the content it points to starts below the screen (or barely peeks in).
    var needed = function () {
      var t = document.querySelector(cue.getAttribute('href'));
      return t && t.getBoundingClientRect().top > window.innerHeight - 120;
    };
    if (window.scrollY > 40) cue.classList.add('is-gone');
    else {
      setTimeout(function () {
        if (window.scrollY <= 40 && needed()) cue.classList.add('is-on');
        else cue.classList.add('is-gone');
      }, reduce ? 0 : 1400);
      window.addEventListener('scroll', dropCue, { passive: true });
    }
    cue.addEventListener('click', function (ev) {
      var t = document.querySelector(cue.getAttribute('href'));
      if (!t) return;
      ev.preventDefault();
      window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 24, behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Floating back-to-top arrow ---------- */
  var topBtn = document.querySelector('.top-float');
  if (topBtn) {
    var footer = document.querySelector('.site-footer');
    var updateTop = function () {
      // Show after scrolling a screen's worth; hide again over the orange footer, which has its own link.
      var overFooter = footer && footer.getBoundingClientRect().top < window.innerHeight - 40;
      topBtn.classList.toggle('is-on', window.scrollY > window.innerHeight * 0.8 && !overFooter);
    };
    window.addEventListener('scroll', updateTop, { passive: true });
    updateTop();
    topBtn.addEventListener('click', function (ev) {
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Forms: send to the Google Form without leaving the page ---------- */
  $$('.site-form').forEach(function (form) {
    var status = form.querySelector('.form-status');
    var button = form.querySelector('button[type="submit"]');
    form.addEventListener('input', function (ev) {
      var f = ev.target.closest('.field');
      if (f) f.classList.remove('is-invalid');
      if (!form.querySelector('.is-invalid') && !status.classList.contains('is-ok')) status.textContent = '';
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var ok = true;
      $$('input, textarea', form).forEach(function (f) {
        var bad = f.required && !f.value.trim() || (f.type === 'email' && f.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.value));
        f.closest('.field').classList.toggle('is-invalid', !!bad);
        if (bad) ok = false;
      });
      if (!ok) { status.className = 'form-status'; status.textContent = 'Please fill in your name and a valid email.'; return; }
      var data = new URLSearchParams(new FormData(form));
      if (form.dataset.kind === 'list') {
        // The Google Form needs a comment; mailing-list sign-ups are tagged so they are easy to spot.
        var note = (data.get('message') || '').trim();
        data.delete('message');
        data.set(form.dataset.comments, form.dataset.tag + (note ? ' ' + note : ' Please add me to the mailing list.'));
      }
      button.disabled = true;
      status.className = 'form-status'; status.textContent = 'Sending…';
      fetch(form.action, { method: 'POST', mode: 'no-cors', body: data })
        .then(function () {
          form.reset();
          status.className = 'form-status is-ok';
          status.textContent = status.dataset.thanks;
        })
        .catch(function () {
          status.className = 'form-status';
          status.innerHTML = 'Something went wrong. You can also use <a href="' + form.dataset.fallback + '" target="_blank" rel="noopener">this form</a>.';
        })
        .then(function () { button.disabled = false; });
    });
  });

  /* ---------- Copy email ---------- */
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(b.dataset.copy).then(function () {
        b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1600);
      });
    });
  });

  /* ---------- Magazine flip-books ---------- */
  // Each .flip holds a list of pages: 'spread' images (landscape) are shown as two facing pages split at the
  // gutter; 'page' images (portrait) are single pages. Groups of only single pages (covers) and narrow
  // screens show one page at a time. Turn by dragging/swiping, clicking a side, the buttons or arrow keys.
  $$('.flip').forEach(function (flip) {
    var items;
    try { items = JSON.parse(flip.dataset.pages); } catch (err) { return; }
    if (!items || !items.length) return;
    var title = flip.dataset.title || '';
    var hasSpreads = items.some(function (it) { return it.kind === 'spread'; });
    items.forEach(function (it) { var im = new Image(); im.src = it.src; });

    flip.innerHTML =
      '<div class="flip-stage" tabindex="0" role="region" aria-roledescription="magazine">' +
      '<div class="fp fp-l"></div><div class="fp fp-r"></div><div class="flip-spine" aria-hidden="true"></div></div>' +
      '<div class="flip-bar"><button type="button" class="flip-btn flip-prev" aria-label="Previous page">←</button>' +
      '<span class="flip-count" aria-live="polite"></span>' +
      '<button type="button" class="flip-btn flip-next" aria-label="Next page">→</button></div>';
    flip.classList.add('is-ready');
    var stage = flip.querySelector('.flip-stage');
    var slotL = stage.querySelector('.fp-l'), slotR = stage.querySelector('.fp-r');
    var countEl = flip.querySelector('.flip-count');
    var prevBtn = flip.querySelector('.flip-prev'), nextBtn = flip.querySelector('.flip-next');

    var mode = 'spread', openings = [], idx = 0, busy = false;

    function pageHTML(pg) {
      if (!pg) return '';
      var alt = title ? ' alt="' + title.replace(/"/g, '&quot;') + '"' : ' alt=""';
      return '<img src="' + pg.src + '"' + alt + ' draggable="false" class="' + (pg.half ? 'half-' + pg.half : 'whole') + '">';
    }
    function build() {
      var land = window.innerWidth > window.innerHeight;
      var wide = hasSpreads && (flip.clientWidth >= 640 || (land && flip.clientWidth >= 420));
      mode = wide ? 'spread' : 'single';
      var keep = openings.length && openings[idx] ? openings[idx].i : 0;
      openings = [];
      items.forEach(function (it, i) {
        if (mode === 'spread') {
          if (it.kind === 'spread') openings.push({ i: i, l: { src: it.src, half: 'l' }, r: { src: it.src, half: 'r' } });
          else if (it.side === 'left') openings.push({ i: i, l: { src: it.src }, r: null });
          else openings.push({ i: i, l: null, r: { src: it.src } });
        } else if (it.kind === 'spread') {
          openings.push({ i: i, p: { src: it.src, half: 'l' } });
          openings.push({ i: i, p: { src: it.src, half: 'r' } });
        } else openings.push({ i: i, p: { src: it.src } });
      });
      // stay on the same page when the layout changes (e.g. rotating a phone)
      idx = 0;
      for (var k = 0; k < openings.length; k++) if (openings[k].i <= keep) idx = k; else break;
      if (mode === 'single' && openings[idx] && openings[idx].p.half === 'r' && openings[idx - 1] && openings[idx - 1].i === keep) idx--;
      // page shape from the first item
      var f = items[0];
      var pageAR = f.kind === 'spread' ? (f.w / 2) / f.h : f.w / f.h;
      var cols = mode === 'spread' ? 2 : 1;
      var fitH = window.innerHeight < 560 ? Math.max(220, window.innerHeight - 24) : Math.max(240, window.innerHeight - 160);
      var w = Math.min(flip.clientWidth, fitH * pageAR * cols);
      stage.style.width = Math.round(w) + 'px';
      stage.style.height = Math.round(w / (pageAR * cols)) + 'px';
      flip.classList.toggle('is-single', mode === 'single');
      idx = Math.max(0, Math.min(idx, openings.length - 1));
      render();
    }
    function render() {
      var o = openings[idx];
      if (mode === 'spread') { slotL.innerHTML = pageHTML(o.l); slotR.innerHTML = pageHTML(o.r); }
      else { slotL.innerHTML = ''; slotR.innerHTML = pageHTML(o.p); }
      var unit = mode === 'spread' ? (hasSpreads ? 'Spread' : 'Page') : 'Page';
      countEl.textContent = unit + ' ' + (idx + 1) + ' of ' + openings.length;
      prevBtn.disabled = idx === 0;
      nextBtn.disabled = idx === openings.length - 1;
      stage.setAttribute('aria-label', (title ? title + ', ' : '') + countEl.textContent.toLowerCase());
    }

    // A turning leaf: front face is the page lifting off, back face the page landing on the other side.
    function makeLeaf(dir) {
      var leaf = document.createElement('div');
      leaf.className = 'leaf leaf-' + (mode === 'single' ? 'single' : dir > 0 ? 'fwd' : 'back');
      leaf.innerHTML = '<div class="face front"></div><div class="face rear"></div><div class="leaf-shade" aria-hidden="true"></div>';
      stage.appendChild(leaf);
      return leaf;
    }
    function startTurn(dir) {
      var to = idx + dir;
      if (busy || to < 0 || to >= openings.length) return null;
      busy = true;
      var a = openings[idx], b = openings[to], leaf;
      if (mode === 'spread') {
        leaf = makeLeaf(dir);
        if (dir > 0) {           // right page lifts and lands on the left
          leaf.querySelector('.front').innerHTML = pageHTML(a.r);
          leaf.querySelector('.rear').innerHTML = pageHTML(b.l);
          slotR.innerHTML = pageHTML(b.r);
        } else {                 // left page lifts and lands on the right
          leaf.querySelector('.front').innerHTML = pageHTML(a.l);
          leaf.querySelector('.rear').innerHTML = pageHTML(b.r);
          slotL.innerHTML = pageHTML(b.l);
        }
      } else {
        leaf = makeLeaf(dir);
        if (dir > 0) { leaf.querySelector('.front').innerHTML = pageHTML(a.p); slotR.innerHTML = pageHTML(b.p); }
        else { leaf.querySelector('.front').innerHTML = pageHTML(b.p); }
      }
      // angle 0 = lying flat where it starts; 1 = fully turned
      var sign = mode === 'single' ? -1 : (dir > 0 ? -1 : 1);
      var shade = leaf.querySelector('.leaf-shade');
      var front = leaf.querySelector('.front');
      var set = function (t) {
        var ang;
        if (mode === 'single' && dir < 0) ang = -180 * (1 - t);   // previous page swings back in
        else ang = sign * 180 * t;
        leaf.style.transform = 'rotateY(' + ang.toFixed(2) + 'deg)';
        shade.style.opacity = (Math.sin(Math.PI * t) * 0.35).toFixed(3);
        // fade the face, not the leaf: opacity on the 3D leaf would flatten it and show the page's reverse side
        if (mode === 'single') front.style.opacity = dir > 0 ? (1 - Math.max(0, t - 0.55) / 0.45).toFixed(3) : Math.min(1, t / 0.45).toFixed(3);
      };
      set(0);
      return { set: set, finish: function (done, from, cb) {
        var dur = reduce ? 0 : 650 * Math.abs((done ? 1 : 0) - from);
        var t0 = performance.now();
        (function step(now) {
          var k = dur ? Math.min(1, (now - t0) / dur) : 1;
          var e = 1 - Math.pow(1 - k, 3);
          set(from + ((done ? 1 : 0) - from) * e);
          if (k < 1) return requestAnimationFrame(step);
          leaf.remove();
          if (done) idx = to;
          render();
          busy = false;
          if (cb) cb();
        })(t0);
      } };
    }
    function turn(dir) { var t = startTurn(dir); if (t) t.finish(true, 0); }

    prevBtn.addEventListener('click', function () { turn(-1); });
    nextBtn.addEventListener('click', function () { turn(1); });
    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight') { ev.preventDefault(); turn(1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); turn(-1); }
    });

    // Drag / swipe with the page following the finger; a tap or click on a side turns that way.
    var down = null;
    stage.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 || busy) return;
      down = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, turn: null, dir: 0, t: 0 };
    });
    stage.addEventListener('pointermove', function (ev) {
      if (!down || ev.pointerId !== down.id) return;
      if (body.classList.contains('loupe-on')) { down = null; return; }
      var dx = ev.clientX - down.x, dy = ev.clientY - down.y;
      if (!down.turn) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
        down.dir = dx < 0 ? 1 : -1;
        down.turn = startTurn(down.dir);
        if (!down.turn) { down = null; return; }
        try { stage.setPointerCapture(ev.pointerId); } catch (err) {}
      }
      var span = stage.clientWidth / (mode === 'spread' ? 2 : 1);
      down.t = clamp((down.dir > 0 ? -dx : dx) / span, 0, 1);
      down.turn.set(down.t);
    });
    function release(ev) {
      if (!down) return;
      var d = down; down = null;
      if (d.turn) { d.turn.finish(d.t > 0.3, d.t); return; }
      if (ev.type !== 'pointerup' || body.classList.contains('loupe-on')) return;
      var r = stage.getBoundingClientRect();
      turn(ev.clientX - r.left > r.width / 2 ? 1 : -1);
    }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);

    build();
    var lastW = flip.clientWidth, lastLand = window.innerWidth > window.innerHeight, relayT;
    var relayout = function () {
      if (busy) { relayT = setTimeout(relayout, 250); return; }
      var land = window.innerWidth > window.innerHeight;
      if (Math.abs(flip.clientWidth - lastW) < 2 && land === lastLand) return; // ignore toolbar show/hide while scrolling
      lastW = flip.clientWidth; lastLand = land; build();
    };
    var queue = function () {
      clearTimeout(relayT); relayout();
      // phones can report the new size a moment after the rotate event
      setTimeout(relayout, 300); setTimeout(relayout, 800); setTimeout(relayout, 1600);
    };
    window.addEventListener('resize', queue);
    window.addEventListener('orientationchange', queue);
    if (window.visualViewport) visualViewport.addEventListener('resize', queue);
    try { window.matchMedia('(orientation: landscape)').addEventListener('change', queue); } catch (err) {}
    // belt and braces for iOS: re-check whenever the reader scrolls or touches the book
    window.addEventListener('scroll', relayout, { passive: true });
    stage.addEventListener('touchstart', relayout, { passive: true });
  });

  /* ---------- Cover slideshows ---------- */
  // One cover at a time, centred, with neighbours peeking in. Auto-advances while on screen (not with
  // reduced motion), pauses on hover, focus or touch. Swipe/drag, arrows, buttons, or the thumbnail grid.
  $$('.show').forEach(function (show) {
    var stage = show.querySelector('.show-stage'), track = show.querySelector('.show-track');
    var slides = $$('.show-slide', track), thumbs = $$('.show-thumb', show);
    var total = slides.length;
    if (total < 2) return;
    var bar = document.createElement('div');
    bar.className = 'show-bar';
    bar.innerHTML = '<button type="button" class="flip-btn show-prev" aria-label="Previous cover">←</button>' +
      '<span class="show-count" aria-live="polite"></span>' +
      '<button type="button" class="flip-btn show-next" aria-label="Next cover">→</button>';
    stage.insertAdjacentElement('afterend', bar);
    var countEl = bar.querySelector('.show-count');
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('role', 'region');
    stage.setAttribute('aria-roledescription', 'carousel');
    stage.setAttribute('aria-label', 'Covers');
    show.classList.add('is-ready');
    var idx = 0, offset = 0;

    var layout = function (extra) {
      var s = slides[idx];
      offset = stage.clientWidth / 2 - (s.offsetLeft + s.offsetWidth / 2);
      track.style.transform = 'translate3d(' + (offset + (extra || 0)).toFixed(1) + 'px,0,0)';
    };
    var go = function (i) {
      idx = (i + total) % total;
      slides.forEach(function (s, k) {
        var on = k === idx;
        s.classList.toggle('is-active', on);
        s.setAttribute('aria-hidden', String(!on));
        var z = s.querySelector('.zoom'); if (z) z.tabIndex = on ? 0 : -1;
      });
      thumbs.forEach(function (t, k) { t.setAttribute('aria-current', String(k === idx)); });
      countEl.textContent = (idx + 1) + ' / ' + total;
      layout();
    };

    // Autoplay
    var hover = false, focusIn = false, holdUntil = 0, inView = false;
    var hold = function () { holdUntil = performance.now() + 8000; };
    if (!reduce) setInterval(function () {
      if (inView && !hover && !focusIn && !document.hidden && performance.now() > holdUntil) go(idx + 1);
    }, 4000);
    if (hasIO) new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }, { threshold: 0.5 }).observe(stage);
    // Covers waiting off to the side never come near the screen, so lazy-loading would leave them blank:
    // load the whole set as soon as the slideshow approaches.
    var loadAll = function () { $$('img', track).forEach(function (im) { im.loading = 'eager'; }); };
    if (hasIO) {
      var lio = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { loadAll(); lio.disconnect(); } }, { rootMargin: '600px 0px' });
      lio.observe(stage);
    } else loadAll();
    show.addEventListener('mouseenter', function () { hover = true; });
    show.addEventListener('mouseleave', function () { hover = false; });
    show.addEventListener('focusin', function () { focusIn = true; });
    show.addEventListener('focusout', function () { focusIn = false; });

    bar.querySelector('.show-prev').addEventListener('click', function () { hold(); go(idx - 1); });
    bar.querySelector('.show-next').addEventListener('click', function () { hold(); go(idx + 1); });
    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight') { ev.preventDefault(); hold(); go(idx + 1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); hold(); go(idx - 1); }
    });
    thumbs.forEach(function (t) {
      t.addEventListener('click', function () {
        hold(); go(parseInt(t.dataset.i, 10));
        var r = stage.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) window.scrollTo({ top: r.top + window.scrollY - 90, behavior: reduce ? 'auto' : 'smooth' });
      });
    });

    // Swipe / drag; a click on a neighbour brings it to the centre instead of opening the viewer.
    var down = null, moved = 0;
    stage.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 || body.classList.contains('loupe-on')) return;
      down = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, drag: false }; moved = 0; hold();
    });
    stage.addEventListener('pointermove', function (ev) {
      if (!down || ev.pointerId !== down.id) return;
      if (body.classList.contains('loupe-on')) { down = null; layout(); return; }
      var dx = ev.clientX - down.x, dy = ev.clientY - down.y;
      if (!down.drag) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
        down.drag = true; track.classList.add('is-dragging');
        try { stage.setPointerCapture(ev.pointerId); } catch (err) {}
      }
      moved = Math.abs(dx);
      layout(dx);
    });
    var up = function (ev) {
      if (!down) return;
      var d = down; down = null;
      track.classList.remove('is-dragging');
      if (!d.drag) return;
      var dx = ev.clientX - d.x;
      if (dx < -50) go(idx + 1); else if (dx > 50) go(idx - 1); else layout();
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', function () { down = null; track.classList.remove('is-dragging'); layout(); });
    track.addEventListener('click', function (ev) {
      if (moved > 6) { ev.preventDefault(); ev.stopPropagation(); moved = 0; return; }
      var s = ev.target.closest('.show-slide');
      if (s && !s.classList.contains('is-active')) { ev.preventDefault(); ev.stopPropagation(); hold(); go(slides.indexOf(s)); }
    }, true);

    window.addEventListener('resize', function () { layout(); });
    $$('img', track).forEach(function (im) { if (!im.complete) im.addEventListener('load', function () { layout(); }); });
    go(0);
  });

  /* ---------- Browser windows: long pages pan inside as you scroll (no tilt) ---------- */
  var pins = $$('.bw-pin');
  if (pins.length && !reduce) {
    var tickB = function () {
      var vh = window.innerHeight;
      pins.forEach(function (pin) {
        var b = pin.querySelector('.browser'), view = b.querySelector('.bw-view'), im = view.querySelector('img');
        var pr = pin.getBoundingClientRect();
        var t = clamp(-pr.top / Math.max(1, pr.height - vh), 0, 1);
        var room = Math.max(0, im.offsetHeight - view.clientHeight);
        b.style.setProperty('--pan', (-room * t).toFixed(1) + 'px');
      });
      requestAnimationFrame(tickB);
    };
    requestAnimationFrame(tickB);
  }

  /* ---------- Before/after sliders ---------- */
  $$('.ba').forEach(function (ba) {
    var stage = ba.querySelector('.ba-stage'), handle = ba.querySelector('.ba-handle');
    var beforeImg = ba.querySelector('.ba-before img'), labelL = ba.querySelector('.ba-label-l');
    var pos = 50;
    var set = function (v) {
      pos = clamp(v, 0, 100);
      stage.style.setProperty('--pos', pos.toFixed(2) + '%');
      handle.setAttribute('aria-valuenow', Math.round(pos));
    };
    set(50);
    var fromEvent = function (ev) { var r = stage.getBoundingClientRect(); return (ev.clientX - r.left) / r.width * 100; };
    var dragging = false;
    stage.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      dragging = true; stage.classList.add('is-dragging');
      try { stage.setPointerCapture(ev.pointerId); } catch (err) {}
      set(fromEvent(ev));
    });
    stage.addEventListener('pointermove', function (ev) { if (dragging) set(fromEvent(ev)); });
    var stop = function () { dragging = false; stage.classList.remove('is-dragging'); };
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);
    handle.addEventListener('keydown', function (ev) {
      var step = ev.shiftKey ? 20 : 5;
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); set(pos - step); }
      if (ev.key === 'ArrowRight') { ev.preventDefault(); set(pos + step); }
      if (ev.key === 'Home') { ev.preventDefault(); set(0); }
      if (ev.key === 'End') { ev.preventDefault(); set(100); }
    });
    // Three-step pieces: switch which earlier stage is compared with the final.
    $$('.ba-tab', ba).forEach(function (tab) {
      tab.addEventListener('click', function () {
        $$('.ba-tab', ba).forEach(function (t) { t.setAttribute('aria-pressed', String(t === tab)); });
        beforeImg.src = tab.dataset.src;
        beforeImg.alt = beforeImg.alt.replace(/, [^,]*$/, ', ' + tab.dataset.label.toLowerCase());
        labelL.textContent = tab.dataset.label;
        handle.setAttribute('aria-label', 'Drag to compare ' + tab.dataset.label.toLowerCase() + ' and final');
      });
    });
    // A one-time sweep the first time it scrolls into view hints that it can be dragged.
    if (hasIO && !reduce) {
      var sio = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        sio.disconnect();
        var t0 = performance.now();
        (function sweep(now) {
          if (dragging) return;
          var k = Math.min(1, (now - t0) / 1600);
          set(50 + Math.sin(k * Math.PI * 2) * 22 * (1 - k));
          if (k < 1) requestAnimationFrame(sweep);
        })(t0);
      }, { threshold: 0.6 });
      sio.observe(stage);
    }
  });

  /* ---------- Detail zoom: a magnifying lens over project images ---------- */
  (function () {
    var targets = '.project-media .shot img, .project-media .fp img, .project-media .bw-view img, .project-media .show-slide.is-active img, .project-media .show:not(.is-ready) .show-slide img';
    var lens = document.createElement('div');
    lens.className = 'loupe'; lens.setAttribute('aria-hidden', 'true');
    body.appendChild(lens);
    var cur = null, holdTimer = null, touchActive = false, suppressClick = false;
    // flip-book page images ignore the pointer (so pages can be dragged); find them through their page
    var imgFrom = function (el) {
      if (!el || !el.closest) return null;
      var direct = el.closest(targets); if (direct) return direct;
      var pg = el.closest('.project-media .fp'); return pg ? pg.querySelector('img') : null;
    };
    var place = function (img, x, y, touch) {
      var r = img.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) { hide(); return; }
      var nat = img.naturalWidth || r.width;
      var zoom = clamp(nat / r.width, 1.8, 3);
      var size = lens.offsetWidth || 200;
      if (img !== cur) { cur = img; lens.style.backgroundImage = 'url("' + (img.currentSrc || img.src) + '")'; }
      lens.style.backgroundSize = (r.width * zoom) + 'px ' + (r.height * zoom) + 'px';
      lens.style.backgroundPosition = (-(x - r.left) * zoom + size / 2) + 'px ' + (-(y - r.top) * zoom + size / 2) + 'px';
      lens.style.transform = 'translate3d(' + (x - size / 2) + 'px,' + (y - size / 2 - (touch ? size * 0.75 : 0)) + 'px,0)';
      lens.classList.add('is-on');
    };
    var hide = function () {
      lens.classList.remove('is-on'); cur = null;
      if (touchActive) { touchActive = false; body.classList.remove('loupe-on'); }
    };
    if (finePointer) {
      document.addEventListener('pointermove', function (ev) {
        if (ev.pointerType !== 'mouse') return;
        var img = imgFrom(ev.target);
        if (!img || document.querySelector('.flip .leaf') || ev.buttons) { if (cur) hide(); return; }
        place(img, ev.clientX, ev.clientY, false);
      }, { passive: true });
      document.addEventListener('pointerleave', hide);
      window.addEventListener('scroll', function () { if (cur && !touchActive) hide(); }, { passive: true });
    }
    // Touch: press and hold to magnify, drag to move the lens, lift to close.
    var startX = 0, startY = 0, holdImg = null;
    var hitImage = function (x, y) {
      var els = document.elementsFromPoint(x, y);
      for (var i = 0; i < els.length; i++) { var im = imgFrom(els[i]); if (im) return im; }
      return null;
    };
    document.addEventListener('touchstart', function (ev) {
      if (ev.touches.length !== 1) return;
      var t = ev.touches[0];
      holdImg = hitImage(t.clientX, t.clientY);
      if (!holdImg) return;
      startX = t.clientX; startY = t.clientY;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () {
        touchActive = true; suppressClick = true;
        body.classList.add('loupe-on');
        place(holdImg, startX, startY, true);
      }, 380);
    }, { passive: true });
    document.addEventListener('touchmove', function (ev) {
      var t = ev.touches[0];
      if (touchActive) {
        ev.preventDefault();
        var img = hitImage(t.clientX, t.clientY) || holdImg;
        place(img, t.clientX, t.clientY, true);
      } else if (Math.abs(t.clientX - startX) > 8 || Math.abs(t.clientY - startY) > 8) clearTimeout(holdTimer);
    }, { passive: false });
    var endTouch = function () {
      clearTimeout(holdTimer);
      if (touchActive) { hide(); setTimeout(function () { suppressClick = false; }, 400); }
    };
    document.addEventListener('touchend', endTouch);
    document.addEventListener('touchcancel', endTouch);
    document.addEventListener('click', function (ev) {
      if (suppressClick) { ev.preventDefault(); ev.stopPropagation(); suppressClick = false; }
    }, true);
    document.addEventListener('contextmenu', function (ev) {
      if (imgFrom(ev.target)) ev.preventDefault();
    });
  })();

  /* ---------- Lightbox with swipe ---------- */
  var zooms = $$('.zoom');
  if (!zooms.length) return;
  var box = document.createElement('div');
  box.className = 'lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Image viewer');
  box.innerHTML =
    '<div class="lb-stage"><img alt=""></div>' +
    '<button type="button" class="lb-close" aria-label="Close">✕</button>' +
    '<div class="lb-bar"><span class="lb-count"></span><span class="lb-hint">Swipe to browse · swipe down to close</span>' +
    '<span class="lb-nav"><button type="button" class="lb-prev" aria-label="Previous image">←</button>' +
    '<button type="button" class="lb-next" aria-label="Next image">→</button></span></div>';
  body.appendChild(box);
  var stage = box.querySelector('.lb-stage');
  var big = stage.querySelector('img');
  var count = box.querySelector('.lb-count');
  var idx = 0, opener = null;
  var single = zooms.length < 2;
  box.querySelector('.lb-nav').hidden = single;
  if (single) box.querySelector('.lb-hint').textContent = 'Swipe down to close';

  function show(i, dir) {
    idx = (i + zooms.length) % zooms.length;
    var src = zooms[idx].querySelector('img');
    var apply = function () {
      big.src = src.currentSrc || src.src;
      big.alt = src.alt;
      count.textContent = (idx + 1) + ' / ' + zooms.length;
      big.style.transition = 'none';
      big.style.transform = dir ? 'translateX(' + (dir * 60) + 'px)' : 'scale(0.96)';
      big.style.opacity = '0';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { big.style.transition = ''; big.style.transform = ''; big.style.opacity = '1'; });
      });
    };
    if (dir && !reduce) {
      big.style.transform = 'translateX(' + (-dir * 80) + 'px)';
      big.style.opacity = '0';
      setTimeout(apply, 180);
    } else apply();
  }
  function open(i) { opener = zooms[i]; box.hidden = false; body.style.overflow = 'hidden'; show(i); box.querySelector('.lb-close').focus(); }
  function close() { box.hidden = true; body.style.overflow = ''; big.style.transform = ''; big.style.opacity = ''; if (opener) opener.focus(); }
  zooms.forEach(function (z, i) { z.addEventListener('click', function () { open(i); }); });
  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1, -1); });
  box.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1, 1); });
  document.addEventListener('keydown', function (ev) {
    if (box.hidden) return;
    if (ev.key === 'Escape') close();
    else if (ev.key === 'ArrowLeft' && !single) show(idx - 1, -1);
    else if (ev.key === 'ArrowRight' && !single) show(idx + 1, 1);
    else if (ev.key === 'Tab') {
      var f = $$('button', box).filter(function (b) { return b.offsetParent; });
      var first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });

  // Swipe: left/right to browse, down to close. A tap on the backdrop closes.
  var sx = 0, sy = 0, dx = 0, dy = 0, dragging = false, pid = null, downOn = null;
  stage.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0) return;
    dragging = true; pid = ev.pointerId; downOn = ev.target; sx = ev.clientX; sy = ev.clientY; dx = dy = 0;
    stage.setPointerCapture(pid);
  });
  stage.addEventListener('pointermove', function (ev) {
    if (!dragging || ev.pointerId !== pid) return;
    dx = ev.clientX - sx; dy = ev.clientY - sy;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) box.classList.add('is-dragging');
    if (Math.abs(dx) > Math.abs(dy)) {
      big.style.transform = 'translateX(' + (single ? dx * 0.2 : dx) + 'px) rotate(' + (dx * 0.01) + 'deg)';
    } else if (dy > 0) {
      big.style.transform = 'translateY(' + dy + 'px) scale(' + Math.max(0.8, 1 - dy / 1200) + ')';
      box.style.background = 'rgba(8,7,6,' + Math.max(0.4, 0.96 - dy / 600) + ')';
    }
  });
  function end(ev) {
    if (!dragging) return;
    dragging = false;
    box.classList.remove('is-dragging');
    box.style.background = '';
    if (!single && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    else if (dy > 110 && dy > Math.abs(dx)) close();
    else {
      big.style.transform = '';
      if (ev.type === 'pointerup' && downOn === stage && Math.abs(dx) + Math.abs(dy) < 6) close();
    }
  }
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
})();

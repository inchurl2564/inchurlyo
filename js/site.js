// Motion and interaction for the portfolio. No dependencies.
(function () {
  'use strict';
  var body = document.body;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var hasIO = 'IntersectionObserver' in window;

  /* ---------- Reveal on scroll: fades, split letters, image wipes ---------- */
  function finishSplit(el) {
    var n = el.querySelectorAll('.ch').length;
    setTimeout(function () { el.classList.add('is-done'); }, 1150 + n * 35);
  }
  var revealEls = $$('[data-reveal], [data-split-in], [data-wipe]');
  if (hasIO && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        if (en.target.hasAttribute('data-split-in')) finishSplit(en.target);
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in', 'is-done'); });
  }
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

  /* ---------- Rotating words ---------- */
  $$('.rotator').forEach(function (rot) {
    var words = $$('span', rot), i = 0;
    if (!words.length) return;
    words[0].classList.add('is-on');
    if (reduce || words.length < 2) return;
    setInterval(function () {
      var cur = words[i], next = words[(i + 1) % words.length];
      cur.classList.remove('is-on'); cur.classList.add('is-off');
      next.classList.remove('is-off'); next.classList.add('is-on');
      setTimeout(function () { cur.classList.remove('is-off'); }, 800);
      i = (i + 1) % words.length;
    }, 2200);
  });

  /* ---------- Header hides on scroll down ---------- */
  var header = document.querySelector('.site-header');
  var lastY = window.scrollY;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    if (header) header.classList.toggle('is-hidden', y > lastY && y > 240);
    lastY = y;
  }, { passive: true });

  /* ---------- Pinned horizontal reel (desktop) / swipe reel (touch) ---------- */
  var section = document.querySelector('.reel-section');
  var reel = section && section.querySelector('.reel');
  var pinned = false, pinDist = 0;
  if (reel) {
    var cards = $$('.reel-card', reel);
    var bar = section.querySelector('.reel-progress');
    var cur = section.querySelector('.reel-cur');
    var canPin = function () { return finePointer && !reduce && window.innerWidth >= 900; };

    var updateUI = function () {
      var max = reel.scrollWidth - reel.clientWidth;
      var p = max > 0 ? reel.scrollLeft / max : 1;
      if (bar) bar.style.setProperty('--p', Math.max(0.06, p).toFixed(3));
      if (cur) {
        var idx = Math.round(p * (cards.length - 1)) + 1;
        cur.textContent = (idx < 10 ? '0' : '') + idx;
      }
    };
    var layout = function () {
      pinned = canPin();
      section.classList.toggle('is-pinned', pinned);
      pinDist = Math.max(0, reel.scrollWidth - reel.clientWidth);
      section.style.setProperty('--dist', pinDist + 'px');
      updateUI();
    };
    layout();
    window.addEventListener('resize', layout);
    window.addEventListener('load', layout);
    reel.addEventListener('scroll', updateUI, { passive: true });

    var step = function (dir) {
      var w = cards[0] ? cards[0].getBoundingClientRect().width + 24 : reel.clientWidth * 0.8;
      if (pinned) window.scrollBy({ top: dir * w, behavior: 'smooth' });
      else reel.scrollBy({ left: dir * w, behavior: reduce ? 'auto' : 'smooth' });
    };
    $$('.reel-btn', section).forEach(function (b) {
      b.addEventListener('click', function () { step(parseInt(b.dataset.dir, 10)); });
    });
    reel.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); }
    });

    // Mouse drag with momentum when not pinned (touch already swipes natively).
    var down = false, moved = 0, startX = 0, startLeft = 0, vx = 0, lastX = 0, lastT = 0;
    reel.addEventListener('pointerdown', function (ev) {
      if (pinned || ev.pointerType !== 'mouse' || ev.button !== 0) return;
      down = true; moved = 0; startX = lastX = ev.clientX; startLeft = reel.scrollLeft; lastT = performance.now(); vx = 0;
    });
    window.addEventListener('pointermove', function (ev) {
      if (!down) return;
      var dx = ev.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) reel.classList.add('is-dragging');
      reel.scrollLeft = startLeft - dx;
      var now = performance.now();
      vx = (ev.clientX - lastX) / Math.max(1, now - lastT);
      lastX = ev.clientX; lastT = now;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      var v = vx * 16;
      (function glide() {
        if (Math.abs(v) > 0.5 && !reduce) { reel.scrollLeft -= v; v *= 0.92; requestAnimationFrame(glide); }
        else reel.classList.remove('is-dragging');
      })();
    });
    reel.addEventListener('click', function (ev) {
      if (moved > 4) { ev.preventDefault(); ev.stopPropagation(); moved = 0; }
    }, true);
  }

  /* ---------- Scroll-linked motion: hero exit, pinned reel, marquee ---------- */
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
    if (pinned) {
      var r = section.getBoundingClientRect();
      reel.scrollLeft = clamp(-r.top / Math.max(1, pinDist), 0, 1) * (reel.scrollWidth - reel.clientWidth);
    }
    marquees.forEach(function (m) {
      if (!m.half) m.half = m.track.scrollWidth / 2;
      if (Math.abs(vel) > 0.5) m.dir = vel > 0 ? -1 : 1;
      m.x += m.dir * (0.6 + Math.min(Math.abs(vel) * 0.35, 18));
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
      var f = chip.dataset.filter;
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      rows.forEach(function (r, i) {
        var show = f === '*' || r.dataset.category === f;
        r.style.transitionDelay = (show ? i * 0.02 : 0) + 's';
        r.classList.add('is-in');
        r.classList.toggle('is-out', !show);
        r.querySelector('a').tabIndex = show ? 0 : -1;
        r.setAttribute('aria-hidden', String(!show));
      });
    });
  });

  /* ---------- Hover preview that follows the cursor ---------- */
  var preview = document.querySelector('.preview');
  if (preview && finePointer) {
    var pimg = preview.querySelector('img');
    var px = 0, py = 0, tx = 0, ty = 0, running = false;
    var follow = function () {
      px = lerp(px, tx, 0.14); py = lerp(py, ty, 0.14);
      preview.style.setProperty('--px', px.toFixed(1) + 'px');
      preview.style.setProperty('--py', py.toFixed(1) + 'px');
      if (preview.classList.contains('is-on') || Math.abs(px - tx) > 0.5) requestAnimationFrame(follow); else running = false;
    };
    $$('.index-row a').forEach(function (a) {
      a.addEventListener('mouseenter', function (ev) {
        if (pimg.getAttribute('src') !== a.dataset.preview) pimg.src = a.dataset.preview;
        tx = ev.clientX - preview.offsetWidth / 2 + 40; ty = ev.clientY - preview.offsetHeight / 2;
        if (!preview.classList.contains('is-on')) { px = tx; py = ty; }
        preview.classList.add('is-on');
        if (!running) { running = true; requestAnimationFrame(follow); }
      });
      a.addEventListener('mousemove', function (ev) {
        tx = ev.clientX - preview.offsetWidth / 2 + 40; ty = ev.clientY - preview.offsetHeight / 2;
      });
      a.addEventListener('mouseleave', function () { preview.classList.remove('is-on'); });
    });
  }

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

  /* ---------- Copy email ---------- */
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(b.dataset.copy).then(function () {
        b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1600);
      });
    });
  });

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

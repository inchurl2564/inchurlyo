// Category filter on the home page and an image lightbox on project pages.
(function () {
  var chips = document.querySelectorAll('.chip');
  var cards = document.querySelectorAll('.card');
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var f = chip.dataset.filter;
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      cards.forEach(function (card) { card.hidden = f !== '*' && card.dataset.category !== f; });
    });
  });

  var zooms = Array.prototype.slice.call(document.querySelectorAll('.zoom'));
  if (!zooms.length) return;
  var box = document.createElement('div');
  box.className = 'lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Image viewer');
  box.innerHTML = '<img alt=""><button class="lb-close" aria-label="Close">×</button>' +
    '<button class="lb-prev" aria-label="Previous image">‹</button><button class="lb-next" aria-label="Next image">›</button>';
  document.body.appendChild(box);
  var big = box.querySelector('img');
  var idx = 0, opener = null;

  function show(i) {
    idx = (i + zooms.length) % zooms.length;
    var src = zooms[idx].querySelector('img');
    big.src = src.currentSrc || src.src;
    big.alt = src.alt;
  }
  function open(i) { opener = zooms[i]; show(i); box.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('.lb-close').focus(); }
  function close() { box.hidden = true; document.body.style.overflow = ''; if (opener) opener.focus(); }

  zooms.forEach(function (z, i) { z.addEventListener('click', function () { open(i); }); });
  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', function () { show(idx - 1); });
  box.querySelector('.lb-next').addEventListener('click', function () { show(idx + 1); });
  box.addEventListener('click', function (ev) { if (ev.target === box) close(); });
  document.addEventListener('keydown', function (ev) {
    if (box.hidden) return;
    if (ev.key === 'Escape') close();
    else if (ev.key === 'ArrowLeft') show(idx - 1);
    else if (ev.key === 'ArrowRight') show(idx + 1);
  });
  var single = zooms.length < 2;
  box.querySelector('.lb-prev').hidden = single;
  box.querySelector('.lb-next').hidden = single;
})();

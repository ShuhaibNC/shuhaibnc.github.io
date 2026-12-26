/* Portfolio chooser: red pill = new portfolio, blue pill = old portfolio.
   Intercepts clicks on any link to /portfolio and shows a small dialog. */
(function () {
  var NEW_PORTFOLIO = 'https://www.shnc.workers.dev/';
  var OLD_PORTFOLIO = '/portfolio';

  var style = document.createElement('style');
  style.textContent =
    '.pill-backdrop{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);' +
    'display:flex;align-items:center;justify-content:center;padding:20px;' +
    'opacity:0;transition:opacity .18s ease}' +
    '.pill-backdrop.show{opacity:1}' +
    '.pill-dialog{background:#0a0a0a;border:1px solid #2a2a2a;border-radius:16px;' +
    'max-width:380px;width:100%;padding:28px 24px 24px;text-align:center;color:#fff;' +
    'font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;' +
    'box-shadow:0 24px 60px rgba(0,0,0,.7);transform:translateY(8px) scale(.98);' +
    'transition:transform .18s ease;position:relative}' +
    '.pill-backdrop.show .pill-dialog{transform:none}' +
    '.pill-dialog h2{margin:0 0 6px;font-size:20px;font-weight:700;letter-spacing:.01em}' +
    '.pill-dialog p{margin:0 0 22px;font-size:14px;color:#a3a3a3;line-height:1.5}' +
    '.pill-row{display:flex;gap:14px;justify-content:center;flex-wrap:wrap}' +
    '.pill-btn{flex:1 1 130px;border:0;cursor:pointer;border-radius:999px;' +
    'padding:14px 18px;font:inherit;font-weight:700;font-size:15px;color:#fff;' +
    'display:flex;flex-direction:column;align-items:center;gap:2px;' +
    'transition:transform .15s ease,filter .15s ease}' +
    '.pill-btn small{font-weight:500;font-size:12px;opacity:.85}' +
    '.pill-btn:hover{transform:translateY(-2px);filter:brightness(1.15)}' +
    '.pill-btn:focus-visible{outline:2px solid #fff;outline-offset:3px}' +
    '.pill-red{background:linear-gradient(180deg,#f43f4e,#b3122a);' +
    'box-shadow:0 8px 24px rgba(244,63,78,.35),inset 0 1px 0 rgba(255,255,255,.35)}' +
    '.pill-blue{background:linear-gradient(180deg,#3b82f6,#1d4ed8);' +
    'box-shadow:0 8px 24px rgba(59,130,246,.35),inset 0 1px 0 rgba(255,255,255,.35)}' +
    '.pill-close{position:absolute;top:8px;right:12px;background:none;border:0;' +
    'color:#8a8a8a;font-size:20px;cursor:pointer;line-height:1;padding:6px}' +
    '.pill-close:hover{color:#fff}';
  document.head.appendChild(style);

  var backdrop = null;
  var lastFocus = null;

  function close() {
    if (!backdrop) return;
    backdrop.classList.remove('show');
    var el = backdrop;
    backdrop = null;
    setTimeout(function () { el.remove(); }, 200);
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
  }

  function go(url) {
    close();
    window.open(url, '_blank', 'noopener');
  }

  function open() {
    if (backdrop) return;
    lastFocus = document.activeElement;
    backdrop = document.createElement('div');
    backdrop.className = 'pill-backdrop';
    backdrop.innerHTML =
      '<div class="pill-dialog" role="dialog" aria-modal="true" aria-labelledby="pillTitle">' +
      '<button type="button" class="pill-close" aria-label="Close">&times;</button>' +
      '<h2 id="pillTitle">Choose your pill</h2>' +
      '<p>Two portfolios. One choice.<br>Which one do you want to see?</p>' +
      '<div class="pill-row">' +
      '<button type="button" class="pill-btn pill-red" data-pill="new">Red pill<small>New portfolio</small></button>' +
      '<button type="button" class="pill-btn pill-blue" data-pill="old">Blue pill<small>Old portfolio</small></button>' +
      '</div></div>';
    document.body.appendChild(backdrop);
    requestAnimationFrame(function () { backdrop.classList.add('show'); });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) close();
    });
    backdrop.querySelector('.pill-close').addEventListener('click', close);
    backdrop.querySelector('[data-pill="new"]').addEventListener('click', function () { go(NEW_PORTFOLIO); });
    backdrop.querySelector('[data-pill="old"]').addEventListener('click', function () { go(OLD_PORTFOLIO); });
    document.addEventListener('keydown', onKey);
    backdrop.querySelector('[data-pill="new"]').focus();
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href === '/portfolio' || href === '/portfolio/' ||
        href === 'https://shuhaibnc.github.io/portfolio' ||
        href === 'https://shuhaibnc.github.io/portfolio/') {
      e.preventDefault();
      open();
    }
  });
})();

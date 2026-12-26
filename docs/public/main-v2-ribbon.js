// Permanent ribbon announcing Main Site V2.
(function () {
  function add() {
    if (document.querySelector('.main-v2-ribbon')) return;
    var bar = document.createElement('div');
    bar.className = 'main-v2-ribbon';
    bar.innerHTML = '<span>New site <strong>Main Site V2</strong> launched</span>'
      + '<a href="https://www.shnc.workers.dev/" target="_blank" rel="noopener">Open</a>';
    var style = document.createElement('style');
    style.textContent = '.main-v2-ribbon{position:fixed;top:0;left:0;right:0;z-index:1000;display:flex;align-items:center;justify-content:center;gap:14px;padding:8px 16px;background:#000;color:#e8e8e8;font-size:14px;letter-spacing:.02em;border-bottom:1px solid #1f1f1f;box-shadow:0 2px 14px rgba(0,0,0,.35)}'
      + '.main-v2-ribbon strong{color:#fff}'
      + '.main-v2-ribbon a{background:#fff;color:#000;text-decoration:none;font-weight:600;padding:3px 16px;border-radius:999px;transition:background .2s,transform .2s}'
      + '.main-v2-ribbon a:hover{background:#d9d9d9;transform:translateY(-1px)}'
      + 'body{padding-top:37px}'
      + '.VPNav{top:37px !important}';
    document.head.appendChild(style);
    document.body.insertBefore(bar, document.body.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
  else add();
})();

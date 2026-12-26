// Procedural stonevine card background for moved-section feature cards.
(function () {
  function stoneCard(host, seed) {
    seed = seed || 7;
    var R = function () { return (seed = (seed * 16807) % 2147483647) / 2147483647; };
    var rnd = function (a, b) { return a + R() * (b - a); };
    var id = 'sc' + Math.random().toString(36).slice(2, 7);
    var path = function (d, stroke, w, extra) {
      return '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" ' + (extra || '') + '/>';
    };
    var curve = function (s) {
      var p = s.split(' ').map(function (v) { return v.split(',').map(Number); });
      var d = 'M' + p[0];
      for (var i = 0; i < p.length - 1; i++) {
        var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
        d += 'C' + (b[0] + (c[0] - a[0]) / 6) + ',' + (b[1] + (c[1] - a[1]) / 6) + ' ' + (c[0] - (e[0] - b[0]) / 6) + ',' + (c[1] - (e[1] - b[1]) / 6) + ' ' + c;
      }
      return d;
    };
    var vine = function (pts, w) {
      var d = curve(pts);
      return path(d, '#000', w + 3, 'opacity=".55" transform="translate(5,8)"')
        + path(d, '#1b1816', w + 3) + path(d, '#4e4842', w)
        + path(d, '#80766c', w * .4, 'transform="translate(-1,-2)" stroke-dasharray="17 5 9 4"')
        + path(d, '#2a2522', w * .18, 'stroke-dasharray="11 8" transform="translate(1,2)"')
        + path(d, '#9a9085', w * .1, 'stroke-dasharray="6 13" transform="translate(-2,-3)"');
    };
    var leaf = function (arr) {
      var x = arr[0], y = arr[1], a = arr[2], s = arr[3];
      var veins = [[24,17],[44,19],[64,14]].map(function (vo) {
        var v = vo[0], o = vo[1];
        return 'M' + v + ',0Q' + (v + 8) + ',' + (-o * .4) + ' ' + (v + 15) + ',' + (-o) + 'M' + v + ',0Q' + (v + 8) + ',' + (o * .4) + ' ' + (v + 15) + ',' + o;
      }).join('');
      var shape = 'M8,0C2,-24 22,-42 42,-32L47,-35C60,-22 76,-14 104,0C78,8 66,30 40,34L34,30C18,36 4,18 8,0Z';
      return '<g transform="translate(' + x + ',' + y + ') rotate(' + a + ') scale(' + s + ')">'
        + '<path d="' + shape + '" fill="#000" opacity=".5" transform="translate(6,8)"/>'
        + '<path d="' + shape + '" fill="url(#' + id + 'leaf)" stroke="#22271f" stroke-width="2"/>'
        + path('M-8,0Q45,4 100,0' + veins, '#8d9584', 1.6, 'opacity=".75"') + '</g>';
    };
    var moss = function (arr) {
      var x = arr[0], y = arr[1], rx = arr[2], ry = arr[3];
      var cols = ['#1d2216', '#2a311d', '#363e24', '#454d2c', '#555c37'];
      var out = '';
      var n = Math.round(rx * ry / 7);
      for (var i = 0; i < n; i++) {
        var t = rnd(0, 6.283), r = Math.sqrt(R());
        var px = x + Math.cos(t) * r * rx, py = y + Math.sin(t) * r * ry, k = rnd(2.5, 6);
        var tone = Math.min(4, Math.floor(R() * 3 + (py < y ? 2 : 0)));
        out += '<path d="M' + px + ',' + (py - k) + 'q' + k + ',' + (k * .2) + ' ' + (k * .5) + ',' + k + 'q' + (-k * .5) + ',' + (k * .8) + ' ' + (-k) + ',0q' + (-k * .7) + ',' + (-k * .6) + ' ' + (k * .5) + ',' + (-k) + 'z" fill="' + cols[tone] + '" transform="rotate(' + (rnd(0, 360) | 0) + ' ' + px + ' ' + py + ')"/>';
      }
      return out;
    };
    var knot = 'M160,300V262L190,232L168,222H232M172,252C200,240 215,275 195,290C180,302 165,285 180,272M205,232C240,230 262,250 250,268C240,282 215,270 228,252M262,226H300L278,250M195,290L225,300L215,320';
    var corners = [[1,1,0,0],[-1,1,1448,0],[1,-1,0,1080],[-1,-1,1448,1080]].map(function (c) {
      return '<g transform="translate(' + c[2] + ',' + c[3] + ') scale(' + c[0] + ',' + c[1] + ')">' + path(knot, '#0d0d0d', 17) + path(knot, '#67625e', 10) + '</g>';
    }).join('');
    var wave = function (x, y, len, vertical) {
      var d = 'M' + x + ',' + y;
      for (var i = 0; i < len / 30; i++) d += vertical ? 'q' + (i % 2 ? 9 : -9) + ',15 0,30' : 'q15,' + (i % 2 ? 6 : -6) + ' 30,0';
      return path(d, '#5b5753', 5);
    };
    var oct = function (i, c) {
      return 'M' + (86 + i + c) + ',' + (186 + i) + 'H' + (1362 - i - c) + 'L' + (1362 - i) + ',' + (186 + i + c) + 'V' + (894 - i - c) + 'L' + (1362 - i - c) + ',' + (894 - i) + 'H' + (86 + i + c) + 'L' + (86 + i) + ',' + (894 - i - c) + 'V' + (186 + i + c) + 'Z';
    };
    var vines = [
      ['150,200 235,240 270,300 330,335 380,300', 6],
      ['290,450 370,435 450,385 488,330', 9],
      ['1140,190 1175,270 1250,320 1300,385 1370,400', 8],
      ['1120,240 1200,300 1290,370 1340,440 1365,520', 7],
      ['1370,620 1300,690 1200,730 1120,700 1070,640', 9],
      ['1105,400 1080,480 1120,540', 6],
      ['150,700 210,780 240,850 330,880', 7],
      ['780,765 860,735 925,690', 8],
      ['190,330 130,380 90,430', 6],
      ['90,335 180,325 300,290 355,245 420,185', 11],
      ['370,188 450,210 480,270 462,335 400,370 320,405 250,455 150,480 85,560', 19],
      ['80,510 140,475 230,455 330,400 420,350 540,325 620,260 700,215 800,220 890,262 985,275', 15],
      ['145,892 200,830 270,760 340,720 430,700 540,735 640,780 730,850 835,895', 17],
      ['455,892 520,850 590,805 690,770 800,750 880,690 960,610 1050,540 1140,510 1250,520 1340,550 1368,610', 18],
      ['85,680 180,700 260,725 370,725 470,765 560,815 660,890', 14],
      ['1370,395 1280,385 1150,400 1080,430 1035,500 1010,590 1025,650 1090,710 1170,755 1210,810 1288,895', 18],
      ['1368,590 1300,530 1190,505 1100,530 1010,610 940,665 920,730 955,800 1040,835 1140,830 1220,850 1290,892', 16]
    ].map(function (v) { return vine(v[0], v[1]); }).join('');
    var mossMap = [
      [345,188,30,16],[455,195,55,15],[505,235,28,35],[120,350,45,35],[95,440,18,40],[130,665,55,40],[215,625,40,55],[100,725,30,45],
      [260,875,55,28],[445,850,30,30],[490,660,30,22],[620,765,30,25],[810,830,28,38],[955,215,65,42],[990,285,28,30],[1200,190,55,16],
      [1145,315,55,48],[1090,370,30,40],[1345,370,28,45],[1330,550,38,35],[1190,665,48,35],[1060,775,40,38],[1115,875,55,30],[895,610,18,30]
    ].map(moss).join('');
    var leaves = [
      [238,425,-118,.85],[292,345,-55,.6],[295,462,48,1.25],[356,692,-155,1],[370,728,42,1.15],[700,352,-148,1.15],
      [1098,333,-142,1.25],[962,318,-160,.7],[1056,475,-156,.8],[1253,475,-132,.8],[1058,580,28,1.2],[1140,750,55,.95],
      [1070,632,170,.45],[1135,735,-160,.65]
    ].map(leaf).join('');

    host.innerHTML =
      '<svg viewBox="69 165 1310 750" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
      + '<defs>'
      + '<radialGradient id="' + id + 'bg"><stop offset="0" stop-color="#363436"/><stop offset="1" stop-color="#1b1b1c"/></radialGradient>'
      + '<linearGradient id="' + id + 'leaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#646c5d"/><stop offset="1" stop-color="#353c31"/></linearGradient>'
      + '<filter id="' + id + 'grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">'
      + '<feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="4" seed="4" result="n"/>'
      + '<feColorMatrix in="n" type="matrix" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  2.4 0 0 0 -.7" result="g"/>'
      + '<feDiffuseLighting in="n" surfaceScale="3" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="50"/></feDiffuseLighting>'
      + '<feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1=".75" k2=".42" result="lit"/>'
      + '<feBlend in="g" in2="lit" mode="soft-light"/>'
      + '<feComposite in2="SourceGraphic" operator="in"/>'
      + '</filter></defs>'
      + '<g filter="url(#' + id + 'grain)">'
      + '<rect x="86" y="186" width="1276" height="708" rx="34" fill="#77716d"/>'
      + '<rect x="95" y="195" width="1258" height="690" rx="27" fill="#3b3937"/>'
      + '<path d="' + oct(22, 38) + '" fill="#141414" stroke="#6c6763" stroke-width="7"/>'
      + '<path d="' + oct(42, 32) + '" fill="#2a2928" stroke="#5f5a57" stroke-width="7"/>'
      + '<path d="' + oct(68, 26) + '" fill="url(#' + id + 'bg)" stroke="#57534f" stroke-width="6"/>'
      + wave(340, 242, 780) + wave(340, 838, 780) + wave(140, 360, 360, 1) + wave(1308, 360, 360, 1)
      + corners
      + '<g class="emblem">'
      + '<path fill="#77716d" d="M722,320Q752,420 822,450L816,468L852,490Q880,518 938,528Q860,540 824,580L820,612L795,610Q745,650 722,740Q699,650 649,610L624,612L620,580Q584,540 506,528Q564,518 592,490L628,468L622,450Q692,420 722,320Z"/>'
      + '<path fill="#222223" d="M722,385Q750,480 862,528Q750,575 722,672Q694,575 582,528Q694,480 722,385Z"/>'
      + '<path fill="#77716d" d="M722,445L740,490L760,508L818,528L760,548L740,567L722,620L704,567L684,548L626,528L684,508L704,490Z"/>'
      + '<circle cx="722" cy="529" r="35" fill="none" stroke="#222223" stroke-width="3"/>'
      + '<circle cx="722" cy="529" r="23" fill="#1c1c1d"/>'
      + '</g></g>'
      + moss([300,240,20,20]) + vines + mossMap + leaves
      + '</svg>';
  }

  function apply() {
    var cards = document.querySelectorAll('.VPFeature');
    var n = 0;
    cards.forEach(function (card) {
      if (!card.querySelector('a[href*="www.shnc.workers.dev"]')) return;
      if (card.querySelector('.stone-bg')) return;
      var bg = document.createElement('div');
      bg.className = 'stone-bg';
      card.insertBefore(bg, card.firstChild);
      stoneCard(bg, 7 + n * 131);
      n++;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
  // VitePress SPA navigation back to home
  new MutationObserver(function () { apply(); }).observe(document.documentElement, { childList: true, subtree: true });
})();

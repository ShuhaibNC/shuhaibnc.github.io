/* MyCampus Web: app logic. Plain JS, no build step.
 * Live only: sign in with CEV Etlab credentials, which go only to
 * the MyCampus Worker below; the session token lives in
 * sessionStorage and is cleared on sign out. Theme choices are kept
 * in localStorage. Sections the student API does not return show
 * honest empty states; nothing is filled in locally. */
'use strict';

(function () {
  var $ = function (id) { return document.getElementById(id); };

  /* ---- reference constants (not student data) ----
   * Official KTU MCA 2020-scheme paper names, used only to label a
   * subject code when the student API sends no name of its own.
   * Status colours match the portal legend. */
  var SUBJECTS = {
    1: [
      { code: '20MCA101', name: 'Mathematical Foundations for Computing' },
      { code: '20MCA103', name: 'Digital Fundamentals & Computer Architecture' },
      { code: '20MCA105', name: 'Advanced Data Structures' },
      { code: '20MCA107', name: 'Advanced Software Engineering' },
      { code: '20MCA131', name: 'Programming Lab' },
      { code: '20MCA133', name: 'Web Programming Lab' },
      { code: '20MCA135', name: 'Data Structures Lab' },
      { code: '20MCANC1', name: 'Entrepreneurship & Innovations in Technology' }
    ],
    2: [
      { code: '20MCA102', name: 'Advanced Database Management Systems' },
      { code: '20MCA104', name: 'Advanced Computer Networks' },
      { code: '20MCA132', name: 'Object Oriented Programming Lab' },
      { code: '20MCA134', name: 'Advanced DBMS Lab' },
      { code: '20MCA136', name: 'Networking & System Administration Lab' },
      { code: '20MCA188', name: 'Artificial Intelligence' },
      { code: '20MCA168', name: 'Virtualisation and Containers' },
      { code: '20MCANC2', name: 'Industrial Readiness Training' }
    ],
    3: [
      { code: '20MCA201', name: 'Data Science & Machine Learning' },
      { code: '20MCA203', name: 'Design & Analysis of Algorithms' },
      { code: '20MCA241', name: 'Data Science Lab' },
      { code: '20MCA243', name: 'Mobile Application Development Lab' },
      { code: '20MCA245', name: 'Mini Project' },
      { code: '20MCA263', name: 'Cyber Security & Cryptography' },
      { code: '20MCANC3', name: 'Domain Expertise Workshops' }
    ],
    4: [
      { code: '20MCA242', name: 'Comprehensive Viva' },
      { code: '20MCA244', name: 'Seminar' },
      { code: '20MCA246', name: 'Main Project' }
    ]
  };
  function subjectName(code) {
    for (var sem in SUBJECTS) {
      var list = SUBJECTS[sem];
      for (var i = 0; i < list.length; i++) {
        if (list[i].code === code) return list[i].name;
      }
    }
    return code;
  }
  var PERIOD_TIMES = [
    '09:00 - 10:00', '10:00 - 11:00', '11:15 - 12:15', '12:15 - 13:15',
    '14:00 - 15:00', '15:00 - 16:00', '16:00 - 17:00'
  ];
  var DAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  var DAY_LABELS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var STATUS_COLORS = {
    P: '#4CAF50', A: '#F44336', L: '#FFEB3B', N: '#9E9E9E',
    H: '#E0E0E0', D: '#3F51B5', O: '#E91E63', S: '#FF9800', V: '#F48FB1'
  };
  var STATUS_WORDS = {
    P: 'Present', A: 'Absent', L: 'Leave', N: 'N/A', H: 'Holiday',
    D: 'Duty Leave', O: 'On Duty', S: 'Suspension', V: 'Special Leave'
  };
  function slotTypeFor(codeOrName) {
    if (/lab|project/i.test(subjectName(codeOrName))) return 'lab';
    return 'theory';
  }

  /* Empty data shape used before sign-in and after sign-out, so the
   * render functions always have structures to read and show empty
   * states instead of stale or invented data. */
  function emptyProfile() {
    return {
      name: '', roll: '', course: 'MCA', semester: null,
      college: 'College of Engineering Vadakara (CEV)',
      university: 'APJ Abdul Kalam Technological University (KTU)',
      scheme: 'MCA 2020 scheme', portal: 'https://cev.etlab.in',
      dob: '', admissionNo: '', universityRegNo: '',
      studentId: '', registerNo: '', curntSem: null, semId: null,
      batchId: '', status: '', isHostler: null, gender: '',
      email: '', phone: '', url: '', photoUrl: '',
      hasUniversityExam: null, hasEndSemResults: null,
      hasKtuResults: null, features: {}, bankDetails: null,
      providers: [], attendanceSummary: {}, pendingSurveyBlock: {},
      portfolio: {}
    };
  }
  function makeData(profile, attendance, results, monthly, months, monthOrder) {
    return {
      PROFILE: profile,
      subjectName: subjectName,
      ATTENDANCE: attendance,
      overallPct: function (sem) {
        var r = this.ATTENDANCE[sem] || [];
        var p = 0, t = 0;
        r.forEach(function (row) { p += row.present; t += row.total; });
        return t === 0 ? 0 : (p * 100 / t);
      },
      PERIOD_TIMES: PERIOD_TIMES,
      slotType: slotTypeFor,
      DAY_NAMES: DAY_NAMES,
      DAY_LABELS: DAY_LABELS,
      RESULTS: results,
      STATUS_COLORS: STATUS_COLORS,
      STATUS_WORDS: STATUS_WORDS,
      MONTHLY: monthly,
      MONTHS: months,
      MONTH_ORDER: monthOrder,
      findDay: function (date) {
        var m = months[monthKeyOf(date.getFullYear(), date.getMonth())];
        if (!m) return null;
        var dom = date.getDate();
        for (var i = 0; i < m.days.length; i++) {
          if (m.days[i].d === dom) return m.days[i];
        }
        return null;
      }
    };
  }
  function emptyData() {
    return makeData(emptyProfile(), {}, {}, null, {}, []);
  }
  var D = emptyData();

  /* ---- live session (Cloudflare Worker) ----
   * The Worker logs in to the Etlab student API for the visitor;
   * the token is kept in sessionStorage and cleared on sign out. */
  var WORKER_URL = 'https://mycampus-worker.shnc.workers.dev';
  var LIVE_TOKEN_KEY = 'mycampus-live-token';
  var signedIn = false;
  var liveToken = null;
  /* Live profile photo: the photo endpoint needs the Bearer token,
   * so the site fetches it once per session as a blob and shows it
   * as an object URL (an <img> cannot send the header itself). */
  var livePhotoUrl = null;
  var livePhotoLoading = false;
  var liveCache = {};
  /* Extra live data from the newer Etlab-API routes. Every entry
   * starts null/empty: a missing or failed fetch leaves that
   * section in its empty state. */
  function freshLiveExtra() {
    return { notices: null, circulars: null, fees: null, dues: null,
      dashboard: null, subjects: {}, exams: {}, assignments: {},
      evaluations: {}, uni: {}, calendar: {} };
  }
  var liveExtra = freshLiveExtra();
  /* Live semester identity: the API's semester is an internal record
   * id (e.g. 97, "Ist semester"), NOT a semester number 1-8.
   * liveSemId/liveSemName come from the login response; liveSemesters
   * is the /semesterlist result driving the pickers. */
  var liveSemesters = null;
  var liveSemId = null;
  var liveSemName = '';
  /* Etlab blocks every data route (403) while the account still uses
   * its default password; login succeeds and profile loads, so the
   * flag from the login response is the only signal. Unknown on
   * session resume, hence default false. */
  var mustChangePassword = false;

  /* Live timetable cache: monthKey ('YYYY-MM') -> the Worker's
   * /api/timetable response {month, days: {date: [entries]}}. The
   * student API is month-based, so the Timetable tab renders a week
   * view from these months. */
  var liveTtMonths = {};
  var ttFetchState = {}; // monthKey -> 'loading' | 'failed' (prevents refetch loops)
  var ttWeekMonday = mondayOf(new Date());

  function mondayOf(date) {
    var d = new Date(date);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    d.setHours(0, 0, 0, 0);
    return d;
  }

  /* ---- decorative inline SVG icons (Lucide-style line icons) ----
   * Reused by the JS-rendered empty states and the timetable heading.
   * Static HTML carries its own copies. All are aria-hidden. */
  var IC = {
    calLine: '<span class="h-icon muted" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg></span>',
    gradCap: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>',
    inbox: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
    calH2: '<span class="h-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg></span>'
  };

  /* ================= themes ================= */
  var PREFS_KEY = 'shuhaib-site-prefs-v1';
  var MC_KEY = 'mycampus-prefs-v1';

  var THEMES = [
    { id: 'default', name: 'Default', desc: 'The current look', swatch: ['#ffffff', '#3451b2'] },
    { id: 'amoled', name: 'AMOLED', desc: 'Pure black, high contrast', swatch: ['#000000', '#64b5f6'] },
    { id: 'midnight', name: 'Midnight', desc: 'Deep navy dark', swatch: ['#0a1128', '#7cb3ff'] },
    { id: 'forest', name: 'Forest', desc: 'Deep green dark', swatch: ['#0a1a12', '#4ade80'] },
    { id: 'mocha', name: 'Catppuccin Mocha', desc: 'Warm dark, mauve accent', swatch: ['#1e1e2e', '#cba6f7'] },
    { id: 'paper', name: 'Paper', desc: 'Warm light, amber accent', swatch: ['#faf7f0', '#b45309'] },
    { id: 'nord', name: 'Nord', desc: 'Cool arctic dark', swatch: ['#2e3440', '#88c0d0'] },
    { id: 'dracula', name: 'Dracula', desc: 'Dark purple, pink accent', swatch: ['#282a36', '#ff79c6'] },
    { id: 'solarized', name: 'Solarized Dark', desc: 'Classic low-contrast dark', swatch: ['#002b36', '#268bd2'] },
    { id: 'rosepine', name: 'Rose Pine', desc: 'Muted plum dark', swatch: ['#191724', '#ebbcba'] },
    { id: 'gruvbox', name: 'Gruvbox', desc: 'Warm retro dark', swatch: ['#282828', '#fabd2f'] },
    { id: 'ocean', name: 'Ocean', desc: 'Deep blue dark', swatch: ['#0b1e33', '#38bdf8'] }
  ];

  var ACCENTS = [
    { id: 'default', name: 'Theme default', value: '' },
    { id: 'blue', name: 'Blue', value: '#3b82f6' },
    { id: 'sky', name: 'Sky', value: '#0284c7' },
    { id: 'violet', name: 'Violet', value: '#8b5cf6' },
    { id: 'pink', name: 'Pink', value: '#ec4899' },
    { id: 'green', name: 'Green', value: '#22c55e' },
    { id: 'teal', name: 'Teal', value: '#14b8a6' },
    { id: 'amber', name: 'Amber', value: '#f59e0b' },
    { id: 'red', name: 'Red', value: '#ef4444' }
  ];

  var DEFAULT_PREFS = { theme: 'default', accent: '', fontSize: 'default', density: 'comfortable', radius: 'default' };
  var DEFAULT_MC = { font: 'inter', width: 'narrow' };

  function loadPrefs() {
    try {
      var p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
      return {
        theme: THEMES.some(function (t) { return t.id === p.theme; }) ? p.theme : 'default',
        accent: typeof p.accent === 'string' ? p.accent : '',
        fontSize: (p.fontSize === 'small' || p.fontSize === 'large') ? p.fontSize : 'default',
        density: p.density === 'compact' ? 'compact' : 'comfortable',
        radius: (p.radius === 'sharp' || p.radius === 'rounded') ? p.radius : 'default'
      };
    } catch (e) { return Object.assign({}, DEFAULT_PREFS); }
  }

  function loadMcPrefs() {
    try {
      var p = JSON.parse(localStorage.getItem(MC_KEY) || '{}') || {};
      return {
        font: ['inter', 'system', 'serif', 'mono'].indexOf(p.font) >= 0 ? p.font : 'inter',
        width: p.width === 'wide' ? 'wide' : 'narrow'
      };
    } catch (e) { return Object.assign({}, DEFAULT_MC); }
  }

  function mix(hex, target, amount) {
    var n = parseInt(hex.slice(1), 16);
    var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    var out = c.map(function (v, i) { return Math.round(v + (target[i] - v) * amount); });
    return 'rgb(' + out.join(', ') + ')';
  }

  function applyPrefs(prefs) {
    var root = document.documentElement;
    root.dataset.siteTheme = prefs.theme;
    root.dataset.fontSize = prefs.fontSize;
    root.dataset.density = prefs.density;
    root.dataset.radius = prefs.radius;
    if (prefs.accent) {
      var a = prefs.accent;
      root.style.setProperty('--vp-c-brand-1', a);
      root.style.setProperty('--vp-c-brand-2', mix(a, [0, 0, 0], 0.18));
      root.style.setProperty('--vp-c-brand-3', mix(a, [0, 0, 0], 0.35));
      root.style.setProperty('--vp-c-brand-soft', mix(a, [255, 255, 255], 0.86));
      root.style.setProperty('--accent', a);
    } else {
      root.style.removeProperty('--vp-c-brand-1');
      root.style.removeProperty('--vp-c-brand-2');
      root.style.removeProperty('--vp-c-brand-3');
      root.style.removeProperty('--vp-c-brand-soft');
      root.style.removeProperty('--accent');
    }
  }

  function applyMcPrefs(mc) {
    var root = document.documentElement;
    root.dataset.mcFont = mc.font;
    root.dataset.mcWidth = mc.width;
  }

  var prefs = loadPrefs();
  var mcPrefs = loadMcPrefs();
  applyPrefs(prefs);
  applyMcPrefs(mcPrefs);

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
    applyPrefs(prefs);
    renderThemePanel();
  }
  function saveMcPrefs() {
    try { localStorage.setItem(MC_KEY, JSON.stringify(mcPrefs)); } catch (e) {}
    applyMcPrefs(mcPrefs);
    renderThemePanel();
  }

  /* ---------- theme panel ---------- */
  var panel = $('themePanel');
  var paletteBtn = $('paletteBtn');

  function segRow(title, options, current, onPick) {
    var html = '<p class="theme-panel-title">' + title + '</p><div class="seg-row" role="group" aria-label="' + title + '">';
    options.forEach(function (o) {
      html += '<button type="button" data-seg="' + title + ':' + o.id + '"' +
        (o.id === current ? ' class="active"' : '') + '>' + o.name + '</button>';
    });
    html += '</div>';
    return html;
  }

  function renderThemePanel() {
    var html = '<p class="theme-panel-title">Theme</p><div class="theme-grid">';
    THEMES.forEach(function (t) {
      html += '<button type="button" class="theme-card' + (prefs.theme === t.id ? ' active' : '') + '" data-theme="' + t.id + '">' +
        '<span class="theme-swatch" style="background:' + t.swatch[0] + ';--sw-accent:' + t.swatch[1] + '"><span class="theme-swatch-dot"></span></span>' +
        '<span class="theme-name">' + t.name + '</span>' +
        '<span class="theme-desc">' + t.desc + '</span>' +
        (t.id === 'default' ? '<span class="theme-default-badge">Default</span>' : '') +
        '</button>';
    });
    html += '</div>';

    html += '<p class="theme-panel-title">Accent colour</p><div class="accent-row">';
    ACCENTS.forEach(function (a) {
      html += '<button type="button" class="accent-swatch' + (prefs.accent === a.value ? ' active' : '') + '" data-accent="' + a.value + '"' +
        ' title="' + a.name + '" aria-label="' + a.name + '"' +
        (a.value ? ' style="background:' + a.value + '"' : '') + '>' +
        (a.value ? '' : '<span class="accent-none">&#10005;</span>') + '</button>';
    });
    html += '<label class="accent-custom" title="Custom accent colour"><input type="color" id="accentCustom" value="' + (prefs.accent || '#3b82f6') + '" aria-label="Custom accent colour" /><span>+</span></label></div>';

    html += segRow('Text size', [
      { id: 'small', name: 'Small' }, { id: 'default', name: 'Default' }, { id: 'large', name: 'Large' }
    ], prefs.fontSize);
    html += segRow('Density', [
      { id: 'comfortable', name: 'Comfortable' }, { id: 'compact', name: 'Compact' }
    ], prefs.density);
    html += segRow('Corners', [
      { id: 'default', name: 'Default' }, { id: 'sharp', name: 'Sharp' }, { id: 'rounded', name: 'Rounded' }
    ], prefs.radius);
    html += segRow('Font family', [
      { id: 'inter', name: 'Inter' }, { id: 'system', name: 'System' },
      { id: 'serif', name: 'Serif' }, { id: 'mono', name: 'Mono' }
    ], mcPrefs.font);
    html += segRow('Content width', [
      { id: 'narrow', name: 'Narrow' }, { id: 'wide', name: 'Wide' }
    ], mcPrefs.width);

    html += '<button type="button" class="theme-reset" id="themeReset">Reset to default</button>' +
      '<p class="theme-note">Saved on this device. The theme follows you to the main site and the Patches page; font and width are MyCampus-only.</p>';
    panel.innerHTML = html;

    panel.querySelectorAll('[data-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () { prefs.theme = btn.dataset.theme; savePrefs(); });
    });
    panel.querySelectorAll('[data-accent]').forEach(function (btn) {
      btn.addEventListener('click', function () { prefs.accent = btn.dataset.accent; savePrefs(); });
    });
    var custom = $('accentCustom');
    if (custom) custom.addEventListener('input', function () { prefs.accent = custom.value; savePrefs(); });
    panel.querySelectorAll('[data-seg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.dataset.seg.split(':');
        var group = parts[0], value = parts[1];
        if (group === 'Text size') { prefs.fontSize = value; savePrefs(); }
        else if (group === 'Density') { prefs.density = value; savePrefs(); }
        else if (group === 'Corners') { prefs.radius = value; savePrefs(); }
        else if (group === 'Font family') { mcPrefs.font = value; saveMcPrefs(); }
        else if (group === 'Content width') { mcPrefs.width = value; saveMcPrefs(); }
      });
    });
    var reset = $('themeReset');
    if (reset) reset.addEventListener('click', function () {
      prefs = Object.assign({}, DEFAULT_PREFS);
      mcPrefs = Object.assign({}, DEFAULT_MC);
      savePrefs();
      saveMcPrefs();
    });
  }
  renderThemePanel();

  function togglePanel(force) {
    var show = typeof force === 'boolean' ? force : panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !show);
    paletteBtn.setAttribute('aria-expanded', String(show));
  }
  paletteBtn.addEventListener('click', function (e) { e.stopPropagation(); togglePanel(); });
  document.addEventListener('click', function (e) {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target) && e.target !== paletteBtn) togglePanel(false);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') togglePanel(false); });
  $('profileOpenThemes').addEventListener('click', function () { togglePanel(true); });

  /* ================= login (Worker) ================= */
  var displayName = '';

  function showApp() {
    $('loginView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    $('navLogoutBtn').classList.remove('hidden');
    document.body.classList.remove('signed-out');
    renderAll();
  }
  function showLogin() {
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
    $('navLogoutBtn').classList.add('hidden');
    document.body.classList.add('signed-out');
  }

  function showLoginError(msg) {
    var el = $('loginError');
    if (!el) return;
    if (msg) { el.textContent = msg; el.classList.remove('hidden'); }
    else { el.textContent = ''; el.classList.add('hidden'); }
  }

  /* Small centered error dialog for BLOCKING errors (password change
   * required, pending survey, session expired / sign-in failure).
   * One dialog per condition per sign-in: failed routes never spam
   * it. Dismiss with OK, backdrop click, or Escape. */
  var errorDialogShown = {};
  function showErrorDialog(key, title, msg) {
    if (errorDialogShown[key]) return;
    errorDialogShown[key] = true;
    var overlay = $('errorDialog');
    if (!overlay) return;
    $('errorDialogTitle').textContent = title;
    $('errorDialogMsg').textContent = msg;
    overlay.classList.remove('hidden');
    var ok = $('errorDialogOk');
    if (ok) ok.focus();
  }
  function hideErrorDialog() {
    var overlay = $('errorDialog');
    if (overlay) overlay.classList.add('hidden');
  }
  (function wireErrorDialog() {
    var overlay = $('errorDialog');
    if (!overlay) return;
    $('errorDialogOk').addEventListener('click', hideErrorDialog);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) hideErrorDialog();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideErrorDialog();
    });
  })();
  var PASSWORD_BLOCK_MSG = 'Etlab is blocking attendance, results and other data because your account still uses its default password. Change your password in the official Etlab app or portal, then sign in here again.';
  var SURVEY_BLOCK_MSG = 'Your data is blocked until you complete the pending survey in the official Etlab app or portal. Complete it there, then sign in here again.';

  function setLoginBusy(busy) {
    var btn = $('loginForm').querySelector('button[type="submit"]');
    if (!btn) return;
    btn.disabled = busy;
    /* Update only the label span: setting textContent on the button
     * itself would wipe its log-in icon. */
    var label = btn.querySelector('.btn-label');
    var text = busy ? 'Signing in…' : 'Sign in';
    if (label) label.textContent = text;
    else btn.textContent = text;
  }

  /* ---- debug diagnostics (?debug=1) ----
   * Shape-only route log for self-testing: path, HTTP status,
   * error code, and for success the response SHAPE (top-level
   * keys with type/count, first-item field names), plus safe
   * non-personal values on login/profile (semester id, status,
   * survey-block and feature flags). No names, roll numbers,
   * tokens or credentials are ever recorded,
   * so a screenshot of the panel is safe to share. Normal mode
   * (no ?debug=1) records and renders nothing. */
  var DEBUG = /[?&]debug=1(?:&|$)/.test(window.location.search || '');
  var debugLines = [];
  var debugPanel = null;
  function debugPath(path) {
    var parts = String(path).split('?');
    if (!parts[1]) return parts[0];
    var keep = parts[1].split('&').filter(function (kv) {
      return /^(sem|month)=/.test(kv);
    });
    return keep.length ? parts[0] + '?' + keep.join('&') : parts[0];
  }
  function debugShape(data) {
    if (data === null || data === undefined) return 'null';
    if (Array.isArray(data)) return 'array[' + data.length + ']';
    if (typeof data !== 'object') return typeof data;
    var bits = Object.keys(data).map(function (k) {
      var v = data[k];
      if (Array.isArray(v)) {
        var first = v.length && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])
          ? ' itemKeys:' + Object.keys(v[0]).join(',') : '';
        return k + '[' + v.length + ']' + first;
      }
      if (v && typeof v === 'object') {
        return k + '{' + Object.keys(v).join(',') + '}';
      }
      return k + ':' + (v === null ? 'null' : typeof v);
    });
    return bits.length ? bits.join(' ') : '(empty object)';
  }
  /* Safe non-personal values for the two routes that decide whether
   * data loads: semester record ids, status, survey-block and
   * feature flags. Personal fields are never logged. */
  function debugSafeValue(v, depth) {
    depth = depth || 0;
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'boolean' || typeof v === 'number') return String(v);
    if (typeof v === 'string') return JSON.stringify(v.slice(0, 40));
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (depth >= 2) return '[' + v.length + ']';
      return '[' + v.slice(0, 3).map(function (it) {
        return debugSafeValue(it, depth + 1);
      }).join(',') + (v.length > 3 ? ',+' + (v.length - 3) : '') + ']';
    }
    if (typeof v === 'object') {
      if (depth >= 2) return '{' + Object.keys(v).join(',') + '}';
      var bits = Object.keys(v).filter(function (k) {
        return !/name|roll|email|phone|dob|admission|register|student_id|url|photo|bank/i.test(k);
      }).slice(0, 12).map(function (k) {
        return k + '=' + debugSafeValue(v[k], depth + 1);
      });
      return '{' + bits.join(' ') + '}';
    }
    return typeof v;
  }
  function debugExtra(path, data) {
    if (!DEBUG || !data || typeof data !== 'object') return;
    if (path === '/api/login') {
      debugLog('login sem_id=' + debugSafeValue(data.sem_id) +
        ' sem_name=' + debugSafeValue(data.sem_name || '') +
        ' must_change_password=' + !!data.must_change_password);
      /* Upstream login shape from the Worker: keys/types/presence
       * only, never token values. Tells whether Etlab sent both
       * token and access_token and whether they differ. */
      var sh = data.api_shape;
      if (sh && typeof sh === 'object') {
        debugLog('login api_shape keys=[' + (sh.loginKeys || []).join(',') + ']' +
          ' dataKeys=[' + (sh.dataKeys || []).join(',') + ']' +
          ' hasToken=' + sh.hasToken + ' hasAccessToken=' + sh.hasAccessToken +
          ' tokenType=' + sh.tokenType + ' accessTokenType=' + sh.accessTokenType +
          ' tokensEqual=' + sh.tokensEqual +
          ' sessionHeaderPresent=' + sh.sessionHeaderPresent);
      } else {
        debugLog('login api_shape missing (old Worker?)');
      }
    } else if (path === '/api/profile' && data.profile_details) {
      var pd = data.profile_details;
      var feats = pd.features && typeof pd.features === 'object'
        ? Object.keys(pd.features).map(function (k) {
            var fv = pd.features[k];
            return k + '=' + (typeof fv === 'boolean' ? String(fv) : typeof fv);
          }).join(' ')
        : debugSafeValue(pd.features);
      debugLog('profile sem_id=' + debugSafeValue(pd.sem_id) +
        ' curnt_sem=' + debugSafeValue(pd.curnt_sem) +
        ' status=' + debugSafeValue(pd.status) +
        ' pending_survey_block=' + debugSafeValue(pd.pending_survey_block).slice(0, 300) +
        ' features={' + feats + '}');
    }
  }
  function debugLog(line) {
    if (!DEBUG) return;
    debugLines.push(line);
    if (debugLines.length > 80) debugLines.shift();
    if (!debugPanel && document.body) {
      debugPanel = document.createElement('pre');
      debugPanel.id = 'mycampusDebugPanel';
      debugPanel.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;' +
        'max-height:45vh;overflow:auto;margin:0;padding:10px 12px;' +
        'background:rgba(0,0,0,.92);color:#7CFC9A;font:11px/1.5 monospace;' +
        'white-space:pre-wrap;word-break:break-word;';
      document.body.appendChild(debugPanel);
    }
    if (debugPanel) {
      debugPanel.textContent = 'MyCampus debug (shape only, no personal data)\n' +
        debugLines.join('\n');
      debugPanel.scrollTop = debugPanel.scrollHeight;
    }
  }
  if (DEBUG) {
    debugLog('debug on, worker ' + WORKER_URL);
    if (!debugPanel) {
      document.addEventListener('DOMContentLoaded', function () {
        debugLog('ready, sign in to record routes');
      });
    }
  }

  function liveFetch(path, opts) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    if (liveToken) headers.Authorization = 'Bearer ' + liveToken;
    return fetch(WORKER_URL + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          debugLog(debugPath(path) + ' -> ' + res.status + ' ' +
            ((data && (data.error || data.message)) || 'Request failed.'));
          var err = new Error((data && data.error) || 'Request failed.');
          err.status = res.status;
          /* The Worker returns SESSION_EXPIRED when the student API
           * rejects the token; callers use it to show the login
           * screen instead of an "invalid password" error. */
          if (data && data.error) err.code = data.error;
          throw err;
        }
        debugLog(debugPath(path) + ' -> ' + res.status + ' ' + debugShape(data));
        debugExtra(path, data);
        return data;
      });
    }, function (netErr) {
      debugLog(debugPath(path) + ' -> network error ' +
        ((netErr && netErr.message) || 'failed'));
      throw netErr;
    });
  }

  /* Safe live fetch for the newer routes: any failure (including
   * the Worker's 502 STUDENT_API_UNAVAILABLE) resolves to null, and
   * that section shows its empty state. */
  function safeLiveFetch(path) {
    if (!signedIn || !liveToken) return Promise.resolve(null);
    return liveFetch(path).catch(function () { return null; });
  }

  function clearLivePhoto() {
    if (livePhotoUrl) {
      try { URL.revokeObjectURL(livePhotoUrl); } catch (e) {}
      livePhotoUrl = null;
    }
    livePhotoLoading = false;
  }

  /* Fetch the profile photo once per session through the Worker
   * (GET /api/profile/photo, session token in the header) and show
   * it as a blob URL. Any failure leaves the initials in place. */
  function loadLivePhoto() {
    if (!signedIn || !liveToken || livePhotoUrl || livePhotoLoading) return;
    livePhotoLoading = true;
    fetch(WORKER_URL + '/api/profile/photo', {
      headers: { Authorization: 'Bearer ' + liveToken }
    }).then(function (res) {
      if (!res.ok) throw new Error('photo unavailable');
      return res.blob();
    }).then(function (blob) {
      livePhotoLoading = false;
      if (!signedIn || !blob || !blob.size) return;
      livePhotoUrl = URL.createObjectURL(blob);
      renderProfile();
    }).catch(function () { livePhotoLoading = false; });
  }

  function rowsFromAttendance(att) {
    var rows = [];
    Object.keys(att || {}).forEach(function (k) {
      var s = att[k];
      if (s && typeof s === 'object' && s.present_hours !== undefined) {
        rows.push({
          code: k,
          present: parseInt(s.present_hours, 10) || 0,
          total: parseInt(s.total_hours, 10) || 0,
          name: s.name || '',
          teacher: s.teacher_name || s.teacher || ''
        });
      }
    });
    return rows;
  }

  /* Adapt a Worker monthly response ({month, days, requestedMonth?,
   * servedMonth?}) into the monthly shape. Shared by the
   * initial live load and month navigation. */
  function adaptMonthly(monthlyRes) {
    var monthParts = String((monthlyRes && monthlyRes.month) || '').split(' ');
    var monthName = monthParts[0] || '';
    var year = parseInt(monthParts[1], 10) || new Date().getFullYear();
    var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    var monthIndex = MONTH_NAMES.indexOf(monthName);
    if (monthIndex < 0) monthIndex = new Date().getMonth();
    return {
      month: (monthlyRes && monthlyRes.month) || '',
      year: year,
      monthIndex: monthIndex,
      days: ((monthlyRes && monthlyRes.days) || []).map(function (day) {
        var date = new Date(year, monthIndex, day.d);
        var allHoliday = day.periods.length > 0 &&
          day.periods.every(function (p) { return p.s === 'H' && !p.sub; });
        return {
          d: day.d,
          label: day.d + ' ' + monthName + ' ' + year,
          weekday: date.toLocaleDateString('en-GB', { weekday: 'long' }),
          holiday: allHoliday ? 'Holiday' : '',
          periods: day.periods
        };
      }),
      requestedMonth: (monthlyRes && monthlyRes.requestedMonth) || '',
      servedMonth: (monthlyRes && monthlyRes.servedMonth) || ''
    };
  }

  /* Build the data object from Worker responses so every render
   * function works from live responses. The timetable is not built
   * here: the student API is month-based, so timetable months live
   * in liveTtMonths and renderTimetable renders a week view. */
  function buildLiveData(profileRes, attRes, monthlyRes, resRes) {
    var pd = (profileRes && profileRes.profile_details) || {};
    var att = attRes || {};
    var rows = rowsFromAttendance(att);

    var monthly = adaptMonthly(monthlyRes);
    var initialMonthKey = monthKeyOf(monthly.year, monthly.monthIndex);
    var liveMonths = {};
    liveMonths[initialMonthKey] = monthly;

    /* Attendance/results are keyed by the semester they were fetched
     * for (attSem / resSemVal, set from the login response). */
    var liveAtt = {};
    liveAtt[attSem] = rows;
    var liveRes = {};
    liveRes[resSemVal] = (resRes && resRes.series) || [];

    var profile = {
      name: pd.name || '',
      roll: pd.roll_no || att.roll_no || '',
      course: pd.course || 'MCA',
      semester: (pd.curnt_sem !== undefined && pd.curnt_sem !== null && pd.curnt_sem !== '') ? pd.curnt_sem : null,
      /* curnt_sem is the display semester number; the API semester
       * record id (sem_id, e.g. 97) is NEVER shown as a semester
       * number — displaySemester() renders it as the sem_name. */
      college: 'College of Engineering Vadakara (CEV)',
      university: 'APJ Abdul Kalam Technological University (KTU)',
      scheme: 'MCA 2020 scheme',
      portal: 'https://cev.etlab.in',
      dob: pd.dob || '',
      admissionNo: pd.admission_no || '',
      universityRegNo: pd.university_roll_no || '',
      /* Full profile (the Profile tab renders all of it). */
      studentId: pd.student_id || '',
      registerNo: pd.register_no || '',
      curntSem: pd.curnt_sem || null,
      semId: pd.sem_id || null,
      batchId: pd.batch_id || '',
      status: pd.status || '',
      isHostler: (pd.is_hostler === undefined || pd.is_hostler === null) ? null : !!pd.is_hostler,
      gender: pd.gender || '',
      email: pd.email || '',
      phone: pd.phone || '',
      url: pd.url || '',
      photoUrl: pd.photo_url || '',
      hasUniversityExam: (pd.has_university_exam === undefined || pd.has_university_exam === null) ? null : !!pd.has_university_exam,
      hasEndSemResults: (pd.has_end_sem_results === undefined || pd.has_end_sem_results === null) ? null : !!pd.has_end_sem_results,
      hasKtuResults: (pd.has_ktu_results === undefined || pd.has_ktu_results === null) ? null : !!pd.has_ktu_results,
      features: pd.features || {},
      bankDetails: pd.bank_details || null,
      providers: pd.providers || [],
      attendanceSummary: pd.attendance || {},
      pendingSurveyBlock: pd.pending_survey_block || {},
      portfolio: pd.portfolio || {}
    };
    return makeData(profile, liveAtt, liveRes, monthly,
      liveMonths, [initialMonthKey]);
  }

  function loadLiveData() {
    /* Semesters first: the pickers and every sem parameter depend on
     * the API record id. On a session resume the site never saw the
     * login response, so a single semesterlist entry IS the student's
     * semester and becomes attSem/resSemVal/examSemVal/assignSemVal.
     * If /semesterlist fails, the login semester (when known) is the
     * single fallback option; nothing invents semesters 1-8.
     * NOTE: liveFetch (not safeLiveFetch) here — signedIn is still
     * false until the first load succeeds, and safeLiveFetch refuses
     * to run while it is false. */
    return liveFetch('/api/semesters').catch(function () { return null; }).then(function (semRes) {
      if (semRes && semRes.items && semRes.items.length) {
        liveSemesters = semRes.items.filter(function (it) {
          return it && it.id !== undefined && it.id !== null && it.id !== '';
        }).map(function (it) { return { id: it.id, name: it.name || '' }; });
      }
      if ((!liveSemesters || !liveSemesters.length) &&
          liveSemId !== null && liveSemId !== undefined && liveSemId !== '') {
        liveSemesters = [{ id: liveSemId, name: liveSemName || '' }];
      }
      if ((liveSemId === null || liveSemId === undefined || liveSemId === '') &&
          liveSemesters && liveSemesters.length === 1) {
        liveSemId = liveSemesters[0].id;
        liveSemName = liveSemesters[0].name || '';
        attSem = coerceSem(liveSemId);
        resSemVal = attSem;
        examSemVal = attSem;
        assignSemVal = attSem;
      }
      if (liveSemId !== null && liveSemId !== undefined && liveSemId !== '') {
        return loadLiveDataRest();
      }
      /* Semester still unknown (session resume, or login/semesterlist
       * gave none, e.g. semesterlist itself 403s): profile is the one
       * route Etlab still answers, and profile_details.sem_id is the
       * student's current semester record id. Use it instead of the
       * default sem 3, and pass the response through so profile is
       * not fetched twice. */
      return liveFetch('/api/profile').catch(function () { return null; })
        .then(function (profileRes) {
          var pd = (profileRes && profileRes.profile_details) || {};
          if (pd.sem_id !== undefined && pd.sem_id !== null && pd.sem_id !== '') {
            liveSemId = pd.sem_id;
            attSem = coerceSem(liveSemId);
            resSemVal = attSem;
            examSemVal = attSem;
            assignSemVal = attSem;
            if (!liveSemesters || !liveSemesters.length) {
              liveSemesters = [{ id: liveSemId, name: liveSemName || '' }];
            }
          }
          return loadLiveDataRest(profileRes);
        });
    });
  }

  function loadLiveDataRest(prefetchedProfile) {
    var now = new Date();
    var thisMonth = monthKeyOf(now.getFullYear(), now.getMonth());
    /* Profile, attendance and results are each null-on-failure: one
     * section being forbidden/unavailable for this student (e.g. an
     * upstream 403) must not kill an otherwise valid sign-in — that
     * section just shows its empty state. Sign-in only fails when
     * ALL THREE essential loads fail, which means the session token
     * itself is being rejected. Monthly and timetable are likewise
     * null-on-failure. (liveFetch + catch, not safeLiveFetch:
     * signedIn is still false at this point, so safeLiveFetch would
     * refuse and nothing would load on sign-in.) */
    return Promise.all([
      prefetchedProfile
        ? Promise.resolve(prefetchedProfile)
        : liveFetch('/api/profile').catch(function () { return null; }),
      liveFetch('/api/attendance?sem=' + attSem).catch(function () { return null; }),
      liveFetch('/api/monthly').catch(function () { return null; }),
      liveFetch('/api/timetable?month=' + thisMonth).catch(function () { return null; }),
      liveFetch('/api/results?sem=' + resSemVal).catch(function () { return null; })
    ]).then(function (parts) {
      if (!parts[0] && !parts[1] && !parts[4]) {
        var expired = new Error('Session expired. Please sign in again.');
        expired.code = 'SESSION_EXPIRED';
        expired.status = 401;
        throw expired;
      }
      D = buildLiveData(parts[0], parts[1], parts[2], parts[4]);
      if (surveyBlockActive(D.PROFILE.pendingSurveyBlock)) {
        showErrorDialog('survey', 'Error: pending survey in Etlab', SURVEY_BLOCK_MSG);
      }
      if (parts[3]) liveTtMonths[thisMonth] = parts[3];
      displayName = D.PROFILE.name || displayName;
      signedIn = true;
      liveCache = {};
      liveCache[attSem] = { att: D.ATTENDANCE[attSem], res: D.RESULTS[resSemVal] };
      /* Newer Etlab-API routes: each is safe-fetched, so a 502 or
       * an empty response only means that section stays empty. */
      return Promise.all([
        safeLiveFetch('/api/dashboard'),
        safeLiveFetch('/api/notices'),
        safeLiveFetch('/api/circulars'),
        safeLiveFetch('/api/fees'),
        safeLiveFetch('/api/dues'),
        safeLiveFetch('/api/subjects?sem=' + attSem),
        safeLiveFetch('/api/exams?sem=' + examSemVal),
        safeLiveFetch('/api/assignments?sem=' + assignSemVal),
        safeLiveFetch('/api/evaluations?sem=' + assignSemVal),
        safeLiveFetch('/api/university-results?sem=' + resSemVal)
      ]);
    }).then(function (extra) {
      if (!extra) return;
      liveExtra.dashboard = extra[0];
      liveExtra.notices = extra[1] && extra[1].items ? extra[1].items : null;
      liveExtra.circulars = extra[2] && extra[2].items ? extra[2].items : null;
      liveExtra.fees = extra[3] || null;
      liveExtra.dues = extra[4] && extra[4].items ? extra[4].items : null;
      if (extra[5] && extra[5].items) storeSubjects(attSem, extra[5].items);
      if (extra[6] && extra[6].items) liveExtra.exams[examSemVal] = extra[6].items;
      if (extra[7] && extra[7].items) liveExtra.assignments[assignSemVal] = extra[7].items;
      if (extra[8] && extra[8].items) liveExtra.evaluations[assignSemVal] = extra[8].items;
      if (extra[9]) liveExtra.uni[resSemVal] = extra[9];
    });
  }

  function storeSubjects(sem, items) {
    (items || []).forEach(function (it) {
      if (!it || !it.code) return;
      liveExtra.subjects[it.code] = {
        teacher: it.teacher_name || '',
        type: (it.type || '').toLowerCase() === 'lab' ? 'lab' : 'theory',
        name: it.subject || ''
      };
    });
  }

  /* Per-semester live loaders for the new sections (cached). */
  function loadLiveExams(sem) {
    if (liveExtra.exams[sem]) return Promise.resolve();
    return safeLiveFetch('/api/exams?sem=' + sem).then(function (res) {
      if (res && res.items) liveExtra.exams[sem] = res.items;
    });
  }
  function loadLiveAssignments(sem) {
    if (liveExtra.assignments[sem] && liveExtra.evaluations[sem]) return Promise.resolve();
    return Promise.all([
      safeLiveFetch('/api/assignments?sem=' + sem),
      safeLiveFetch('/api/evaluations?sem=' + sem)
    ]).then(function (parts) {
      if (parts[0] && parts[0].items) liveExtra.assignments[sem] = parts[0].items;
      if (parts[1] && parts[1].items) liveExtra.evaluations[sem] = parts[1].items;
    });
  }
  function loadLiveUni(sem) {
    if (liveExtra.uni[sem] !== undefined) return Promise.resolve();
    return safeLiveFetch('/api/university-results?sem=' + sem).then(function (res) {
      if (res) liveExtra.uni[sem] = res;
    });
  }

  function enterLive(username, password) {
    showLoginError('');
    errorDialogShown = {};
    setLoginBusy(true);
    liveFetch('/api/login', { method: 'POST', body: { username: username, password: password } })
      .then(function (data) {
        liveToken = data.token;
        mustChangePassword = !!data.must_change_password;
        try { sessionStorage.setItem(LIVE_TOKEN_KEY, liveToken); } catch (e) {}
        /* The login response carries the student's semester: use it
         * for every semester picker instead of the default 3. The
         * sem_id is an API record id (e.g. 97), NOT a 1-8 semester
         * number — it is used as-is, with no range gate. */
        if (data.sem_id !== undefined && data.sem_id !== null && data.sem_id !== '') {
          liveSemId = data.sem_id;
          liveSemName = data.sem_name || '';
          attSem = coerceSem(data.sem_id);
          resSemVal = attSem;
          examSemVal = attSem;
          assignSemVal = attSem;
        }
        return loadLiveData();
      })
      .then(function () {
        setLoginBusy(false);
        showApp();
        window.scrollTo(0, 0);
        /* Blocking error first, not empty data screens. */
        if (mustChangePassword) {
          showErrorDialog('password', 'Error: password change required in Etlab',
            PASSWORD_BLOCK_MSG);
        }
      })
      .catch(function (err) {
        liveToken = null;
        try { sessionStorage.removeItem(LIVE_TOKEN_KEY); } catch (e) {}
        setLoginBusy(false);
        /* A SESSION_EXPIRED from loadLiveData means the token was
         * rejected right after login — show the login screen with the
         * expired-session message, not "invalid password". */
        if (err && (err.code === 'SESSION_EXPIRED' ||
            err.message === 'Session expired. Please sign in again.')) {
          signOutToLogin('Session expired. Please sign in again.');
          return;
        }
        var failMsg = err.status === 401
          ? 'Invalid username or password. Check for typos.'
          : 'Could not reach the server. Check your connection and try again.';
        showLoginError(failMsg);
        showErrorDialog('signin', 'Error: sign-in failed', failMsg);
      });
  }

  /* Fetch one semester's attendance + results from the Worker (cached). */
  function loadLiveSem(sem) {
    if (liveCache[sem]) {
      D.ATTENDANCE[sem] = liveCache[sem].att;
      D.RESULTS[sem] = liveCache[sem].res;
      return Promise.resolve();
    }
    return Promise.all([
      liveFetch('/api/attendance?sem=' + sem),
      liveFetch('/api/results?sem=' + sem),
      safeLiveFetch('/api/subjects?sem=' + sem)
    ]).then(function (parts) {
      var att = rowsFromAttendance(parts[0]);
      var res = (parts[1] && parts[1].series) || [];
      liveCache[sem] = { att: att, res: res };
      D.ATTENDANCE[sem] = att;
      D.RESULTS[sem] = res;
      if (parts[2] && parts[2].items) storeSubjects(sem, parts[2].items);
    }).catch(function (err) {
      if (err.status === 401) signOutToLogin('Session expired. Please sign in again.');
      else {
        D.ATTENDANCE[sem] = [];
        D.RESULTS[sem] = [];
      }
    });
  }

  function signOutToLogin(msg) {
    signedIn = false;
    liveToken = null;
    clearLivePhoto();
    liveCache = {};
    liveExtra = freshLiveExtra();
    liveSemesters = null;
    liveSemId = null;
    liveSemName = '';
    mustChangePassword = false;
    liveTtMonths = {};
    ttFetchState = {};
    ttWeekMonday = mondayOf(new Date());
    D = emptyData();
    displayName = '';
    try { sessionStorage.removeItem(LIVE_TOKEN_KEY); } catch (e) {}
    showLogin();
    if (msg) {
      showLoginError(msg);
      showErrorDialog('session', 'Error: session expired', msg);
    }
    window.scrollTo(0, 0);
  }

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    enterLive($('loginName').value, $('loginPass').value);
  });
  $('signOutBtn').addEventListener('click', function () { signOutToLogin(''); });
  $('navLogoutBtn').addEventListener('click', function () { signOutToLogin(''); });

  /* ================= tabs ================= */
  var currentTab = 'home';
  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-page').forEach(function (sec) {
      sec.classList.toggle('hidden', sec.id !== 'tab-' + tab);
    });
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    togglePanel(false);
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });

  /* ================= helpers ================= */
  function fmtDate(d) {
    return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  /* 'YYYY-MM' key for a (year, 0-based monthIndex) pair. */
  function monthKeyOf(year, monthIndex) {
    return year + '-' + String(monthIndex + 1).padStart(2, '0');
  }
  /* '2026-10' -> 'October 2026', for the live month-fallback note. */
  function monthNameOfKey(key) {
    var parts = String(key || '').split('-');
    var names = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    var mi = parseInt(parts[1], 10) - 1;
    if (parts.length !== 2 || mi < 0 || mi > 11) return key;
    return names[mi] + ' ' + parts[0];
  }
  function pct(present, total) {
    return total === 0 ? 0 : (present * 100 / total);
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function initials(name) {
    var parts = name.trim().split(/\s+/);
    var out = '';
    for (var i = 0; i < Math.min(2, parts.length); i++) {
      if (parts[i]) out += parts[i].charAt(0).toUpperCase();
    }
    return out || 'S';
  }
  function statusChip(s) {
    var light = (s === 'L' || s === 'H');
    return '<span class="status-chip' + (light ? ' light' : '') + '" style="background:' + D.STATUS_COLORS[s] + '">' + s + '</span>';
  }

  /* ================= new sections: data accessors =================
   * Only live data is ever returned; anything the student API did
   * not return stays empty and renders as an empty state. */
  function fmtMoney(n) {
    var v = parseFloat(n);
    if (isNaN(v)) return '–';
    try { return '\u20B9' + v.toLocaleString('en-IN'); } catch (e) { return '\u20B9' + v; }
  }
  function fmtDateStr(s) {
    if (!s) return '–';
    var d = new Date(String(s).length <= 10 ? s + 'T00:00:00' : s);
    if (isNaN(d.getTime())) return String(s);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function isPastDate(s) {
    if (!s) return false;
    var d = new Date(String(s).length <= 10 ? s + 'T00:00:00' : s);
    if (isNaN(d.getTime())) return false;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    return d < today;
  }
  function getNotices() {
    var items = [];
    if (signedIn && (liveExtra.notices || liveExtra.circulars)) {
      (liveExtra.notices || []).forEach(function (it) { items.push(it); });
      (liveExtra.circulars || []).forEach(function (it) {
        var c = Object.assign({}, it); c.source = 'circular'; items.push(c);
      });
    }
    items.sort(function (a, b) { return String(b.date || '') < String(a.date || '') ? -1 : 1; });
    return items;
  }
  function getFees() {
    return (signedIn && liveExtra.fees) ? liveExtra.fees : null;
  }
  function getExams(sem) {
    return (signedIn && liveExtra.exams[sem]) ? liveExtra.exams[sem] : [];
  }
  function getAssignments(sem) {
    if (signedIn && (liveExtra.assignments[sem] || liveExtra.evaluations[sem])) {
      return { assignments: liveExtra.assignments[sem] || [], evaluations: liveExtra.evaluations[sem] || [] };
    }
    return { assignments: [], evaluations: [] };
  }
  function getUni(sem) {
    if (signedIn && liveExtra.uni[sem] !== undefined) return liveExtra.uni[sem];
    return null;
  }
  function subjectInfo(code, row) {
    /* Name/teacher precedence: /api/subjects first, then the
     * attendance row itself (the Worker carries name/teacher_name
     * when the API sent them), then the built-in paper names — which
     * fall back to the code itself, never blank, never invented. */
    var fromSubjects = (signedIn && liveExtra.subjects[code]) || null;
    return {
      teacher: (fromSubjects && fromSubjects.teacher) || (row && row.teacher) || '',
      type: (fromSubjects && fromSubjects.type) || D.slotType(code),
      name: (fromSubjects && fromSubjects.name) || (row && row.name) || D.subjectName(code)
    };
  }
  function assignmentStatus(item) {
    var s = String(item.status || '').toLowerCase();
    if (s === 'submitted' || s === 'done' || s === 'completed') return 'Submitted';
    if (isPastDate(item.last_date)) return 'Overdue';
    return 'Pending';
  }
  function statusTag(text) {
    if (text === 'Submitted' || text === 'Paid') return '<span class="tag tag-lab">' + text + '</span>';
    if (text === 'Overdue') return '<span class="flag-low">' + text + '</span>';
    return '<span class="tag">' + text + '</span>';
  }

  /* ================= Home ================= */
  var weekMonday = mondayOf(new Date());
  var selectedDay = new Date();

  function mondayOf(day) {
    var m = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    var dow = (m.getDay() + 6) % 7; /* Mon=0 */
    m.setDate(m.getDate() - dow);
    return m;
  }
  function sameDay(a, b) {
    return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function surveyBlockActive(block) {
    if (!block || typeof block !== 'object') return false;
    /* Etlab's explicit flag wins: active=false (count=0) means no
     * block, even if other keys are present. */
    if ('active' in block) return !!block.active;
    return Object.keys(block).some(function (k) {
      var v = block[k];
      if (Array.isArray(v)) return v.length > 0;
      if (v && typeof v === 'object') return surveyBlockActive(v);
      return !!v;
    });
  }

  function renderHome() {
    /* Etlab can allow profile but 403 every data route while a
     * survey is pending. Say so plainly instead of empty sections. */
    /* Same 403-everywhere symptom when the account still uses its
     * default password: Etlab flags must_change_password at login. */
    var passwordBox = $('passwordBlockNotice');
    if (passwordBox) {
      passwordBox.innerHTML = mustChangePassword
        ? '<div class="card survey-error" role="alert"><h2>Error: password change required in Etlab' +
          '<span class="flag-low">Action needed</span></h2>' +
          '<p class="card-sub">' + PASSWORD_BLOCK_MSG + '</p></div>'
        : '';
    }
    var surveyBox = $('surveyBlockNotice');
    if (surveyBox) {
      surveyBox.innerHTML = surveyBlockActive(D.PROFILE.pendingSurveyBlock)
        ? '<div class="card survey-error" role="alert"><h2>Error: pending survey in Etlab' +
          '<span class="flag-low">Action needed</span></h2>' +
          '<p class="card-sub">' + SURVEY_BLOCK_MSG + '</p></div>'
        : '';
    }
    var now = new Date();
    var h = now.getHours();
    var greet = h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
    var firstName = (displayName || '').trim().split(' ')[0] || '';
    $('homeGreet').textContent = firstName
      ? greet + ', ' + firstName.charAt(0).toUpperCase() + firstName.slice(1).toLowerCase()
      : greet;
    $('homeDate').textContent = fmtDate(now) + ' · MCA ' + displaySemester() + ' · CEV';

    var sem = D.PROFILE.semester;
    if (!D.ATTENDANCE[sem]) sem = attSem;
    var overall = D.overallPct(sem);
    var rows = D.ATTENDANCE[sem] || [];
    var pTot = 0, tTot = 0;
    rows.forEach(function (r) { pTot += r.present; tTot += r.total; });
    $('ringPct').textContent = overall.toFixed(1) + '%';
    $('ringFg').style.strokeDashoffset = String(276.5 * (1 - overall / 100));
    $('ringSub').textContent = displaySemester() + ' overall';
    $('ringHours').textContent = pTot + ' / ' + tTot + ' hours · ' + rows.length + ' subjects';

    /* Today's classes from the cached timetable month. */
    var dayLabel = D.DAY_LABELS[(now.getDay() + 6) % 7];
    var box = $('todayBox');
    var entries = ttEntriesForDate(now);
    var mKey = monthKeyOf(now.getFullYear(), now.getMonth());
    if (entries === null && ttFetchState[mKey] === 'failed') {
      $('todaySub').textContent = dayLabel + ' · could not load';
      box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>Could not load today’s classes.</span></p>';
    } else if (entries === null) {
      $('todaySub').textContent = dayLabel + ' · loading…';
      box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>Loading today’s classes…</span></p>';
      loadLiveTimetableMonth(mKey, function (res) { if (res && signedIn) renderHome(); });
    } else {
      var todays = entries.filter(function (e) { return !e.day_event; });
      var holiday = entries.length && entries[0].day_event ? entries[0].holiday_name : '';
      $('todaySub').textContent = dayLabel + ' · ' +
        (holiday ? 'holiday' : (todays.length ? todays.length + ' periods' : 'no classes scheduled'));
      if (holiday) {
        box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>Holiday — ' + esc(holiday) + '.</span></p>';
      } else if (!todays.length) {
        box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>No classes today.</span></p>';
      } else {
        var thtml = '';
        todays.forEach(function (e) {
          var code = e.subject_code || '';
          var time = e.time_period || D.PERIOD_TIMES[(e.hour || 1) - 1] || '';
          var type = (e.type || '').toLowerCase() === 'lab' ? 'lab' : D.slotType(code);
          thtml += '<div class="class-row"><span class="time">Period ' + e.hour + (time ? ' · ' + esc(time) : '') + '</span>' +
            '<span class="subj">' + esc(e.subject || D.subjectName(code)) + '</span>' +
            '<span class="tag' + (type === 'lab' ? ' tag-lab' : '') + '">' + (type === 'lab' ? 'Lab' : 'Theory') + '</span>' +
            (e.suspended ? '<span class="tag">Suspended</span>' : '') +
            '<span class="muted" style="margin-left:auto;font-size:13px;">' + esc(code) +
            (e.teacher_name ? ' · ' + esc(e.teacher_name) : '') + '</span></div>';
        });
        box.innerHTML = thtml;
      }
    }

    /* Subject bar chart. */
    var chart = '';
    rows.forEach(function (r) {
      var pc = pct(r.present, r.total);
      chart += '<div class="chart-row" data-goto-attendance role="button" tabindex="0">' +
        '<span class="cname" title="' + esc(subjectInfo(r.code, r).name) + '">' + esc(subjectInfo(r.code, r).name) + '</span>' +
        '<span class="bar"><span class="' + (pc < 75 ? 'low' : '') + '" style="width:' + pc.toFixed(1) + '%"></span></span>' +
        '<span class="cpct">' + pc.toFixed(1) + '%</span></div>';
    });
    $('chartBox').innerHTML = chart ||
      '<p class="muted empty-line">' + IC.calLine + '<span>No attendance data returned by the student API.</span></p>';
    $('chartBox').querySelectorAll('[data-goto-attendance]').forEach(function (el) {
      el.addEventListener('click', function () { switchTab('attendance'); });
    });

    renderWeek();
    renderQuick();
    renderAlerts();
    renderLatestNotices();
    renderCalendar();
  }

  function renderQuick() {
    var items = [
      { tab: 'attendance', title: 'Attendance', sub: 'Subject-wise and monthly', icon: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>' },
      { tab: 'timetable', title: 'Timetable', sub: 'Full week, Periods 1-7', icon: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>' },
      { tab: 'results', title: 'Results', sub: 'Series exam marks', icon: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>' },
      { tab: 'notices', title: 'Notices', sub: 'Notices and circulars', icon: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>' },
      { tab: 'fees', title: 'Fees', sub: 'Summary, instalments, receipts', icon: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>' },
      { tab: 'exams', title: 'Exams', sub: 'Upcoming and past exams', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15l2 2 4-4"/>' },
      { tab: 'assignments', title: 'Assignments', sub: 'Assignments and evaluations', icon: '<path d="M15.5 2H8.5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/><path d="M9 9h6"/><path d="M9 13h6"/>' },
      { tab: 'profile', title: 'Profile', sub: 'Details and appearance', icon: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' }
    ];
    var html = '';
    items.forEach(function (it) {
      html += '<button type="button" class="quick-card" data-quick="' + it.tab + '">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + it.icon + '</svg>' +
        it.title + '<span class="sub">' + it.sub + '</span></button>';
    });
    html += '<a class="quick-card" href="https://shuhaibnc.github.io/MCA" target="_blank" rel="noopener">' +
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/><path d="M8 11h8"/><path d="M8 7h6"/></svg>' +
      'Study Materials<span class="sub">MCA Notes Hub, opens in a new tab</span></a>';
    $('quickGrid').innerHTML = html;
    $('quickGrid').querySelectorAll('[data-quick]').forEach(function (el) {
      el.addEventListener('click', function () { switchTab(el.dataset.quick); });
    });
  }

  function renderWeek() {
    var sunday = new Date(weekMonday);
    sunday.setDate(sunday.getDate() + 6);
    var fmt = function (d) { return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
    $('weekLabel').textContent = fmt(weekMonday) + ' – ' + fmt(sunday) + ' ' + sunday.getFullYear();

    var strip = $('weekStrip');
    var today = new Date();
    var html = '';
    for (var i = 0; i < 7; i++) {
      var day = new Date(weekMonday);
      day.setDate(day.getDate() + i);
      var entry = D.findDay(day);
      var dot = '', dotColor = 'transparent';
      if (entry) {
        var anyA = false, anyP = false;
        entry.periods.forEach(function (per) {
          if (per.s === 'A') anyA = true;
          if (per.s === 'P') anyP = true;
        });
        if (anyA) { dot = '●'; dotColor = '#F44336'; }
        else if (anyP) { dot = '●'; dotColor = '#4CAF50'; }
      }
      var ds = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
      html += '<button type="button" class="week-day' + (sameDay(day, selectedDay) ? ' selected' : '') + '" data-day="' + ds + '">' +
        '<span class="wd-name">' + day.toLocaleDateString('en-GB', { weekday: 'short' }) + '</span>' +
        '<span class="wd-num' + (sameDay(day, today) ? ' today' : '') + '">' + day.getDate() + '</span>' +
        '<span class="wd-dot" style="color:' + dotColor + '">' + dot + '</span></button>';
    }
    strip.innerHTML = html;
    strip.querySelectorAll('.week-day').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.dataset.day.split('-');
        selectedDay = new Date(+parts[0], +parts[1] - 1, +parts[2]);
        renderWeek();
      });
    });

    /* Selected day detail: one row per period with a status chip. */
    var detail = $('weekDetail');
    var d = D.findDay(selectedDay);
    if (!d) {
      detail.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>No classes recorded for this day.</span></p>';
      return;
    }
    var rows = '';
    var anyRow = false;
    d.periods.forEach(function (per) {
      if (!per.sub && per.s === 'H') return;
      anyRow = true;
      rows += '<div class="day-detail-row">' + statusChip(per.s) +
        '<span>Period ' + per.p + (per.sub ? ' · ' + esc(per.sub) + ' ' + esc(D.subjectName(per.sub)) : '') +
        ' · ' + D.STATUS_WORDS[per.s] + '</span></div>';
    });
    if (!anyRow) {
      detail.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>No classes recorded for this day' + (d.holiday ? ' (' + esc(d.holiday) + ').' : '.') + '</span></p>';
    } else {
      detail.innerHTML = '<p class="muted" style="margin-bottom:4px;">' + esc(d.weekday) + ', ' + esc(d.label) +
        (d.holiday ? ' · ' + esc(d.holiday) : '') + '</p>' + rows;
    }
  }

  $('weekPrev').addEventListener('click', function () {
    weekMonday.setDate(weekMonday.getDate() - 7);
    selectedDay = new Date(weekMonday);
    renderWeek();
  });
  $('weekNext').addEventListener('click', function () {
    weekMonday.setDate(weekMonday.getDate() + 7);
    selectedDay = new Date(weekMonday);
    renderWeek();
  });
  $('homeGoAttendance').addEventListener('click', function () { switchTab('attendance'); });

  /* ================= Attendance ================= */
  var attSem = 3;
  /* Results has its OWN semester state: the two pickers must never
   * bleed into each other (both default to 3 independently). */
  var resSemVal = 3;
  /* Monthly grid state: monthKeys is the ordered list of available
   * months ('YYYY-MM'), monthKey the displayed one, monthNotice a
   * short note under the grid (live fallback only). */
  var monthKeys = [];
  var monthKey = '';
  var monthNotice = '';

  /* Semester id as the site holds it: a run of digits stays a
   * number (97), anything else stays the string the API gave. */
  function coerceSem(v) {
    var s = String(v == null ? '' : v).trim();
    return /^\d+$/.test(s) ? parseInt(s, 10) : s;
  }

  /* Human label for a semester id: the /semesterlist name
   * ("Ist semester"), else "Semester <id>". The raw API record
   * id (97) is never shown as a semester number. */
  function semDisplay(id) {
    if (signedIn && liveSemesters) {
      for (var i = 0; i < liveSemesters.length; i++) {
        if (String(liveSemesters[i].id) === String(id)) {
          return liveSemesters[i].name || ('Semester ' + id);
        }
      }
    }
    if (signedIn && liveSemId !== null && liveSemId !== undefined && String(liveSemId) === String(id)) {
      return liveSemName || ('Semester ' + id);
    }
    return 'Semester ' + id;
  }

  /* Display semester for the Home ring / Profile: the profile's
   * semester number when known, else the login sem_name, else the
   * current attendance semester's list name. */
  function displaySemester() {
    if (D.PROFILE && D.PROFILE.semester) return 'Semester ' + D.PROFILE.semester;
    if (signedIn && liveSemName) return liveSemName;
    return semDisplay(attSem);
  }

  function fillSemSelect(sel, current) {
    if (!sel) return;
    var opts;
    if (signedIn && liveSemesters && liveSemesters.length) {
      opts = liveSemesters.map(function (s) {
        return { value: s.id, label: s.name || ('Semester ' + s.id) };
      });
    } else if (signedIn && liveSemId !== null && liveSemId !== undefined && liveSemId !== '') {
      opts = [{ value: liveSemId, label: liveSemName || ('Semester ' + liveSemId) }];
    } else {
      /* No semester list from the API: only the current semester is
       * offered (added below), never an invented 1-8 list. */
      opts = [];
    }
    var seen = false;
    var html = '';
    opts.forEach(function (o) {
      var isCur = String(o.value) === String(current);
      if (isCur) seen = true;
      html += '<option value="' + esc(String(o.value)) + '"' + (isCur ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    });
    if (!seen) {
      html += '<option value="' + esc(String(current)) + '" selected>' + esc(semDisplay(current)) + '</option>';
    }
    sel.innerHTML = html;
  }

  function renderAttendance() {
    fillSemSelect($('attSem'), attSem);
    var rows = D.ATTENDANCE[attSem];
    var box = $('attSubjects');
    if (!rows || !rows.length) {
      $('attOverallPct').textContent = '–';
      $('attOverallHours').textContent = '';
      $('attOverallBar').style.width = '0%';
      $('attSemNote').textContent = 'No attendance data for this semester from the student API.';
      box.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.inbox + '</div><h3>No data for ' + esc(semDisplay(attSem)) + '</h3><p>The student API returned no attendance for this semester.</p></div>';
      renderMonthly();
      return;
    }
    $('attSemNote').textContent = 'Live data from the student API.';
    var pTot = 0, tTot = 0;
    rows.forEach(function (r) { pTot += r.present; tTot += r.total; });
    var overall = pct(pTot, tTot);
    $('attOverallPct').textContent = overall.toFixed(1) + '%';
    $('attOverallHours').textContent = pTot + ' / ' + tTot + ' hours';
    $('attOverallBar').style.width = overall.toFixed(1) + '%';
    var html = '';
    rows.forEach(function (r) {
      var pc = pct(r.present, r.total);
      var info = subjectInfo(r.code, r);
      var typeTag = '<span class="tag' + (info.type === 'lab' ? ' tag-lab' : '') + '">' + (info.type === 'lab' ? 'Lab' : 'Theory') + '</span>';
      var teacher = info.teacher ? ' · ' + esc(info.teacher) : '';
      html += '<div class="subj-row"><div class="subj-head">' +
        '<span class="subj-name">' + esc(info.name) + '</span>' +
        '<span class="subj-pct">' + pc.toFixed(1) + '%' + (pc < 75 ? '<span class="flag-low">Below 75%</span>' : '') + '</span></div>' +
        '<div class="subj-meta">' + esc(r.code) + ' · ' + r.present + ' / ' + r.total + ' hrs ' + typeTag + '<span class="muted">' + teacher + '</span></div>' +
        '<div class="bar"><span class="' + (pc < 75 ? 'low' : '') + '" style="width:' + pc.toFixed(1) + '%"></span></div></div>';
    });
    box.innerHTML = html;
    renderMonthly();
  }

  /* Monthly grid state: monthKeys is D.MONTH_ORDER, monthKey the
   * displayed month. Defaults to the latest available month. */
  function ensureMonthState() {
    var order = (D.MONTH_ORDER || []).slice();
    if (!order.length) { monthKeys = []; monthKey = ''; return; }
    monthKeys = order;
    if (!monthKey || monthKeys.indexOf(monthKey) < 0) monthKey = monthKeys[monthKeys.length - 1];
  }

  function getDisplayedMonth() {
    if (D.MONTHS && monthKey && D.MONTHS[monthKey]) return D.MONTHS[monthKey];
    return D.MONTHLY;
  }

  function renderMonthly() {
    ensureMonthState();
    var m = getDisplayedMonth();
    var grid = $('monthGrid');
    var legend = $('monthLegend');
    var note = $('monthNote');
    if (!m) {
      $('monthTitle').textContent = 'Attendance by date';
      grid.innerHTML = '';
      legend.innerHTML = '';
      if (note) { note.textContent = ''; note.classList.add('hidden'); }
      return;
    }
    $('monthTitle').textContent = m.month;
    var idx = monthKeys.indexOf(monthKey);
    /* The student API may hold earlier months, so Prev stays
     * enabled; Next is disabled at the latest known month. */
    $('monthPrev').disabled = false;
    $('monthNext').disabled = idx < 0 || idx >= monthKeys.length - 1;
    var html = '<thead><tr><th>Day</th>';
    for (var p = 1; p <= 7; p++) html += '<th>Period ' + p + '</th>';
    html += '</tr></thead><tbody>';
    m.days.forEach(function (day) {
      html += '<tr><td class="day-col">' + day.d + ' ' + day.weekday.slice(0, 3) + '</td>';
      day.periods.forEach(function (per) {
        if (!per.sub) {
          /* Blank cell: N/A (grey) or Holiday (light). Never Absent. */
          html += '<td class="cell empty" title="' + D.STATUS_WORDS[per.s] + '"></td>';
        } else {
          var dark = (per.s === 'L' || per.s === 'H');
          html += '<td class="cell" style="background:' + D.STATUS_COLORS[per.s] + ';color:' + (dark ? '#212121' : '#fff') + '" title="' + esc(per.sub) + ' · ' + D.STATUS_WORDS[per.s] + '">' + esc(per.sub) + '</td>';
        }
      });
      html += '</tr>';
    });
    html += '</tbody>';
    grid.innerHTML = html;

    var lg = '';
    ['P', 'A', 'L', 'N', 'H', 'D', 'O', 'S', 'V'].forEach(function (s) {
      lg += '<span class="lg"><span class="sw" style="background:' + D.STATUS_COLORS[s] + '"></span>' + s + ' ' + D.STATUS_WORDS[s] + '</span>';
    });
    legend.innerHTML = lg;

    if (note) {
      if (monthNotice) { note.textContent = monthNotice; note.classList.remove('hidden'); }
      else { note.textContent = ''; note.classList.add('hidden'); }
    }
  }

  /* Fetch one live month from the Worker and cache it in D.MONTHS.
   * If the student API cannot serve the requested month, keep showing
   * the current month and say which month the API actually returned. */
  function loadLiveMonth(key) {
    if (D.MONTHS && D.MONTHS[key]) {
      monthKey = key;
      monthNotice = '';
      renderMonthly();
      return;
    }
    liveFetch('/api/monthly?month=' + key).then(function (res) {
      var adapted = adaptMonthly(res);
      var served = res.servedMonth || monthKeyOf(adapted.year, adapted.monthIndex);
      if (served !== key) {
        monthNotice = 'The student API returned ' + monthNameOfKey(served) + '; previous months may not be selectable.';
        if (!D.MONTHS) D.MONTHS = {};
        if (!D.MONTH_ORDER) D.MONTH_ORDER = [];
        if (!D.MONTHS[served]) {
          D.MONTHS[served] = adapted;
          if (D.MONTH_ORDER.indexOf(served) < 0) {
            D.MONTH_ORDER.push(served);
            D.MONTH_ORDER.sort();
          }
        }
        renderMonthly();
        return;
      }
      if (!D.MONTHS) D.MONTHS = {};
      if (!D.MONTH_ORDER) D.MONTH_ORDER = [];
      D.MONTHS[key] = adapted;
      if (D.MONTH_ORDER.indexOf(key) < 0) {
        D.MONTH_ORDER.push(key);
        D.MONTH_ORDER.sort();
      }
      monthKey = key;
      monthNotice = '';
      renderMonthly();
    }).catch(function (err) {
      if (err && err.status === 401) { signOutToLogin('Session expired. Please sign in again.'); return; }
      monthNotice = 'Could not load that month. Showing the latest available month.';
      renderMonthly();
    });
  }

  function shiftMonth(delta) {
    if (!monthKey) return;
    var parts = monthKey.split('-');
    var y = parseInt(parts[0], 10);
    var mi = parseInt(parts[1], 10) - 1 + delta;
    while (mi < 0) { mi += 12; y -= 1; }
    while (mi > 11) { mi -= 12; y += 1; }
    var key = y + '-' + String(mi + 1).padStart(2, '0');
    loadLiveMonth(key);
  }

  $('monthPrev').addEventListener('click', function () { shiftMonth(-1); });
  $('monthNext').addEventListener('click', function () { shiftMonth(1); });

  $('attSem').addEventListener('change', function () {
    attSem = coerceSem($('attSem').value);
    loadLiveSem(attSem).then(renderAttendance, function () {});
  });

  /* ================= Timetable ================= */
  /* Live timetable: entries for one date from the cached months.
   * Returns null when the month has not been loaded yet. */
  function ttEntriesForDate(date) {
    var key = monthKeyOf(date.getFullYear(), date.getMonth());
    var m = liveTtMonths[key];
    if (!m) return null;
    var days = (m && m.days) || {};
    var ds = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') +
      '-' + String(date.getDate()).padStart(2, '0');
    return days[ds] || [];
  }

  /* Fetch one timetable month (once per key; failures are remembered
   * so a failed month never refetches in a loop). onDone, if given,
   * runs with the response (null on failure). */
  function loadLiveTimetableMonth(key, onDone) {
    if (liveTtMonths[key]) {
      if (onDone) onDone(liveTtMonths[key]);
      return Promise.resolve(liveTtMonths[key]);
    }
    if (ttFetchState[key]) return Promise.resolve(null);
    ttFetchState[key] = 'loading';
    return safeLiveFetch('/api/timetable?month=' + key).then(function (res) {
      if (res) { liveTtMonths[key] = res; delete ttFetchState[key]; }
      else ttFetchState[key] = 'failed';
      if (onDone) onDone(res);
      return res;
    });
  }

  function renderTimetable() {
    /* A week view built from the month-based student API. The
     * week can cross a month boundary, so months load on demand. */
    var fmt = function (d) { return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
    var friday = new Date(ttWeekMonday);
    friday.setDate(friday.getDate() + 4);
    $('ttWeekLabel').textContent = fmt(ttWeekMonday) + ' – ' + fmt(friday) + ' ' + friday.getFullYear();
    $('ttSub').textContent = 'Week of ' + fmt(ttWeekMonday) + ' · times from the student API';
    var lhtml = '<h2>' + IC.calH2 + 'Weekly timetable</h2>';
    var missingKeys = [];
    for (var d = 0; d < 5; d++) {
      var day = new Date(ttWeekMonday);
      day.setDate(day.getDate() + d);
      var entries = ttEntriesForDate(day);
      var dayKey = monthKeyOf(day.getFullYear(), day.getMonth());
      lhtml += '<div class="day-block"><h3>' + D.DAY_LABELS[d] + ' · ' + day.getDate() + ' ' +
        day.toLocaleDateString('en-GB', { month: 'short' }) + '</h3>';
      if (entries === null) {
        if (ttFetchState[dayKey] === 'failed') {
          lhtml += '<p class="muted empty-line">Could not load this day’s timetable.</p>';
        } else {
          lhtml += '<p class="muted empty-line">Loading…</p>';
          if (missingKeys.indexOf(dayKey) < 0) missingKeys.push(dayKey);
        }
      } else if (!entries.length) {
        lhtml += '<p class="muted empty-line">No classes scheduled.</p>';
      } else {
        var holiday = entries.length && entries[0].day_event ? entries[0].holiday_name : '';
        if (holiday) {
          lhtml += '<p class="muted empty-line">Holiday — ' + esc(holiday) + '.</p>';
        }
        entries.forEach(function (e) {
          if (e.day_event) return;
          var code = e.subject_code || '';
          var time = e.time_period || D.PERIOD_TIMES[(e.hour || 1) - 1] || '';
          var type = (e.type || '').toLowerCase() === 'lab' ? 'lab' : D.slotType(code);
          lhtml += '<div class="class-row"><span class="time">Period ' + e.hour + (time ? ' · ' + esc(time) : '') + '</span>' +
            '<span class="subj">' + esc(e.subject || D.subjectName(code)) + '</span>' +
            '<span class="tag' + (type === 'lab' ? ' tag-lab' : '') + '">' + (type === 'lab' ? 'Lab' : 'Theory') + '</span>' +
            (e.suspended ? '<span class="tag">Suspended</span>' : '') +
            '<span class="muted" style="margin-left:auto;font-size:13px;">' + esc(code) +
            (e.teacher_name ? ' · ' + esc(e.teacher_name) : '') + '</span></div>';
        });
      }
      lhtml += '</div>';
    }
    lhtml += '<p class="muted">Saturday and Sunday: no classes. Times come from the student API when available.</p>';
    $('ttBox').innerHTML = lhtml;
    if (missingKeys.length) {
      Promise.all(missingKeys.map(function (k) { return loadLiveTimetableMonth(k); }))
        .then(function () { if (signedIn) renderTimetable(); });
    }
  }

  $('ttWeekPrev').addEventListener('click', function () {
    ttWeekMonday.setDate(ttWeekMonday.getDate() - 7);
    renderTimetable();
  });
  $('ttWeekNext').addEventListener('click', function () {
    ttWeekMonday.setDate(ttWeekMonday.getDate() + 7);
    renderTimetable();
  });

  /* ================= Results ================= */
  function renderResults() {
    fillSemSelect($('resSem'), resSemVal);
    var sem = resSemVal;
    var groups = D.RESULTS[sem] || [];
    var box = $('resultsBox');
    if (!groups.length) {
      var msg = 'The student API shows no sessional exams yet for ' + semDisplay(sem) + '.';
      box.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.gradCap + '</div><h3>No sessional exams yet</h3><p>' + msg + '</p><p style="margin-top:8px;">Series marks appear here once the college publishes them.</p></div>';
      renderUniversityResults();
      return;
    }
    var html = '';
    groups.forEach(function (g) {
      html += '<div class="result-group"><h3>' + esc(g.name) + '</h3>';
      if (g.note) html += '<p class="muted" style="margin-bottom:6px;">' + esc(g.note) + '</p>';
      g.subjects.forEach(function (s) {
        var m = parseFloat(s.marks), mx = parseFloat(s.max);
        var pc = (mx > 0 && !isNaN(m)) ? (m * 100 / mx) : 0;
        /* Direct-grading subjects have a grade instead of marks. */
        var marksText = (s.marks == null || s.marks === '')
          ? (s.grade ? esc(s.grade) : '–')
          : (esc(s.marks) + ' / ' + esc(s.max));
        html += '<div class="subj-row"><div class="subj-head">' +
          '<span class="subj-name">' + esc(s.name) + '</span>' +
          '<span class="marks-pill">' + marksText + '</span></div>' +
          '<div class="subj-meta">' + esc(s.code) + '</div>' +
          '<div class="bar"><span style="width:' + pc.toFixed(1) + '%"></span></div></div>';
      });
      html += '</div>';
    });
    box.innerHTML = html;
    renderUniversityResults();
  }

  $('resSem').addEventListener('change', function () {
    /* Results keeps its own semester: changing it must not touch
     * the Attendance picker or re-render Attendance. */
    resSemVal = coerceSem($('resSem').value);
    Promise.all([loadLiveSem(resSemVal), loadLiveUni(resSemVal)]).then(renderResults, function () {});
  });

  /* ================= Notices ================= */
  var noticeQuery = '';
  function renderNotices() {
    var box = $('noticesBox');
    if (!box) return;
    var q = noticeQuery.trim().toLowerCase();
    var items = getNotices().filter(function (it) {
      if (!q) return true;
      return (String(it.title || '') + ' ' + String(it.description || '') + ' ' + String(it.content || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (!items.length) {
      box.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.inbox + '</div><h3>No notices found</h3><p>' + (q ? 'Nothing matches that search.' : 'No notices published yet.') + '</p></div>';
      return;
    }
    var html = '';
    items.forEach(function (it) {
      var isCirc = String(it.source || '').toLowerCase() === 'circular';
      html += '<div class="subj-row"><div class="subj-head">' +
        '<span class="subj-name">' + esc(it.title || 'Notice') + '</span>' +
        '<span class="muted" style="white-space:nowrap;">' + esc(fmtDateStr(it.date)) + '</span></div>' +
        '<div class="subj-meta">' + (isCirc ? '<span class="tag">Circular</span> ' : '') + esc(it.description || it.content || '') + '</div>' +
        (it.url ? '<p><a href="' + esc(it.url) + '" target="_blank" rel="noopener">View attachment</a></p>' : '') +
        '</div>';
    });
    box.innerHTML = html;
  }

  /* ================= Fees ================= */
  function renderFees() {
    var fees = getFees();
    var sumBox = $('feesSummary'), box = $('feesBox'), recBox = $('receiptsBox');
    if (!sumBox || !box || !recBox) return;
    if (!fees) {
      sumBox.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.inbox + '</div><h3>No fee data</h3><p>The student API returned no fee details.</p></div>';
      box.innerHTML = ''; recBox.innerHTML = '';
      return;
    }
    var total = fees.total_fee, paid = fees.total_paid, bal = fees.total_balance;
    sumBox.innerHTML =
      '<div class="overall-line"><span class="big-pct">' + esc(fmtMoney(total)) + '</span><span class="muted">Total fee</span></div>' +
      '<div class="overall-line"><span class="big-pct">' + esc(fmtMoney(paid)) + '</span><span class="muted">Total paid</span></div>' +
      '<div class="overall-line"><span class="big-pct">' + esc(fmtMoney(bal)) + '</span><span class="muted">Balance' + (fees.has_due ? ' · Due' : '') + '</span></div>';
    var list = fees.fees || fees.items || [];
    if (!list.length) {
      box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>No instalments listed.</span></p>';
    } else {
      var html = '';
      list.forEach(function (it) {
        html += '<div class="subj-row"><div class="subj-head">' +
          '<span class="subj-name">' + esc(it.title || it.label || 'Fee') + '</span>' +
          '<span class="marks-pill">' + esc(fmtMoney(it.amount)) + '</span></div>' +
          '<div class="subj-meta">' + (it.due_date ? 'Due ' + esc(fmtDateStr(it.due_date)) + ' · ' : '') + esc(it.status || '') + ' ' + statusTag(it.status || 'Pending') + '</div></div>';
      });
      box.innerHTML = html;
    }
    var receipts = fees.receipts || [];
    if (!receipts.length) {
      recBox.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>No receipts listed.</span></p>';
    } else {
      var rh = '';
      receipts.forEach(function (rc) {
        rh += '<div class="subj-row"><div class="subj-head">' +
          '<span class="subj-name">' + esc(rc.title || ('Receipt ' + (rc.receipt_no || ''))) + '</span>' +
          '<span class="marks-pill">' + esc(fmtMoney(rc.amount)) + '</span></div>' +
          '<div class="subj-meta">' + (rc.receipt_no ? esc(rc.receipt_no) + ' · ' : '') + esc(fmtDateStr(rc.date)) + '</div></div>';
      });
      recBox.innerHTML = rh;
    }
  }

  /* ================= Exams ================= */
  var examSemVal = 3;
  function renderExams() {
    fillSemSelect($('examSem'), examSemVal);
    var box = $('examsBox');
    if (!box) return;
    var items = getExams(examSemVal);
    if (!items.length) {
      box.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.gradCap + '</div><h3>No exams for ' + esc(semDisplay(examSemVal)) + '</h3><p>' + 'No exams published for this semester by the student API.' + '</p></div>';
      return;
    }
    var html = '';
    items.forEach(function (it) {
      var past = isPastDate(it.date);
      var subj = it.subject || D.subjectName(it.subject_code || '');
      html += '<div class="subj-row' + (past ? ' muted' : '') + '"><div class="subj-head">' +
        '<span class="subj-name">' + esc(subj) + '</span>' +
        '<span class="marks-pill">' + esc(fmtDateStr(it.date)) + '</span></div>' +
        '<div class="subj-meta">' + esc(it.subject_code || '') + (it.exam_name ? ' · ' + esc(it.exam_name) : '') +
        (it.time ? ' · ' + esc(it.time) : '') + (it.period ? ' · ' + esc(it.period) : '') +
        (it.venue ? ' · ' + esc(it.venue) : '') + (past ? ' · Past' : '') + '</div>' +
        (it.description ? '<p class="muted">' + esc(it.description) + '</p>' : '') + '</div>';
    });
    box.innerHTML = html;
  }

  /* ================= University results (inside Results tab) ================= */
  function renderUniversityResults() {
    var box = $('uniResultsBox');
    if (!box) return;
    var uni = getUni(resSemVal);
    var dash = function (v) { return (v === undefined || v === null || v === '') ? '–' : esc(String(v)); };
    if (!uni || (!uni.sgpa && !uni.cgpa && !(uni.subjects && uni.subjects.length))) {
      box.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.gradCap + '</div><h3>No university results published yet</h3>' +
        '<p>SGPA: – · CGPA: – · Credits: – / –</p>' +
        '<p style="margin-top:8px;">University results appear here once KTU publishes them.</p></div>';
      return;
    }
    var html = '<div class="overall-line"><span class="big-pct">SGPA ' + dash(uni.sgpa) + '</span><span class="muted">CGPA ' + dash(uni.cgpa) + '</span></div>' +
      '<div class="subj-meta">Credits earned ' + dash(uni.earned_credits) + ' / ' + dash(uni.total_credits) +
      (uni.reg_no ? ' · Reg no. ' + esc(String(uni.reg_no)) : '') +
      (uni.status ? ' · ' + esc(String(uni.status)) : '') + '</div>';
    (uni.subjects || []).forEach(function (s) {
      html += '<div class="subj-row"><div class="subj-head">' +
        '<span class="subj-name">' + esc(s.name || s.subject || s.code || '') + '</span>' +
        '<span class="marks-pill">' + esc(String(s.grade || s.marks || '–')) + '</span></div>' +
        '<div class="subj-meta">' + esc(String(s.code || s.subject_code || '')) + '</div></div>';
    });
    box.innerHTML = html;
  }

  /* ================= Assignments ================= */
  var assignSemVal = 3;
  var assignFilterVal = 'all';
  function renderAssignments() {
    fillSemSelect($('assignSem'), assignSemVal);
    var box = $('assignmentsBox');
    if (!box) return;
    var parts = getAssignments(assignSemVal);
    var items = [];
    if (assignFilterVal === 'assignment') items = parts.assignments.slice();
    else if (assignFilterVal === 'evaluation') items = parts.evaluations.slice();
    else items = parts.assignments.concat(parts.evaluations);
    if (!items.length) {
      box.innerHTML = '<div class="empty-state"><div class="empty-icon">' + IC.inbox + '</div><h3>No assignments for ' + esc(semDisplay(assignSemVal)) + '</h3><p>' + 'Nothing published for this semester by the student API.' + '</p></div>';
      return;
    }
    var html = '';
    items.forEach(function (it) {
      var st = assignmentStatus(it);
      var subj = it.subject || D.subjectName(it.subject_code || '');
      html += '<div class="subj-row"><div class="subj-head">' +
        '<span class="subj-name">' + esc(it.title || 'Assignment') + '</span>' + statusTag(st) + '</div>' +
        '<div class="subj-meta">' + esc(subj) + (it.last_date ? ' · Due ' + esc(fmtDateStr(it.last_date)) : '') +
        (it.issued_date ? ' · Issued ' + esc(fmtDateStr(it.issued_date)) : '') + '</div>' +
        (it.details ? '<p class="muted">' + esc(it.details) + '</p>' : '') + '</div>';
    });
    box.innerHTML = html;
  }

  /* ================= Home enrichment: alerts + latest notices ================= */
  function renderAlerts() {
    var box = $('alertsBox');
    if (!box) return;
    var alerts = [];
    if (signedIn && liveExtra.dashboard && liveExtra.dashboard.alerts) {
      (liveExtra.dashboard.alerts || []).forEach(function (a) {
        alerts.push(typeof a === 'string' ? a : (a.title || a.message || ''));
      });
    }
    /* Overdue assignments and fees due. */
    getAssignments(assignSemVal).assignments.concat(getAssignments(assignSemVal).evaluations).forEach(function (it) {
      if (assignmentStatus(it) === 'Overdue') alerts.push('Overdue: ' + (it.title || 'Assignment') + ' — due ' + fmtDateStr(it.last_date));
    });
    var fees = getFees();
    if (fees && fees.has_due) {
      var due = (fees.fees || fees.items || []).filter(function (it) { return String(it.status || '').toLowerCase() !== 'paid'; });
      due.forEach(function (it) {
        alerts.push('Fee due: ' + (it.title || it.label || 'Fee') + ' — ' + fmtMoney(it.amount) + (it.due_date ? ' by ' + fmtDateStr(it.due_date) : ''));
      });
    }
    if (!alerts.length) {
      box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>Nothing due soon.</span></p>';
      return;
    }
    var html = '';
    alerts.forEach(function (a) {
      html += '<div class="day-detail-row"><span class="flag-low">Due</span><span>' + esc(a) + '</span></div>';
    });
    box.innerHTML = html;
  }

  function renderLatestNotices() {
    var box = $('latestNoticesBox');
    if (!box) return;
    var items = getNotices().slice(0, 3);
    if (!items.length) {
      box.innerHTML = '<p class="muted empty-line">' + IC.calLine + '<span>No notices yet.</span></p>';
      return;
    }
    var html = '';
    items.forEach(function (it) {
      html += '<div class="day-detail-row"><span>' + esc(it.title || 'Notice') + ' <span class="muted">· ' + esc(fmtDateStr(it.date)) + '</span></span></div>';
    });
    html += '<p style="margin-top:8px;"><button type="button" class="btn btn-sm" data-goto-notices>View all notices</button></p>';
    box.innerHTML = html;
    var btn = box.querySelector('[data-goto-notices]');
    if (btn) btn.addEventListener('click', function () { switchTab('notices'); });
  }

  /* ================= Calendar on Home ================= */
  var calYear = new Date().getFullYear();
  var calMonth = new Date().getMonth();
  var calLoading = false;
  /* Calendar built only from the live monthly attendance grid (plus
   * Sundays), used when /api/calendar returns nothing. */
  function localCalendar(year, monthIndex) {
    var key = year + '-' + String(monthIndex + 1).padStart(2, '0');
    var m = D.MONTHS && D.MONTHS[key];
    var daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    var days = [];
    for (var d = 1; d <= daysInMonth; d++) {
      var date = new Date(year, monthIndex, d);
      var holiday = '';
      var suspended = [];
      if (m) {
        var md = null;
        for (var i = 0; i < m.days.length; i++) { if (m.days[i].d === d) { md = m.days[i]; break; } }
        if (md) {
          holiday = md.holiday || '';
          md.periods.forEach(function (per) { if (per.s === 'S') suspended.push('P' + per.p); });
        }
      }
      /* Sundays are holidays even when the month grid has no entry
       * for the day (e.g. a sparse live monthly fallback). */
      if (!holiday && date.getDay() === 0) holiday = 'Sunday';
      days.push({ date: d, holiday_name: holiday, suspended_hours: suspended });
    }
    return { month: monthIndex + 1, year: year, days: days };
  }
  function renderCalendar() {
    var grid = $('calGrid');
    if (!grid) return;
    var label = $('calLabel');
    var names = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    if (label) label.textContent = names[calMonth] + ' ' + calYear;
    var key = calYear + '-' + String(calMonth + 1).padStart(2, '0');
    var draw = function (cal) {
      var byDay = {};
      (cal.days || []).forEach(function (day) {
        var num = typeof day.date === 'number' ? day.date : parseInt(String(day.date).split('-').pop(), 10);
        if (num) byDay[num] = day;
      });
      var daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
      var firstDow = new Date(calYear, calMonth, 1).getDay(); /* Sun=0 */
      var html = '<thead><tr><th>Sun</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th></tr></thead><tbody><tr>';
      for (var b = 0; b < firstDow; b++) html += '<td class="cell empty"></td>';
      for (var d = 1; d <= daysInMonth; d++) {
        var day = byDay[d] || {};
        var hol = day.holiday_name || '';
        var susp = day.suspended_hours || [];
        html += '<td class="cell" style="vertical-align:top;min-height:44px;"><div style="font-weight:700;">' + d + '</div>' +
          (hol ? '<div><span class="tag">' + esc(hol) + '</span></div>' : '') +
          (susp.length ? '<div class="muted" style="font-size:11px;">Suspended: ' + esc(susp.join(', ')) + '</div>' : '') + '</td>';
        if ((firstDow + d) % 7 === 0 && d < daysInMonth) html += '</tr><tr>';
      }
      var tail = (firstDow + daysInMonth) % 7;
      if (tail) { for (var e = tail; e < 7; e++) html += '<td class="cell empty"></td>'; }
      html += '</tr></tbody>';
      grid.innerHTML = html;
      var legend = $('calLegend');
      if (legend) legend.innerHTML = '<span class="lg"><span class="tag">Holiday</span> Holiday / Sunday</span><span class="lg">Suspended hours are listed under the day.</span>';
    };
    var cached = liveExtra.calendar[key];
    if (cached) { draw(cached); return; }
    if (calLoading) return;
    calLoading = true;
    safeLiveFetch('/api/calendar?month=' + (calMonth + 1) + '&year=' + calYear).then(function (res) {
      calLoading = false;
      if (res && res.days) { liveExtra.calendar[key] = res; draw(res); }
      else draw(localCalendar(calYear, calMonth));
    });
  }
  function shiftCalendar(delta) {
    calMonth += delta;
    while (calMonth < 0) { calMonth += 12; calYear -= 1; }
    while (calMonth > 11) { calMonth -= 12; calYear += 1; }
    renderCalendar();
  }

  /* New-section controls. */
  var noticeSearchEl = $('noticeSearch');
  if (noticeSearchEl) noticeSearchEl.addEventListener('input', function () { noticeQuery = noticeSearchEl.value; renderNotices(); });
  $('examSem').addEventListener('change', function () {
    examSemVal = coerceSem($('examSem').value);
    loadLiveExams(examSemVal).then(renderExams, function () {});
  });
  $('assignSem').addEventListener('change', function () {
    assignSemVal = coerceSem($('assignSem').value);
    loadLiveAssignments(assignSemVal).then(renderAssignments, function () {});
  });
  $('assignFilter').addEventListener('change', function () {
    assignFilterVal = $('assignFilter').value;
    renderAssignments();
  });
  $('calPrev').addEventListener('click', function () { shiftCalendar(-1); });
  $('calNext').addEventListener('click', function () { shiftCalendar(1); });

  /* ================= Profile ================= */
  /* Profile: renders EVERY field the student API returns, grouped
   * into sections. Read-only display only — no photo/bank/portfolio
   * editing or upload UI. Missing/empty values show a dash or an
   * empty state; nothing is invented. */
  function renderProfile() {
    var p = D.PROFILE;
    var av = $('profileAvatar');
    if (signedIn && livePhotoUrl) {
      av.innerHTML = '<img src="' + esc(livePhotoUrl) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;">';
    } else {
      av.textContent = initials(displayName);
      if (signedIn) loadLivePhoto();
    }
    $('profileName').textContent = displayName || 'Student';
    $('profileSub').textContent = p.course + ' · ' + displaySemester() + (p.roll ? ' · Roll ' + p.roll : '');

    var dash = function (v) {
      return (v === null || v === undefined || v === '') ? '–' : esc(String(v));
    };
    var yesNo = function (v) {
      return v === true ? 'Yes' : (v === false ? 'No' : '–');
    };
    var kv = function (label, value) {
      return '<div class="kv"><dt>' + label + '</dt><dd>' + value + '</dd></div>';
    };
    var sec = function (title) {
      return '<h3 class="profile-sec">' + title + '</h3>';
    };
    var emptyNote = function (text) {
      return '<p class="muted">' + text + '</p>';
    };
    /* "key: value" list for one object's scalar fields. */
    var scalarList = function (o) {
      if (!o || typeof o !== 'object') return '–';
      var parts = [];
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (v === null || v === undefined || v === '') return;
        if (Array.isArray(v)) {
          if (v.length) {
            parts.push(k + ': ' + v.map(function (x) {
              return (x && typeof x === 'object') ? (x.name || x.title || x.label || '') : String(x);
            }).filter(function (x) { return x; }).join(', '));
          }
          return;
        }
        if (typeof v === 'object') return;
        parts.push(k + ': ' + String(v));
      });
      return parts.length ? esc(parts.join(' · ')) : '–';
    };
    var fmtBytes = function (n) {
      if (n === null || n === undefined || n === '') return '–';
      var b = Number(n);
      if (!isFinite(b)) return esc(String(n));
      if (b >= 1048576) return (b / 1048576).toFixed(b % 1048576 === 0 ? 0 : 1) + ' MB';
      if (b >= 1024) return Math.round(b / 1024) + ' KB';
      return b + ' bytes';
    };

    var html = '';
    /* Student details */
    html += sec('Student details');
    html += kv('Name', dash(displayName));
    html += kv('Student ID', dash(p.studentId));
    html += kv('Roll number', dash(p.roll));
    html += kv('Admission no.', dash(p.admissionNo));
    html += kv('University reg no.', dash(p.universityRegNo));
    html += kv('Course', dash(p.course + ' · ' + displaySemester() + ' · ' + p.scheme));
    html += kv('College', dash(p.college));
    html += kv('University', dash(p.university));
    html += kv('Date of birth', dash(p.dob));
    html += kv('Gender', dash(p.gender));
    html += kv('Status', dash(p.status));
    html += kv('Hostler', yesNo(p.isHostler));
    html += kv('Portal', '<a href="' + p.portal + '" target="_blank" rel="noopener">cev.etlab.in</a>');

    /* Contact */
    html += sec('Contact');
    html += kv('Email', p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '–');
    html += kv('Phone', dash(p.phone));

    /* Academic */
    html += sec('Academic');
    html += kv('Current semester', dash(p.curntSem));
    html += kv('Semester ID', dash(p.semId));
    html += kv('Batch ID', dash(p.batchId));
    html += kv('University exam', yesNo(p.hasUniversityExam));
    html += kv('End-sem results', yesNo(p.hasEndSemResults));
    html += kv('KTU results', yesNo(p.hasKtuResults));
    html += kv('Providers', (p.providers && p.providers.length)
      ? esc(p.providers.map(function (pr) { return pr.name || pr.id || ''; }).filter(function (x) { return x; }).join(', '))
      : '–');
    var survey = p.pendingSurveyBlock || {};
    html += kv('Pending surveys', Object.keys(survey).length === 0 ? '–' :
      (survey.active ? 'Active' + (survey.count ? ' · ' + survey.count + ' pending' : '') : 'None'));

    /* Attendance summary (from /profile itself; the Home ring still
     * comes from /attendancebysubject). */
    html += sec('Attendance summary');
    var att = p.attendanceSummary || {};
    if (att.total_classes === undefined && att.classes_attended === undefined && att.percentage === undefined) {
      html += emptyNote('No attendance summary returned by the student API.');
    } else {
      html += kv('Total classes', dash(att.total_classes));
      html += kv('Classes attended', dash(att.classes_attended));
      html += kv('Percentage', att.percentage === undefined || att.percentage === null || att.percentage === ''
        ? '–' : esc(String(att.percentage)) + '%');
    }

    /* Bank details */
    html += sec('Bank details');
    var bank = p.bankDetails;
    if (!bank || Object.keys(bank).length === 0) {
      html += emptyNote('No bank details returned by the student API.');
    } else {
      html += kv('Application status', dash(bank.application_status));
      html += kv('NRE account details', scalarList(bank.nre_account_details));
      html += kv('Locked', yesNo(bank.locked));
      html += kv('Certification', dash(bank.certification_text));
    }

    /* Portfolio */
    html += sec('Portfolio');
    var pf = p.portfolio || {};
    var hasPf = pf && (Object.keys(pf).length > 0);
    if (!hasPf) {
      html += emptyNote('No portfolio returned by the student API.');
    } else {
      html += kv('Can edit', yesNo(pf.can_edit));
      html += kv('Years', (pf.years && pf.years.length) ? esc(pf.years.join(', ')) : '–');
      html += kv('Semesters', (pf.semesters && pf.semesters.length) ? esc(pf.semesters.join(', ')) : '–');
      html += kv('MOOC provider types', (pf.mooc_provider_types && pf.mooc_provider_types.length) ? esc(pf.mooc_provider_types.join(', ')) : '–');
      html += kv('MOOC providers', (pf.mooc_providers && pf.mooc_providers.length)
        ? esc(pf.mooc_providers.map(function (m) { return m.name || m.id || ''; }).filter(function (x) { return x; }).join(', ')) : '–');
      html += kv('New provider types', (pf.new_provider_types && pf.new_provider_types.length) ? esc(pf.new_provider_types.join(', ')) : '–');
      html += kv('File types', (pf.file_types && pf.file_types.length) ? esc(pf.file_types.join(', ')) : '–');
      html += kv('File max size', fmtBytes(pf.file_max_bytes));
      (pf.sections || []).forEach(function (s) {
        var items = s.items || [];
        var value;
        if (items.length) {
          value = esc(items.map(function (it) { return scalarList(it); }).join(' | '));
        } else {
          value = dash(s.empty_text);
        }
        var meta = [];
        if (s.has_file) meta.push('File: ' + (s.file_label || s.file_field || 'yes'));
        if (s.fields && s.fields.length) {
          meta.push('Fields: ' + s.fields.map(function (f) {
            return (f && typeof f === 'object') ? (f.label || f.key || f.name || '') : String(f);
          }).filter(function (x) { return x; }).join(', '));
        }
        html += kv(dash(s.title || s.key || s.type), value + (meta.length ? '<br><span class="muted" style="font-weight:400;">' + esc(meta.join(' · ')) + '</span>' : ''));
      });
      if (!(pf.sections && pf.sections.length)) {
        html += emptyNote('No portfolio sections.');
      }
    }

    /* Features */
    html += sec('Features');
    var feats = p.features || {};
    var featKeys = Object.keys(feats);
    if (!featKeys.length) {
      html += emptyNote('No feature flags returned by the student API.');
    } else {
      var featLabels = {
        photo_update_enabled: 'Photo update', profile_update_enabled: 'Profile update',
        bank_update_enabled: 'Bank update', portfolio_update_enabled: 'Portfolio update',
        documents_enabled: 'Documents', notice_board_enabled: 'Notice board',
        dashboard_capabilities: 'Dashboard capabilities'
      };
      featKeys.forEach(function (k) {
        var label = featLabels[k] || k;
        var v = feats[k];
        var text;
        if (typeof v === 'boolean') text = yesNo(v);
        else if (Array.isArray(v)) text = v.length ? esc(v.join(', ')) : '–';
        else if (v && typeof v === 'object') text = scalarList(v);
        else text = dash(v);
        html += kv(label, text);
      });
    }

    $('profileKv').innerHTML = html;
  }

  /* ================= boot ================= */
  function renderAll() {
    renderHome();
    renderAttendance();
    renderTimetable();
    renderResults();
    renderProfile();
    renderNotices();
    renderFees();
    renderExams();
    renderAssignments();
    switchTab(currentTab);
  }

  /* ---- boot: session resume ---- */
  try {
    var savedToken = sessionStorage.getItem(LIVE_TOKEN_KEY);
    if (savedToken) {
      liveToken = savedToken;
      loadLiveData().then(function () {
        showApp();
      }, function (err) {
        liveToken = null;
        try { sessionStorage.removeItem(LIVE_TOKEN_KEY); } catch (e) {}
        if (err && err.status === 401) showLoginError('Session expired. Please sign in again.');
        else showLoginError('Could not reach the server. Check your connection and try again.');
      });
    }
  } catch (e) { /* session storage unavailable: stay on login */ }
})();

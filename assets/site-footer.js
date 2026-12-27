/*!
 * TLSTOCK · 公共站点页脚（全站统一）
 * 托管地址：https://tlstock.com/assets/site-footer.js
 *
 * 用法（零依赖，自带样式与 DOM，重复引入不会重复挂载）：
 *   <script src="https://tlstock.com/assets/site-footer.js" data-current="news"></script>
 *
 * 可选属性：
 *   data-current     当前站点 id（home | auction | recap | formulas | news | chan）；
 *                    省略时按 location.hostname 自动识别（如 auction.tlstock.com → auction）
 *   data-extra       桌面端额外前置链接，JSON 数组：[{"label":"今日复盘","url":"index.html"}]
 *   data-left        桌面端左侧版权文案，默认：© 2026 踏浪 · TLSTOCK
 *   data-note        桌面端右侧免责补充，默认：个人记录，不构成投资建议（传空字符串可隐藏）
 *   data-pad-target  承载底部留白的元素选择器，默认 body
 *
 * 行为：
 *   桌面端（>640px）：固定毛玻璃单行底栏，左侧版权，右侧额外链接 + 除当前站外的全部站点入口。
 *   手机端（≤640px）：超薄单行（42px + 安全区），只保留「← 返回主页」与「↑ 回到顶部」。
 */
(function (window, document) {
  'use strict';

  if (window.TLSiteFooter) return;

  var STYLE_ID = 'tl-site-footer-style';
  var FOOTER_ID = 'tl-site-footer';
  var HOME_URL = 'https://tlstock.com';
  var DEFAULT_LEFT = '© 2026 踏浪 · TLSTOCK';
  var DEFAULT_NOTE = '个人记录，不构成投资建议';

  var SITES = [
    { id: 'home',     label: '主页',     url: 'https://tlstock.com' },
    { id: 'auction',  label: '竞价量化', url: 'https://auction.tlstock.com' },
    { id: 'recap',    label: '每日复盘', url: 'https://recap.tlstock.com' },
    { id: 'formulas', label: '公式库',   url: 'https://formulas.tlstock.com' },
    { id: 'news',     label: '快讯',     url: 'https://news.tlstock.com' },
    { id: 'chan',     label: '缠中说禅', url: 'https://chan.tlstock.com' }
  ];

  var script = document.currentScript;
  if (!script || !/site-footer\.js(\?|#|$)/.test(script.src || '')) {
    var found = document.querySelectorAll('script[src*="site-footer.js"]');
    script = found.length ? found[found.length - 1] : null;
  }

  function attr(name) {
    return script && script.getAttribute ? script.getAttribute(name) : null;
  }

  function hasSite(id) {
    for (var i = 0; i < SITES.length; i++) {
      if (SITES[i].id === id) return true;
    }
    return false;
  }

  function detectCurrent() {
    var raw = (attr('data-current') || '').trim().toLowerCase();
    if (raw) return raw;
    var host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
    if (host === 'tlstock.com' || host === 'www.tlstock.com') return 'home';
    var m = host.match(/^([a-z0-9-]+)\.tlstock\.com$/);
    if (m && hasSite(m[1])) return m[1];
    return '';
  }

  function parseExtra() {
    var raw = attr('data-extra');
    if (!raw) return [];
    try {
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      var out = [];
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it || typeof it.label !== 'string' || typeof it.url !== 'string') continue;
        if (!it.label || !it.url) continue;
        out.push({ label: it.label, url: it.url });
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  var current = detectCurrent();
  var extra = parseExtra();
  var leftText = attr('data-left');
  if (leftText === null) leftText = DEFAULT_LEFT;
  var noteText = attr('data-note');
  if (noteText === null) noteText = DEFAULT_NOTE;
  var padTarget = (attr('data-pad-target') || 'body').trim() || 'body';

  var CSS = [
    padTarget + '{padding-bottom:calc(64px + env(safe-area-inset-bottom))!important}',
    '.tl-site-footer{position:fixed;left:0;right:0;bottom:0;z-index:40;margin:0;padding:0 0 env(safe-area-inset-bottom);background:rgba(250,250,248,0.94);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-top:1px solid #e2e2de;color:#a3a3a3;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",Arial,sans-serif;font-size:12.5px;line-height:1.5;text-align:left;-webkit-font-smoothing:antialiased}',
    '.tl-site-footer *,.tl-site-footer *::before,.tl-site-footer *::after{box-sizing:border-box}',
    '.tl-site-footer__inner{max-width:1040px;margin:0 auto;padding:0 16px;min-height:42px;display:flex;align-items:center;justify-content:space-between;gap:4px 16px}',
    '.tl-site-footer__copy{color:#a3a3a3;white-space:nowrap;flex:none}',
    '.tl-site-footer__links{display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-end;min-width:0;color:#a3a3a3}',
    '.tl-site-footer a{color:#737373;text-decoration:none;transition:color .15s ease}',
    '.tl-site-footer a:hover{color:#171717}',
    '.tl-site-footer__sep{color:#cfcfc9;padding:0 6px;user-select:none;-webkit-user-select:none}',
    '.tl-site-footer__note{color:#a3a3a3;white-space:nowrap}',
    '.tl-site-footer__mobile{display:none}',
    '@media (max-width:640px){',
    '.tl-site-footer__inner{display:none}',
    '.tl-site-footer__mobile{display:flex;align-items:center;justify-content:space-between;height:42px;padding:0 12px}',
    '.tl-site-footer__home{display:inline-flex;align-items:center;height:30px;padding:0 13px;border-radius:999px;background:#171717;color:#fff!important;font-size:13px;font-weight:700;letter-spacing:.3px;text-decoration:none;white-space:nowrap}',
    '.tl-site-footer__home:hover{color:#fff}',
    '.tl-site-footer__top{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;margin:0;padding:0;border-radius:999px;border:1px solid #cfcfc9;background:#fff;color:#171717;font-family:inherit;font-size:15px;line-height:1;cursor:pointer}',
    '.tl-site-footer__top:active{background:#171717;border-color:#171717;color:#fff}',
    '}',
    "[data-theme='dark'] .tl-site-footer{background:rgba(18,18,18,0.92);border-top-color:rgba(255,255,255,0.12);color:#a3a3a3}",
    "[data-theme='dark'] .tl-site-footer a{color:#a3a3a3}",
    "[data-theme='dark'] .tl-site-footer a:hover{color:#fff}",
    "[data-theme='dark'] .tl-site-footer__sep{color:rgba(255,255,255,0.22)}",
    "[data-theme='dark'] .tl-site-footer__home{background:#fff;color:#111!important}",
    "[data-theme='dark'] .tl-site-footer__top{background:#1f1f1f;border-color:rgba(255,255,255,0.2);color:#fff}"
  ].join('');

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function makeSep() {
    var sep = document.createElement('span');
    sep.className = 'tl-site-footer__sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '·';
    return sep;
  }

  function makeLink(label, url) {
    var a = document.createElement('a');
    a.href = url;
    a.textContent = label;
    return a;
  }

  function build() {
    var footer = document.createElement('footer');
    footer.id = FOOTER_ID;
    footer.className = 'tl-site-footer';
    footer.setAttribute('role', 'contentinfo');

    var inner = document.createElement('div');
    inner.className = 'tl-site-footer__inner';

    var copy = document.createElement('span');
    copy.className = 'tl-site-footer__copy';
    copy.textContent = leftText;
    inner.appendChild(copy);

    var links = document.createElement('span');
    links.className = 'tl-site-footer__links';
    var first = true;

    for (var i = 0; i < extra.length; i++) {
      if (!first) links.appendChild(makeSep());
      first = false;
      links.appendChild(makeLink(extra[i].label, extra[i].url));
    }
    for (var j = 0; j < SITES.length; j++) {
      var s = SITES[j];
      if (s.id === current) continue;
      if (!first) links.appendChild(makeSep());
      first = false;
      links.appendChild(makeLink(s.label, s.url));
    }
    if (noteText) {
      if (!first) links.appendChild(makeSep());
      var note = document.createElement('span');
      note.className = 'tl-site-footer__note';
      note.textContent = noteText;
      links.appendChild(note);
    }

    inner.appendChild(links);
    footer.appendChild(inner);

    var mobile = document.createElement('div');
    mobile.className = 'tl-site-footer__mobile';
    var home = document.createElement('a');
    home.className = 'tl-site-footer__home';
    home.href = HOME_URL;
    home.setAttribute('aria-label', '返回主页 tlstock.com');
    home.textContent = '← 返回主页';
    var top = document.createElement('button');
    top.className = 'tl-site-footer__top';
    top.type = 'button';
    top.setAttribute('aria-label', '回到顶部');
    top.title = '回到顶部';
    top.textContent = '↑';
    top.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    mobile.appendChild(home);
    mobile.appendChild(top);
    footer.appendChild(mobile);

    return footer;
  }

  function mount() {
    if (!document.body || document.getElementById(FOOTER_ID)) return;
    injectStyle();
    document.body.appendChild(build());
  }

  window.TLSiteFooter = {
    SITES: SITES,
    current: current,
    mount: mount
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})(window, document);

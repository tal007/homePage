/*!
 * TLSTOCK · 多周期 K 线放大弹窗（公共组件）
 * 托管地址：https://tlstock.com/assets/kline-modal.js
 *
 * 用法（零依赖，自带样式与弹窗 DOM）：
 *   引入：<script src="https://tlstock.com/assets/kline-modal.js">
 *   打开：window.TLKlineModal.open({ code: '002101', name: '广东鸿图', list: [...], index: 0, period: 'day' });
 *   window.TLKlineModal.close();
 *   window.TLKlineModal.isOpen();
 *   window.TLKlineModal.setChanSource(fn);  // 可选：注册缠论数据源（返回 Promise<chan.json>），注册后当前股票有缠论数据时弹窗显示「K线 / 缠论」主图 Tab
 *     缠论主图支持 日K / 周K / 30分 / 5分 4 个级别（levels.{day,week,m30,m5}，兼容旧版纯日K扁平结构）
 *
 * opts:
 *   code    股票代码（必填，6 位）
 *   name    股票名称（可选）
 *   list    可选，数组 [{ code, name }, ...]，弹窗内 ← / → 在该列表内循环切换
 *   index   可选，0 起始的起始下标；省略时按 code 在 list 中查找
 *   period  可选，默认 'day'；'intra' | '1' | '5' | '15' | '30' | '60' | 'day' | 'week' | 'month'
 */
(function (window, document) {
  'use strict';

  if (window.TLKlineModal) return;

  var STYLE_ID = 'tl-kline-modal-style';
  var PERIODS = [
    {id: 'intra', label: '分时'},
    {id: '1', label: '1分'},
    {id: '5', label: '5分'},
    {id: '15', label: '15分'},
    {id: '30', label: '30分'},
    {id: '60', label: '60分'},
    {id: 'day', label: '日K'},
    {id: 'week', label: '周K'},
    {id: 'month', label: '月K'}
  ];
  var PERIOD_IDS = PERIODS.map(function (p) { return p.id; });

  var FETCH_TIMEOUT = 8000;
  var JSONP_TIMEOUT = 8000;

  /* 筹码峰（CYQ）：东方财富日K + 换手率本地推演，口径同东财 CYQCalculator */
  var CYQ_RANGE = 120;
  var CYQ_FACTOR = 150;

  /* 腾讯 fetch 返回 HTTP 501 后记住：本会话后续请求直接跳到东方财富，省掉一次必然失败的请求和红色报错 */
  var tencentBlocked = false;

  /* 弹窗样式：全部使用自带的颜色字面量，不依赖宿主页面的 CSS 变量 */
  var CSS = [
    '.k-modal,.k-modal *{box-sizing:border-box}',
    '.k-modal{position:fixed;inset:0;background:rgba(23,23,23,.55);display:none;align-items:center;justify-content:center;z-index:1100;padding:14px;color:#171717;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}',
    '.k-modal.open{display:flex}',
    '.k-modal-card{background:#fff;border-radius:18px;width:min(1140px,95vw);max-height:95vh;overflow:auto;scrollbar-width:none;-ms-overflow-style:none;padding:18px 24px 12px;box-shadow:0 18px 50px rgba(0,0,0,.25)}',
    '.k-modal-head{display:grid;grid-template-columns:minmax(32px,1fr) auto minmax(32px,1fr);align-items:center;gap:10px}',
    '.k-modal-nav{grid-column:2;display:flex;align-items:center;justify-content:center;gap:10px;min-width:0}',
    '.k-nav-btn{flex:0 0 auto;width:34px;height:34px;border:1px solid #cfcfc9;border-radius:999px;background:#fff;color:#525252;font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;font-family:inherit;transition:background .15s,color .15s,border-color .15s}',
    '.k-nav-btn:hover:not(:disabled){background:#171717;border-color:#171717;color:#fff}',
    '.k-nav-btn:disabled{opacity:.35;cursor:default}',
    '.k-nav-btn.is-hidden{visibility:hidden}',
    '.k-modal-id{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;text-align:center}',
    '.k-modal-title{font-size:22px;font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    '.k-modal-meta{display:flex;align-items:center;gap:8px;line-height:1.2}',
    '.k-modal-code{color:#a3a3a3;font-family:monospace;font-size:13px;letter-spacing:.5px}',
    '.k-modal-count{color:#737373;font-size:12px;font-variant-numeric:tabular-nums;background:#f4f4f1;border-radius:999px;padding:1px 8px;line-height:1.5;white-space:nowrap}',
    '.k-modal-close{grid-column:3;justify-self:end;margin-left:0;flex:0 0 auto;width:32px;height:32px;border:1px solid #cfcfc9;border-radius:999px;background:#fff;color:#737373;font-size:17px;line-height:1;cursor:pointer}',
    '.k-modal-close:hover{color:#171717;border-color:#171717}',
    '.k-modal-tabs{display:flex;gap:4px;flex-wrap:wrap;margin-top:12px;border-bottom:1px solid #e2e2de;padding-bottom:8px}',
    '.k-tab{border:1px solid transparent;background:transparent;color:#737373;font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;cursor:pointer;font-family:inherit}',
    '.k-tab:hover{color:#171717;background:#f4f4f1}',
    '.k-tab.on{background:#171717;color:#fff}',
    '.k-modal-readout{font-size:13.5px;color:#262626;margin-top:10px;min-height:20px;line-height:1.5;white-space:nowrap;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;font-variant-numeric:tabular-nums}',
    '.k-rv{white-space:nowrap}',
    '.k-modal-readout .lbl{color:#a3a3a3;font-size:12px;margin:0 3px 0 10px}',
    '.k-modal-readout .lbl:first-child{margin-left:0}',
    '.k-modal-readout .v{font-family:monospace;font-size:13px;color:#262626}',
    '.k-modal-readout .v.up{color:#d92d20;font-weight:700}',
    '.k-modal-readout .v.dn{color:#12805c;font-weight:700}',
    '.k-modal-legend{font-size:12.5px;color:#737373;margin-top:3px;min-height:18px;line-height:1.5;white-space:nowrap;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;font-variant-numeric:tabular-nums}',
    '.k-modal-legend b{font-weight:600;margin-right:12px}',
    '.k-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:4px;vertical-align:0}',
    '.k-modal-cyq{display:none;font-size:12.5px;color:#262626;margin-top:2px;line-height:1.5;white-space:nowrap;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;font-variant-numeric:tabular-nums}',
    '.k-modal-cyq.show{display:block}',
    '.k-modal-cyq .lbl{color:#a3a3a3;font-size:12px;margin:0 3px 0 10px}',
    '.k-modal-cyq .k-rv:first-child .lbl{margin-left:0}',
    '.k-modal-cyq .v{font-family:monospace;font-size:13px;color:#262626}',
    '.k-modal-cyq .v.up{color:#d92d20;font-weight:700}',
    '.k-modal-cyq .v.dn{color:#12805c;font-weight:700}',
    '.k-modal-cyq .k-cyq-msg{color:#a3a3a3;font-size:12px}',
    '.k-chart-wrap{overflow-x:auto;margin-top:6px;-webkit-overflow-scrolling:touch;scrollbar-width:none;-ms-overflow-style:none}',
    '.big-k{width:100%;min-width:640px;height:auto;aspect-ratio:960/600;display:block;touch-action:none;user-select:none;-webkit-user-select:none}',
    '.k-modal-note{color:#a3a3a3;font-size:12px;margin-top:2px;line-height:1.6}',
    '.k-view-tabs{display:none;gap:2px;margin-top:12px;background:#f4f4f1;border-radius:999px;padding:3px;width:max-content;max-width:100%}',
    '.k-view-tabs.show{display:inline-flex}',
    '.k-view-tabs .k-tab{padding:4px 16px;font-size:13px}',
    '.k-view-tabs .k-tab.on{background:#171717;color:#fff}',
    '.k-chan-note{display:none;color:#737373;font-size:12px;margin-top:4px;line-height:1.6;background:#faf9f6;border:1px solid #eeeeea;border-radius:10px;padding:6px 10px}',
    '.k-chan-note.show{display:block}',
    '.k-chan-note b{color:#262626;font-weight:600}',
    '.k-chan-note .k-chan-src{color:#a3a3a3}',
    '.k-modal-card::-webkit-scrollbar,.k-modal-readout::-webkit-scrollbar,.k-modal-legend::-webkit-scrollbar,.k-modal-cyq::-webkit-scrollbar,.k-chart-wrap::-webkit-scrollbar{display:none;width:0;height:0}',
    /* 手机端覆盖必须放在所有默认规则之后，否则同优先级会被后面的 .k-chart-wrap / .big-k 等默认样式覆盖 */
    '@media (max-width:640px){.k-modal-card{width:96vw;max-height:94vh;padding:12px 12px 10px;border-radius:14px}.k-modal-head{grid-template-columns:minmax(24px,1fr) auto minmax(24px,1fr);gap:4px}.k-modal-nav{gap:5px}.k-nav-btn{width:28px;height:28px;font-size:16px}.k-modal-title{font-size:16px}.k-modal-code{font-size:11px}.k-modal-count{font-size:11px;padding:0 6px}.k-modal-close{width:28px;height:28px;font-size:14px}.k-modal-tabs{flex-wrap:nowrap;overflow-x:auto;margin-top:8px;padding-bottom:6px;scrollbar-width:none}.k-tab{flex:0 0 auto;font-size:12px;padding:4px 10px}.k-modal-readout{font-size:11.5px;white-space:normal;overflow-x:visible;display:flex;flex-wrap:wrap;column-gap:2px}.k-modal-readout .v{font-size:11.5px}.k-modal-legend{font-size:11px;white-space:normal;overflow-x:visible;display:flex;flex-wrap:wrap}.k-modal-legend b{margin-right:8px;white-space:nowrap}.k-modal-cyq{font-size:11px;white-space:normal}.k-modal-cyq .v{font-size:11.5px}.k-modal-cyq .lbl{font-size:11px}.k-chart-wrap{overflow-x:hidden}.big-k{min-width:0;width:100%}.k-view-tabs{margin-top:8px;padding:2px}.k-view-tabs .k-tab{padding:4px 12px;font-size:12px}.k-chan-note{font-size:11px;padding:6px 8px}}'
  ].join('\n');

  /* ---------- 图表常量 ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var CW = 960, CH = 600, PL = 8, PR = 880, AXIS_Y = 594;
  var K_MAIN = {t: 14, b: 320}, K_VOL = {t: 336, b: 404}, K_MACD = {t: 422, b: 578};
  var I_MAIN = {t: 14, b: 430}, I_VOL = {t: 446, b: 578};
  /* 缠论主图（独立主图，不与均线/成交量/MACD/筹码峰叠加）：日K / 周K / 30分 / 5分 4 个级别 */
  var CHAN_VIEW = 120;
  var CHAN_VIEW_BY_PERIOD = {day: 120, week: 120, '30': 160, '5': 200};
  var CHAN_LEVEL_BY_PERIOD = {day: 'day', week: 'week', '30': 'm30', '5': 'm5'};
  var CH_MAIN = {t: 22, b: 556};

  /* ---------- 弹窗 DOM 引用（首次 open 时创建） ---------- */
  var modal = null, modalCard = null, modalTitle = null, modalCode = null, modalCount = null;
  var navPrev = null, navNext = null, readoutEl = null, legendEl = null, cyqInfoEl = null, bigSvg = null, tabEls = [];
  var viewTabsEl = null, viewTabEls = [], chanNoteEl = null;

  /* ---------- 弹窗状态 ---------- */
  var state = {name: '', code: '', period: 'day', list: [], index: -1, rows: null, intra: null,
    view: 'k', chan: null, chanStatus: 'none', chanSource: '', chanDate: ''};
  var loadSeq = 0;
  var chartApi = null;
  var loadingPeriod = '';

  /* ---------- 缠论数据源（由宿主页面通过 setChanSource 注册，未注册则不显示缠论 Tab） ---------- */
  var chanLoader = null, chanData = null, chanPending = null, chanSeq = 0;

  /* ---------- 数据缓存 ---------- */
  var bigCache = {};
  var sinaSeq = 0;
  var jsonpSeq = 0;
  var cyqCache = {};   /* code -> Promise<{map, days} | null> */
  var cyqMaps = {};    /* code -> {map: {date: turnover%}, days: [{date,open,close,high,low,turnover}]}（已成功） */
  var cyqLoading = {}; /* code -> true */
  var cyqFailed = {};  /* code -> true（本会话拉取失败，不自动重试） */

  /* ---------- 小工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  var f2 = function (v) {
    if (v == null || !isFinite(v)) return '—';
    var t = (+v).toFixed(2);
    return t === '-0.00' ? '0.00' : t;
  };
  var signPct = function (p) { return (p >= 0 ? '+' : '') + (+p).toFixed(2) + '%'; };
  function fmtVol(h) {
    if (!(h > 0)) return '0手';
    if (h >= 1e8) return (h / 1e8).toFixed(2) + '亿手';
    if (h >= 1e4) return (h / 1e4).toFixed(2) + '万手';
    return Math.round(h) + '手';
  }
  function fmtAmt(y) {
    if (!(y > 0)) return '0元';
    if (y >= 1e8) return (y / 1e8).toFixed(2) + '亿';
    if (y >= 1e4) return (y / 1e4).toFixed(1) + '万';
    return Math.round(y) + '元';
  }
  function rv(lbl, val, cls) {
    return '<span class="k-rv"><span class="lbl">' + lbl + '</span><span class="v' + (cls ? ' ' + cls : '') + '">' + val + '</span></span>';
  }
  function lg(color, name, val) {
    return '<b style="color:' + color + '"><i class="k-dot" style="background:' + color + '"></i>' + name + ' ' + val + '</b>';
  }
  function svgEl(parent, tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }
  function svgText(parent, x, y, str, attrs) {
    var a = Object.assign({'font-size': 11, 'font-family': '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif', fill: '#737373'}, attrs || {});
    a.x = x; a.y = y;
    var e = svgEl(parent, 'text', a);
    e.textContent = str;
    return e;
  }
  function maStrict(closes, n) {
    var out = new Array(closes.length).fill(null);
    var sum = 0;
    for (var i = 0; i < closes.length; i++) {
      sum += closes[i];
      if (i >= n) sum -= closes[i - n];
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }
  function seriesPath(series, start, count, xOf, yOf) {
    var d = '', pen = false;
    for (var i = 0; i < count; i++) {
      var v = series[start + i];
      if (v == null || !isFinite(v)) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + xOf(i).toFixed(1) + ' ' + yOf(v).toFixed(1);
      pen = true;
    }
    return d;
  }
  var rdDate = function (d) {
    d = String(d || '');
    return d.length >= 16 ? d.slice(0, 10) + ' ' + d.slice(11, 16) : d;
  };
  var axisDate = function (d) {
    d = String(d || '');
    return d.length >= 16 ? d.slice(5, 10) + ' ' + d.slice(11, 16) : d;
  };
  var fmtT = function (t) { return String(t || '').length === 4 ? t.slice(0, 2) + ':' + t.slice(2, 4) : String(t || ''); };

  function macdSeries(closes) {
    var ema = function (n) {
      var k = 2 / (n + 1), out = [];
      closes.forEach(function (c, i) { out.push(i === 0 ? c : c * k + out[i - 1] * (1 - k)); });
      return out;
    };
    var e12 = ema(12), e26 = ema(26);
    var dif = closes.map(function (c, i) { return e12[i] - e26[i]; });
    var dea = [];
    dif.forEach(function (d, i) { dea.push(i === 0 ? d : d * 0.2 + dea[i - 1] * 0.8); });
    var hist = dif.map(function (d, i) { return (d - dea[i]) * 2; });
    return {dif: dif, dea: dea, hist: hist};
  }

  function periodLabel(p) {
    for (var i = 0; i < PERIODS.length; i++) if (PERIODS[i].id === p) return PERIODS[i].label;
    return p;
  }

  /* ---------- 数据抓取 ---------- */

  /* A股代码前缀：6→sh；0/3→sz；8/4/9→bj（北交所，失败时回退 sh/sz） */
  function prefixList(code) {
    code = String(code || '');
    var c = code.charAt(0);
    if (c === '6') return ['sh'];
    if (c === '0' || c === '3') return ['sz'];
    if (c === '8' || c === '4' || c === '9') return ['bj', 'sh', 'sz'];
    return ['sh', 'sz'];
  }

  function parseSinaRows(arr, scale) {
    return (arr || []).map(function (a) {
      return {
        date: scale === 240 ? String(a.day || '').slice(0, 10) : String(a.day || ''),
        open: +a.open, close: +a.close, high: +a.high, low: +a.low,
        volume: (+a.volume || 0) / 100
      };
    }).filter(function (r) { return r.close > 0 && r.open > 0 && r.high > 0 && r.low > 0; });
  }

  /* JSONP 通用加载：注入 <script>，onload/onerror/超时后清理全局变量与标签
     isCallback=false：响应把数据赋给全局变量 key（腾讯 _var=key、新浪 var key=）
     isCallback=true ：响应调用 key(data)（东财 cb=key） */
  function jsonpLoad(url, key, isCallback) {
    return new Promise(function (resolve) {
      var sc = document.createElement('script');
      var settled = false, got = null, to = null;
      var done = function (v) {
        if (settled) return;
        settled = true;
        if (to) clearTimeout(to);
        try { delete window[key]; } catch (e) { window[key] = undefined; }
        if (sc.parentNode) sc.parentNode.removeChild(sc);
        resolve(v);
      };
      if (isCallback) window[key] = function (v) { got = v; };
      sc.onload = function () {
        if (isCallback) { done(got); return; }
        var v = null;
        try { v = window[key]; } catch (e) {}
        done(v);
      };
      sc.onerror = function () { done(null); };
      to = setTimeout(function () { done(null); }, JSONP_TIMEOUT);
      sc.src = url;
      document.head.appendChild(sc);
    });
  }

  /* fetch + 超时（AbortController），避免某个域名卡住导致兜底链走不到 */
  function fetchJson(url, ms) {
    if (typeof AbortController === 'undefined') return fetch(url);
    var ctl = new AbortController();
    var to = null;
    var timer = new Promise(function (_, reject) {
      to = setTimeout(function () { try { ctl.abort(); } catch (e) {} reject(new Error('timeout')); }, ms || FETCH_TIMEOUT);
    });
    return Promise.race([fetch(url, {signal: ctl.signal}), timer]).then(
      function (r) { clearTimeout(to); return r; },
      function (e) { clearTimeout(to); throw e; }
    );
  }

  function fetchSinaOnce(sym, tag, scale, datalen) {
    var key = '__bk_' + tag + '_' + scale + '_' + (++sinaSeq) + '_' + Date.now();
    return jsonpLoad('https://quotes.sina.cn/cn/api/jsonp_v2.php/var%20' + key +
      '=/CN_MarketDataService.getKLineData?symbol=' + sym + '&scale=' + scale + '&ma=no&datalen=' + datalen,
      key, false).then(function (data) { return parseSinaRows(data, scale); });
  }
  async function fetchSinaKline(code, scale, datalen) {
    var pres = prefixList(code);
    for (var i = 0; i < pres.length; i++) {
      var rows = await fetchSinaOnce(pres[i] + code, code, scale, datalen);
      if (rows && rows.length) return rows;
    }
    return [];
  }

  function parseTencentKline(j, sym, period) {
    var node = (j && j.data && j.data[sym]) || {};
    var raw = node[period] || node['qfq' + period] || [];
    return raw.map(function (a) {
      return {
        date: String(a[0] || ''),
        open: +a[1], close: +a[2], high: +a[3], low: +a[4],
        volume: +(a[5] || 0)
      };
    }).filter(function (r) { return r.close > 0 && r.open > 0 && r.high > 0 && r.low > 0; });
  }

  /* 1) 腾讯 K线 fetch 快速路径（HTTP 501 立即失败并记入 tencentBlocked） */
  async function fetchTencentKline(code, period, len) {
    if (tencentBlocked) return [];
    var pres = prefixList(code);
    for (var i = 0; i < pres.length; i++) {
      var sym = pres[i] + code;
      try {
        var r = await fetchJson('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=' + sym + ',' + period + ',,,' + len + ',qfq', FETCH_TIMEOUT);
        if (!r.ok) {
          if (r.status === 501) tencentBlocked = true;
          return [];
        }
        var j = await r.json();
        var rows = parseTencentKline(j, sym, period);
        if (rows.length) return rows;
      } catch (e) {}
    }
    return [];
  }

  /* 2) 东方财富 push2his 兜底（前复权 fqt=1；日=101 周=102 月=103）
     与腾讯不同域名，腾讯 501 时可独立工作：先 fetch，被 CORS 拦或非 2xx 再走 JSONP cb=key */
  var EM_KLT = {day: 101, week: 102, month: 103};
  function parseEastmoneyKlines(j) {
    var raw = (j && j.data && j.data.klines) || [];
    return raw.map(function (s) {
      var a = String(s).split(',');
      return {
        date: String(a[0] || ''),
        open: +a[1], close: +a[2], high: +a[3], low: +a[4],
        volume: +(a[5] || 0)
      };
    }).filter(function (r) { return r.close > 0 && r.open > 0 && r.high > 0 && r.low > 0; });
  }
  async function fetchEastmoneyKline(code, period, len) {
    var klt = EM_KLT[period];
    if (!klt) return [];
    /* 东财市场号：沪市 1，深市/北交所 0 */
    var secid = (String(code || '').charAt(0) === '6' ? '1' : '0') + '.' + code;
    var qs = 'secid=' + secid + '&klt=' + klt + '&fqt=1&end=20500101&lmt=' + len +
      '&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57';
    try {
      var r = await fetchJson('https://push2his.eastmoney.com/api/qt/stock/kline/get?' + qs, FETCH_TIMEOUT);
      if (!r.ok) return [];
      var j = await r.json();
      var rows = parseEastmoneyKlines(j);
      if (rows.length) return rows;
    } catch (e) {}
    var key = '__bk_em_' + (++jsonpSeq) + '_' + Date.now();
    var jp = await jsonpLoad('https://push2his.eastmoney.com/api/qt/stock/kline/get?cb=' + key + '&' + qs, key, true);
    return parseEastmoneyKlines(jp);
  }

  /* 东方财富 push2his 日K（带 f61 换手率，单位 %，例如 19.84 表示 19.84%）：筹码峰专用原料 */
  function parseEastmoneyKlinesWithTurnover(j) {
    var raw = (j && j.data && j.data.klines) || [];
    return raw.map(function (s) {
      var a = String(s).split(',');
      return {
        date: String(a[0] || ''),
        open: +a[1], close: +a[2], high: +a[3], low: +a[4],
        volume: +(a[5] || 0), amount: +(a[6] || 0),
        turnover: (a.length > 7 && a[7] !== '' && isFinite(+a[7])) ? +a[7] : null
      };
    }).filter(function (r) { return r.close > 0 && r.open > 0 && r.high > 0 && r.low > 0; });
  }
  async function fetchEastmoneyKlineWithTurnover(code) {
    /* 东财市场号：沪市 1，深市/北交所 0 */
    var secid = (String(code || '').charAt(0) === '6' ? '1' : '0') + '.' + code;
    var qs = 'secid=' + secid + '&klt=101&fqt=1&end=20500101&lmt=500' +
      '&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f61';
    try {
      var r = await fetchJson('https://push2his.eastmoney.com/api/qt/stock/kline/get?' + qs, FETCH_TIMEOUT);
      if (r.ok) {
        var j = await r.json();
        var rows = parseEastmoneyKlinesWithTurnover(j);
        if (rows.length) return rows;
      }
    } catch (e) {}
    var key = '__bk_cyq_' + (++jsonpSeq) + '_' + Date.now();
    var jp = await jsonpLoad('https://push2his.eastmoney.com/api/qt/stock/kline/get?cb=' + key + '&' + qs, key, true);
    return parseEastmoneyKlinesWithTurnover(jp);
  }
  /* 返回 {map: {date: turnover%}, days: [{date, open, close, high, low, turnover}]}；
     map 供日K按日期对齐换手率，days 供周K/月K按 bar.date 回溯到不晚于它的最后一个日K */
  function fetchCyqTurnover(code) {
    if (cyqMaps[code]) return Promise.resolve(cyqMaps[code]);
    if (cyqCache[code]) return cyqCache[code];
    var p = fetchEastmoneyKlineWithTurnover(code).then(function (rows) {
      if (!rows || !rows.length) { delete cyqCache[code]; return null; }
      var map = {}, days = [];
      rows.forEach(function (r) {
        if (r.turnover == null) return;
        var d = String(r.date || '').slice(0, 10);
        if (!d) return;
        map[d] = r.turnover;
        days.push({date: d, open: r.open, close: r.close, high: r.high, low: r.low, turnover: r.turnover});
      });
      if (!days.length) { delete cyqCache[code]; return null; }
      days.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
      return {map: map, days: days};
    }).catch(function () { delete cyqCache[code]; return null; });
    cyqCache[code] = p;
    return p;
  }

  /* 周/月K 对齐日K：取日期 <= barDate 的最后一个日K 下标；早于窗口最早日返回 -1 */
  function cyqDayIndexFor(days, barDate) {
    if (!days || !days.length) return -1;
    var d = String(barDate || '').slice(0, 10);
    if (!d || d < days[0].date) return -1;
    var lo = 0, hi = days.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (days[mid].date <= d) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans;
  }

  /* 3) 腾讯 K线 JSONP 兜底（&_var=key → key={...}） */
  async function fetchTencentKlineJsonp(code, period, len) {
    var pres = prefixList(code);
    for (var i = 0; i < pres.length; i++) {
      var sym = pres[i] + code;
      var key = '__bk_tw_' + (++jsonpSeq) + '_' + Date.now();
      var j = await jsonpLoad('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=' + sym + ',' + period + ',,,' + len + ',qfq&_var=' + key, key, false);
      var rows = parseTencentKline(j, sym, period);
      if (rows.length) return rows;
    }
    return [];
  }

  function intraSlot(t) {
    var mins = (+t.slice(0, 2)) * 60 + (+t.slice(2, 4));
    return mins <= 690 ? mins - 570 : 120 + (mins - 780);
  }
  async function fetchIntraday(code) {
    var pres = prefixList(code);
    for (var i = 0; i < pres.length; i++) {
      var res = await fetchIntradaySym(pres[i] + code);
      if (res) return res;
    }
    return null;
  }
  async function fetchIntradaySym(sym) {
    try {
      var r = await fetch('https://web.ifzq.gtimg.cn/appstock/app/day/query?code=' + sym);
      var j = await r.json();
      var node = (j.data && j.data[sym]) || {};
      var days = node.data || [];
      var first = days[0] || null;
      if (!first) return null;
      var rows = [];
      (first.data || []).forEach(function (s) {
        var p = String(s).split(/\s+/);
        var t = p[0], price = +p[1], vol = +p[2], amt = +p[3];
        if (!t || t.length !== 4 || !(price > 0)) return;
        if (!(t <= '1130' || (t >= '1301' && t <= '1500'))) return;
        rows.push({t: t, price: price, vol: vol, amt: amt});
      });
      if (!rows.length) return null;
      var preClose = +(first.prec || 0);
      if (!(preClose > 0)) preClose = +(node.qt && node.qt[sym] && node.qt[sym][4]) || 0;
      if (!(preClose > 0) && days[1] && days[1].data && days[1].data.length) {
        preClose = +(String(days[1].data[days[1].data.length - 1]).split(/\s+/)[1]) || 0;
      }
      if (!(preClose > 0)) preClose = rows[0].price;
      var out = [];
      var pv = 0, pa = 0;
      rows.forEach(function (r) {
        var incVol = Math.max(0, r.vol - pv);
        var incAmt = Math.max(0, r.amt - pa);
        var avg = r.vol > 0 ? r.amt / (r.vol * 100) : r.price;
        out.push({t: r.t, price: r.price, avg: avg, vol: incVol, amt: incAmt});
        pv = r.vol; pa = r.amt;
      });
      var ds = String(first.date || '');
      return {
        kind: 'intra', rows: out, preClose: preClose, date: ds,
        shortDate: ds.length === 8 ? ds.slice(4, 6) + '-' + ds.slice(6, 8) : ds
      };
    } catch (e) { return null; }
  }

  /* 按顺序跑多路数据源，保留最多行的结果；凑到 20 根即停（防某源返回空把已拿到的好数据冲掉） */
  async function pickKline(tasks) {
    var best = [];
    for (var i = 0; i < tasks.length; i++) {
      var got = null;
      try { got = await tasks[i](); } catch (e) {}
      if (got && got.length > best.length) best = got;
      if (best.length >= 20) break;
    }
    return best;
  }

  async function loadPeriodData(code, period) {
    if (period === 'intra') return fetchIntraday(code);
    var rows = [];
    if (period === 'day') {
      rows = await pickKline([
        function () { return fetchTencentKline(code, 'day', 360); },
        function () { return fetchEastmoneyKline(code, 'day', 360); },
        function () { return fetchTencentKlineJsonp(code, 'day', 360); },
        function () { return fetchSinaKline(code, 240, 360); }
      ]);
    } else if (period === 'week') {
      rows = await pickKline([
        function () { return fetchTencentKline(code, 'week', 320); },
        function () { return fetchEastmoneyKline(code, 'week', 320); },
        function () { return fetchTencentKlineJsonp(code, 'week', 320); }
      ]);
    } else if (period === 'month') {
      rows = await pickKline([
        function () { return fetchTencentKline(code, 'month', 300); },
        function () { return fetchEastmoneyKline(code, 'month', 300); },
        function () { return fetchTencentKlineJsonp(code, 'month', 300); }
      ]);
    } else {
      rows = await fetchSinaKline(code, +period, 1023);
    }
    if (!rows || rows.length < 5) return null;
    return {kind: 'k', rows: rows};
  }

  function fetchPeriod(code, period) {
    var key = code + '|' + period;
    if (bigCache[key]) return bigCache[key];
    var p = loadPeriodData(code, period).then(function (d) {
      if (!d) delete bigCache[key];
      return d;
    }).catch(function () { delete bigCache[key]; return null; });
    bigCache[key] = p;
    return p;
  }

  /* ---------- 筹码峰 CYQ（东方财富 CYQCalculator 本地移植，零依赖） ----------
     rows[i]：{ open, close, high, low, turnover }，turnover 为百分比换手率（19.84 表示 19.84%）
     index：当前选中的 K 线下标；range：回看窗口（默认 120 根，同东财 App）；factor：价格档数（150）
     返回 { x: 每档筹码量[], y: 每档价格[], step, profitRatio, avgCost,
            cost90Low, cost90High, concentration90, cost70Low, cost70High, concentration70 } */
  function calcCYQ(rows, index, range, factor) {
    if (!rows || !rows.length) return null;
    range = range == null ? 120 : range;
    factor = factor || 150;
    index = Math.max(0, Math.min(rows.length - 1, index));
    var start = range > 0 ? Math.max(0, index - range + 1) : 0;
    var kdata = rows.slice(start, index + 1);
    if (!kdata.length) return null;
    var maxprice = 0, minprice = 0, i, j;
    for (i = 0; i < kdata.length; i++) {
      var e0 = kdata[i];
      maxprice = !maxprice ? e0.high : Math.max(maxprice, e0.high);
      minprice = !minprice ? e0.low : Math.min(minprice, e0.low);
    }
    /* 精度不小于 0.01（产品逻辑） */
    var accuracy = Math.max(0.01, (maxprice - minprice) / (factor - 1));
    var y = [];
    for (i = 0; i < factor; i++) y.push(+(minprice + accuracy * i).toFixed(2));
    var x = [];
    for (i = 0; i < factor; i++) x.push(0);
    for (i = 0; i < kdata.length; i++) {
      var e = kdata[i];
      var open = e.open, close = e.close, high = e.high, low = e.low;
      var avg = (open + close + high + low) / 4;
      var turnoverRate = Math.min(1, (e.turnover / 100) || 0);
      var H = Math.floor((high - minprice) / accuracy);
      var L = Math.ceil((low - minprice) / accuracy);
      /* G 点：一字板时 X 为堆入因子（画矩形面积为三角形的 2 倍） */
      var GX = high === low ? factor - 1 : 2 / (high - low);
      var GY = Math.floor((avg - minprice) / accuracy);
      /* 存量筹码按换手率衰减 */
      for (j = 0; j < factor; j++) x[j] *= (1 - turnoverRate);
      if (high === low) {
        x[GY] += GX * turnoverRate / 2;
      } else {
        /* 当日换手筹码按三角形铺到 [low, high]，顶点在均价 (O+C+H+L)/4 */
        for (j = L; j <= H; j++) {
          if (j < 0 || j >= factor) continue;
          var curprice = minprice + accuracy * j;
          if (curprice <= avg) {
            if (Math.abs(avg - low) < 1e-8) x[j] += GX * turnoverRate;
            else x[j] += (curprice - low) / (avg - low) * GX * turnoverRate;
          } else {
            if (Math.abs(high - avg) < 1e-8) x[j] += GX * turnoverRate;
            else x[j] += (high - curprice) / (high - avg) * GX * turnoverRate;
          }
        }
      }
    }
    var currentprice = rows[index].close;
    var totalChips = 0;
    for (i = 0; i < factor; i++) totalChips += x[i].toPrecision(12) / 1;
    function costByChip(chip) {
      var result = 0, sum = 0;
      for (var k = 0; k < factor; k++) {
        var xv = x[k].toPrecision(12) / 1;
        if (sum + xv > chip) { result = minprice + k * accuracy; break; }
        sum += xv;
      }
      return result;
    }
    function benefitPart(price) {
      var below = 0;
      for (var k = 0; k < factor; k++) {
        var xv = x[k].toPrecision(12) / 1;
        if (price >= minprice + k * accuracy) below += xv;
      }
      return totalChips === 0 ? 0 : below / totalChips;
    }
    function percentChips(percent) {
      var ps = [(1 - percent) / 2, (1 + percent) / 2];
      var pr = [costByChip(totalChips * ps[0]), costByChip(totalChips * ps[1])];
      return {
        low: pr[0], high: pr[1],
        concentration: pr[0] + pr[1] === 0 ? 0 : (pr[1] - pr[0]) / (pr[0] + pr[1])
      };
    }
    var c90 = percentChips(0.9), c70 = percentChips(0.7);
    return {
      x: x, y: y, step: accuracy,
      profitRatio: benefitPart(currentprice),
      avgCost: costByChip(totalChips * 0.5),
      cost90Low: c90.low, cost90High: c90.high, concentration90: c90.concentration,
      cost70Low: c70.low, cost70High: c70.high, concentration70: c70.concentration
    };
  }

  /* ---------- K-line chart (candles + MA5/20/60/250 + VOL + MACD) ---------- */
  function drawKline(svg, rows, period, cyq) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    /* 日/周/月K 只展示最近60根（数据拉更多仅为算均线）；分钟K保持90根 */
    var viewLen = (period === 'day' || period === 'week' || period === 'month') ? 60 : 90;
    var view = rows.slice(-viewLen), off = rows.length - view.length, n = view.length;
    var closes = rows.map(function (r) { return r.close; });
    var ma5 = maStrict(closes, 5), ma20 = maStrict(closes, 20), ma60 = maStrict(closes, 60), ma250 = maStrict(closes, 250);
    var macd = macdSeries(closes);

    var hi = -Infinity, lo = Infinity;
    view.forEach(function (r) { if (r.high > hi) hi = r.high; if (r.low < lo) lo = r.low; });
    /* 纵轴只按K线+MA5/20/60算，MA250不纳入，避免年线远离价格时把K线压扁（图例数值保留，线超出主图区裁剪） */
    [ma5, ma20, ma60].forEach(function (s) {
      for (var i = off; i < rows.length; i++) {
        var v = s[i];
        if (v != null) { if (v > hi) hi = v; if (v < lo) lo = v; }
      }
    });
    var pad = ((hi - lo) || hi * 0.01 || 1) * 0.03;
    hi += pad; lo -= pad;
    var span = (hi - lo) || 1;
    var y = function (v) { return K_MAIN.t + (hi - v) / span * (K_MAIN.b - K_MAIN.t); };
    var step = (PR - PL) / n;
    var cx = function (i) { return PL + step * (i + 0.5); };
    var bw = Math.max(2.4, step * 0.62);

    for (var k = 0; k <= 4; k++) {
      var gv = hi - span * k / 4, gy = y(gv);
      svgEl(svg, 'line', {x1: PL, x2: PR, y1: gy.toFixed(1), y2: gy.toFixed(1), stroke: '#efefec', 'stroke-width': 1});
      if (k === 0 || k === 2 || k === 4) {
        svgText(svg, PR + 6, gy + 3.5, gv.toFixed(2), {fill: '#737373', 'font-size': 10.5, 'font-family': 'monospace'});
      }
    }

    view.forEach(function (r, i) {
      var x = cx(i), color = r.close >= r.open ? '#d92d20' : '#12805c';
      svgEl(svg, 'line', {x1: x.toFixed(1), x2: x.toFixed(1), y1: y(r.high).toFixed(1), y2: y(r.low).toFixed(1), stroke: color, 'stroke-width': 1.2});
      var yo = y(r.open), yc = y(r.close);
      svgEl(svg, 'rect', {x: (x - bw / 2).toFixed(1), width: bw.toFixed(1), y: Math.min(yo, yc).toFixed(1),
        height: Math.max(1.2, Math.abs(yo - yc)).toFixed(1), fill: color});
    });

    var maDefs = [
      {s: ma5, c: '#e8a13a', w: 1.4, dash: null},
      {s: ma20, c: '#2563eb', w: 1.4, dash: null},
      {s: ma60, c: '#7c3aed', w: 1.4, dash: null},
      {s: ma250, c: '#737373', w: 1.7, dash: '6 4'}
    ];
    var clipId = 'k-main-clip-' + Math.random().toString(36).slice(2, 8);
    var defs = svgEl(svg, 'defs', {});
    var clip = svgEl(defs, 'clipPath', {id: clipId});
    svgEl(clip, 'rect', {x: PL, y: K_MAIN.t, width: PR - PL, height: K_MAIN.b - K_MAIN.t});
    var maGroup = svgEl(svg, 'g', {'clip-path': 'url(#' + clipId + ')'});
    maDefs.forEach(function (d) {
      var pd = seriesPath(d.s, off, n, cx, y);
      if (!pd) return;
      var attrs = {d: pd, fill: 'none', stroke: d.c, 'stroke-width': d.w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'};
      if (d.dash) attrs['stroke-dasharray'] = d.dash;
      svgEl(maGroup, 'path', attrs);
    });

    /* ---------- 筹码峰（日/周/月K）：主图右侧半透明直方图，随十字线按日重绘 ----------
       日K 直接用主图 rows + 对齐后的换手率；周/月K 复用东财日K+换手率，
       每根 bar 取 date <= bar.date 的最后一个日K 计算 CYQ，再映射到主图价格 Y 轴 */
    var cyqDraw = null, cyqDayIdx = null;
    if ((period === 'day' || period === 'week' || period === 'month') && cyq) {
      var cyqDays = null;
      if (cyq.turns) {
        cyqDays = rows.map(function (r, idx) {
          return {date: String(r.date || '').slice(0, 10), open: r.open, close: r.close, high: r.high, low: r.low,
            turnover: cyq.turns[idx] == null ? 0 : cyq.turns[idx]};
        });
        cyqDayIdx = rows.map(function (_, idx) { return idx; });
      } else if (cyq.days) {
        cyqDays = cyq.days;
        cyqDayIdx = rows.map(function (r) { return cyqDayIndexFor(cyqDays, r.date); });
      }
      if (cyqDays) {
        var cyqClipId = 'k-cyq-clip-' + Math.random().toString(36).slice(2, 8);
        var cyqDefs = svgEl(svg, 'defs', {});
        var cyqClip = svgEl(cyqDefs, 'clipPath', {id: cyqClipId});
        svgEl(cyqClip, 'rect', {x: PL, y: K_MAIN.t, width: PR - PL, height: K_MAIN.b - K_MAIN.t});
        var cyqRoot = svgEl(svg, 'g', {'clip-path': 'url(#' + cyqClipId + ')', 'pointer-events': 'none'});
        var cyqHist = svgEl(cyqRoot, 'g', {});
        var cyqAvg = svgEl(cyqRoot, 'g', {});
        var cyqResCache = {};
        var chipW = (PR - PL) * 0.33;
        cyqDraw = function (gi) {
          while (cyqHist.firstChild) cyqHist.removeChild(cyqHist.firstChild);
          while (cyqAvg.firstChild) cyqAvg.removeChild(cyqAvg.firstChild);
          var di = cyqDayIdx[gi];
          if (di < 0) return null;
          var res = cyqResCache[di];
          if (res === undefined) {
            res = calcCYQ(cyqDays, di, CYQ_RANGE, CYQ_FACTOR);
            cyqResCache[di] = res;
          }
          if (!res) return null;
          var maxv = 0;
          for (var q = 0; q < res.x.length; q++) if (res.x[q] > maxv) maxv = res.x[q];
          if (!(maxv > 0)) return res;
          var cp = rows[gi].close;
          var stepPx = res.step ? Math.abs(y(res.y[0] + res.step) - y(res.y[0])) : 2;
          var barH = Math.max(1.2, stepPx);
          for (var j = 0; j < res.x.length; j++) {
            var v = res.x[j];
            if (!(v > 0)) continue;
            var len = v / maxv * chipW;
            if (len < 0.35) continue;
            var py = y(res.y[j]);
            if (py < K_MAIN.t - barH || py > K_MAIN.b + barH) continue;
            /* 收盘价以下为获利盘（柔红），以上为套牢盘（柔蓝） */
            svgEl(cyqHist, 'rect', {
              x: (PR - len).toFixed(1), y: (py - barH / 2).toFixed(1),
              width: len.toFixed(1), height: barH.toFixed(1),
              fill: res.y[j] <= cp ? 'rgba(217,45,32,0.28)' : 'rgba(37,99,235,0.26)'
            });
          }
          var ay = y(res.avgCost);
          if (isFinite(ay) && ay >= K_MAIN.t && ay <= K_MAIN.b) {
            svgEl(cyqAvg, 'line', {x1: (PR - chipW).toFixed(1), x2: PR, y1: ay.toFixed(1), y2: ay.toFixed(1),
              stroke: '#525252', 'stroke-width': 1, 'stroke-dasharray': '4 3', opacity: 0.7});
            svgText(cyqAvg, PR - 4, (ay - 4).toFixed(1), '均 ' + res.avgCost.toFixed(2),
              {fill: '#262626', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'end',
               'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round'});
          }
          return res;
        };
      }
    }

    /* VOL subchart */
    svgEl(svg, 'line', {x1: PL, x2: PR, y1: (K_MAIN.b + K_VOL.t) / 2, y2: (K_MAIN.b + K_VOL.t) / 2, stroke: '#e2e2de', 'stroke-width': 1});
    var maxVol = Math.max.apply(null, view.map(function (r) { return r.volume || 0; }).concat([1]));
    var vh = K_VOL.b - K_VOL.t;
    view.forEach(function (r, i) {
      var v = r.volume || 0, h = Math.max(0.5, v / maxVol * vh);
      svgEl(svg, 'rect', {x: (cx(i) - bw / 2).toFixed(1), width: bw.toFixed(1), y: (K_VOL.b - h).toFixed(1), height: h.toFixed(1),
        fill: r.close >= r.open ? '#d92d20' : '#12805c', opacity: 0.82});
    });
    svgText(svg, PL + 2, K_VOL.t + 10, 'VOL', {fill: '#a3a3a3', 'font-size': 10, 'letter-spacing': 0.5});
    svgText(svg, PR + 6, K_VOL.t + 10, fmtVol(maxVol), {fill: '#737373', 'font-size': 10, 'font-family': 'monospace'});
    svgText(svg, PR + 6, K_VOL.t + vh / 2 + 4, fmtVol(maxVol / 2), {fill: '#a3a3a3', 'font-size': 10, 'font-family': 'monospace'});

    /* MACD subchart */
    var dv = macd.dif.slice(off), ev = macd.dea.slice(off), hv = macd.hist.slice(off);
    var maxAbs = Math.max.apply(null, dv.map(Math.abs).concat(ev.map(Math.abs), hv.map(Math.abs), [1e-9]));
    var zeroY = (K_MACD.t + K_MACD.b) / 2;
    var y2 = function (v) { return zeroY - v / maxAbs * ((K_MACD.b - K_MACD.t) / 2 - 4); };
    svgEl(svg, 'line', {x1: PL, x2: PR, y1: zeroY.toFixed(1), y2: zeroY.toFixed(1), stroke: '#e2e2de', 'stroke-width': 1});
    hv.forEach(function (h, i) {
      var hh = Math.max(1, Math.abs(y2(h) - zeroY));
      svgEl(svg, 'rect', {x: (cx(i) - bw / 2).toFixed(1), width: bw.toFixed(1), y: Math.min(zeroY, y2(h)).toFixed(1),
        height: hh.toFixed(1), fill: h >= 0 ? '#d92d20' : '#12805c', opacity: 0.82});
    });
    var difPath = seriesPath(dv, 0, n, cx, y2);
    if (difPath) svgEl(svg, 'path', {d: difPath, fill: 'none', stroke: '#2563eb', 'stroke-width': 1.4});
    var deaPath = seriesPath(ev, 0, n, cx, y2);
    if (deaPath) svgEl(svg, 'path', {d: deaPath, fill: 'none', stroke: '#e8a13a', 'stroke-width': 1.4});
    svgText(svg, PL + 2, K_MACD.t + 10, 'MACD(12,26,9)', {fill: '#a3a3a3', 'font-size': 10, 'letter-spacing': 0.3});
    svgText(svg, PR + 6, K_MACD.t + 10, maxAbs.toFixed(2), {fill: '#737373', 'font-size': 10, 'font-family': 'monospace'});
    svgText(svg, PR + 6, zeroY + 3.5, '0', {fill: '#737373', 'font-size': 10, 'font-family': 'monospace'});
    svgText(svg, PR + 6, K_MACD.b, (-maxAbs).toFixed(2), {fill: '#737373', 'font-size': 10, 'font-family': 'monospace'});

    /* date axis */
    svgText(svg, PL, AXIS_Y, axisDate(view[0].date), {fill: '#a3a3a3', 'font-size': 10.5});
    svgText(svg, (PL + PR) / 2, AXIS_Y, axisDate(view[Math.floor(n / 2)].date), {fill: '#a3a3a3', 'font-size': 10.5, 'text-anchor': 'middle'});
    svgText(svg, PR, AXIS_Y, axisDate(view[n - 1].date), {fill: '#a3a3a3', 'font-size': 10.5, 'text-anchor': 'end'});

    /* crosshair */
    var crossX = svgEl(svg, 'line', {x1: 0, x2: 0, y1: K_MAIN.t, y2: K_MACD.b, stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none'});
    var crossY = svgEl(svg, 'line', {x1: PL, x2: PR, y1: 0, y2: 0, stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none'});
    var crossTag = svgText(svg, PR + 6, 0, '', {fill: '#171717', 'font-size': 10.5, 'font-family': 'monospace', 'font-weight': 700, visibility: 'hidden', 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round', 'pointer-events': 'none'});

    function showBar(i) {
      var r = view[i], gi = off + i;
      var pc = gi > 0 ? rows[gi - 1].close : r.open;
      var pct = pc > 0 ? (r.close - pc) / pc * 100 : 0;
      var amp = pc > 0 ? (r.high - r.low) / pc * 100 : 0;
      var pcls = pct >= 0 ? 'up' : 'dn';
      readoutEl.innerHTML = rv('时间', esc(rdDate(r.date))) + rv('收', f2(r.close), pcls) +
        rv('涨跌', signPct(pct), pcls) + rv('开', f2(r.open)) + rv('高', f2(r.high)) + rv('低', f2(r.low)) +
        rv('振幅', amp.toFixed(2) + '%') + rv('量', fmtVol(r.volume));
      legendEl.innerHTML = lg('#e8a13a', 'MA5', f2(ma5[gi])) + lg('#2563eb', 'MA20', f2(ma20[gi])) +
        lg('#7c3aed', 'MA60', f2(ma60[gi])) + lg('#737373', 'MA250', f2(ma250[gi])) +
        lg('#2563eb', 'DIF', f2(macd.dif[gi])) + lg('#e8a13a', 'DEA', f2(macd.dea[gi])) +
        lg(macd.hist[gi] >= 0 ? '#d92d20' : '#12805c', 'MACD', f2(macd.hist[gi]));
      if (cyq) {
        var cres = null, cmsg = cyq.msg;
        if (cyqDraw) {
          if (cyqDayIdx && cyqDayIdx[gi] < 0) cmsg = '超出日线筹码窗口';
          cres = cyqDraw(gi);
        }
        showCyqInfo(cres, cmsg);
      }
    }
    function cross(i) {
      var x = cx(i), yy = y(view[i].close);
      crossX.setAttribute('x1', x.toFixed(1)); crossX.setAttribute('x2', x.toFixed(1)); crossX.setAttribute('visibility', 'visible');
      crossY.setAttribute('y1', yy.toFixed(1)); crossY.setAttribute('y2', yy.toFixed(1)); crossY.setAttribute('visibility', 'visible');
      crossTag.setAttribute('y', (yy + 3.5).toFixed(1)); crossTag.textContent = f2(view[i].close); crossTag.setAttribute('visibility', 'visible');
    }
    function leave() {
      crossX.setAttribute('visibility', 'hidden'); crossY.setAttribute('visibility', 'hidden'); crossTag.setAttribute('visibility', 'hidden');
      showBar(n - 1);
    }
    function hover(px) {
      if (px < PL || px > PR) { leave(); return; }
      var i = Math.max(0, Math.min(n - 1, Math.floor((px - PL) / step)));
      showBar(i); cross(i);
    }
    showBar(n - 1);
    return {hover: hover, leave: leave};
  }

  /* 缠论时间键：日/周K -> YYYY-MM-DD，分钟K -> YYYY-MM-DD HH:MM（与 chan.json 键一致） */
  function chanKey(d) {
    d = String(d == null ? '' : d);
    if (d.length >= 16) return d.slice(0, 10) + ' ' + d.slice(11, 16);
    return d.slice(0, 10);
  }
  function chanTs(k) {
    if (!k) return NaN;
    var t = Date.parse(k.length > 10 ? k.replace(' ', 'T') + ':00' : k + 'T00:00:00');
    return isNaN(t) ? NaN : t;
  }

  /* ---------- 缠论主图（笔/中枢/买卖点；数据来自 setChanSource 返回的 chan.json，支持 4 个级别） ---------- */
  function drawChan(svg, rows, chan, period) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var viewLen = CHAN_VIEW_BY_PERIOD[period] || CHAN_VIEW;
    var view = rows.slice(-viewLen), off = rows.length - view.length, n = view.length;
    var dates = view.map(function (r) { return chanKey(r.date); });
    var idxByDate = {};
    dates.forEach(function (d, i) { idxByDate[d] = i; });
    function idxOf(d) {
      d = chanKey(d);
      if (Object.prototype.hasOwnProperty.call(idxByDate, d)) return idxByDate[d];
      var best = 0, bd = Infinity, td = chanTs(d);
      if (isNaN(td)) return 0;
      for (var i = 0; i < n; i++) {
        var dd = Math.abs(chanTs(dates[i]) - td);
        if (dd < bd) { bd = dd; best = i; }
      }
      return best;
    }
    var firstDate = dates[0], lastDate = dates[n - 1];
    var bis = (chan.bi || []).filter(function (b) { return chanKey(b.end_date) >= firstDate; });
    var zss = (chan.zs || []).filter(function (z) {
      return chanKey(z.end_date) >= firstDate && chanKey(z.begin_date) <= lastDate;
    });
    var bsps = (chan.bsp || []).filter(function (p) {
      var d = chanKey(p.date);
      return d >= firstDate && d <= lastDate && Object.prototype.hasOwnProperty.call(idxByDate, d);
    });

    var hi = -Infinity, lo = Infinity;
    view.forEach(function (r) { if (r.high > hi) hi = r.high; if (r.low < lo) lo = r.low; });
    zss.forEach(function (z) { if (z.high > hi) hi = z.high; if (z.low < lo) lo = z.low; });
    var pad = ((hi - lo) || hi * 0.01 || 1) * 0.07;
    hi += pad; lo -= pad;
    var span = (hi - lo) || 1;
    var y = function (v) { return CH_MAIN.t + (hi - v) / span * (CH_MAIN.b - CH_MAIN.t); };
    var step = (PR - PL) / n;
    var cx = function (i) { return PL + step * (i + 0.5); };
    var bw = Math.max(2.2, step * 0.62);
    function xOfDate(d) {
      var i = idxOf(d);
      return cx(Math.max(0, Math.min(n - 1, i)));
    }

    /* 网格 + 右侧价格刻度 */
    for (var k = 0; k <= 4; k++) {
      var gv = hi - span * k / 4, gy = y(gv);
      svgEl(svg, 'line', {x1: PL, x2: PR, y1: gy.toFixed(1), y2: gy.toFixed(1), stroke: '#efefec', 'stroke-width': 1});
      if (k === 0 || k === 2 || k === 4) {
        svgText(svg, PR + 6, gy + 3.5, gv.toFixed(2), {fill: '#737373', 'font-size': 10.5, 'font-family': 'monospace'});
      }
    }
    svgText(svg, PL + 2, 14, '缠论主图 · ' + periodLabel(period) + ' · 近' + n + '根', {fill: '#a3a3a3', 'font-size': 10, 'letter-spacing': 0.3});

    var clipId = 'chan-clip-' + Math.random().toString(36).slice(2, 8);
    var defs = svgEl(svg, 'defs', {});
    var clip = svgEl(defs, 'clipPath', {id: clipId});
    svgEl(clip, 'rect', {x: PL, y: CH_MAIN.t, width: PR - PL, height: CH_MAIN.b - CH_MAIN.t});

    /* 中枢（底层）：橙色半透明框，未确认虚线框 */
    var zsGroup = svgEl(svg, 'g', {'clip-path': 'url(#' + clipId + ')', 'pointer-events': 'none'});
    zss.forEach(function (z) {
      var i1 = idxOf(z.begin_date), i2 = idxOf(z.end_date);
      if (i2 < i1) { var tmp = i1; i1 = i2; i2 = tmp; }
      var x1 = Math.max(PL, cx(i1) - step * 0.5), x2 = Math.min(PR, cx(i2) + step * 0.5);
      var yt = y(Math.max(z.high, z.low)), yb = y(Math.min(z.high, z.low));
      var attrs = {x: x1.toFixed(1), y: Math.min(yt, yb).toFixed(1), width: Math.max(1, x2 - x1).toFixed(1),
        height: Math.max(1, Math.abs(yb - yt)).toFixed(1),
        fill: z.is_sure ? 'rgba(232,161,58,0.14)' : 'rgba(232,161,58,0.07)', stroke: '#e8a13a', 'stroke-width': 1.2};
      if (!z.is_sure) attrs['stroke-dasharray'] = '5 3';
      svgEl(zsGroup, 'rect', attrs);
      if (x2 - x1 > 64) {
        svgText(zsGroup, x1 + 4, Math.min(yt, yb) + 12, '中枢' + (z.is_sure ? '' : '?'),
          {fill: '#b8730e', 'font-size': 10, 'font-weight': 700});
      }
    });

    /* 日K蜡烛（干净主图：不叠均线/成交量/MACD/筹码峰） */
    view.forEach(function (r, i) {
      var x = cx(i), color = r.close >= r.open ? '#d92d20' : '#12805c';
      svgEl(svg, 'line', {x1: x.toFixed(1), x2: x.toFixed(1), y1: y(r.high).toFixed(1), y2: y(r.low).toFixed(1), stroke: color, 'stroke-width': 1.2});
      var yo = y(r.open), yc = y(r.close);
      svgEl(svg, 'rect', {x: (x - bw / 2).toFixed(1), width: bw.toFixed(1), y: Math.min(yo, yc).toFixed(1),
        height: Math.max(1.2, Math.abs(yo - yc)).toFixed(1), fill: color});
    });

    /* 笔：蓝线；未确认虚线 */
    var biGroup = svgEl(svg, 'g', {'clip-path': 'url(#' + clipId + ')', 'pointer-events': 'none'});
    bis.forEach(function (b) {
      var attrs = {x1: xOfDate(b.begin_date).toFixed(1), y1: y(b.begin_price).toFixed(1),
        x2: xOfDate(b.end_date).toFixed(1), y2: y(b.end_price).toFixed(1),
        stroke: '#2563eb', 'stroke-width': b.is_sure ? 1.7 : 1.5, 'stroke-linecap': 'round'};
      if (!b.is_sure) attrs['stroke-dasharray'] = '5 4';
      svgEl(biGroup, 'line', attrs);
    });

    /* 买卖点：买红卖绿并标类型；未确认空心虚线三角 + 标签带 ? */
    var bspGroup = svgEl(svg, 'g', {'pointer-events': 'none'});
    bsps.forEach(function (p) {
      var i = idxByDate[chanKey(p.date)];
      var x = cx(i), r = view[i];
      var col = p.is_buy ? '#d92d20' : '#12805c';
      var s = 4.6;
      var ay = p.is_buy ? y(r.low) + 7 : y(r.high) - 7;
      var tri = p.is_buy
        ? x.toFixed(1) + ',' + ay.toFixed(1) + ' ' + (x - s).toFixed(1) + ',' + (ay + s * 1.6).toFixed(1) + ' ' + (x + s).toFixed(1) + ',' + (ay + s * 1.6).toFixed(1)
        : x.toFixed(1) + ',' + ay.toFixed(1) + ' ' + (x - s).toFixed(1) + ',' + (ay - s * 1.6).toFixed(1) + ' ' + (x + s).toFixed(1) + ',' + (ay - s * 1.6).toFixed(1);
      var tAttrs = {points: tri, fill: p.is_sure ? col : '#fff', stroke: col, 'stroke-width': 1.4, 'stroke-linejoin': 'round'};
      if (!p.is_sure) tAttrs['stroke-dasharray'] = '2 1.6';
      svgEl(bspGroup, 'polygon', tAttrs);
      var label = (p.is_buy ? '买' : '卖') + String(p.type == null ? '' : p.type) + (p.is_sure ? '' : '?');
      var anchor = i <= 2 ? 'start' : (i >= n - 3 ? 'end' : 'middle');
      var lx = i <= 2 ? x - s : (i >= n - 3 ? x + s : x);
      var ly = p.is_buy ? ay + s * 1.6 + 11 : ay - s * 1.6 - 4;
      if (ly > CH_MAIN.b - 2) ly = CH_MAIN.b - 2;
      if (ly < CH_MAIN.t + 10) ly = CH_MAIN.t + 10;
      svgText(bspGroup, lx, ly, label, {fill: col, 'font-size': 10.5, 'font-weight': 700, 'text-anchor': anchor,
        'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round'});
    });

    /* 日期轴 */
    svgText(svg, PL, AXIS_Y, axisDate(view[0].date), {fill: '#a3a3a3', 'font-size': 10.5});
    svgText(svg, (PL + PR) / 2, AXIS_Y, axisDate(view[Math.floor(n / 2)].date), {fill: '#a3a3a3', 'font-size': 10.5, 'text-anchor': 'middle'});
    svgText(svg, PR, AXIS_Y, axisDate(view[n - 1].date), {fill: '#a3a3a3', 'font-size': 10.5, 'text-anchor': 'end'});

    /* 十字线 + 读数 */
    var crossX = svgEl(svg, 'line', {x1: 0, x2: 0, y1: CH_MAIN.t, y2: CH_MAIN.b, stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none'});
    var crossY = svgEl(svg, 'line', {x1: PL, x2: PR, y1: 0, y2: 0, stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none'});
    var crossTag = svgText(svg, PR + 6, 0, '', {fill: '#171717', 'font-size': 10.5, 'font-family': 'monospace', 'font-weight': 700, visibility: 'hidden', 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round', 'pointer-events': 'none'});

    var buyCnt = bsps.filter(function (p) { return p.is_buy; }).length;
    var sellCnt = bsps.length - buyCnt;
    function showBar(i) {
      var r = view[i], gi = off + i;
      var pc = gi > 0 ? rows[gi - 1].close : r.open;
      var pct = pc > 0 ? (r.close - pc) / pc * 100 : 0;
      var amp = pc > 0 ? (r.high - r.low) / pc * 100 : 0;
      var pcls = pct >= 0 ? 'up' : 'dn';
      readoutEl.innerHTML = rv('时间', esc(rdDate(r.date))) + rv('收', f2(r.close), pcls) +
        rv('涨跌', signPct(pct), pcls) + rv('开', f2(r.open)) + rv('高', f2(r.high)) + rv('低', f2(r.low)) +
        rv('振幅', amp.toFixed(2) + '%');
      legendEl.innerHTML = lg('#2563eb', '笔', bis.length) + lg('#e8a13a', '中枢', zss.length) +
        lg('#d92d20', '买点', buyCnt) + lg('#12805c', '卖点', sellCnt);
    }
    function cross(i) {
      var x = cx(i), yy = y(view[i].close);
      crossX.setAttribute('x1', x.toFixed(1)); crossX.setAttribute('x2', x.toFixed(1)); crossX.setAttribute('visibility', 'visible');
      crossY.setAttribute('y1', yy.toFixed(1)); crossY.setAttribute('y2', yy.toFixed(1)); crossY.setAttribute('visibility', 'visible');
      crossTag.setAttribute('y', (yy + 3.5).toFixed(1)); crossTag.textContent = f2(view[i].close); crossTag.setAttribute('visibility', 'visible');
    }
    function leave() {
      crossX.setAttribute('visibility', 'hidden'); crossY.setAttribute('visibility', 'hidden'); crossTag.setAttribute('visibility', 'hidden');
      showBar(n - 1);
    }
    function hover(px) {
      if (px < PL || px > PR) { leave(); return; }
      var i = Math.max(0, Math.min(n - 1, Math.floor((px - PL) / step)));
      showBar(i); cross(i);
    }
    showBar(n - 1);
    return {hover: hover, leave: leave};
  }

  /* ---------- 分时 chart (price + avg + prev close + volume) ---------- */
  function drawIntraday(svg, data) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var rows = data.rows, n = rows.length, pre = data.preClose;
    var slots = rows.map(function (r) { return intraSlot(r.t); });
    var maxSlot = 240;
    var xOf = function (s) { return PL + Math.max(0, Math.min(maxSlot, s)) / maxSlot * (PR - PL); };
    var hi = pre, lo = pre;
    rows.forEach(function (r) {
      if (r.price > hi) hi = r.price; if (r.price < lo) lo = r.price;
      if (r.avg > hi) hi = r.avg; if (r.avg < lo) lo = r.avg;
    });
    var dev = Math.max(Math.abs(hi - pre), Math.abs(lo - pre), pre * 0.005) * 1.08;
    var top = pre + dev, bot = pre - dev;
    var y = function (v) { return I_MAIN.t + (top - v) / (top - bot) * (I_MAIN.b - I_MAIN.t); };

    for (var k = 0; k <= 4; k++) {
      var pv = top - (top - bot) * k / 4, gy = y(pv), pctv = (pv - pre) / pre * 100;
      var attrs = {x1: PL, x2: PR, y1: gy.toFixed(1), y2: gy.toFixed(1), stroke: k === 2 ? '#c9c9c4' : '#efefec', 'stroke-width': 1};
      if (k === 2) attrs['stroke-dasharray'] = '4 3';
      svgEl(svg, 'line', attrs);
      if (k === 0 || k === 2 || k === 4) {
        svgText(svg, PR + 3, gy + 3.5, pv.toFixed(2), {fill: '#737373', 'font-size': 10, 'font-family': 'monospace'});
        svgText(svg, CW - 2, gy + 3.5, (pctv > 0 ? '+' : '') + pctv.toFixed(2) + '%',
          {fill: pctv > 0 ? '#d92d20' : (pctv < 0 ? '#12805c' : '#737373'), 'font-size': 9.5, 'font-family': 'monospace', 'text-anchor': 'end'});
      }
    }
    svgText(svg, PR - 4, y(pre) - 5, '昨收 ' + f2(pre), {fill: '#a3a3a3', 'font-size': 10, 'text-anchor': 'end'});

    var pd = '', ad = '';
    rows.forEach(function (r, i) {
      var x = xOf(slots[i]).toFixed(1);
      pd += (i ? 'L' : 'M') + x + ' ' + y(r.price).toFixed(1);
      ad += (i ? 'L' : 'M') + x + ' ' + y(r.avg).toFixed(1);
    });
    if (n) {
      var fx = xOf(slots[0]).toFixed(1), lx = xOf(slots[n - 1]).toFixed(1);
      svgEl(svg, 'path', {d: pd + 'L' + lx + ' ' + I_MAIN.b + 'L' + fx + ' ' + I_MAIN.b + 'Z', fill: '#2563eb', 'fill-opacity': 0.08});
      svgEl(svg, 'path', {d: pd, fill: 'none', stroke: '#2563eb', 'stroke-width': 1.6, 'stroke-linejoin': 'round'});
      svgEl(svg, 'path', {d: ad, fill: 'none', stroke: '#e8a13a', 'stroke-width': 1.4, 'stroke-linejoin': 'round'});
    }

    /* volume */
    svgEl(svg, 'line', {x1: PL, x2: PR, y1: I_VOL.b, y2: I_VOL.b, stroke: '#e2e2de', 'stroke-width': 1});
    var maxVol = Math.max.apply(null, rows.map(function (r) { return r.vol || 0; }).concat([1]));
    var vh = I_VOL.b - I_VOL.t;
    var vbw = Math.max(1, (PR - PL) / maxSlot * 0.7);
    rows.forEach(function (r, i) {
      var prevP = i ? rows[i - 1].price : pre;
      var h = Math.max(0.5, (r.vol || 0) / maxVol * vh);
      var x = xOf(slots[i]);
      svgEl(svg, 'rect', {x: (x - vbw / 2).toFixed(1), width: vbw.toFixed(1), y: (I_VOL.b - h).toFixed(1), height: h.toFixed(1),
        fill: r.price >= prevP ? '#d92d20' : '#12805c', opacity: 0.82});
    });
    svgText(svg, PL + 2, I_VOL.t + 10, 'VOL', {fill: '#a3a3a3', 'font-size': 10, 'letter-spacing': 0.5});
    svgText(svg, PR + 6, I_VOL.t + 10, fmtVol(maxVol), {fill: '#737373', 'font-size': 10, 'font-family': 'monospace'});
    svgText(svg, PR + 6, I_VOL.t + vh / 2 + 4, fmtVol(maxVol / 2), {fill: '#a3a3a3', 'font-size': 10, 'font-family': 'monospace'});

    svgText(svg, PL, AXIS_Y, '09:30', {fill: '#a3a3a3', 'font-size': 10.5});
    svgText(svg, xOf(120), AXIS_Y, '11:30/13:00', {fill: '#a3a3a3', 'font-size': 10.5, 'text-anchor': 'middle'});
    svgText(svg, PR, AXIS_Y, '15:00', {fill: '#a3a3a3', 'font-size': 10.5, 'text-anchor': 'end'});

    var crossX = svgEl(svg, 'line', {x1: 0, x2: 0, y1: I_MAIN.t, y2: I_VOL.b, stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none'});
    var crossY = svgEl(svg, 'line', {x1: PL, x2: PR, y1: 0, y2: 0, stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none'});
    var crossTag = svgText(svg, PR + 5, 0, '', {fill: '#171717', 'font-size': 10.5, 'font-family': 'monospace', 'font-weight': 700, visibility: 'hidden', 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round', 'pointer-events': 'none'});
    var crossPct = svgText(svg, CW - 3, 0, '', {fill: '#171717', 'font-size': 10.5, 'font-family': 'monospace', 'font-weight': 700, 'text-anchor': 'end', visibility: 'hidden', 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round', 'pointer-events': 'none'});

    function showBar(i) {
      var r = rows[i];
      var pct = pre > 0 ? (r.price - pre) / pre * 100 : 0;
      var pcls = pct >= 0 ? 'up' : 'dn';
      readoutEl.innerHTML = rv('时间', esc(data.shortDate + ' ' + fmtT(r.t))) + rv('价', f2(r.price), pcls) +
        rv('涨跌', signPct(pct), pcls) + rv('均价', f2(r.avg), r.avg >= pre ? 'up' : 'dn') +
        rv('量', fmtVol(r.vol)) + rv('额', fmtAmt(r.amt));
      legendEl.innerHTML = lg('#2563eb', '价格', f2(r.price)) + lg('#e8a13a', '均价', f2(r.avg)) + lg('#9a9a9a', '昨收', f2(pre));
    }
    function cross(i) {
      var r = rows[i], x = xOf(slots[i]), yy = y(r.price);
      var pct = pre > 0 ? (r.price - pre) / pre * 100 : 0;
      crossX.setAttribute('x1', x.toFixed(1)); crossX.setAttribute('x2', x.toFixed(1)); crossX.setAttribute('visibility', 'visible');
      crossY.setAttribute('y1', yy.toFixed(1)); crossY.setAttribute('y2', yy.toFixed(1)); crossY.setAttribute('visibility', 'visible');
      crossTag.setAttribute('y', (yy + 3.5).toFixed(1)); crossTag.textContent = f2(r.price); crossTag.setAttribute('visibility', 'visible');
      crossPct.setAttribute('y', (yy + 3.5).toFixed(1)); crossPct.textContent = signPct(pct);
      crossPct.setAttribute('fill', pct >= 0 ? '#d92d20' : '#12805c'); crossPct.setAttribute('visibility', 'visible');
    }
    function leave() {
      crossX.setAttribute('visibility', 'hidden'); crossY.setAttribute('visibility', 'hidden');
      crossTag.setAttribute('visibility', 'hidden'); crossPct.setAttribute('visibility', 'hidden');
      showBar(n - 1);
    }
    function hover(px) {
      if (px < PL - 2 || px > PR + 2) { leave(); return; }
      var best = 0, bd = Infinity;
      for (var i = 0; i < n; i++) { var dd = Math.abs(xOf(slots[i]) - px); if (dd < bd) { bd = dd; best = i; } }
      showBar(best); cross(best);
    }
    showBar(n - 1);
    return {hover: hover, leave: leave};
  }

  /* ---------- 筹码峰 UI 状态 ---------- */
  function hideCyqInfo() {
    if (!cyqInfoEl) return;
    cyqInfoEl.classList.remove('show');
    cyqInfoEl.innerHTML = '';
  }

  function showCyqInfo(res, msg) {
    if (!cyqInfoEl) return;
    cyqInfoEl.classList.add('show');
    if (!res) {
      cyqInfoEl.innerHTML = '<span class="k-cyq-msg">' + esc(msg || '筹码数据暂不可用（需东财换手率）') + '</span>';
      return;
    }
    var prof = (res.profitRatio * 100).toFixed(1);
    cyqInfoEl.innerHTML = '<span class="k-rv"><span class="lbl">获利</span><span class="v ' + (res.profitRatio >= 0.5 ? 'up' : 'dn') + '">' + prof + '%</span></span>' +
      '<span class="k-rv"><span class="lbl">均价</span><span class="v">' + res.avgCost.toFixed(2) + '</span></span>' +
      '<span class="k-rv"><span class="lbl">90%集中</span><span class="v">' + (res.concentration90 * 100).toFixed(1) + '%</span><span class="lbl" style="margin-left:4px">' + res.cost90Low.toFixed(2) + '–' + res.cost90High.toFixed(2) + '</span></span>';
  }

  /* 把东财换手率按日期对齐到当前 K 线 rows；覆盖率不足视为不可用 */
  function alignCyqTurns(rows, map) {
    if (!rows || !map || !rows.length) return null;
    var turns = new Array(rows.length);
    var matched = 0;
    for (var i = 0; i < rows.length; i++) {
      var d = String(rows[i].date || '').slice(0, 10);
      if (Object.prototype.hasOwnProperty.call(map, d)) { turns[i] = map[d]; matched++; }
      else turns[i] = null;
    }
    var start = Math.max(0, rows.length - CYQ_RANGE);
    var total = rows.length - start, cov = 0;
    for (var k = start; k < rows.length; k++) if (turns[k] != null) cov++;
    if (matched < 5 || cov < Math.min(total, 20) * 0.8) return null;
    return turns;
  }

  function requestCyq(code) {
    if (cyqMaps[code] || cyqLoading[code] || cyqFailed[code]) return;
    cyqLoading[code] = true;
    fetchCyqTurnover(code).then(function (data) {
      cyqLoading[code] = false;
      if (data) cyqMaps[code] = data;
      else cyqFailed[code] = true;
      if (isOpen() && state.code === code && state.rows &&
          (state.period === 'day' || state.period === 'week' || state.period === 'month')) redrawCurrentChart();
    });
  }

  /* 缠论视图的公共开关：主图 Tab 显隐、图注、按股票取缠论数据 */
  function setChanSource(loader) {
    chanLoader = typeof loader === 'function' ? loader : null;
    chanData = null; chanPending = null;
  }
  /* 当前股票在指定周期上的缠论级别数据；兼容旧版纯日K扁平结构（stock 直接带 bi/seg/zs/bsp） */
  function chanLevelData(period) {
    var s = state.chan;
    if (!s) return null;
    if (s.levels) {
      var lv = CHAN_LEVEL_BY_PERIOD[period];
      var d = lv ? s.levels[lv] : null;
      return (d && (d.bi || d.seg || d.zs || d.bsp)) ? d : null;
    }
    return (period === 'day' && (s.bi || s.seg || s.zs || s.bsp)) ? s : null;
  }
  function loadChanData() {
    if (chanData) return Promise.resolve(chanData);
    if (!chanLoader) return Promise.resolve(null);
    if (!chanPending) {
      chanPending = Promise.resolve().then(chanLoader).then(function (d) {
        if (d && d.stocks) chanData = d;
        chanPending = null;
        return chanData;
      }).catch(function () { chanPending = null; return null; });
    }
    return chanPending;
  }
  function syncChanForStock() {
    var code = state.code, seq = ++chanSeq;
    state.chan = null; state.chanSource = ''; state.chanDate = '';
    state.chanStatus = chanLoader ? 'loading' : 'none';
    if (!chanLoader && state.view === 'chan') state.view = 'k';
    updateViewTabs();
    if (!chanLoader) return;
    loadChanData().then(function (d) {
      if (seq !== chanSeq || !isOpen() || state.code !== code) return;
      var s = d && d.stocks ? d.stocks[code] || null : null;
      state.chan = s;
      state.chanSource = d && d.source ? String(d.source) : '';
      state.chanDate = d && d.date ? String(d.date) : '';
      state.chanStatus = s ? 'ready' : 'missing';
      if (state.view === 'chan') {
        if (!s) {
          /* 下一只没有缠论数据：回 K线视图，保留当前周期 */
          state.view = 'k';
          updateViewTabs();
          if (!loadingPeriod && (state.rows || state.intra)) redrawCurrentChart();
          return;
        }
        if (!chanLevelData(state.period)) {
          /* 当前周期没有该股缠论数据：有日K缠论就用日K，否则回 K线 */
          if (chanLevelData('day')) {
            loadPeriod(code, 'day');
            updateViewTabs();
            return;
          }
          state.view = 'k';
          updateViewTabs();
          if (!loadingPeriod && (state.rows || state.intra)) redrawCurrentChart();
          return;
        }
      }
      updateViewTabs();
      if (state.view === 'chan') {
        if (state.rows && !loadingPeriod) redrawCurrentChart();
        else if (!loadingPeriod) loadPeriod(code, state.period);
      } else if (state.period === 'day' && state.rows && !loadingPeriod) {
        /* 缠论数据晚于K线到达且处于日K：仅刷新 Tab，不重绘 */
      }
    });
  }
  function updateViewTabs() {
    if (!viewTabsEl) return;
    var has = state.chanStatus === 'ready' && !!state.chan;
    viewTabsEl.classList.toggle('show', has);
    viewTabEls.forEach(function (b) {
      var on = b.dataset.view === state.view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function showChanNote(show) {
    if (!chanNoteEl) return;
    chanNoteEl.classList.toggle('show', !!show);
    if (!show) { chanNoteEl.innerHTML = ''; return; }
    var lv = chanLevelData(state.period);
    var srcText = (lv && lv.source) ? String(lv.source) : state.chanSource;
    if (lv && lv.bars) srcText += ' · ' + lv.bars + '根';
    var src = srcText ? ' · <span class="k-chan-src">数据：' + esc(srcText) + (state.chanDate ? '（' + esc(state.chanDate) + '）' : '') + '</span>' : '';
    chanNoteEl.innerHTML = '<b>缠论主图 · ' + esc(periodLabel(state.period)) + '</b>：蓝线=笔，橙框=中枢，红=买点，绿=卖点（标类型）。' +
      '虚线/带?为未确认元素，会随新K线移动或消失，仅作结构观察，不作买卖依据。' + src;
  }

  /* 按当前 state 重绘主图（日K 默认带筹码峰；筹码数据到达后也走这里） */
  function redrawCurrentChart() {
    if (!isOpen()) return;
    if (state.view === 'chan') {
      hideCyqInfo();
      if (!state.chan) {
        while (bigSvg.firstChild) bigSvg.removeChild(bigSvg.firstChild);
        chartApi = null;
        showChanNote(true);
        if (state.chanStatus === 'loading') readoutEl.innerHTML = '<span class="lbl">缠论数据加载中…</span>';
        else readoutEl.innerHTML = '<span class="lbl">该股暂无缠论数据</span>';
        return;
      }
      var lv = chanLevelData(state.period);
      if (!lv) {
        /* 当前周期不支持缠论或该股无此级别数据：有日K缠论就切日K，否则回 K线 */
        if (state.period !== 'day' && chanLevelData('day')) { loadPeriod(state.code, 'day'); return; }
        state.view = 'k';
        updateViewTabs();
      } else {
        if (state.rows && !loadingPeriod) {
          showChanNote(true);
          chartApi = drawChan(bigSvg, state.rows, lv, state.period);
          return;
        }
        showChanNote(false);
        if (!loadingPeriod && state.code) loadPeriod(state.code, state.period);
        return;
      }
    }
    showChanNote(false);
    if (state.period === 'intra') {
      hideCyqInfo();
      if (state.intra) chartApi = drawIntraday(bigSvg, state.intra);
      return;
    }
    if (!state.rows) return;
    var cyq = null;
    if (state.period === 'day' || state.period === 'week' || state.period === 'month') {
      var code = state.code;
      var cdata = cyqMaps[code];
      if (cdata) {
        if (state.period === 'day') {
          var turns = alignCyqTurns(state.rows, cdata.map);
          cyq = turns ? {turns: turns} : {msg: '筹码数据暂不可用（需东财换手率）'};
        } else {
          /* 周/月K：复用同一份东财日K+换手率，按 bar.date 对齐到不晚于它的最后一个日K */
          cyq = (cdata.days && cdata.days.length >= 5) ? {days: cdata.days} : {msg: '筹码数据暂不可用（需东财换手率）'};
        }
      } else if (cyqFailed[code]) {
        cyq = {msg: '筹码数据暂不可用（需东财换手率）'};
      } else {
        /* 先画好K线，再异步拉东财换手率，到达后重绘画上筹码峰 */
        requestCyq(code);
        cyq = {msg: '筹码计算中…'};
      }
    } else {
      hideCyqInfo();
    }
    chartApi = drawKline(bigSvg, state.rows, state.period, cyq);
  }

  /* ---------- 弹窗 DOM / 事件 ---------- */
  function isOpen() {
    return !!(modal && modal.classList.contains('open'));
  }

  function setActiveTab(period) {
    tabEls.forEach(function (b) {
      var on = b.dataset.period === period;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
    loadSeq++;
    chanSeq++;
    chartApi = null;
    loadingPeriod = '';
  }

  function renderNav() {
    var n = state.list.length;
    var cur = state.list[state.index] || {name: state.name, code: state.code};
    modalTitle.textContent = cur.name;
    modalCode.textContent = cur.code;
    var multi = n > 1;
    navPrev.disabled = !multi;
    navNext.disabled = !multi;
    navPrev.classList.toggle('is-hidden', !multi);
    navNext.classList.toggle('is-hidden', !multi);
    modalCount.textContent = multi ? (state.index + 1) + ' / ' + n : '';
    modalCount.style.display = multi ? '' : 'none';
  }

  function stepStock(delta) {
    if (!isOpen()) return;
    var n = state.list.length;
    if (n < 2) return;
    state.index = ((state.index + delta) % n + n) % n;
    var s = state.list[state.index];
    state.name = s.name; state.code = s.code;
    renderNav();
    if (modalCard) modalCard.scrollTop = 0;
    syncChanForStock();
    loadPeriod(s.code, state.period || 'day');
  }

  async function loadPeriod(code, period) {
    var seq = ++loadSeq;
    chartApi = null;
    loadingPeriod = period;
    state.period = period;
    state.rows = null;
    state.intra = null;
    setActiveTab(period);
    hideCyqInfo();
    showChanNote(false);
    readoutEl.innerHTML = '<span class="lbl">加载中…</span>';
    legendEl.innerHTML = '';
    while (bigSvg.firstChild) bigSvg.removeChild(bigSvg.firstChild);
    var data = await fetchPeriod(code, period);
    if (seq !== loadSeq || !isOpen()) return;
    loadingPeriod = '';
    if (!data || (data.kind === 'intra' ? !(data.rows && data.rows.length) : !(data.rows && data.rows.length >= 5))) {
      readoutEl.innerHTML = '<span class="lbl">' + esc(periodLabel(period)) + ' 数据加载失败，点击当前周期标签重试</span>';
      return;
    }
    if (data.kind === 'intra') {
      state.intra = data;
      state.rows = null;
      hideCyqInfo();
      chartApi = drawIntraday(bigSvg, data);
    } else {
      state.rows = data.rows;
      state.intra = null;
      redrawCurrentChart();
    }
  }

  function svgXOfEvent(clientX) {
    var rect = bigSvg.getBoundingClientRect();
    if (!rect.width) return -1;
    return (clientX - rect.left) / rect.width * CW;
  }

  function onKeydown(e) {
    if (e.key === 'Escape') { if (isOpen()) closeModal(); return; }
    if (!isOpen()) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
    if (state.list.length < 2) return;
    e.preventDefault();
    stepStock(e.key === 'ArrowLeft' ? -1 : 1);
  }

  function ensureModal() {
    if (modal) return;

    if (!document.getElementById(STYLE_ID)) {
      var st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    }

    modal = document.createElement('div');
    modal.className = 'k-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = '<div class="k-modal-card">' +
      '<div class="k-modal-head">' +
      '<div class="k-modal-nav">' +
      '<button class="k-nav-btn k-nav-prev" type="button" aria-label="上一只股票" title="上一只（←）">‹</button>' +
      '<div class="k-modal-id"><span class="k-modal-title"></span><span class="k-modal-meta"><span class="k-modal-code"></span><span class="k-modal-count"></span></span></div>' +
      '<button class="k-nav-btn k-nav-next" type="button" aria-label="下一只股票" title="下一只（→）">›</button>' +
      '</div>' +
      '<button class="k-modal-close" type="button" aria-label="关闭">&times;</button></div>' +
      '<div class="k-view-tabs" role="tablist" aria-label="主图类型">' +
      '<button class="k-tab on" type="button" role="tab" data-view="k" aria-selected="true">K线</button>' +
      '<button class="k-tab" type="button" role="tab" data-view="chan" aria-selected="false">缠论</button>' +
      '</div>' +
      '<div class="k-modal-tabs" role="tablist">' +
      PERIODS.map(function (p) { return '<button class="k-tab" type="button" role="tab" data-period="' + p.id + '">' + p.label + '</button>'; }).join('') +
      '</div>' +
      '<div class="k-modal-readout"></div>' +
      '<div class="k-modal-legend"></div>' +
      '<div class="k-modal-cyq"></div>' +
      '<div class="k-chart-wrap"><svg class="big-k" viewBox="0 0 960 600" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg></div>' +
      '<div class="k-chan-note"></div>' +
      '<div class="k-modal-note">分时：腾讯（最新交易日 1 分钟） · 1–60分：新浪（不复权） · 日/周/月K：腾讯 / 东方财富，日K再兜底新浪（前复权） · 移动鼠标或手指拖动查看对应时点 · 日/周/月K筹码峰：东方财富日K+换手率本地推演（120日窗口）</div>' +
      '</div>';
    (document.body || document.documentElement).appendChild(modal);

    modalCard = modal.querySelector('.k-modal-card');
    modalTitle = modal.querySelector('.k-modal-title');
    modalCode = modal.querySelector('.k-modal-code');
    modalCount = modal.querySelector('.k-modal-count');
    navPrev = modal.querySelector('.k-nav-prev');
    navNext = modal.querySelector('.k-nav-next');
    readoutEl = modal.querySelector('.k-modal-readout');
    legendEl = modal.querySelector('.k-modal-legend');
    cyqInfoEl = modal.querySelector('.k-modal-cyq');
    bigSvg = modal.querySelector('.big-k');
    tabEls = Array.prototype.slice.call(modal.querySelectorAll('.k-modal-tabs .k-tab'));
    viewTabsEl = modal.querySelector('.k-view-tabs');
    viewTabEls = Array.prototype.slice.call(modal.querySelectorAll('.k-view-tabs .k-tab'));
    chanNoteEl = modal.querySelector('.k-chan-note');

    modal.querySelector('.k-modal-close').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', onKeydown);
    navPrev.addEventListener('click', function () { stepStock(-1); });
    navNext.addEventListener('click', function () { stepStock(1); });

    tabEls.forEach(function (b) {
      b.addEventListener('click', function () {
        if (!state.code) return;
        var p = b.dataset.period;
        /* 缠论视图下：日K/周K/30分/5分且该股有该级别数据 -> 留在缠论并重绘；
           分时/1分/15分/60分/月K（或不支持/无数据）-> 自动切回普通 K线并显示该周期 */
        var fromChan = state.view === 'chan';
        if (fromChan && !chanLevelData(p)) { state.view = 'k'; updateViewTabs(); }
        /* 当前周期已加载/加载中不重复请求；上次加载失败时再点当前标签即重试 */
        if (p === state.period && (chartApi || loadingPeriod === p)) {
          if (fromChan && !loadingPeriod) redrawCurrentChart();
          return;
        }
        if (fromChan && loadingPeriod === p) return;
        loadPeriod(state.code, p);
      });
    });

    /* 主图 Tab：K线（默认，原有多周期+筹码峰）/ 缠论（独立缠论主图，支持日K/周K/30分/5分） */
    viewTabEls.forEach(function (b) {
      b.addEventListener('click', function () {
        if (!state.code) return;
        var v = b.dataset.view;
        if (v === state.view) return;
        if (v === 'chan') {
          if (!state.chan) return;
          state.view = 'chan';
          updateViewTabs();
          if (!chanLevelData(state.period)) {
            /* 当前在分时/1分/15分/60分/月K：切到默认日K并高亮日K */
            if (!chanLevelData('day')) { state.view = 'k'; updateViewTabs(); return; }
            loadPeriod(state.code, 'day');
            return;
          }
          if (state.rows && !loadingPeriod) redrawCurrentChart();
          else if (!loadingPeriod) loadPeriod(state.code, state.period);
        } else {
          state.view = 'k';
          updateViewTabs();
          if (loadingPeriod) return;
          if (state.rows || state.intra) redrawCurrentChart();
          else loadPeriod(state.code, state.period || 'day');
        }
      });
    });

    bigSvg.addEventListener('mousemove', function (e) { if (chartApi) chartApi.hover(svgXOfEvent(e.clientX)); });
    bigSvg.addEventListener('mouseleave', function () { if (chartApi) chartApi.leave(); });
    bigSvg.addEventListener('touchstart', function (e) {
      if (chartApi && e.touches && e.touches[0]) chartApi.hover(svgXOfEvent(e.touches[0].clientX));
    }, {passive: true});
    bigSvg.addEventListener('touchmove', function (e) {
      if (chartApi && e.touches && e.touches[0]) {
        chartApi.hover(svgXOfEvent(e.touches[0].clientX));
        if (e.cancelable) e.preventDefault();
      }
    }, {passive: false});
  }

  function openModal(opts) {
    opts = opts || {};
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', function () { openModal(opts); });
      return;
    }
    ensureModal();

    var name = opts.name == null ? '' : String(opts.name);
    var code = opts.code == null ? '' : String(opts.code);
    var list = [];
    if (Array.isArray(opts.list)) {
      opts.list.forEach(function (it) {
        if (!it) return;
        var c = it.code == null ? '' : String(it.code).trim();
        if (!c) return;
        list.push({name: it.name == null ? '' : String(it.name).trim(), code: c});
      });
    }
    if (!list.length) list = [{name: name, code: code}];

    var idx = -1;
    if (typeof opts.index === 'number' && isFinite(opts.index)) {
      var k = Math.floor(opts.index);
      if (k >= 0 && k < list.length) idx = k;
    }
    if (idx < 0 && code) {
      for (var i = 0; i < list.length; i++) { if (list[i].code === code) { idx = i; break; } }
    }
    if (idx < 0) idx = 0;

    var cur = list[idx];
    state.list = list;
    state.index = idx;
    state.name = cur.name || name;
    state.code = cur.code || code;
    /* 重新打开弹窗时清掉上次的失败标记，给东财换手率一次重试机会（原筹码按钮已移除） */
    if (cyqFailed[state.code]) delete cyqFailed[state.code];
    var period = (opts.period && PERIOD_IDS.indexOf(opts.period) >= 0) ? opts.period : 'day';
    state.period = period;
    state.view = 'k';

    renderNav();
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    if (modalCard) modalCard.scrollTop = 0;
    syncChanForStock();
    loadPeriod(state.code, period);
  }

  window.TLKlineModal = {
    open: openModal,
    close: closeModal,
    isOpen: isOpen,
    setChanSource: setChanSource
  };
})(window, document);

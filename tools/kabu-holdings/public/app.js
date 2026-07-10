// kabu-holdings フロントエンド
// サーバーの SSE (/api/stream) から建玉一覧と時価PUSHを受け取り、タイル/リストを描画する。

'use strict';

// ---------------------------------------------------------------- 状態

const state = {
  rows: [],                 // サーバーから受け取った建玉 (個別)
  boards: new Map(),        // "symbol@exchange" -> {price, time, changeStatus, prevClose, change, changePer}
  fetchedAt: null,
  product: localStorage.getItem('kabu.product') || 'all',   // all | stock | margin
  view: localStorage.getItem('kabu.view') || 'tiles',       // tiles | list
  agg: localStorage.getItem('kabu.agg') || 'agg',           // agg | individual
  sort: { key: 'symbol', dir: 1 },
  status: null,
  flash: new Map(),         // boardKey -> {dir: 1|-1, ts}
};

const $ = (sel) => document.querySelector(sel);

// ---------------------------------------------------------------- 数値ヘルパー

const dirOf = (row) => (row.side === '売' ? -1 : 1);

// 重複上場銘柄が混ざらないよう、boardはサーバーと同じ「銘柄@市場」キーで引く
const boardKeyOf = (row) => `${row.symbol}@${row.boardExchange ?? 1}`;
const boardOf = (row) => state.boards.get(boardKeyOf(row));

function livePrice(row) {
  return boardOf(row)?.price ?? row.snapPrice;
}

// サーバー取得時点の評価値に、その後の値動き分を上乗せする
function livePL(row) {
  const lp = livePrice(row);
  if (row.profitLoss == null || row.snapPrice == null || lp == null) return row.profitLoss;
  return row.profitLoss + (lp - row.snapPrice) * row.qty * dirOf(row);
}

function liveValuation(row) {
  const lp = livePrice(row);
  if (row.valuation == null || row.snapPrice == null || lp == null) return row.valuation;
  return row.valuation + (lp - row.snapPrice) * row.qty;
}

function livePLRate(row) {
  const pl = livePL(row);
  const cost = row.price != null && row.qty ? row.price * row.qty : null;
  return pl != null && cost ? (pl / cost) * 100 : row.profitLossRate;
}

function dayChange(row) {
  const b = boardOf(row);
  const lp = livePrice(row);
  if (b?.change != null) return b.change;
  if (b?.prevClose != null && lp != null) return lp - b.prevClose;
  return null;
}

function dayChangePer(row) {
  const b = boardOf(row);
  if (b?.changePer != null) return b.changePer;
  const c = dayChange(row);
  return c != null && b?.prevClose ? (c / b.prevClose) * 100 : null;
}

function fmt(v, { sign = false, digits = null } = {}) {
  if (v == null || Number.isNaN(v)) return '--';
  const opts = digits != null
    ? { minimumFractionDigits: digits, maximumFractionDigits: digits }
    : { maximumFractionDigits: 4 };
  const s = Math.abs(v).toLocaleString('ja-JP', opts);
  if (v < 0) return '-' + s;
  return (sign && v > 0 ? '+' : '') + s;
}

function signClass(v) {
  if (v == null) return 'flat';
  return v > 0 ? 'pos' : v < 0 ? 'neg' : 'flat';
}

function arrowOf(boardKey) {
  const b = state.boards.get(boardKey);
  const st = b?.changeStatus;
  if (st === '0057') return { ch: '↑', cls: 'up' };
  if (st === '0058') return { ch: '↓', cls: 'down' };
  if (st === '0056') return { ch: '→', cls: 'flat' };
  const f = state.flash.get(boardKey);
  if (f) return f.dir > 0 ? { ch: '↑', cls: 'up' } : { ch: '↓', cls: 'down' };
  return { ch: '→', cls: 'flat' };
}

function timeOf(boardKey) {
  const t = state.boards.get(boardKey)?.time;
  if (!t) return '';
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const pad = (n) => String(n).padStart(2, '0');

function fmtDay(yyyymmdd) {
  if (!yyyymmdd) return '';
  const s = String(yyyymmdd);
  return s.length === 8 ? `${s.slice(0, 4)}/${s.slice(4, 6)}/${s.slice(6, 8)}` : s;
}

// ---------------------------------------------------------------- 行の絞り込み・集計

function filteredRows() {
  if (state.product === 'all') return state.rows;
  return state.rows.filter((r) => r.product === state.product);
}

// 一括表示: 商品×銘柄×市場×売買 で合算し、単価は加重平均
function aggregateRows(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.product}|${boardKeyOf(r)}|${r.side}`;
    if (!groups.has(key)) {
      groups.set(key, { ...r, id: key, executionDay: null, _costSum: 0, _plSum: 0, _valSum: 0, _snapOk: true, qty: 0, holdQty: 0 });
    }
    const g = groups.get(key);
    g.qty += r.qty ?? 0;
    g.holdQty += r.holdQty ?? 0;
    g._costSum += (r.price ?? 0) * (r.qty ?? 0);
    g._plSum += r.profitLoss ?? 0;
    g._valSum += r.valuation ?? 0;
    if (r.profitLoss == null || r.valuation == null || r.snapPrice == null) g._snapOk = false;
    if (g.marginTerm !== r.marginTerm) g.marginTerm = '－';
    if (g.accountType !== r.accountType) g.accountType = '－';
  }
  return [...groups.values()].map((g) => ({
    ...g,
    price: g.qty ? round(g._costSum / g.qty, 4) : null,
    profitLoss: g._snapOk ? g._plSum : null,
    valuation: g._snapOk ? g._valSum : null,
    profitLossRate: g._snapOk && g._costSum ? (g._plSum / g._costSum) * 100 : null,
  }));
}

// タイル: 銘柄(×市場)ごとに合算 (売買・商品をまたいで損益を合計)
function tileGroups(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = boardKeyOf(r);
    if (!groups.has(key)) groups.set(key, { key, symbol: r.symbol, name: r.name, rows: [] });
    groups.get(key).rows.push(r);
  }
  return [...groups.values()].sort((a, b) => a.symbol.localeCompare(b.symbol, 'ja'));
}

const round = (v, d) => { const k = 10 ** d; return Math.round(v * k) / k; };

// ---------------------------------------------------------------- 描画

function render() {
  const rows = filteredRows();
  $('#emptyMsg').hidden = rows.length > 0;

  if (state.view === 'tiles') {
    $('#tilesView').hidden = false;
    $('#listView').hidden = true;
    renderTiles(rows);
  } else {
    $('#tilesView').hidden = true;
    $('#listView').hidden = false;
    renderList(rows);
  }
  renderTotals();
}

function renderTiles(rows) {
  const now = Date.now();
  const html = tileGroups(rows).map((g) => {
    const symbol = g.symbol;
    const lp = livePrice(g.rows[0]);
    const pl = g.rows.some((r) => livePL(r) == null) ? null : g.rows.reduce((s, r) => s + livePL(r), 0);
    const chg = dayChange(g.rows[0]);
    const chgPer = dayChangePer(g.rows[0]);
    const arrow = arrowOf(g.key);
    const f = state.flash.get(g.key);
    const flashCls = f && now - f.ts < 700 ? (f.dir > 0 ? 'flash-up' : 'flash-down') : '';
    const tone = chg == null ? '' : chg > 0 ? 'up' : chg < 0 ? 'down' : '';
    return `<div class="tile ${tone} ${flashCls}" data-symbol="${esc(symbol)}">
      <div class="head"><span class="code">${esc(symbol)}</span><span class="time">${timeOf(g.key)}</span></div>
      <div class="name" title="${esc(g.name)}">${esc(g.name)}</div>
      <div class="price-row">
        <span class="price">${fmt(lp)}</span>
        <span class="arrow ${arrow.cls}">${arrow.ch}</span>
      </div>
      <div class="foot">
        <span class="${signClass(pl)}">${fmt(pl, { sign: true })}</span>
        <span class="${signClass(chgPer)}">${chgPer == null ? '--' : fmt(chgPer, { sign: true, digits: 2 }) + '%'}</span>
      </div>
    </div>`;
  }).join('');
  $('#tiles').innerHTML = html;
}

const SORT_GETTERS = {
  symbol: (r) => r.symbol,
  name: (r) => r.name,
  exchangeName: (r) => r.exchangeName,
  side: (r) => r.side,
  marginTerm: (r) => r.marginTerm,
  accountType: (r) => r.accountType,
  qty: (r) => r.qty,
  price: (r) => r.price,
  livePrice,
  change: dayChange,
  changePer: dayChangePer,
  liveValuation,
  livePL,
  livePLRate,
};

function renderList(rows) {
  const list = state.agg === 'agg' ? aggregateRows(rows) : [...rows];
  const get = SORT_GETTERS[state.sort.key] ?? SORT_GETTERS.symbol;
  list.sort((a, b) => {
    const va = get(a), vb = get(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    const c = typeof va === 'string' ? va.localeCompare(vb, 'ja') : va - vb;
    return c * state.sort.dir;
  });

  const now = Date.now();
  $('#posBody').innerHTML = list.map((r) => {
    const lp = livePrice(r);
    const pl = livePL(r);
    const chg = dayChange(r);
    const chgPer = dayChangePer(r);
    const rate = livePLRate(r);
    const arrow = arrowOf(boardKeyOf(r));
    const f = state.flash.get(boardKeyOf(r));
    const flashCls = f && now - f.ts < 700 ? (f.dir > 0 ? 'flash-up' : 'flash-down') : '';
    return `<tr data-symbol="${esc(r.symbol)}">
      <td>${esc(r.symbol)}</td>
      <td class="left">${esc(r.name)}</td>
      <td>${esc(r.exchangeName)}</td>
      <td class="${r.side === '売' ? 'side-sell' : 'side-buy'}">${r.product === 'margin' ? r.side + '建' : '現物' + (r.side === '売' ? '売' : '')}</td>
      <td>${esc(r.marginTerm) || '－'}</td>
      <td>${esc(r.accountType) || '－'}</td>
      <td class="num">${fmt(r.qty)}</td>
      <td class="num">${fmt(r.price)}</td>
      <td class="num ${signClass(chg)} ${flashCls}">${fmt(lp)} <span class="arrow ${arrow.cls}">${arrow.ch}</span></td>
      <td class="num ${signClass(chg)}">${fmt(chg, { sign: true })}</td>
      <td class="num ${signClass(chgPer)}">${chgPer == null ? '--' : fmt(chgPer, { sign: true, digits: 2 }) + '%'}</td>
      <td class="num">${fmt(liveValuation(r))}</td>
      <td class="num ${signClass(pl)}">${fmt(pl, { sign: true })}</td>
      <td class="num ${signClass(rate)}">${rate == null ? '--' : fmt(rate, { sign: true, digits: 2 }) + '%'}</td>
    </tr>`;
  }).join('');

  // ソート中の列見出しに ▲▼ を付ける
  for (const th of document.querySelectorAll('#posTable thead th')) {
    const base = th.textContent.replace(/ [▲▼]$/, '');
    const sorted = th.dataset.sort === state.sort.key;
    th.classList.toggle('sorted', sorted);
    th.textContent = sorted ? `${base} ${state.sort.dir > 0 ? '▲' : '▼'}` : base;
  }
}

function renderTotals() {
  const products = [['stock', '現物'], ['margin', '信用']];
  const rowsHtml = [];
  for (const [product, label] of products) {
    const rows = state.rows.filter((r) => r.product === product);
    if (!rows.length) continue;
    const cost = rows.reduce((s, r) => s + (r.price ?? 0) * (r.qty ?? 0), 0);
    const val = rows.some((r) => liveValuation(r) == null) ? null : rows.reduce((s, r) => s + liveValuation(r), 0);
    const pl = rows.some((r) => livePL(r) == null) ? null : rows.reduce((s, r) => s + livePL(r), 0);
    const plRate = pl != null && cost ? (pl / cost) * 100 : null;
    let dc = 0, dcBase = 0, dcOk = true;
    for (const r of rows) {
      const b = boardOf(r);
      const lp = livePrice(r);
      if (b?.prevClose == null || lp == null) { dcOk = false; break; }
      dc += (lp - b.prevClose) * r.qty * dirOf(r);
      dcBase += b.prevClose * r.qty;
    }
    const dayChg = dcOk ? dc : null;
    const dayChgPer = dcOk && dcBase ? (dc / dcBase) * 100 : null;
    rowsHtml.push(`<tr>
      <td class="left label">${label}</td>
      <td class="num">${fmt(Math.round(cost))}</td>
      <td class="num">${fmt(val)}</td>
      <td class="num ${signClass(pl)}">${fmt(pl, { sign: true })}${plRate == null ? '' : ` (${fmt(plRate, { sign: true, digits: 2 })}%)`}</td>
      <td class="num ${signClass(dayChg)}">${fmt(dayChg, { sign: true })}${dayChgPer == null ? '' : ` (${fmt(dayChgPer, { sign: true, digits: 2 })}%)`}</td>
    </tr>`);
  }
  $('#totalsBody').innerHTML = rowsHtml.join('') || '<tr><td class="left label">--</td><td class="num">--</td><td class="num">--</td><td class="num">--</td><td class="num">--</td></tr>';
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// 描画は requestAnimationFrame でまとめる (PUSHが連続しても1フレーム1回)
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; render(); });
}

// ---------------------------------------------------------------- 接続状態表示

function renderStatus() {
  const st = state.status;
  const badge = $('#connBadge');
  if (!st) { badge.className = 'conn down'; badge.textContent = '未接続'; }
  else if (st.push) {
    badge.className = st.mock ? 'conn mock' : 'conn push';
    badge.textContent = st.mock ? 'デモ配信中' : 'PUSH配信中';
  } else if (st.polling) {
    badge.className = 'conn poll';
    badge.textContent = 'ポーリング中';
  } else {
    badge.className = 'conn down';
    badge.textContent = '未接続';
  }
  const err = st?.error;
  $('#errorBanner').hidden = !err;
  if (err) $('#errorText').textContent = err;
}

function markUpdated() {
  const d = new Date();
  $('#updatedAt').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// ---------------------------------------------------------------- CSVエクスポート

function exportCsv() {
  const rows = filteredRows();
  const list = state.view === 'list' && state.agg === 'agg' ? aggregateRows(rows) : rows;
  const header = ['商品', 'コード', '銘柄名', '市場', '売買', '期限', '預り区分', '数量',
    '建単価・取得単価', '現在値', '前日比', '前日比率(%)', '評価額', '評価損益', '評価損益率(%)', '約定日', '現在値時刻'];
  const lines = [header];
  for (const r of list) {
    const chgPer = dayChangePer(r);
    const rate = livePLRate(r);
    lines.push([
      r.product === 'margin' ? '信用' : '現物',
      r.symbol,
      r.name,
      r.exchangeName,
      r.product === 'margin' ? r.side + '建' : '現物' + (r.side === '売' ? '売' : ''),
      r.marginTerm || '',
      r.accountType || '',
      r.qty ?? '',
      r.price ?? '',
      livePrice(r) ?? '',
      dayChange(r) ?? '',
      chgPer == null ? '' : round(chgPer, 2),
      liveValuation(r) ?? '',
      livePL(r) ?? '',
      rate == null ? '' : round(rate, 2),
      fmtDay(r.executionDay),
      boardOf(r)?.time ?? '',
    ]);
  }
  // 先頭にBOMを付けるとExcelがUTF-8として開いてくれる
  const csv = '﻿' + lines.map((cols) => cols.map(csvField).join(',')).join('\r\n') + '\r\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  const d = new Date();
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const tabName = { all: 'すべて', stock: '現物', margin: '信用' }[state.product];
  a.href = URL.createObjectURL(blob);
  a.download = `保有証券_${tabName}_${stamp}.csv`;
  document.body.appendChild(a); // download属性はDOM上の要素でないと無視するブラウザがある
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function csvField(v) {
  let s = String(v ?? '');
  // Excel数式インジェクション対策: API由来の文字列が = + - @ 等で始まる場合は無害化する (数値列は対象外)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

// ---------------------------------------------------------------- イベント配線

function bindTabs(sel, dataKey, apply) {
  const nav = $(sel);
  nav.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    for (const b of nav.querySelectorAll('button')) b.classList.toggle('active', b === btn);
    apply(btn.dataset[dataKey]);
    scheduleRender();
  });
  // 保存済みの選択を復元
  const saved = nav.querySelector(`button[data-${dataKey.toLowerCase()}="${state[dataKey]}"]`);
  if (saved) for (const b of nav.querySelectorAll('button')) b.classList.toggle('active', b === saved);
}

bindTabs('#productTabs', 'product', (v) => { state.product = v; localStorage.setItem('kabu.product', v); });
bindTabs('#viewTabs', 'view', (v) => { state.view = v; localStorage.setItem('kabu.view', v); });
bindTabs('#aggTabs', 'agg', (v) => { state.agg = v; localStorage.setItem('kabu.agg', v); });

$('#posTable thead').addEventListener('click', (e) => {
  const th = e.target.closest('th');
  if (!th?.dataset.sort) return;
  if (state.sort.key === th.dataset.sort) state.sort.dir *= -1;
  else state.sort = { key: th.dataset.sort, dir: 1 };
  scheduleRender();
});

$('#csvBtn').addEventListener('click', exportCsv);

$('#refreshBtn').addEventListener('click', async () => {
  try { await fetch('/api/refresh', { method: 'POST' }); } catch { /* SSEのstatusで通知される */ }
});

$('#colorModeBtn').addEventListener('click', () => {
  const us = document.body.classList.toggle('color-us');
  document.body.classList.toggle('color-jp', !us);
  localStorage.setItem('kabu.colorMode', us ? 'us' : 'jp');
});
if (localStorage.getItem('kabu.colorMode') === 'us') {
  document.body.classList.remove('color-jp');
  document.body.classList.add('color-us');
}

// ---------------------------------------------------------------- SSE 接続

function connect() {
  const es = new EventSource('/api/stream');

  es.addEventListener('positions', (e) => {
    const data = JSON.parse(e.data);
    state.rows = data.rows.map(({ board, ...row }) => row);
    state.fetchedAt = data.fetchedAt;
    // サーバー側キャッシュを正とする。board が無い銘柄はこちらのキャッシュも捨てる
    // (サーバー再起動・登録替え後に、古い価格が新しい snapPrice より優先されるのを防ぐ)
    for (const r of data.rows) {
      const key = boardKeyOf(r);
      if (r.board) state.boards.set(key, r.board);
      else state.boards.delete(key);
    }
    markUpdated();
    scheduleRender();
  });

  es.addEventListener('price', (e) => {
    const b = JSON.parse(e.data);
    const key = b.key ?? `${b.symbol}@1`;
    const prev = state.boards.get(key);
    if (prev?.price != null && b.price != null && b.price !== prev.price) {
      state.flash.set(key, { dir: b.price > prev.price ? 1 : -1, ts: Date.now() });
    }
    state.boards.set(key, b);
    markUpdated();
    scheduleRender();
  });

  es.addEventListener('status', (e) => {
    state.status = JSON.parse(e.data);
    renderStatus();
  });

  es.onerror = () => {
    // EventSource は自動再接続する。切断中はバッジだけ変える。
    state.status = null;
    renderStatus();
  };
}

connect();
render();
renderStatus();

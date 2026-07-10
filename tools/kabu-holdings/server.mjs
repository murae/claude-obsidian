#!/usr/bin/env node
// kabu-holdings — Kabuステーション API (kabusapi) の保有証券をブラウザに一覧表示するローカルサーバー
//
// 依存パッケージなし (Node.js 22+ の標準機能のみ)。
//   node server.mjs            … 本番 (localhost:18080) に接続
//   node server.mjs --test     … 検証環境 (localhost:18081) に接続
//   node server.mjs --mock     … Kabuステーション不要のデモモード
//
// APIパスワードは環境変数 KABU_API_PASSWORD か、このディレクトリの .env で渡す。

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------------------------------------------------------------- 設定

function parseArgs(argv) {
  const args = { port: 8710, host: '127.0.0.1', mock: false, test: false,
    poll: false, keepRegister: false, positionsInterval: 30, apiBase: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '--mock': args.mock = true; break;
      case '--test': args.test = true; break;
      case '--poll': args.poll = true; break;
      case '--keep-register': args.keepRegister = true; break;
      case '--port': args.port = intArg(argv[++i], args.port); break;
      case '--host': args.host = String(argv[++i]); break;
      case '--api-base': args.apiBase = String(argv[++i]); break;
      case '--positions-interval': args.positionsInterval = Math.max(5, intArg(argv[++i], 30)); break;
      case '--help': case '-h':
        console.log(`使い方: node server.mjs [オプション]
  --port <n>                このサーバーのポート (既定 8710)
  --host <addr>             バインド先 (既定 127.0.0.1 / ローカル限定)
  --test                    kabusapi 検証環境 (18081) に接続
  --mock                    デモモード (Kabuステーション不要・擬似データ)
  --poll                    PUSH配信を使わず REST ポーリングで更新
  --keep-register           起動時に unregister/all を発行しない
  --positions-interval <s>  建玉一覧の再取得間隔 秒 (既定 30)
  --api-base <url>          kabusapi の URL を直接指定 (上級者向け)`);
        process.exit(0);
    }
  }
  return args;
}

// 数値オプションの検証 (NaN が Math.max を貫通して密ループになるのを防ぐ)
function intArg(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function loadDotEnv(dir) {
  const file = path.join(dir, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const args = parseArgs(process.argv);
loadDotEnv(__dirname);

// ---------------------------------------------------------------- kabusapi クライアント

class ApiError extends Error {
  constructor(message, status, body) { super(message); this.status = status; this.body = body; }
}

class KabusApi {
  constructor({ baseHttp, baseWs, password }) {
    this.baseHttp = baseHttp;
    this.baseWs = baseWs;
    this.password = password;
    this.token = null;
  }

  async ensureToken(force = false) {
    if (this.token && !force) return this.token;
    if (!this.password) {
      throw new ApiError('APIパスワードが未設定です。環境変数 KABU_API_PASSWORD か .env で設定してください。', 0, null);
    }
    // 新トークン発行は旧トークンを無効化するため、同時発行しないよう1つのPromiseに束ねる
    if (!this._tokenPromise) {
      this._tokenPromise = (async () => {
        const res = await this.fetch(`${this.baseHttp}/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ APIPassword: this.password }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.Token) {
          throw new ApiError(`トークン発行に失敗しました (HTTP ${res.status}) ${body.Message ?? ''}`.trim(), res.status, body);
        }
        this.token = body.Token;
        return this.token;
      })().finally(() => { this._tokenPromise = null; });
    }
    return this._tokenPromise;
  }

  // 接続失敗 ("fetch failed") を、原因の分かるメッセージに変換する
  async fetch(url, opts) {
    try {
      return await fetch(url, opts);
    } catch (e) {
      throw new ApiError(`kabusapi (${this.baseHttp}) に接続できません。Kabuステーションが起動しているか確認してください。`, 0, null);
    }
  }

  async request(pathname, { method = 'GET', body } = {}, allowRetry = true) {
    const token = await this.ensureToken();
    const headers = { 'X-API-KEY': token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await this.fetch(`${this.baseHttp}${pathname}`, {
      method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && allowRetry) {
      // トークン失効 (Kabuステーション再起動・他アプリでの再発行) → 再取得して1回だけリトライ。
      // 並行リクエストが既に再発行済みならそれを使う (自分で再発行し直すと新トークンを無効化してしまう)
      if (this.token === token) this.token = null;
      return this.request(pathname, { method, body }, false);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ApiError(`kabusapi ${method} ${pathname} が失敗 (HTTP ${res.status}) ${data?.Message ?? ''}`.trim(), res.status, data);
    }
    return data;
  }

  positions(product = 0) { return this.request(`/positions?product=${product}&addinfo=true`); }
  board(symbol, exchange) { return this.request(`/board/${symbol}@${exchange}`); }
  register(list) { return this.request('/register', { method: 'PUT', body: { Symbols: list } }); }
  unregisterAll() { return this.request('/unregister/all', { method: 'PUT' }); }
}

// ---------------------------------------------------------------- 建玉の正規化

const ACCOUNT_TYPE = { 2: '一般', 4: '特定', 12: '法人' };
const EXCHANGE_NAME = { 1: '東証', 3: '名証', 5: '福証', 6: '札証', 9: 'SOR', 27: '東証+', 2: '日通し', 23: '日中', 24: '夜間' };
const MARGIN_TERM = { 1: '6ヵ月', 2: '無期限', 3: 'デイトレ' };

// SOR(9)・東証+(27) で約定した建玉の時価は東証(1)の板で取得する (boardはSOR非対応)
function boardExchangeOf(exchange) {
  return exchange === 9 || exchange === 27 ? 1 : (exchange ?? 1);
}

function normalizePositions(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((p, i) => {
    const isMargin = p.MarginTradeType != null;
    const qty = num(p.LeavesQty);
    const price = num(p.Price);
    return {
      id: p.ExecutionID || `pos-${p.Symbol}-${i}`,
      product: isMargin ? 'margin' : 'stock',
      symbol: String(p.Symbol ?? ''),
      name: p.SymbolName ?? '',
      exchange: p.Exchange ?? null,
      boardExchange: boardExchangeOf(p.Exchange),
      exchangeName: p.ExchangeName || EXCHANGE_NAME[p.Exchange] || '',
      accountType: ACCOUNT_TYPE[p.AccountType] ?? '',
      side: p.Side === '1' ? '売' : '買',
      marginTerm: isMargin ? (MARGIN_TERM[p.MarginTradeType] ?? '') : '',
      expireDay: p.ExpireDay || null,       // yyyyMMdd の数値 (無期限/現物は 0)
      executionDay: p.ExecutionDay || null, // 約定日 yyyyMMdd
      qty,
      holdQty: num(p.HoldQty),
      price,                                 // 建単価 / 取得単価
      // addinfo=true で返る評価情報 (取得時点のスナップショット)
      snapPrice: num(p.CurrentPrice),
      valuation: num(p.Valuation),
      profitLoss: num(p.ProfitLoss),
      profitLossRate: num(p.ProfitLossRate),
    };
  });
}

function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }

// ---------------------------------------------------------------- サーバー状態

const state = {
  positions: [],          // 正規化済み建玉
  positionsFetchedAt: null,
  boards: new Map(),      // "symbol@exchange" -> {price, time, changeStatus, prevClose, change, changePer}
  registered: [],         // 実際にPUSH登録した銘柄キー ["6752@1", ...] (上限50件)
  pushConnected: false,
  polling: false,
  lastError: null,
  mock: args.mock,
};

// 重複上場銘柄 (東証+名証など) が衝突しないよう、boardは銘柄コード+市場でキーにする
const boardKeyOf = (p) => `${p.symbol}@${p.boardExchange}`;

const sseClients = new Set();

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) res.write(payload);
}

function statusPayload() {
  return {
    mock: state.mock,
    push: state.pushConnected,
    polling: state.polling,
    positionsFetchedAt: state.positionsFetchedAt,
    registeredCount: state.registered.length,
    error: state.lastError,
  };
}

function setError(message) {
  if (state.lastError === message) return; // 同じエラーの連続broadcastを抑止 (ポーリング失敗時など)
  state.lastError = message;
  broadcast('status', statusPayload());
}

function clearError() {
  if (state.lastError !== null) { state.lastError = null; broadcast('status', statusPayload()); }
}

// board 情報を建玉行にマージした、クライアント向けのペイロード
function positionsPayload() {
  const rows = state.positions.map((p) => {
    const b = state.boards.get(boardKeyOf(p));
    return { ...p, board: b ?? null };
  });
  return { rows, fetchedAt: state.positionsFetchedAt };
}

// ---------------------------------------------------------------- kabusapi 連携ループ

let api = null;

// positionsLoop と POST /api/refresh・WS再接続からの並行呼び出しを1つの実行に束ねる
let refreshInFlight = null;

function refreshPositions() {
  if (!refreshInFlight) {
    refreshInFlight = doRefreshPositions().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function doRefreshPositions() {
  const raw = await api.positions(0);
  state.positions = normalizePositions(raw);
  state.positionsFetchedAt = new Date().toISOString();

  // PUSH配信の対象銘柄を最新の建玉に合わせる (上限50件)
  const symbols = [];
  const seen = new Set();
  for (const p of state.positions) {
    const key = boardKeyOf(p);
    if (!seen.has(key)) { seen.add(key); symbols.push({ Symbol: p.symbol, Exchange: p.boardExchange }); }
  }
  if (symbols.length > 50) {
    console.warn(`[kabu-holdings] 銘柄が${symbols.length}件あります。PUSH配信の上限50件までを登録します (残りは30秒ごとの建玉再取得で更新)。`);
  }
  const registerList = symbols.slice(0, 50);
  const keys = registerList.map((s) => `${s.Symbol}@${s.Exchange}`);
  if (keys.join(',') !== state.registered.join(',')) {
    state.registered = []; // 途中で失敗したら次回の建玉取得で必ず再試行する
    if (!args.keepRegister) {
      await api.unregisterAll().catch((e) => console.warn('[kabu-holdings] unregister/all 失敗:', e.message));
    }
    if (registerList.length) await api.register(registerList);
    state.registered = keys;
    pruneBoards(new Set(keys));
  }

  clearError();
  broadcast('positions', positionsPayload());
  broadcast('status', statusPayload());
}

// 登録から外れた銘柄の board は更新されず古くなる一方なので、キャッシュから捨てて
// snapPrice (建玉取得時の現在値) ベースの表示に戻す
function pruneBoards(liveKeys) {
  for (const key of state.boards.keys()) {
    if (!liveKeys.has(key)) state.boards.delete(key);
  }
}

function handleBoardMessage(msg, fallbackKey = null) {
  if (!msg || msg.Symbol == null) return;
  const symbol = String(msg.Symbol);
  const key = msg.Exchange != null ? `${symbol}@${boardExchangeOf(msg.Exchange)}` : (fallbackKey ?? `${symbol}@1`);
  const prev = state.boards.get(key);
  const board = {
    price: num(msg.CurrentPrice) ?? prev?.price ?? null,
    time: msg.CurrentPriceTime ?? prev?.time ?? null,
    changeStatus: msg.CurrentPriceChangeStatus ?? prev?.changeStatus ?? null,
    prevClose: num(msg.PreviousClose) ?? prev?.prevClose ?? null,
    change: num(msg.ChangePreviousClose) ?? prev?.change ?? null,
    changePer: num(msg.ChangePreviousClosePer) ?? prev?.changePer ?? null,
  };
  state.boards.set(key, board);
  broadcast('price', { key, symbol, ...board });
}

// --- PUSH配信 (WebSocket) --------------------------------------

let wsRetryMs = 1000;

function connectPush() {
  if (args.poll) { startPolling(); return; }
  if (typeof globalThis.WebSocket !== 'function') {
    console.warn('[kabu-holdings] この Node.js には WebSocket がありません (Node 22+ 推奨)。ポーリングに切り替えます。');
    startPolling();
    return;
  }
  let ws;
  try {
    ws = new WebSocket(`${api.baseWs}/websocket`);
  } catch (e) {
    startPolling();
    scheduleReconnect();
    return;
  }
  // 接続の確立に失敗した場合 (接続拒否など) は 'close' が発火せず 'error' のみになるため、
  // 両方を同じ後始末に流し、二重実行はガードで防ぐ
  let settled = false;
  const onGone = () => {
    if (settled) return;
    settled = true;
    if (state.pushConnected) console.warn('[kabu-holdings] PUSH配信が切断されました。再接続します…');
    state.pushConnected = false;
    broadcast('status', statusPayload());
    startPolling(); // 再接続までの間もポーリングで更新を続ける
    scheduleReconnect();
  };
  ws.onopen = () => {
    wsRetryMs = 1000;
    state.pushConnected = true;
    stopPolling();
    broadcast('status', statusPayload());
    console.log('[kabu-holdings] PUSH配信に接続しました');
    // Kabuステーション再起動でAPI側の登録銘柄リストが消えていることがあるため、接続のたびに再登録する
    state.registered = [];
    refreshPositions().catch((e) => setError(e.message));
  };
  ws.onmessage = (ev) => {
    try { handleBoardMessage(JSON.parse(ev.data)); } catch { /* 不正なメッセージは無視 */ }
  };
  ws.onclose = onGone;
  ws.onerror = onGone;
}

function scheduleReconnect() {
  setTimeout(connectPush, wsRetryMs);
  wsRetryMs = Math.min(wsRetryMs * 2, 30_000);
}

// --- ポーリング (PUSHが使えない間のフォールバック) ---------------

let pollTimer = null;
let pollIndex = 0;
let pollCooldownUntil = 0;
let pollBusy = false;

function startPolling() {
  if (pollTimer) return;
  state.polling = true;
  broadcast('status', statusPayload());
  // 情報系のレート制限 (10リクエスト/秒ほど) に余裕を持たせ、300ms ごとに1銘柄ずつ巡回
  pollTimer = setInterval(async () => {
    if (pollBusy || Date.now() < pollCooldownUntil) return; // 前のリクエストが遅延中は重ねない
    const keys = state.registered;
    if (!keys.length) return;
    const key = keys[pollIndex++ % keys.length];
    const [symbol, exchange] = key.split('@');
    pollBusy = true;
    const timer = pollTimer; // stopPolling 後に届いた古い応答でPUSHの価格を上書きしない
    try {
      const b = await api.board(symbol, exchange);
      if (pollTimer !== timer) return;
      handleBoardMessage(b, key);
      clearError();
    } catch (e) {
      if (e.status === 429) { pollCooldownUntil = Date.now() + 2000; return; } // スロットリング時は2秒休む
      if (pollTimer === timer) setError(e.message);
    } finally {
      pollBusy = false;
    }
  }, 300);
}

function stopPolling() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  state.polling = false;
}

// --- 建玉の定期再取得 -------------------------------------------

async function positionsLoop() {
  try {
    await refreshPositions();
  } catch (e) {
    console.warn('[kabu-holdings] 建玉取得に失敗:', e.message);
    setError(e.message);
  }
  setTimeout(positionsLoop, args.positionsInterval * 1000);
}

// ---------------------------------------------------------------- HTTP サーバー

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep) && file !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

// DNSリバインディング対策: ループバック待ち受け (既定) のとき、Host がローカルを指す名前でなければ拒否する。
// これがないと、攻撃者ドメインのDNSを127.0.0.1に向け替えることで外部サイトから保有情報を読み取れてしまう。
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const isLoopbackBind = () => args.host === '127.0.0.1' || args.host === 'localhost' || args.host === '::1';

function hostAllowed(hostHeader) {
  if (!isLoopbackBind()) return true; // 明示的にLAN公開した場合はユーザーの判断に委ねる
  const name = String(hostHeader ?? '').replace(/:\d+$/, '').toLowerCase();
  return LOOPBACK_HOSTS.has(name);
}

const server = http.createServer(async (req, res) => {
  if (!hostAllowed(req.headers.host)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400); res.end('Bad Request'); return; // 不正なURL ("//" など) でプロセスを落とさない
  }

  if (url.pathname === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive',
    });
    res.write(': connected\n\n');
    res.on('error', () => sseClients.delete(res)); // 切断済みクライアントへの書き込みでクラッシュしないように
    sseClients.add(res);
    // 接続直後に現在の状態を流す
    res.write(`event: status\ndata: ${JSON.stringify(statusPayload())}\n\n`);
    res.write(`event: positions\ndata: ${JSON.stringify(positionsPayload())}\n\n`);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (url.pathname === '/api/positions') {
    return sendJson(res, 200, positionsPayload());
  }

  if (url.pathname === '/api/status') {
    return sendJson(res, 200, statusPayload());
  }

  if (url.pathname === '/api/refresh' && req.method === 'POST') {
    try {
      await refreshPositions();
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      setError(e.message);
      return sendJson(res, 502, { ok: false, error: e.message });
    }
  }

  if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
  serveStatic(req, res, url.pathname);
});

// SSE キープアライブ (プロキシ・ブラウザのタイムアウト対策)
setInterval(() => { for (const res of sseClients) res.write(': ping\n\n'); }, 15_000);

// ---------------------------------------------------------------- 起動

async function main() {
  let baseHttp, baseWs, password;

  if (args.mock) {
    const { startMock } = await import('./mock/mock-kabusapi.mjs');
    const mockPort = await startMock();
    baseHttp = `http://127.0.0.1:${mockPort}/kabusapi`;
    baseWs = `ws://127.0.0.1:${mockPort}/kabusapi`;
    password = 'mock';
    console.log(`[kabu-holdings] デモモード: 擬似 kabusapi を http://127.0.0.1:${mockPort} で起動しました`);
  } else if (args.apiBase) {
    baseHttp = args.apiBase.replace(/\/$/, '');
    baseWs = baseHttp.replace(/^http/, 'ws');
    password = process.env.KABU_API_PASSWORD ?? '';
  } else {
    const port = args.test ? 18081 : 18080;
    baseHttp = `http://localhost:${port}/kabusapi`;
    baseWs = `ws://localhost:${port}/kabusapi`;
    password = process.env.KABU_API_PASSWORD ?? '';
  }

  api = new KabusApi({ baseHttp, baseWs, password });

  server.listen(args.port, args.host, () => {
    console.log(`[kabu-holdings] http://${args.host}:${args.port} で待ち受け中`);
    console.log(`[kabu-holdings] kabusapi: ${baseHttp}${args.mock ? ' (モック)' : args.test ? ' (検証環境)' : ''}`);
  });

  positionsLoop();
  connectPush();
}

// 常駐ダッシュボードとして「例外で死なない」ことを優先する最終ガード
process.on('uncaughtException', (e) => { console.error('[kabu-holdings] 予期しないエラー:', e); });
process.on('unhandledRejection', (e) => { console.error('[kabu-holdings] 予期しない非同期エラー:', e); });

main().catch((e) => { console.error('[kabu-holdings] 起動に失敗:', e); process.exit(1); });

// 擬似 kabusapi サーバー — Kabuステーションなしで kabu-holdings を動かすデモ用。
// /token /positions /register /unregister/all /board/* と WebSocket PUSH配信を模倣する。
// WebSocket はサーバー→クライアントの送信のみの最小実装 (依存パッケージなし)。

import http from 'node:http';
import crypto from 'node:crypto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// スクリーンショット (2026-07-10 11:30 時点の信用建玉) を再現したデモデータ
const POSITIONS = [
  { ExecutionID: 'E20260701A01', AccountType: 4, Symbol: '2914', SymbolName: '日本たばこ産業', Exchange: 1, ExchangeName: '東証プ', SecurityType: 1, ExecutionDay: 20260701, Price: 6169, LeavesQty: 100, HoldQty: 0, Side: '2', Expenses: 0, Commission: 0, CommissionTax: 0, ExpireDay: 20270108, MarginTradeType: 1 },
  { ExecutionID: 'E20260702A02', AccountType: 4, Symbol: '485A', SymbolName: 'パワーエックス', Exchange: 1, ExchangeName: '東証グ', SecurityType: 1, ExecutionDay: 20260702, Price: 1976.15, LeavesQty: 200, HoldQty: 0, Side: '2', Expenses: 0, Commission: 0, CommissionTax: 0, ExpireDay: 20270108, MarginTradeType: 1 },
  { ExecutionID: 'E20260702A03', AccountType: 4, Symbol: '5101', SymbolName: '横浜ゴム', Exchange: 1, ExchangeName: '東証プ', SecurityType: 1, ExecutionDay: 20260702, Price: 7674.6, LeavesQty: 100, HoldQty: 0, Side: '2', Expenses: 0, Commission: 0, CommissionTax: 0, ExpireDay: 20270108, MarginTradeType: 1 },
  { ExecutionID: 'E20260703A04', AccountType: 4, Symbol: '6752', SymbolName: 'パナソニック　ホールディングス', Exchange: 1, ExchangeName: '東証プ', SecurityType: 1, ExecutionDay: 20260703, Price: 4424, LeavesQty: 200, HoldQty: 0, Side: '2', Expenses: 135, Commission: 0, CommissionTax: 0, ExpireDay: 20270108, MarginTradeType: 1 },
  { ExecutionID: 'E20260706A05', AccountType: 4, Symbol: '7014', SymbolName: '名村造船所', Exchange: 1, ExchangeName: '東証Ｓ', SecurityType: 1, ExecutionDay: 20260706, Price: 4270, LeavesQty: 200, HoldQty: 0, Side: '2', Expenses: 392, Commission: 0, CommissionTax: 0, ExpireDay: 20270108, MarginTradeType: 1 },
  { ExecutionID: 'E20260707A06', AccountType: 4, Symbol: '9962', SymbolName: 'ミスミグループ本社', Exchange: 1, ExchangeName: '東証プ', SecurityType: 1, ExecutionDay: 20260707, Price: 3976.55, LeavesQty: 200, HoldQty: 0, Side: '2', Expenses: 122, Commission: 0, CommissionTax: 0, ExpireDay: 20270108, MarginTradeType: 1 },
  // 現物のデモ (実APIどおり ExecutionID/ExecutionDay/諸経費/期限系は null)
  { ExecutionID: null, AccountType: 4, Symbol: '9432', SymbolName: '日本電信電話', Exchange: 1, ExchangeName: '東証プ', SecurityType: 1, ExecutionDay: null, Price: 142.85, LeavesQty: 1500, HoldQty: 0, Side: '2', Expenses: null, Commission: null, CommissionTax: null, ExpireDay: null, MarginTradeType: null },
];

// symbol -> 時価状態 (前日終値はスクリーンショットの前日比%から逆算)
const QUOTES = new Map([
  ['2914', { price: 6162, prevClose: 6169, tick: 1 }],
  ['485A', { price: 1972, prevClose: 1976, tick: 0.5 }],
  ['5101', { price: 7603, prevClose: 7674, tick: 1 }],
  ['6752', { price: 4548, prevClose: 4424.5, tick: 0.5 }],
  ['7014', { price: 3870, prevClose: 4272, tick: 5 }],
  ['9962', { price: 4011, prevClose: 3977, tick: 1 }],
  ['9432', { price: 142.4, prevClose: 142.6, tick: 0.1 }],
]);

const registered = new Set(); // "6752@1"
const wsSockets = new Set();

function boardMessage(symbol, changeStatus) {
  const q = QUOTES.get(symbol);
  const p = POSITIONS.find((x) => x.Symbol === symbol);
  const change = round(q.price - q.prevClose);
  return {
    Symbol: symbol,
    SymbolName: p?.SymbolName ?? symbol,
    Exchange: p?.Exchange ?? 1,
    ExchangeName: p?.ExchangeName ?? '東証プ',
    CurrentPrice: q.price,
    CurrentPriceTime: new Date().toISOString(),
    CurrentPriceChangeStatus: changeStatus ?? '0056',
    CurrentPriceStatus: 1,
    PreviousClose: q.prevClose,
    ChangePreviousClose: change,
    ChangePreviousClosePer: round((change / q.prevClose) * 100, 2),
  };
}

function round(v, digits = 4) { const k = 10 ** digits; return Math.round(v * k) / k; }

function positionsWithInfo() {
  return POSITIONS.map((p) => {
    const q = QUOTES.get(p.Symbol);
    const dir = p.Side === '1' ? -1 : 1;
    const profitLoss = Math.round((q.price - p.Price) * p.LeavesQty * dir - (p.Expenses ?? 0));
    return {
      ...p,
      CurrentPrice: q.price,
      Valuation: Math.round(q.price * p.LeavesQty),
      ProfitLoss: profitLoss,
      ProfitLossRate: round((profitLoss / (p.Price * p.LeavesQty)) * 100, 2),
    };
  });
}

// --- 最小 WebSocket サーバー (テキスト送信のみ) -------------------

function wsAccept(key) {
  return crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
}

function wsEncodeText(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function wsBroadcast(obj) {
  const frame = wsEncodeText(JSON.stringify(obj));
  for (const sock of wsSockets) sock.write(frame);
}

// --- 価格をランダムウォークさせて PUSH 配信 ----------------------

let ticker = null;

function startTicker() {
  if (ticker) return;
  const symbols = [...QUOTES.keys()];
  ticker = setInterval(() => {
    const symbol = symbols[Math.floor(Math.random() * symbols.length)];
    const q = QUOTES.get(symbol);
    const step = q.tick * (1 + Math.floor(Math.random() * 3));
    const dir = Math.random() < 0.5 ? -1 : 1;
    q.price = round(Math.max(q.tick, q.price + dir * step));
    const status = dir > 0 ? '0057' : '0058';
    const key = `${symbol}@1`;
    if (registered.has(key)) wsBroadcast(boardMessage(symbol, status));
  }, 400);
}

// --- HTTP ハンドラ ------------------------------------------------

export function startMock({ port = 0 } = {}) {
  const server = http.createServer((req, res) => {
    const send = (status, obj) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(obj));
    };
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return send(400, { Code: 4001001, Message: 'Bad Request' });
    }

    let bodyChunks = [];
    req.on('data', (c) => bodyChunks.push(c));
    req.on('end', () => {
      let body = {};
      try {
        body = bodyChunks.length ? JSON.parse(Buffer.concat(bodyChunks).toString() || '{}') : {};
      } catch { /* 不正なJSONは空ボディ扱い */ }

      if (req.method === 'POST' && url.pathname === '/kabusapi/token') {
        return send(200, { ResultCode: 0, Token: 'mock-token-' + Date.now() });
      }
      // 以降は X-API-KEY 必須 (本物の挙動に合わせる)
      if (!req.headers['x-api-key']) {
        return send(401, { Code: 4001007, Message: '未ログインです' });
      }
      if (req.method === 'GET' && url.pathname === '/kabusapi/positions') {
        return send(200, positionsWithInfo());
      }
      if (req.method === 'PUT' && url.pathname === '/kabusapi/register') {
        for (const s of body.Symbols ?? []) registered.add(`${s.Symbol}@${s.Exchange}`);
        return send(200, { RegistList: [...registered].map((k) => { const [Symbol, Exchange] = k.split('@'); return { Symbol, Exchange: Number(Exchange) }; }) });
      }
      if (req.method === 'PUT' && url.pathname === '/kabusapi/unregister/all') {
        registered.clear();
        return send(200, { RegistList: [] });
      }
      const mBoard = url.pathname.match(/^\/kabusapi\/board\/([^@]+)@(\d+)$/);
      if (req.method === 'GET' && mBoard) {
        if (!QUOTES.has(mBoard[1])) return send(404, { Code: 4002001, Message: '銘柄がありません' });
        return send(200, boardMessage(mBoard[1]));
      }
      send(404, { Code: 4001001, Message: 'Not Found' });
    });
  });

  // WebSocket ハンドシェイク (ws://.../kabusapi/websocket)
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || !req.url.startsWith('/kabusapi/websocket')) { socket.destroy(); return; }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${wsAccept(key)}\r\n\r\n`,
    );
    wsSockets.add(socket);
    socket.on('data', (buf) => {
      // クライアントからの close フレーム (opcode 8) にだけ反応する
      if (buf.length >= 1 && (buf[0] & 0x0f) === 0x8) { socket.end(); }
    });
    const drop = () => wsSockets.delete(socket);
    socket.on('close', drop);
    socket.on('error', drop);
  });

  startTicker();

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server.address().port));
  });
}

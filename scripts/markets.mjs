import fs from 'node:fs';

const LIST = [
  { s: 'AAPL', name: 'Apple', yahoo: 'AAPL', stooq: 'aapl.us' },
  { s: 'NVDA', name: 'NVIDIA', yahoo: 'NVDA', stooq: 'nvda.us' },
  { s: 'TSLA', name: 'Tesla', yahoo: 'TSLA', stooq: 'tsla.us' },
  { s: 'BTC', name: 'Bitcoin', yahoo: 'BTC-USD', gecko: 'bitcoin' },
  { s: 'ETH', name: 'Ethereum', yahoo: 'ETH-USD', gecko: 'ethereum' },
  { s: 'SOL', name: 'Solana', yahoo: 'SOL-USD', gecko: 'solana' },
];
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' };
const day = ms => new Date(ms).toISOString().slice(0, 10);

async function yahoo(sym) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=6mo&interval=1d`, { headers: UA });
  if (!r.ok) throw new Error('yahoo ' + r.status);
  const res = (await r.json()).chart.result[0], c = res.indicators.quote[0].close;
  const out = res.timestamp.map((t, i) => [day(t * 1000), c[i]]).filter(([, v]) => typeof v === 'number');
  if (out.length < 30) throw new Error('yahoo short');
  return out;
}

async function stooq(sym) {
  const r = await fetch(`https://stooq.com/q/d/l/?s=${sym}&i=d`, { headers: UA });
  if (!r.ok) throw new Error('stooq ' + r.status);
  const rows = (await r.text()).trim().split('\n').slice(1).map(l => l.split(',')).filter(x => x.length > 4 && !isNaN(+x[4]));
  if (rows.length < 30) throw new Error('stooq short');
  return rows.slice(-130).map(x => [x[0], +x[4]]);
}

async function gecko(id) {
  const r = await fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=180&interval=daily`, { headers: UA });
  if (!r.ok) throw new Error('gecko ' + r.status);
  return (await r.json()).prices.map(([t, v]) => [day(t), v]);
}

const file = 'data/markets.json';
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { symbols: {} };
const out = { updated: new Date().toISOString(), symbols: {} };
for (const a of LIST) {
  let pts = null;
  const tries = [() => yahoo(a.yahoo)];
  if (a.stooq) tries.push(() => stooq(a.stooq));
  if (a.gecko) tries.push(() => gecko(a.gecko));
  for (const f of tries) {
    try { pts = await f(); break; } catch (e) { console.log(a.s, e.message); }
  }
  if (!pts) { if (old.symbols[a.s]) out.symbols[a.s] = old.symbols[a.s]; continue; }
  const dec = pts[pts.length - 1][1] < 10 ? 4 : 2;
  out.symbols[a.s] = { name: a.name, d: pts.map(p => p[0]), c: pts.map(p => +p[1].toFixed(dec)) };
}
if (!Object.keys(out.symbols).length) { console.log('no data'); process.exit(1); }
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(file, JSON.stringify(out));
console.log('ok', Object.keys(out.symbols).join(' '));

// 動作確認と自宅内での利用のための簡易サーバー。
//   npm start           このパソコンからだけ開ける
//   npm run start:lan   同じWi-Fiのスマホからも開ける
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join } from 'node:path';
import { findNazo } from './js/codec.js';

const root = import.meta.dirname;
const lan = process.argv.includes('--lan');
const port = Number(process.env.PORT) || 8080;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.txt': 'text/plain' };

// ishikawapuyo.net の問題ページのURLには番号しか入っていないため、問題データを取り寄せて探す
const NAZO_DATA = 'https://ishikawapuyo.net/nazo/nazopuyodata.js';
let nazo = { text: '', time: 0 };
async function nazoData() {
  if (Date.now() - nazo.time > 3600_000) {
    const r = await fetch(NAZO_DATA, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    nazo = { text: await r.text(), time: Date.now() };
  }
  return nazo.text;
}

createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const no = path.match(/^\/nazo\/(\d{1,6})$/)?.[1];
  if (no) {
    let status = 200, body;
    try {
      const query = findNazo(await nazoData(), no);
      if (query) body = { query };
      else [status, body] = [404, { error: `No.${no} の問題は見つかりませんでした。` }];
    } catch { [status, body] = [502, { error: 'ishikawapuyo.net から問題を取得できませんでした。時間をおいて試してください。' }]; }
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
    return;
  }
  const file = path === '/' ? '/index.html' : path;
  // 公開するのは画面に必要なファイルだけ
  if (!/^\/(index\.html|css\/[\w-]+\.css|js\/[\w-]+\.js|fonts\/([\w-]+\.woff2|OFL\.txt))$/.test(file)) { res.writeHead(404).end('Not found'); return; }
  try {
    const body = await readFile(join(root, file));
    res.writeHead(200, { 'Content-Type': `${TYPES[extname(file)]}; charset=utf-8`, 'Cache-Control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`このパソコン: http://localhost:${port}/`);
  if (!lan) return;
  for (const a of Object.values(networkInterfaces()).flat()) {
    if (a.family === 'IPv4' && !a.internal) console.log(`スマホ(同じWi-Fi): http://${a.address}:${port}/`);
  }
});

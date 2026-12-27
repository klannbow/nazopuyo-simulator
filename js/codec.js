// URLとの変換。参考サイト(ishikawapuyo.net/simu)の形式に、解答の項目を足したもの。
//   盤面_ぷよ譜_表示設定_クリア条件_解答
import { emptyField, pair } from './engine.js';

const CH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-';
const num = (s, i) => Math.max(CH.indexOf(s.charAt(i) || '0'), 0);
const CELL_LETTERS = { r: 1, g: 2, b: 3, y: 4, p: 5, o: 6, j: 6, w: 7, t: 8, i: 8, k: 9 };

function decodeField(s) {
  const f = emptyField();
  let cells;
  if (s.startsWith('~')) {
    cells = s.slice(1).split('.')
      .map((row) => (row ? row.padEnd(Math.ceil(row.length / 6) * 6, '0') : '000000'))
      .join('').padStart(78, '0');
    cells = [...cells].map((c) => (/\d/.test(c) ? +c : CELL_LETTERS[c.toLowerCase()] ?? 0));
  } else {
    cells = [...s.padStart(39, '0')].flatMap((c) => { const v = num(c, 0); return [v >> 3, v & 7]; });
  }
  for (let i = 0; i < 78; i++) f[Math.floor(i / 6) * 8 + (i % 6) + 1] = cells[i];
  return f;
}

function encodeField(f) {
  const rows = [];
  for (let y = 0; y <= 12; y++) rows.push([...f.slice(y * 8 + 1, y * 8 + 7)]);
  if (rows.flat().some((c) => c > 7)) {
    return '~' + rows.map((r) => r.join('').replace(/0+$/, '')).join('.').replace(/^\.+/, '');
  }
  const flat = rows.flat();
  let s = '';
  for (let i = 0; i < 78; i += 2) s += CH[flat[i] * 8 + flat[i + 1]];
  return s.replace(/^0+/, '');
}

function decodeMoves(s) {
  const moves = [];
  let i = 0;
  for (; i + 1 < s.length; i += 2) {
    const c1 = num(s, i), c2 = num(s, i + 1);
    if ((c1 & 1) !== (num(s, 0) & 1)) break; // 2本目以降のぷよ譜
    const v = c1 >> 1;
    if (v >= 30) continue; // 待ち時間。このアプリでは使わない
    if (v % 6 === 5) { moves.push({ type: 'ojama', base: Math.floor(v / 6), bits: c2 }); continue; }
    const w = c2 >> 1, dir = Math.floor(w / 6);
    moves.push(c2 & 1
      ? pair((v % 6) + 1, Math.floor(v / 6) + 1, 0, 0, dir & 3)
      : pair((v % 6) + 1, Math.floor(v / 6) + 1, (w % 6) + 1, dir & 3));
  }
  return { moves, extraMoves: s.slice(i) };
}

const encodeMoves = (moves) => moves.map((m) => {
  if (m.type === 'empty') return '';
  if (m.type === 'ojama') return CH[(m.base * 6 + 5) * 2] + CH[m.bits];
  return CH[((m.b - 1) * 6 + m.a - 1) * 2] + CH[m.col ? (m.dir * 6 + m.col - 1) * 2 : m.end * 12 + 1];
}).join('');

const decodeAnswer = (s) => [...s].map((c) => ({ col: (num(c, 0) % 6) + 1, dir: Math.floor(num(c, 0) / 6) & 3 }));
const encodeAnswer = (a) => (a ?? []).map(({ col, dir }) => CH[dir * 6 + col - 1]).join('');

/** 「?」より後ろの文字列から問題を作る */
export function decode(query) {
  const part = query.split('_');
  const { moves, extraMoves } = decodeMoves(part[1] ?? '');
  const view = part[2] ?? '', cond = part[3] ?? '';
  const flags = num(view, 2);
  return {
    field: decodeField(part[0]),
    moves,
    extraMoves,
    view,
    need: num(view, 1) || 4, // 消去に必要な連結数
    overflow: flags % 2 === 1, // 得点の桁あふれを再現する
    topRow: (flags >> 1) % 3, // 13段目: 0 表示 / 1 隠す / 2 「?」で示す
    cond: { type: num(cond, 0), c: Math.min(num(cond, 1), 7), n: num(cond, 2) },
    answer: part[4] ? decodeAnswer(part[4]) : null,
  };
}

/** mode: 'problem' 問題だけ / 'answer' 解答付き / 'moves' 今の手順も含める */
export function encode(p, mode = 'moves') {
  const moves = mode === 'moves' ? p.moves
    : p.moves.map((m) => (m.type === 'pair' ? { ...m, col: 0, dir: 0, end: 0 } : m));
  const { type, c, n } = p.cond;
  return [
    encodeField(p.field),
    encodeMoves(moves) + p.extraMoves,
    p.view,
    type ? CH[type] + CH[c] + CH[n] : '',
    mode === 'problem' ? '' : encodeAnswer(p.answer),
  ].join('_').replace(/_+$/, '');
}

/** ishikawapuyo.net の問題ページ(…/nazo/detail.html?…no=番号)なら、その番号を返す */
export function nazoNumber(text) {
  const m = text.trim().match(/^(?:https?:\/\/)?(?:www\.)?ishikawapuyo\.net\/nazo\/detail\.html\?([^#]*)/);
  return m?.[1].match(/(?:^|&)no=(\d+)/)?.[1] ?? null;
}

/** 同サイトの問題データから、番号の問題を探す。中身は文字列として読むだけで、実行はしない */
export function findNazo(source, no) {
  for (const [, row] of source.matchAll(/^d\[d\.length\]\s*=\s*'(.*)';/gm)) {
    const cols = row.split(',');
    if (cols[0] === String(Number(no))) return cols[6];
  }
  return null;
}

const OTHER_SITES = /puyop\.com|inosendo\.com|v61aq\.puyopuyo\.net|geocities/;

/** 貼り付けられたURL(または「?」以降だけ)を検査して取り出す。使えなければ例外 */
export function queryFromInput(text) {
  let s = text.trim();
  if (OTHER_SITES.test(s)) throw new Error('このサイトのURLには対応していません。');
  if (s.includes('?')) s = s.slice(s.indexOf('?') + 1);
  else if (/[/:]/.test(s)) throw new Error('問題のデータが含まれていないURLです。');
  try { s = decodeURIComponent(s); } catch { /* 変換できなければ元のまま検査する */ }
  s = s.replace(/[&#].*$/, '');
  if (!s || !/^~?[0-9A-Za-z.\-_]*$/.test(s)) throw new Error('問題のURLとして読み取れませんでした。');
  return s;
}

// クリア条件の定義と判定。cond は {type, c, n}
import { remaining } from './engine.js';

export const COLORS = ['', '赤', '緑', '青', '黄', '紫', 'おじゃま', '色'];
export const COLOR_LABELS = ['指定なし(全ぷよ)', '赤', '緑', '青', '黄', '紫', 'おじゃま', '色ぷよ全部'];

const ALL = [0, 1, 2, 3, 4, 5, 6, 7], NO_OJAMA = [0, 1, 2, 3, 4, 5, 7];
// colors: 選べる c(なければ c を使わない) / n: 選べる範囲(なければ n を使わない)
export const CONDITIONS = {
  2: { text: 'cぷよ全て消す', colors: ALL },
  10: { text: 'n色消す', n: [1, 5] },
  11: { text: 'n色以上消す', n: [1, 5] },
  12: { text: 'cぷよn個消す', colors: ALL, n: [1, 63] },
  13: { text: 'cぷよn個以上消す', colors: ALL, n: [1, 63] },
  30: { text: 'n連鎖する', n: [1, 63] },
  31: { text: 'n連鎖以上する', n: [1, 63] },
  32: { text: 'n連鎖&cぷよ全て消す', colors: ALL, n: [1, 63] },
  33: { text: 'n連鎖以上&cぷよ全て消す', colors: ALL, n: [1, 63] },
  40: { text: 'n色同時に消す', n: [1, 5] },
  41: { text: 'n色以上同時に消す', n: [1, 5] },
  42: { text: 'cぷよn個同時に消す', colors: ALL, n: [1, 63] },
  43: { text: 'cぷよn個以上同時に消す', colors: ALL, n: [1, 63] },
  44: { text: 'cぷよn箇所同時に消す', colors: NO_OJAMA, n: [1, 63] },
  45: { text: 'cぷよn箇所以上同時に消す', colors: NO_OJAMA, n: [1, 63] },
  52: { text: 'cぷよn連結で消す', colors: NO_OJAMA, n: [1, 63] },
  53: { text: 'cぷよn連結以上で消す', colors: NO_OJAMA, n: [1, 63] },
};

export function conditionText(cond) {
  const def = CONDITIONS[cond.type];
  if (!def) return 'クリア条件未設定';
  return def.text.replace('c', COLORS[cond.c] ?? '').replace('n', cond.n) + 'べし';
}

/** 選べない c, n を、選べる値に直す */
export function normalizeCondition({ type, c, n }) {
  const def = CONDITIONS[type];
  if (!def) return { type: 0, c: 0, n: 0 };
  return {
    type,
    c: def.colors ? (def.colors.includes(c) ? c : def.colors[0]) : 0,
    n: def.n ? Math.min(Math.max(n, def.n[0]), def.n[1]) : 0,
  };
}

const colorKinds = (count) => {
  let k = 0;
  for (let i = 1; i <= 5; i++) if (count[i]) k++;
  return k;
};

/** 問題の開始から積み上げる記録 */
export const newRecord = () => ({ count: new Uint16Array(8), chain: 0, hit: false, last: null, link: 0 });
export const copyRecord = (r) => ({ ...r, count: r.count.slice() });

export function recordErase(r, cond, e) {
  r.chain++;
  r.last = e;
  for (let i = 0; i < 8; i++) r.count[i] += e.count[i];
  const { type, c, n } = cond;
  if (type === 52 || type === 53) {
    for (const [color, size] of e.sizes) {
      if (c !== 0 && c !== 7 && c !== color) continue;
      r.link = Math.max(r.link, size);
      if (type === 52 ? size === n : size >= n) r.hit = true;
    }
  } else if (type >= 40 && type <= 45) {
    const v = type <= 41 ? colorKinds(e.count) : type <= 43 ? e.count[c] : e.groups[c];
    if (type % 2 ? v >= n : v === n) r.hit = true;
  }
}

/** 盤面が落ち着いた時点で条件を満たしているか */
export function isCleared(r, { type, c, n }, f) {
  switch (type) {
    case 2: return remaining(f)[c] === 0;
    case 10: return colorKinds(r.count) === n;
    case 11: return colorKinds(r.count) >= n;
    case 12: return r.count[c] === n;
    case 13: return r.count[c] >= n;
    case 30: return r.chain === n;
    case 31: return r.chain >= n;
    case 32: return r.chain === n && remaining(f)[c] === 0;
    case 33: return r.chain >= n && remaining(f)[c] === 0;
    default: return r.hit;
  }
}

/** 途中経過の表示 */
export function progressText(r, { type, c }, f) {
  const some = (v, unit) => (v > 0 ? `現在 ${v}${unit}` : '');
  if (type === 2) return `残り ${remaining(f)[c]}個`;
  if (type === 10 || type === 11) return some(colorKinds(r.count), '色');
  if (type === 12 || type === 13) return some(r.count[c], '個');
  if (type === 30 || type === 31) return some(r.chain, '連鎖');
  if (type === 32 || type === 33) return some(r.chain, '連鎖') || `残り ${remaining(f)[c]}個`;
  if (!r.last) return '';
  if (type === 40 || type === 41) return some(colorKinds(r.last.count), '色同時');
  if (type === 42 || type === 43) return some(r.last.count[c], '個同時');
  if (type === 44 || type === 45) return some(r.last.groups[c], '箇所同時');
  return some(r.link, '連結');
}

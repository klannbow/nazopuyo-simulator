// 盤面のルール。画面・解答探索の両方がこのファイルを使う。
//
// 盤面は Uint8Array(112)。添字は y*8+x で、x=1..6 が列、y=0 が13段目、
// y=1..12 が12段目〜1段目。x=0,7 と y=13 は枠(壁)。

export const EMPTY = 0, OJAMA = 6, WALL = 7, IRON = 8, HARD = 9, POP = 10;
export const SIZE = 112;
const DIRS = [-8, 1, 8, -1];
export const DEAD_CELL = 1 * 8 + 3;

export function emptyField() {
  const f = new Uint8Array(SIZE);
  for (let y = 1; y <= 12; y++) f[y * 8] = f[y * 8 + 7] = WALL;
  for (let x = 0; x < 8; x++) f[13 * 8 + x] = WALL;
  return f;
}

// 手: {type:'pair', a:軸, b:回転, col:0..6(0=未設置), dir:0..3(↑→↓←), end:0..3}
//     {type:'ojama', base, bits} / {type:'empty'}
export const pair = (a, b, col = 0, dir = 0, end = 0) => ({ type: 'pair', a, b, col, dir, end });
export const ojamaCounts = (m) => [32, 16, 8, 4, 2, 1].map((bit) => m.base + (m.bits & bit ? 1 : 0));

/** 列の一番上にあるぷよの y(空の列は13) */
export function topOf(f, x) {
  let p = x;
  while (f[p] === 0) p += 8;
  return p >> 3;
}

/** 3列目から目的の列まで、積まれた列を越えて運べるか */
function canReach(f, col, dir) {
  let target = col;
  if (dir === 3 && col <= 3) target--;
  if (dir === 1 && col >= 3) target++;
  const step = Math.sign(target - 3);
  if (step === 0) return true;
  let foothold = false, blocked = false;
  for (let x = 3; ; x += step) {
    const y = topOf(f, x);
    if (y === 0) return false;
    if (y === 1) { if (!foothold) blocked = true; }
    else if (y === 2) { if (!blocked) foothold = true; }
    if (x === target) break;
  }
  if (!blocked) return true;
  // 両隣が12段以上なら、その場の回転で上がれる
  if (topOf(f, 3 + step) === 1 && topOf(f, 3 - step) <= 1) return true;
  // 反対側にある11段の列を足場にする
  for (let x = 3; x >= 1 && x <= 6; x -= step) {
    const y = topOf(f, x);
    if (y <= 1) break;
    if (y === 2) return true;
  }
  return false;
}

export function canPlace(f, col, dir) {
  if (col < 1 || col > 6 || (dir === 1 && col === 6) || (dir === 3 && col === 1)) return false;
  if (!canReach(f, col, dir)) return false;
  const y = topOf(f, col) - 1;
  if (dir === 0) return y >= 0;
  if (dir === 2) return y >= 1;
  return y >= 0 && topOf(f, dir === 1 ? col + 1 : col - 1) >= 1;
}

/** 1個落とす。置いた位置を返す(14段目以上は消滅して -1) */
function drop(f, x, puyo) {
  const y = x < 1 || x > 6 ? -1 : topOf(f, x) - 1;
  if (y < 0) return -1;
  f[y * 8 + x] = puyo;
  return y * 8 + x;
}

export const placed = [-1, -1]; // 直前の placePair が置いた位置
export function placePair(f, a, b, col, dir) {
  if (dir === 2) {
    placed[1] = drop(f, col, b);
    placed[0] = drop(f, col, a);
  } else {
    placed[0] = drop(f, col, a);
    placed[1] = drop(f, dir === 1 ? col + 1 : dir === 3 ? col - 1 : col, b);
  }
}

export function dropOjama(f, move) {
  ojamaCounts(move).forEach((n, i) => {
    for (let k = 0; k < n; k++) drop(f, i + 1, OJAMA);
  });
}

/** 消去済みのマスを空け、浮いているぷよを落とす。変化があれば true */
export function fall(f) {
  let changed = false;
  for (let x = 1; x <= 6; x++) {
    let w = 12;
    for (let y = 12; y >= 0; y--) {
      const p = y * 8 + x, c = f[p];
      if (c === EMPTY) continue;
      if (c === POP) { f[p] = EMPTY; changed = true; continue; }
      if (c === WALL) { w = y - 1; continue; }
      if (w !== y) { f[w * 8 + x] = c; f[p] = EMPTY; changed = true; }
      w--;
    }
  }
  return changed;
}

/** fall の前後の盤面から、落ちて着地したマスを求める(すき間より上にあったものは全て落ちている) */
export function fallenCells(before, after) {
  const cells = [];
  for (let x = 1; x <= 6; x++) {
    let gap = false;
    for (let y = 12; y >= 0; y--) {
      const p = y * 8 + x;
      if (before[p] === WALL) gap = false;
      else if (before[p] === EMPTY || before[p] === POP) gap = true;
      if (gap && after[p] !== EMPTY) cells.push(p);
    }
  }
  return cells;
}

export function needsFall(f) {
  for (let x = 1; x <= 6; x++) {
    let gap = false;
    for (let y = 12; y >= 0; y--) {
      const c = f[y * 8 + x];
      if (c === POP) return true;
      if (c === EMPTY) gap = true;
      else if (c === WALL) gap = false;
      else if (gap) return true;
    }
  }
  return false;
}

const group = new Uint8Array(SIZE);
const seen = new Uint32Array(SIZE);
let stamp = 0;

/** start を含む連結の大きさ。メンバーは group に入る(13段目は数えない) */
export function groupSize(f, start) {
  if (start < 9) return 0;
  const c = f[start];
  stamp++;
  let n = 1;
  group[0] = start;
  seen[start] = stamp;
  for (let i = 0; i < n; i++) {
    for (let d = 0; d < 4; d++) {
      const q = group[i] + DIRS[d];
      if (q >= 9 && f[q] === c && seen[q] !== stamp) { seen[q] = stamp; group[n++] = q; }
    }
  }
  return n;
}

export function hasErase(f, need) {
  for (let p = 9; p < 103; p++) if (f[p] >= 1 && f[p] <= 5 && groupSize(f, p) >= need) return true;
  return false;
}

const linkBonus = (n) => (n >= 11 ? 10 : n >= 5 ? n - 3 : 0);
const COLOR_BONUS = [0, 0, 3, 6, 12, 24];
const chainBonus = (n) => (n <= 1 ? 0 : n === 2 ? 8 : n === 3 ? 16 : Math.min((n - 3) * 32, 672));

/**
 * 1回分の消去。消えるマスは POP になる。消えるものがなければ null。
 * count/groups の添字: 0 全部, 1..5 色, 6 おじゃま, 7 色ぷよ全部
 */
export function eraseStep(f, need, chain) {
  let result = null, puyos = 0, link = 0;
  const done = new Uint8Array(SIZE);
  for (let x = 1; x <= 6; x++) {
    for (let y = 1; y <= 12; y++) {
      const p = y * 8 + x, c = f[p];
      if (c < 1 || c > 5 || done[p]) continue;
      const n = groupSize(f, p);
      for (let i = 0; i < n; i++) done[group[i]] = 1;
      if (n < need) continue;
      result ??= { count: new Uint8Array(8), groups: new Uint8Array(8), sizes: [], base: 0, rate: 1 };
      const { count, groups } = result;
      for (let i = 0; i < n; i++) {
        f[group[i]] = POP;
        for (let d = 0; d < 4; d++) {
          const q = group[i] + DIRS[d];
          if (q < 9) continue;
          if (f[q] === OJAMA) {
            f[q] = POP;
            count[0]++; count[6]++;
            if (done[q] === 3) puyos += 7;
          } else if (f[q] === HARD) {
            f[q] = OJAMA;
            done[q] = 3;
            puyos += 1;
          }
        }
      }
      count[0] += n; count[7] += n; count[c] += n;
      groups[0]++; groups[7]++; groups[c]++;
      result.sizes.push([c, n]);
      puyos += n;
      link += linkBonus(n);
    }
  }
  if (!result) return null;
  let colors = 0;
  for (let c = 1; c <= 5; c++) if (result.groups[c]) colors++;
  result.base = puyos * 10;
  result.rate = chainBonus(chain) + COLOR_BONUS[colors] + link || 1;
  return result;
}

/** 盤面に残っている数。添字は count と同じ(鉄・壁は数えない、固はおじゃま扱い) */
export function remaining(f) {
  const r = new Uint8Array(8);
  for (let p = 1; p < 103; p++) {
    const c = f[p];
    if (c >= 1 && c <= 6) { r[0]++; r[c]++; if (c !== OJAMA) r[7]++; }
    else if (c === HARD) { r[0]++; r[6]++; }
  }
  return r;
}

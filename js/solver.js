// 解答の総当たり探索。画面とは別スレッド(solver-worker.js)から使う。
import * as E from './engine.js';
import { newRecord, copyRecord, recordErase, isCleared } from './conditions.js';

const PLACEMENTS = [], SAME_COLOR = [];
for (const dir of [0, 1, 2, 3]) {
  for (let col = 1; col <= 6; col++) {
    if ((dir === 1 && col === 6) || (dir === 3 && col === 1)) continue;
    PLACEMENTS.push({ col, dir });
    if (dir < 2) SAME_COLOR.push({ col, dir }); // 同色なら上下・左右を入れ替えても同じ
  }
}
export const placementsFor = (m) => (m.a === m.b ? SAME_COLOR : PLACEMENTS);

export class Solver {
  constructor({ field, moves, cond, need }) {
    this.moves = moves.filter((m) => m.type !== 'empty');
    Object.assign(this, { cond, need, start: field, nodes: 0 });
    this.fields = Array.from({ length: this.moves.length + 1 }, () => new Uint8Array(E.SIZE));
    // future[k]: k手目以降に増える色ごとの最大数(枝刈り用)
    this.future = Array.from({ length: this.moves.length + 1 }, () => new Uint16Array(8));
    for (let k = this.moves.length - 1; k >= 0; k--) {
      const t = this.future[k] = this.future[k + 1].slice(), m = this.moves[k];
      if (m.type === 'pair') { t[0] += 2; t[7] += 2; t[m.a]++; t[m.b]++; }
      else { const n = E.ojamaCounts(m).reduce((a, b) => a + b); t[0] += n; t[6] += n; }
    }
  }

  /** この先どう置いても条件に届かないことが確実なら true。迷う場合は必ず false */
  #hopeless(f, r, k) {
    const { type, c, n } = this.cond, need = this.need;
    const now = E.remaining(f), t = this.future[k];
    const avail = (i) => now[i] + t[i];
    const cannotWipe = () => {
      for (let i = 1; i <= 5; i++) {
        if ((c === i || c === 0 || c === 7) && now[i] > 0 && avail(i) < need) return true;
      }
      return (c === 0 || c === 6) && now[6] > 0 && avail(7) < need;
    };
    switch (type) {
      case 2: return cannotWipe();
      case 12: return r.count[c] > n || r.count[c] + avail(c) < n;
      case 13: return r.count[c] + avail(c) < n;
      case 30: case 31: return avail(7) < n * need;
      case 32: case 33: return avail(7) < n * need || cannotWipe();
      case 42: case 43: return avail(c) < n;
      case 44: case 45: return avail(c || 7) < n * need;
      case 52: case 53: {
        if (c >= 1 && c <= 5) return avail(c) < n;
        return Math.max(avail(1), avail(2), avail(3), avail(4), avail(5)) < n;
      }
      default: return false;
    }
  }

  /** 深さ depth ちょうどでクリアになる手順を探す。root は1手目の候補番号(手分け用) */
  search(depth, root = null) {
    this.depth = depth;
    this.root = root;
    this.path = [];
    return this.#walk(this.start, newRecord(), 0) ? this.path.map((p) => ({ ...p })) : null;
  }

  #walk(f, r, k) {
    // 途中で条件を満たす手順は、より浅い探索で見つかっている
    if (k === this.depth || (!r.hit && this.#hopeless(f, r, k))) return false;
    const m = this.moves[k], g = this.fields[k + 1];
    if (m.type === 'ojama') {
      g.set(f);
      E.dropOjama(g, m);
      return this.#after(g, r, k, k === 0);
    }
    const list = placementsFor(m);
    // 手分けは最初の「組ぷよ」で行う
    const split = this.root !== null && this.path.length === 0;
    const end = split ? this.root + 1 : list.length;
    for (let i = split ? this.root : 0; i < end; i++) {
      const { col, dir } = list[i];
      if (!E.canPlace(f, col, dir)) continue;
      g.set(f);
      E.placePair(g, m.a, m.b, col, dir);
      const [p, q] = E.placed;
      // 2手目以降の盤面は落ち着いているので、消えるのは置いたぷよを含む連結だけ
      const active = k === 0 || (p > 0 && E.groupSize(g, p) >= this.need) || (q > 0 && E.groupSize(g, q) >= this.need);
      this.path.push(list[i]);
      if (this.#after(g, r, k, active)) return true;
      this.path.pop();
    }
    return false;
  }

  #after(g, r, k, active) {
    this.nodes++;
    if (active) {
      r = copyRecord(r);
      r.chain = 0;
      E.fall(g);
      for (let e; (e = E.eraseStep(g, this.need, 1)); E.fall(g)) recordErase(r, this.cond, e);
      if (isCleared(r, this.cond, g)) return k + 1 === this.depth;
    } else if (this.cond.n === 0 && isCleared({ ...r, chain: 0 }, this.cond, g)) {
      return k + 1 === this.depth;
    }
    if (g[E.DEAD_CELL]) return false;
    return this.#walk(g, r, k + 1);
  }
}

/** 少ない手数から順に全て調べる(テストや小さな問題用) */
export function solve(problem) {
  const s = new Solver(problem);
  for (let d = 1; d <= s.moves.length; d++) {
    const answer = s.search(d);
    if (answer) return answer;
  }
  return null;
}

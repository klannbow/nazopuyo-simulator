// 1問分の進行。1ステップずつ進め、連鎖の自動進行は画面側のタイマーが行う。
import * as E from './engine.js';
import { newRecord, recordErase, isCleared, progressText } from './conditions.js';

export class Game {
  /** problem: {field, moves, cond, need, overflow} */
  constructor(problem) {
    this.problem = problem;
    this.reset();
  }

  reset() {
    this.field = this.problem.field.slice();
    this.index = 0;
    // ready: 次の手を待つ / busy: 連鎖の途中 / done: 全手終了
    // 手がない問題でも ready から始め、一度だけ盤面の連鎖を動かせるようにする
    this.phase = 'ready';
    this.record = newRecord();
    this.cleared = this.dead = this.impossible = false;
    this.chain = 0;
    this.score = this.scoreBase = 0;
    this.lastErase = null;
    this.landed = []; // 直前のステップで着地したマス(画面側が弾む動きに使い、受け取ったら null にする)
    this.col = 3;
    this.dir = 0;
    this.#skipEmpty();
  }

  get current() { return this.phase === 'ready' ? this.problem.moves[this.index] ?? null : null; }
  get result() {
    return this.cleared ? 'clear' : this.dead ? 'dead' : this.impossible ? 'impossible' : '';
  }
  get progress() { return progressText(this.record, this.problem.cond, this.field); }
  get ojama() { return Math.floor((this.score - this.scoreBase) / 70); }

  /** 現在の手より先にある組ぷよを n 組 */
  next(n) {
    return this.problem.moves.slice(this.index + 1).filter((m) => m.type === 'pair').slice(0, n);
  }

  #skipEmpty() {
    const { moves } = this.problem;
    while (moves[this.index]?.type === 'empty') this.index++;
  }

  shift(v) {
    if (this.current?.type !== 'pair') return;
    if (v < 0 && (this.col > 2 || (this.col === 2 && this.dir !== 3))) this.col--;
    if (v > 0 && (this.col < 5 || (this.col === 5 && this.dir !== 1))) this.col++;
  }

  turn(v) {
    if (this.current?.type !== 'pair') return;
    this.dir = (this.dir + v + 4) % 4;
    if (this.col === 1 && this.dir === 3) this.col = 2;
    if (this.col === 6 && this.dir === 1) this.col = 5;
  }

  /** 操作中の位置に置く(手順に記録して1ステップ進める) */
  put() {
    const m = this.current;
    if (m?.type === 'pair') Object.assign(m, { col: this.col, dir: this.dir, end: 0 });
    return this.advance();
  }

  /** 記録された手順どおりに1ステップ進める */
  advance() {
    if (this.phase === 'done') return false;
    const before = this.field.slice();
    this.landed = [];
    if (this.phase === 'ready') {
      this.#place();
      this.landed = [...before.keys()].filter((p) => before[p] === E.EMPTY && this.field[p] !== E.EMPTY);
    } else if (!E.fall(this.field)) this.#erase();
    else {
      this.landed = E.fallenCells(before, this.field);
      if (!E.hasErase(this.field, this.problem.need)) this.#settle();
    }
    return true;
  }

  #place() {
    const m = this.problem.moves[this.index];
    this.chain = this.record.chain = 0;
    this.record.last = null;
    this.lastErase = null;
    this.scoreBase = Math.floor(this.score / 70) * 70;
    if (m?.type === 'pair') {
      if (!m.col || !E.canPlace(this.field, m.col, m.dir)) this.impossible = true;
      if (m.col) E.placePair(this.field, m.a, m.b, m.col, m.dir);
    } else if (m?.type === 'ojama') {
      E.dropOjama(this.field, m);
    }
    if (E.needsFall(this.field) || E.hasErase(this.field, this.problem.need)) this.phase = 'busy';
    else this.#settle();
  }

  #erase() {
    const e = E.eraseStep(this.field, this.problem.need, this.chain + 1);
    if (!e) { this.#settle(); return; }
    this.chain++;
    this.lastErase = e;
    const points = e.base * e.rate;
    this.score += this.problem.overflow ? points % 65536 : points;
    recordErase(this.record, this.problem.cond, e);
  }

  #settle() {
    const { cond, moves } = this.problem;
    this.lastErase = null;
    if (!this.dead && !this.impossible && cond.type && isCleared(this.record, cond, this.field)) this.cleared = true;
    if (this.field[E.DEAD_CELL]) this.dead = true;
    this.index++;
    this.#skipEmpty();
    this.phase = this.index >= moves.length ? 'done' : 'ready';
    this.col = 3;
    this.dir = 0;
  }

  /** 連鎖を最後まで進める */
  finish() { while (this.phase === 'busy') this.advance(); }

  /** 手 i を置く直前まで進めた状態にする */
  jump(i) {
    this.reset();
    while (this.phase !== 'done' && this.index < i) { this.advance(); this.finish(); }
    this.landed = [];
  }

  undo() {
    if (this.phase === 'busy') { this.jump(this.index); return; }
    const { moves } = this.problem;
    let i = Math.min(this.index, moves.length) - 1;
    while (i > 0 && moves[i].type === 'empty') i--;
    this.jump(Math.max(i, 0));
  }
}

/** 解答(置き方の列)を問題に当てはめた手順を作る */
export function applyAnswer(moves, answer) {
  let k = 0;
  return moves.map((m) => {
    if (m.type !== 'pair') return { ...m };
    const a = answer[k++];
    return { ...m, col: a?.col ?? 0, dir: a?.dir ?? 0, end: 0 };
  });
}

/** 解答どおりに置くとクリアになるか */
export function verifyAnswer(problem, answer) {
  if (!answer?.length || !problem.cond.type) return false;
  const g = new Game({ ...problem, moves: applyAnswer(problem.moves, answer) });
  while (g.phase !== 'done' && !g.result) { g.advance(); g.finish(); }
  return g.cleared;
}

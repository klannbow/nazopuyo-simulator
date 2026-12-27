// 探索を複数のワーカーに手分けさせる。
import { placementsFor } from './solver.js';

export class SolveManager {
  /** onProgress({depth, total, ratio}) / onEnd({status:'found'|'none'|'timeout'|'error', answer}) */
  constructor(problem, { onProgress, onEnd }) {
    const moves = problem.moves.filter((m) => m.type !== 'empty');
    this.problem = { field: problem.field, moves, cond: { ...problem.cond }, need: problem.need };
    this.onProgress = onProgress;
    this.onEnd = onEnd;
    this.total = moves.length;
    this.queue = [];
    this.workers = [];
    this.running = new Map();
    const first = moves.findIndex((m) => m.type === 'pair');
    for (let depth = 1; depth <= moves.length; depth++) {
      if (first < 0 || depth <= first) this.queue.push({ depth, root: null });
      else placementsFor(moves[first]).forEach((_, root) => this.queue.push({ depth, root }));
    }
  }

  /** limit ミリ秒で打ち切る(0なら無制限)。打ち切り後にもう一度呼ぶと続きから調べる */
  start(limit) {
    if (!this.queue.length) { this.onEnd({ status: 'none' }); return; }
    const count = Math.min(Math.max((navigator.hardwareConcurrency || 2) - 1, 1), 8);
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => this.#done(w, data.answer);
      w.onerror = () => this.#end({ status: 'error' });
      w.postMessage({ problem: this.problem });
      this.workers.push(w);
    }
    if (limit) this.timer = setTimeout(() => this.#end({ status: 'timeout' }), limit);
    this.#dispatch();
  }

  #dispatch() {
    for (const w of this.workers) {
      if (this.running.has(w) || !this.queue.length) continue;
      // 手数の少ない解を優先するため、同じ深さが全て終わってから次へ進む
      const [busy] = this.running.values();
      if (busy && busy.depth !== this.queue[0].depth) break;
      const task = this.queue.shift();
      this.running.set(w, task);
      w.postMessage(task);
    }
    const all = [...this.running.values(), ...this.queue];
    const { depth } = all[0];
    const left = all.filter((t) => t.depth === depth).length;
    if (depth !== this.depth) { this.depth = depth; this.size = left; }
    this.onProgress({ depth, total: this.total, ratio: 1 - left / this.size });
  }

  #done(w, answer) {
    this.running.delete(w);
    if (answer) this.#end({ status: 'found', answer });
    else if (!this.queue.length && !this.running.size) this.#end({ status: 'none' });
    else this.#dispatch();
  }

  #end(result) {
    this.stop();
    this.onEnd(result);
  }

  stop() {
    clearTimeout(this.timer);
    this.workers.forEach((w) => w.terminate());
    this.workers = [];
    this.queue.unshift(...this.running.values());
    this.running.clear();
  }
}

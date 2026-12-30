import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { Game, applyAnswer, verifyAnswer } from '../js/game.js';
import { CONDITIONS, conditionText, normalizeCondition } from '../js/conditions.js';
import { decode, encode, queryFromInput, nazoNumber, findNazo } from '../js/codec.js';
import { solve, placementsFor } from '../js/solver.js';
import { readFile } from 'node:fs/promises';
import { usedChars } from '../tools/font.mjs';

// 盤面を下の段から見たままの形で書く(. 空白 / r g b y p / o おじゃま / W 壁 / I 鉄 / K 固)
const field = (...rows) => {
  const f = E.emptyField();
  rows.forEach((row, i) => [...row].forEach((c, x) => {
    f[(13 - rows.length + i) * 8 + x + 1] = '.rgbypoWIK'.indexOf(c);
  }));
  return f;
};
const problem = (f, moves = [], cond = { type: 0, c: 0, n: 0 }) =>
  ({ field: f, moves, cond, need: 4, overflow: false, extraMoves: '', view: '', answer: null });
const run = (p) => { const g = new Game(p); while (g.phase !== 'done') g.advance(); return g; };
const R = 1, G = 2, B = 3, Y = 4;

test('4個で消え、3個では消えない', () => {
  assert.equal(run(problem(field('rrr...'))).score, 0);
  const g = run(problem(field('rrrr..')));
  assert.equal(g.score, 40);
  assert.equal(E.remaining(g.field)[0], 0);
});

test('得点: 連結・色数・連鎖ボーナス', () => {
  assert.equal(run(problem(field('rrrrr.'))).score, 50 * 2);
  assert.equal(run(problem(field('rrrrrr', 'rrrrr.'))).score, 110 * 10);
  assert.equal(run(problem(field('rrrr..', 'gggg..'))).score, 80 * 3);
  // 赤が消えると緑が4つつながる2連鎖: 40 + 40*8
  const g = run(problem(field('..g...', '..r...', 'rrrggg')));
  assert.equal(g.chain, 2);
  assert.equal(g.score, 40 + 320);
});

test('13段目は連結に数えず、消えない', () => {
  const f = field('rrrr..');
  assert.equal(E.groupSize(f, 12 * 8 + 1), 4);
  const col = E.emptyField();
  for (let y = 0; y <= 12; y++) col[y * 8 + 1] = y <= 3 ? R : (y % 2 ? G : B);
  assert.equal(E.hasErase(col, 4), false);
});

test('おじゃま・固ぷよ・鉄・壁', () => {
  let g = run(problem(field('oI....', 'rrrrK.')));
  assert.deepEqual([...g.field.slice(97, 103)], [0, 8, 0, 0, 6, 0]); // 固→おじゃま、鉄は落ちて残る
  assert.equal(g.score, 50);
  // 固ぷよに2個接すると、その場で消える: (4+1+7)*10
  g = run(problem(field('rr....', 'Krr...')));
  assert.equal(g.score, 120);
  g = run(problem(field('g.....', 'W.....', '......')));
  assert.equal(g.field[10 * 8 + 1], G);
});

test('置けるかどうかの判定', () => {
  const tall = (h) => { // 列ごとの高さ
    const f = E.emptyField();
    h.forEach((n, i) => { for (let k = 0; k < n; k++) f[(12 - k) * 8 + i + 1] = E.WALL; });
    return f;
  };
  assert.equal(E.canPlace(tall([0, 0, 0, 0, 0, 0]), 6, 0), true);
  assert.equal(E.canPlace(tall([0, 12, 0, 0, 0, 0]), 1, 0), false); // 12段は越えられない
  assert.equal(E.canPlace(tall([0, 12, 0, 11, 0, 0]), 1, 0), true); // 反対側の11段が足場
  assert.equal(E.canPlace(tall([0, 12, 0, 12, 0, 0]), 1, 0), true); // 両側12段は回転で上がれる
  assert.equal(E.canPlace(tall([0, 13, 0, 11, 0, 0]), 1, 0), false); // 13段は不可
  assert.equal(E.canPlace(tall([12, 0, 0, 0, 0, 0]), 2, 2), true);
  assert.equal(E.canPlace(tall([0, 0, 12, 0, 0, 0]), 3, 0), true); // 回転ぷよは14段目で消滅
  assert.equal(E.canPlace(tall([0, 0, 12, 0, 0, 0]), 3, 2), false); // 軸ぷよが14段目
});

test('壁際の回転と移動', () => {
  const g = new Game(problem(E.emptyField(), [E.pair(R, G)]));
  for (let i = 0; i < 9; i++) g.shift(-1);
  assert.equal(g.col, 1);
  g.turn(-1);
  assert.deepEqual([g.col, g.dir], [2, 3]);
  g.shift(-1);
  assert.equal(g.col, 2);
});

test('クリアとばたんきゅ〜が同時ならクリア優先、不可能な設置の後はクリアしない', () => {
  const cond = { type: 13, c: 1, n: 4 };
  const f = field('....r.', '....rr');
  for (let y = 2; y <= 12; y++) f[y * 8 + 3] = y % 2 ? G : B; // 3列目は11段
  let g = run(problem(f, [E.pair(Y, R, 3, 1)], cond)); // 軸が12段目、回転側で赤が4個つながる
  assert.equal(g.dead, true);
  assert.equal(g.result, 'clear');
  g = run(problem(field('rrr...'), [E.pair(R, G, 0), E.pair(R, G, 4, 0)], cond));
  assert.equal(g.impossible, true);
  assert.equal(g.cleared, false);
});

test('ばたんきゅ〜', () => {
  const f = E.emptyField();
  for (let y = 3; y <= 12; y++) f[y * 8 + 3] = y % 2 ? G : B;
  assert.equal(run(problem(f, [E.pair(R, G, 3, 0)])).dead, true);
  assert.equal(run(problem(f, [E.pair(R, G, 4, 0)])).dead, false);
});

test('クリア条件17種類: 満たす場合と満たさない場合', () => {
  // [種類, c, 満たす盤面, n, 満たさない n]
  const two = field('rrrr..', 'gggg..'); // 2色8個を2箇所同時
  const chain = field('..g...', '..r...', 'rrrggg'); // 2連鎖
  const cases = [
    [10, 0, two, 2, [1, 3]], [11, 0, two, 2, [3]],
    [12, 1, two, 4, [3, 5]], [13, 1, two, 4, [5]], [12, 7, two, 8, [7, 9]],
    [30, 0, chain, 2, [1, 3]], [31, 0, chain, 2, [3]],
    [32, 0, chain, 2, [1, 3]], [33, 2, chain, 2, [3]],
    [40, 0, two, 2, [1, 3]], [41, 0, two, 2, [3]],
    [42, 0, two, 8, [7, 9]], [43, 7, two, 8, [9]],
    [44, 7, two, 2, [1, 3]], [45, 0, two, 2, [3]],
    [52, 1, two, 4, [3, 5]], [53, 7, two, 4, [5]],
  ];
  const seen = new Set();
  for (const [type, c, f, n, bad] of cases) {
    seen.add(type);
    assert.equal(run(problem(f, [], { type, c, n })).cleared, true, `${type} n=${n}`);
    for (const m of bad) assert.equal(run(problem(f, [], { type, c, n: m })).cleared, false, `${type} n=${m}`);
  }
  assert.equal(run(problem(two, [], { type: 2, c: 0, n: 0 })).cleared, true);
  assert.equal(run(problem(field('rrrr.g'), [], { type: 2, c: 0, n: 0 })).cleared, false);
  assert.equal(run(problem(field('rrrr.g'), [], { type: 2, c: 1, n: 0 })).cleared, true);
  assert.equal(run(problem(field('..g...', '..r...', 'rrrgg.'), [], { type: 32, c: 2, n: 1 })).cleared, false);
  assert.equal(seen.size + 1, Object.keys(CONDITIONS).length);
  // 「同時」は連鎖の合計ではない
  assert.equal(run(problem(chain, [], { type: 43, c: 7, n: 8 })).cleared, false);
});

test('条件の文章と補正', () => {
  assert.equal(conditionText({ type: 33, c: 7, n: 3 }), '3連鎖以上&色ぷよ全て消すべし');
  assert.deepEqual(normalizeCondition({ type: 10, c: 3, n: 40 }), { type: 10, c: 0, n: 5 });
});

test('戻る・ジャンプ・記録した手順の再現', () => {
  const g = new Game(problem(field('rrr...'), [E.pair(R, G), E.pair(B, Y), E.pair(Y, Y)]));
  g.shift(1); g.put(); g.finish();
  const after = [...g.field], score = g.score;
  g.put(); g.finish(); g.undo();
  assert.deepEqual([...g.field], after);
  assert.equal(g.score, score);
  assert.equal(g.index, 1);
  g.undo();
  assert.equal(g.index, 0);
  g.advance(); g.finish();
  assert.deepEqual([...g.field], after);
});

test('URL形式', () => {
  // 1段目 赤赤赤空空空 = 11,10,00 → 9,8,0 / 赤軸緑、未設置 = (1*6+0)*2=12→c, 1 / 3連鎖以上
  const p = problem(field('rrr...'), [E.pair(R, G)], { type: 31, c: 0, n: 3 });
  assert.equal(encode(p), '980_c1__v03');
  // 2列目に→で設置: (1*6+1)*2=14→e
  p.moves = [E.pair(R, G, 2, 1)];
  assert.equal(encode(p), '980_ce__v03');
  assert.equal(encode(p, 'problem'), '980_c1__v03');
  p.answer = [{ col: 2, dir: 1 }];
  assert.equal(encode(p, 'answer'), '980_c1__v03_7');
  assert.deepEqual(decode('980_c1__v03_7').answer, p.answer);
  const q = decode(encode(p));
  assert.deepEqual([...q.field], [...p.field]);
  assert.deepEqual(q.moves, p.moves);
  const special = problem(field('.I....', '......', 'K..rg.'), [{ type: 'ojama', base: 2, bits: 0b100001 }]);
  assert.equal(encode(special).split('_')[0], '~08..90012');
  assert.deepEqual([...decode(encode(special)).field], [...special.field]);
  assert.deepEqual(E.ojamaCounts(decode(encode(special)).moves[0]), [3, 2, 2, 2, 2, 3]);
});

test('貼り付けられたURLの検査', () => {
  assert.equal(queryFromInput(' http://ishikawapuyo.net/simu/pn.html?980_c1__v03 '), '980_c1__v03');
  assert.equal(queryFromInput('https://x.test/?%7E9_c1&utm=1#a'), '~9_c1');
  for (const bad of ['', 'https://example.com/', 'http://www.puyop.com/s/abc', 'https://x.test/?<script>']) {
    assert.throws(() => queryFromInput(bad));
  }
});

test('問題ページのURLと問題データ', () => {
  const url = 'https://ishikawapuyo.net/nazo/detail.html?&ct=50&lv=0123456&cs=1&ce=10&nn=0&sk=0&so=1&no=336';
  assert.equal(nazoNumber(url), '336');
  assert.equal(nazoNumber('https://ishikawapuyo.net/nazo/detail.html?no=5'), '5');
  assert.equal(nazoNumber('https://ishikawapuyo.net/simu/pn.html?980_c1__v03'), null);
  assert.equal(nazoNumber('https://example.com/?u=ishikawapuyo.net/nazo/detail.html?no=5'), null);
  const data = "d[d.length] = '33,,a,1,1,x,111__,,';\nd[d.length] = '336,2016/12/30,a,4,1,x,980_c1__v03,メモ,';\n";
  assert.equal(findNazo(data, '336'), '980_c1__v03');
  assert.equal(findNazo(data, '3'), null);
});

test('解答探索: 枝刈りなしの総当たりと、解の有無・最短手数が一致する', () => {
  let seed = 5;
  const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 65536) % n; };
  const brute = (p, k = 0, path = []) => { // 解くときと同じ Game だけを使う
    if (path.length && verifyAnswer(p, path)) return path.length;
    if (k === p.moves.length) return Infinity;
    const g = new Game({ ...p, moves: applyAnswer(p.moves, path) });
    g.jump(k);
    if (g.dead) return Infinity;
    let best = Infinity;
    for (let col = 1; col <= 6; col++) for (let dir = 0; dir < 4; dir++) {
      if (E.canPlace(g.field, col, dir)) best = Math.min(best, brute(p, k + 1, [...path, { col, dir }]));
    }
    return best;
  };
  const types = Object.keys(CONDITIONS).map(Number);
  let found = 0, none = 0;
  for (let t = 0; t < 170; t++) {
    const f = E.emptyField(), tall = t % 5 === 0;
    for (let x = 1; x <= 6; x++) {
      const h = tall ? 8 + rnd(5) : rnd(5);
      for (let k = 0; k < h; k++) f[(12 - k) * 8 + x] = rnd(9) === 0 ? [6, 7, 8, 9][rnd(4)] : 1 + rnd(3);
    }
    if (f[E.DEAD_CELL]) f[E.DEAD_CELL] = 0;
    const cond = normalizeCondition({ type: types[t % types.length], c: rnd(8), n: 1 + rnd(5) });
    const p = problem(f, [E.pair(1 + rnd(3), 1 + rnd(3)), E.pair(1 + rnd(3), 1 + rnd(3))], cond);
    const answer = solve(p);
    const expected = brute(p);
    assert.equal(answer?.length ?? Infinity, expected, encode(p));
    if (answer) { found++; assert.equal(verifyAnswer(p, answer), true); } else none++;
  }
  assert.ok(found > 20 && none > 20, `解あり${found} 解なし${none}`);
  assert.equal(placementsFor(E.pair(R, R)).length, 11);
  assert.equal(placementsFor(E.pair(R, G)).length, 22);
});

test('画面の文字が全てフォントに含まれている(失敗したら node tools/font.mjs を実行)', async () => {
  const have = new Set(await readFile(new URL('../fonts/chars.txt', import.meta.url), 'utf8'));
  assert.deepEqual([...await usedChars()].filter((c) => !have.has(c)), []);
});

test('着地したマスを、置いた時と落ちた時に求める', () => {
  const at = (x, y) => y * 8 + x;
  const sorted = (cells) => [...cells].sort((a, b) => a - b);
  const g = new Game({ field: E.emptyField(), moves: [E.pair(R, G, 3, 1)], cond: normalizeCondition({ type: 0 }), need: 4 });
  assert.deepEqual(g.landed, []);
  g.advance();
  assert.deepEqual(sorted(g.landed), [at(3, 12), at(4, 12)]);
  g.undo();
  assert.deepEqual(g.landed, []);

  // 同じ色が積み重なったまま落ちても、全て着地とみなす。すき間より下と、壁に支えられたものは含めない
  const before = E.emptyField();
  before[at(1, 12)] = R; before[at(1, 11)] = E.POP; before[at(1, 10)] = G; before[at(1, 9)] = G;
  before[at(2, 11)] = E.WALL; before[at(2, 10)] = R;
  const after = before.slice();
  E.fall(after);
  assert.deepEqual(sorted(E.fallenCells(before, after)), [at(1, 10), at(1, 11)]);
});

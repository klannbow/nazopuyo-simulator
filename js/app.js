// 画面の制御。
import * as E from './engine.js';
import { Game, applyAnswer, verifyAnswer } from './game.js';
import { decode, encode, queryFromInput, nazoNumber } from './codec.js';
import { CONDITIONS, COLOR_LABELS, conditionText, normalizeCondition } from './conditions.js';
import { SolveManager } from './solve-manager.js';
import * as D from './draw.js';

const $ = (id) => document.getElementById(id);
const PUYO_NAMES = ['空白', '赤', '緑', '青', '黄', '紫', 'おじゃま', '壁', '鉄', '固'];
const ARROWS = ['↑', '→', '↓', '←'];
const ENDS = ['未設置', 'WIN', 'LOSE', 'END'];
const PLAY = '<svg class="solid" viewBox="0 0 32 32" aria-hidden="true"><path d="M10 7v18l15-9z"/></svg>再生';
const PAUSE = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 8v16M21 8v16"/></svg>';
const CHAIN_MS = 350, BOUNCE_MS = 320, CLEAR_MS = 1500, SOLVE_LIMIT = 60000, MAX_MOVES = 16;

// ---- 設定 ----
const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
const SETTINGS = {
  next: ['NEXT表示数', 2, range(0, 4).map((v) => [v, v])],
  chain: ['連鎖の進め方', 'step', [['auto', '自動'], ['step', '1ステップずつ']]],
  symbols: ['色の目印', 'off', [['off', 'なし'], ['on', 'あり']]],
  defaultMoves: ['配ぷよの初期手数', 4, range(1, MAX_MOVES).map((v) => [v, v])],
  pad: ['操作ボタンの配置', 'auto', [['auto', '自動'], ['pc', 'PC'], ['phone', 'スマートフォン'], ['numpad', 'テンキー型']]],
  padHeight: ['操作ボタンの高さ', 0, [[0, '自動'], ...range(40, 160, 8).map((v) => [v, `${v}px`])]],
  padMargin: ['操作ボタンの上の余白', 0, range(0, 160, 8).map((v) => [v, `${v}px`])],
};
const readStore = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
const writeStore = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); } catch { /* 保存できなくても使える */ } };
const saved = readStore(localStorage, 'nazopuyo-settings') ?? {};
const settings = Object.fromEntries(Object.entries(SETTINGS).map(([k, [, def, options]]) =>
  [k, options.some(([v]) => v === saved[k]) ? saved[k] : def]));
const symbols = () => settings.symbols === 'on';

// ---- 状態 ----
const urlQuery = () => { try { return location.search ? queryFromInput(location.href) : ''; } catch { return ''; } };
// 再読み込みやタブの破棄で作業が消えないように控えておく
const draftStore = () => (location.search ? sessionStorage : localStorage);
const draftKey = () => `nazopuyo-draft${location.search}`;
const draft = () => readStore(draftStore(), draftKey()) ?? urlQuery();
let problem = decode(draft());
let game = new Game(problem);
let tab = urlQuery() ? 'play' : 'edit'; // 問題のURLでなければ、空の盤面を見せずに作問から始める
let brush = 1;
let ownGame = null; // 解答の表示中だけ、自分の手順の Game を退避する
let autoplay = 0; // 自動再生の間隔(0なら停止)
let timer = 0;

const setHTML = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } };
const option = (value, label, selected) => `<option value="${value}"${selected ? ' selected' : ''}>${label}</option>`;

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2200);
}

// 自分で解いてクリアした瞬間だけ、盤面に大きく出す
let clearTimer;
function hideClear() {
  clearTimeout(clearTimer);
  $('clear-banner').classList.remove('show');
}
function celebrate(wasCleared) {
  if (wasCleared || !game.cleared || tab !== 'play' || ownGame) return;
  $('clear-banner').classList.add('show');
  clearTimer = setTimeout(hideClear, CLEAR_MS);
}
document.addEventListener('pointerdown', hideClear);

// ---- 進行 ----
const canReplay = () => {
  const m = game.current;
  if (game.phase === 'ready' && !m) return true; // 手のない盤面
  return m && (m.type === 'ojama' || (m.type === 'pair' && m.col > 0));
};

function schedule() {
  clearTimeout(timer);
  const chaining = game.phase === 'busy';
  if (!autoplay && !(chaining && settings.chain === 'auto')) return;
  timer = setTimeout(() => {
    if (game.phase !== 'busy' && !canReplay()) { stopAutoplay(); render(); return; }
    const wasCleared = game.cleared;
    game.advance();
    update();
    celebrate(wasCleared);
  }, autoplay || CHAIN_MS);
}
function stopAutoplay() { autoplay = 0; clearTimeout(timer); }
function update() { render(); schedule(); }

function step(place) {
  if (game.phase === 'busy' && settings.chain === 'auto') game.finish();
  else if (place && !ownGame) game.put();
  else game.advance();
}

const ACTIONS = {
  left: () => game.shift(-1),
  right: () => game.shift(1),
  ccw: () => game.turn(-1),
  cw: () => game.turn(1),
  put: () => step(true),
  next: () => step(false),
  first: () => game.reset(),
  undo: () => game.undo(),
  autoplay: () => {
    if (game.phase === 'done') game.reset();
    if (game.phase === 'ready' && !canReplay()) { toast('記録された手順がありません'); return; }
    autoplay = Number($('speed').value);
  },
  clear: () => {
    if (ownGame || !confirm('操作を全てクリアしますか?')) return;
    for (const m of problem.moves) if (m.type === 'pair') Object.assign(m, { col: 0, dir: 0, end: 0 });
    game.reset();
  },
};
function act(name) {
  const wasPlaying = autoplay > 0, wasCleared = game.cleared;
  hideClear();
  // 移動や回転では、進行中の連鎖を止めない
  if (!['left', 'right', 'ccw', 'cw'].includes(name)) stopAutoplay();
  if (name !== 'autoplay' || !wasPlaying) ACTIONS[name]();
  update();
  celebrate(wasCleared);
}

function load(query) {
  hideClear();
  leaveAnswer();
  stopAutoplay();
  problem = decode(query);
  if (problem.moves.length > MAX_MOVES) toast(`${problem.moves.length}手の問題です`);
  if (tab === 'edit') padMoves();
  game = new Game(problem);
}

/** 開いている問題のURLを入力欄に出す(自分で作った問題なら空) */
function showOpenedUrl() {
  $('import-url').value = urlQuery() ? location.href : '';
  $('import-error').textContent = '';
}
/** 開いたときのURLの内容から変わっているか。mode は encode と同じ */
const changedFromUrl = (mode) => encode(problem, mode) !== encode(decode(urlQuery()), mode);

// ---- 描画 ----
const moveText = (m) => (m.type === 'ojama' ? `[${E.ojamaCounts(m).join('')}]`
  : m.type === 'empty' ? '(空き)' : m.col ? `${m.col}${ARROWS[m.dir]}` : m.end ? ENDS[m.end] : '');
const moveIcons = (m) => (m.type === 'pair' ? icon(m.a) + icon(m.b) : m.type === 'ojama' ? icon(6) : '');
const icon = (c) => D.icon(c, symbols(), PUYO_NAMES[c]);

function showStatus(el) {
  const { result, progress } = game;
  el.className = result === 'clear' ? 'is-clear' : result ? 'is-fail' : '';
  el.textContent = { clear: 'クリア!', dead: 'ばたんきゅ〜', impossible: '不可能な設置' }[result] ?? progress;
}

// 着地したぷよが弾む動き。つぶれる→伸びる→少しつぶれる、で落ち着く
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let bounce = null; // { cells, start, k }
let bounceFrame = 0;
function startBounce() {
  if (!game.landed) return; // 着地の後に操作しただけなら、動きを続ける
  cancelAnimationFrame(bounceFrame);
  bounce = game.landed.length && !reducedMotion.matches ? { cells: game.landed, start: performance.now(), k: 0 } : null;
  game.landed = null;
  if (bounce) bounceFrame = requestAnimationFrame(stepBounce);
}
function stepBounce(now) {
  const t = Math.max(0, (now - bounce.start) / BOUNCE_MS);
  if (t < 1) {
    bounce.k = 0.24 * Math.sin(3 * Math.PI * t) * (1 - t);
    bounceFrame = requestAnimationFrame(stepBounce);
  } else bounce = null;
  if (tab === 'play') drawBoard();
  if (tab === 'edit') drawEditBoard();
}

function render() {
  startBounce();
  for (const b of $('tabs').children) b.toggleAttribute('aria-current', b.dataset.tab === tab);
  for (const name of ['play', 'edit', 'share', 'settings']) $(`view-${name}`).hidden = name !== tab;
  const count = problem.moves.filter((m) => m.type !== 'empty').length;
  document.title = problem.cond.type ? `(${count}手)${conditionText(problem.cond)}` : 'なぞぷよシミュレータ';
  if (tab === 'play') renderPlay();
  if (tab === 'edit') renderEdit();
  if (tab === 'share') renderShare();
  writeStore(draftStore(), draftKey(), encode(problem));
}

function padType() {
  if (settings.pad !== 'auto') return settings.pad;
  return matchMedia('(pointer: coarse)').matches ? 'phone' : 'pc';
}

function renderPlay() {
  $('goal').textContent = conditionText(problem.cond);
  showStatus($('status'));
  $('answer-banner').hidden = !ownGame;
  $('answer-open').hidden = !!ownGame;

  const type = padType(), pad = $('pad');
  pad.dataset.type = type;
  pad.style.marginTop = `${settings.padMargin}px`;
  if (settings.padHeight) pad.style.setProperty('--btn-h', `${settings.padHeight}px`);
  else pad.style.removeProperty('--btn-h');
  const home = type === 'phone' && !sideBySide.matches ? $('history-side') : pad;
  if ($('history').parentNode !== home) home.prepend($('history'));

  const m = game.current, movable = m?.type === 'pair' && !ownGame;
  for (const b of pad.querySelectorAll('[data-act=left],[data-act=right],[data-act=cw],[data-act=ccw]')) b.disabled = !movable && game.phase !== 'busy';

  const chaining = game.phase === 'busy' || game.chain > 0;
  $('chain').textContent = chaining && game.chain ? `${game.chain}連鎖` : '';
  $('score').textContent = problem.need !== 4 ? '?'
    : game.lastErase ? `${game.lastErase.base} x ${game.lastErase.rate}` : game.score;
  D.drawOjama(D.prepare($('ojama'), 126, 20), problem.need === 4 ? game.ojama : 0, 20, 126);

  $('next-box').hidden = settings.next === 0;
  const ns = 24;
  D.drawNext(D.prepare($('next'), Math.max(settings.next, 1) * ns * 1.3, ns * 2), game.next(settings.next), 0, 0, ns, symbols());
  $('next').setAttribute('aria-label', 'NEXT ' + game.next(settings.next).map((p) => PUYO_NAMES[p.a] + PUYO_NAMES[p.b]).join(' '));

  setHTML($('log-list'), game.problem.moves.map((move, i) => (move.type === 'empty' ? '' :
    `<li><button data-jump="${i}"${i === game.index ? ' aria-current="step"' : ''}><span class="no">${i + 1}</span><span>${moveIcons(move)}</span><span>${moveText(move)}</span></button></li>`)).join('')
    || '<li class="note">配ぷよがありません。「作る」で追加できます。</li>');
  $('import-note').textContent = urlQuery() && changedFromUrl('problem')
    ? '編集前の問題のURLです。今の問題を送るには「共有」を使ってください。' : '';
  setHTML($('autoplay'), autoplay ? `${PAUSE}一時停止` : PLAY);
  drawBoard();
}

// css/style.css の横並びレイアウトと同じ条件
const sideBySide = matchMedia('(min-width: 760px), (orientation: landscape) and (min-width: 560px) and (max-height: 560px)');

function drawBoard() {
  // 縦持ちでは、問題文と操作ボタンを除いた残りの高さを盤面に使う
  const used = $('stage').offsetTop + $('pad').offsetHeight + settings.padMargin + 14;
  $('stage').style.height = sideBySide.matches ? '' : `${Math.max(272, document.documentElement.clientHeight - used)}px`;
  const { clientWidth: w, clientHeight: h } = $('stage');
  // 盤面の枠(上下左右6pxと影4px)と、右の欄(128px+すき間12px)を除く
  const s = Math.max(14, Math.min(Math.floor((h - 16) / 16), Math.floor((w - 152) / 6), 44));
  D.drawPlay(D.prepare($('board'), s * 6, s * 16), game, 0, 0, s, { symbols: symbols(), topRow: problem.topRow, bounce });
}

const atStart = () => game.index === firstMove() && game.phase === 'ready';
const firstMove = () => { const i = problem.moves.findIndex((m) => m.type !== 'empty'); return i < 0 ? problem.moves.length : i; };

let editCell = 30;
function drawEditBoard() {
  D.drawField(D.prepare($('edit-board'), editCell * 6, editCell * 13), game.field, 0, 0, editCell, { symbols: symbols(), bounce });
}
let showSteps = false; // 配ぷよの欄で、置く列と向きも編集する
function renderEdit() {
  setHTML($('palette'), PUYO_NAMES.map((name, c) =>
    `<button data-brush="${c}" aria-pressed="${c === brush}">${c ? D.icon(c, symbols(), '') : ''}${name}</button>`).join(''));
  // パレットを下に固定する幅では、盤面の一番下まで見える大きさにする(押しにくくならない範囲で)
  const paletteFixed = getComputedStyle($('palette')).position === 'fixed';
  const boardTop = $('edit-board').getBoundingClientRect().top + scrollY;
  const room = document.documentElement.clientHeight - $('palette').offsetHeight - boardTop - 14;
  editCell = paletteFixed ? Math.max(26, Math.min(34, Math.floor(room / 13))) : 34;
  drawEditBoard();
  showStatus($('edit-status'));
  if (!atStart() && !game.result) $('edit-status').textContent = `動作確認中 ${game.progress}`;
  setHTML(document.querySelector('#view-edit [data-act=autoplay]'), autoplay ? `${PAUSE}停止` : PLAY);


  const { cond } = problem, def = CONDITIONS[cond.type];
  setHTML($('cond-type'), option(0, '未設定', !def) + Object.entries(CONDITIONS).map(([k, d]) => option(k, d.text, +k === cond.type)).join(''));
  $('cond-c-box').hidden = !def?.colors;
  $('cond-n-box').hidden = !def?.n;
  if (def?.colors) setHTML($('cond-c'), def.colors.map((c) => option(c, COLOR_LABELS[c], c === cond.c)).join(''));
  if (def?.n) setHTML($('cond-n'), [...new Set([cond.n, ...range(...def.n)])].sort((a, b) => a - b).map((n) => option(n, n, n === cond.n)).join(''));
  $('cond-text').textContent = conditionText(cond);

  const focus = document.activeElement?.dataset?.key;
  setHTML($('edit-moves'), problem.moves.map((m, i) => {
    const puyoButton = (part, c) => `<button data-puyo="${i},${part}" data-key="${i}${part}" aria-label="${i + 1}手目 ${part === 'a' ? '軸' : '回転'}ぷよ ${PUYO_NAMES[c]}">${c ? icon(c) : ''}</button>`;
    let rest = '';
    if (m.type === 'pair' && showSteps) {
      const value = m.col ? m.col : `e${m.end}`;
      rest = `<select data-col="${i}" data-key="${i}c" aria-label="${i + 1}手目 置く列">${
        ENDS.map((t, e) => option(`e${e}`, t, value === `e${e}`)).join('')}${range(1, 6).map((c) => option(c, `${c}列目`, value === c)).join('')}</select>`;
      if (m.col) rest += `<select data-dir="${i}" data-key="${i}d" aria-label="${i + 1}手目 向き">${ARROWS.map((a, d) =>
        ((d === 1 && m.col === 6) || (d === 3 && m.col === 1) ? '' : option(d, a, d === m.dir))).join('')}</select>`;
    } else if (m.type === 'ojama') {
      rest = `<span class="counts">${E.ojamaCounts(m).map((n, x) =>
        `<select data-count="${i},${x}" data-key="${i}n${x}" aria-label="${i + 1}手目 ${x + 1}列目に降る数">${range(0, 5).map((v) => option(v, v, v === n)).join('')}</select>`).join('')}</span>`;
    }
    const [a, b] = m.type === 'pair' ? [m.a, m.b] : m.type === 'ojama' ? [6, 0] : [0, 0];
    return `<li><span class="no">${i + 1}</span>${puyoButton('a', a)}${m.type === 'ojama' ? '' : puyoButton('b', b)}${rest}</li>`;
  }).join(''));
  if (focus && !document.activeElement?.dataset?.key) document.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  setHTML($('move-count'), range(0, Math.max(MAX_MOVES, problem.moves.length)).map((n) => option(n, n, n === problem.moves.length)).join(''));

  const valid = verifyAnswer(problem, problem.answer);
  $('answer-state').textContent = !problem.answer ? '登録されていません。解答を付けておくと、長い問題でもすぐに表示できます。'
    : valid ? '登録済みです(クリアになることを確認しました)。' : '登録された解答では、今の問題はクリアになりません。';
  $('answer-remove').hidden = !problem.answer;
}

function padMoves(n = Math.max(settings.defaultMoves, problem.moves.length)) {
  while (problem.moves.length < n) problem.moves.push({ type: 'empty' });
}

/** 今の手順がクリアになるなら、解答の形にして返す */
function currentAnswer() {
  const pairs = problem.moves.filter((m) => m.type === 'pair');
  const end = pairs.findIndex((m) => !m.col);
  const list = (end < 0 ? pairs : pairs.slice(0, end)).map(({ col, dir }) => ({ col, dir }));
  return verifyAnswer(problem, list) ? list : null;
}

// ---- 作る ----
function edited() { stopAutoplay(); game.reset(); render(); }

const EDIT_KEYS = { s: 0, r: 1, g: 2, b: 3, y: 4, p: 5, o: 6, j: 6, w: 7, t: 8, i: 8, k: 9 };

function paint(e) {
  const box = $('edit-board').getBoundingClientRect();
  const x = Math.floor((e.clientX - box.left) / editCell) + 1, y = Math.floor((e.clientY - box.top) / editCell);
  if (x < 1 || x > 6 || y < 0 || y > 12 || problem.field[y * 8 + x] === brush) return;
  problem.field[y * 8 + x] = brush;
  edited();
}
let painting = false;
$('edit-board').addEventListener('pointerdown', (e) => {
  if (!atStart()) { edited(); toast('最初の状態に戻しました。続けて編集できます'); return; }
  painting = true;
  $('edit-board').setPointerCapture(e.pointerId);
  paint(e);
});
$('edit-board').addEventListener('pointermove', (e) => { if (painting) paint(e); });
for (const type of ['pointerup', 'pointercancel']) $('edit-board').addEventListener(type, () => { painting = false; });

$('palette').addEventListener('click', (e) => {
  const b = e.target.closest('[data-brush]');
  if (b) { brush = +b.dataset.brush; render(); $('palette').children[brush].focus(); }
});

$('edit-moves').addEventListener('click', (e) => {
  const b = e.target.closest('[data-puyo]');
  if (!b) return;
  const [i, part] = b.dataset.puyo.split(','), m = problem.moves[i];
  if (brush > 6) { toast('配ぷよには、色ぷよかおじゃまを選んでください'); return; }
  if (brush === 0) problem.moves[i] = { type: 'empty' };
  else if (brush === 6) { if (m.type !== 'ojama') problem.moves[i] = { type: 'ojama', base: 0, bits: 0 }; }
  else if (m.type === 'pair') m[part] = brush;
  else problem.moves[i] = E.pair(brush, brush);
  edited();
});

$('edit-moves').addEventListener('change', ({ target: t }) => {
  if (t.dataset.col) {
    const m = problem.moves[t.dataset.col], end = t.value.startsWith('e');
    m.col = end ? 0 : +t.value;
    m.end = end ? +t.value[1] : 0;
    if (end || (m.col === 6 && m.dir === 1) || (m.col === 1 && m.dir === 3)) m.dir = 0;
  } else if (t.dataset.dir) {
    problem.moves[t.dataset.dir].dir = +t.value;
  } else if (t.dataset.count) {
    // 列ごとの差は1個までなので、他の列を近い数に合わせる
    const [i, x] = t.dataset.count.split(',').map(Number), m = problem.moves[i], v = +t.value;
    const counts = E.ojamaCounts(m);
    counts[x] = v;
    const others = counts.filter((_, k) => k !== x);
    let base = Math.min(v, ...others);
    if (Math.max(...counts) - base > 1) base = v > Math.min(...others) ? v - 1 : v;
    base = Math.min(base, 4);
    m.base = base;
    m.bits = counts.reduce((bits, n, k) => bits | (n > base ? 32 >> k : 0), 0);
  }
  edited();
});

$('move-count').addEventListener('change', (e) => {
  const n = +e.target.value;
  if (problem.moves.slice(n).some((m) => m.type !== 'empty') && !confirm(`${n + 1}手目以降を消しますか?`)) { delete e.target.dataset.html; render(); return; }
  problem.moves.length = Math.min(n, problem.moves.length);
  padMoves(n);
  edited();
});

$('show-steps').addEventListener('change', (e) => { showSteps = e.target.checked; render(); });

$('cond-form').addEventListener('change', () => {
  problem.cond = normalizeCondition({
    type: +$('cond-type').value,
    c: $('cond-c').value ? +$('cond-c').value : 0,
    n: $('cond-n').value ? +$('cond-n').value : 4,
  });
  edited();
});
$('clear-field').addEventListener('click', () => {
  if (!confirm('盤面をクリアしますか?')) return;
  problem.field = E.emptyField();
  edited();
});
$('clear-moves').addEventListener('click', () => {
  if (!confirm('配ぷよをクリアしますか?')) return;
  problem.moves.fill(null).forEach((_, i) => { problem.moves[i] = { type: 'empty' }; });
  edited();
});
$('answer-register').addEventListener('click', () => {
  const a = currentAnswer();
  if (!a) { toast('今の手順ではクリアになりません'); return; }
  problem.answer = a;
  toast('解答を登録しました');
  render();
});
$('answer-remove').addEventListener('click', () => { problem.answer = null; render(); });

// ---- 解答表示 ----
const dialog = $('answer-dialog'), body = $('answer-body');
let solver = null;
let solved = { key: null }; // 同じ問題をもう一度調べないための控え

function answerScreen(html, handlers = {}) {
  body.innerHTML = html + '<button data-do="close">閉じる</button>';
  body.onclick = (e) => {
    const name = e.target.closest('[data-do]')?.dataset.do;
    if (name === 'close') dialog.close();
    else if (name) handlers[name]();
  };
}
dialog.addEventListener('close', () => { solver?.stop(); solver = null; });

function openAnswer() {
  stopAutoplay();
  if (game.phase === 'busy') game.finish();
  render();
  dialog.showModal();
  if (!problem.cond.type) { answerScreen('<h2>解答</h2><p>クリア条件が設定されていないため、解答を探せません。</p>'); return; }
  if (!problem.moves.some((m) => m.type === 'pair')) { answerScreen('<h2>解答</h2><p>組ぷよがないため、解答を探せません。</p>'); return; }
  if (tab === 'edit') { findAnswer((a, from) => showAnswer(a, a.length, from)); return; }
  answerScreen(`<h2>解答を見る</h2><p>どこまで表示しますか?</p>
    <button data-do="hint" class="primary">ヒント(最初の1手だけ)</button><button data-do="all">解答をすべて表示</button>`, {
    hint: () => findAnswer((a, from) => showAnswer(a, 1, from)),
    all: () => findAnswer((a, from) => showAnswer(a, a.length, from)),
  });
}

function findAnswer(found) {
  if (tab === 'play' && verifyAnswer(problem, problem.answer)) { found(problem.answer, 'registered'); return; }
  const key = encode(problem, 'problem');
  if (solved.key === key) { finish(solved); return; }
  solver = new SolveManager(problem, {
    onProgress: ({ depth, total, ratio }) => {
      if (!$('solve-bar')) return;
      $('solve-text').textContent = `${depth}手で解ける手順を調べています(全${total}手)`;
      $('solve-bar').value = ratio;
    },
    onEnd: finish,
  });
  begin(SOLVE_LIMIT);

  function begin(limit) {
    answerScreen('<h2>解答を探しています</h2><p id="solve-text">準備中</p><progress id="solve-bar" max="1" value="0"></progress><button data-do="cancel">中止</button>',
      { cancel: () => { solver.stop(); finish({ status: 'timeout' }); } });
    solver.start(limit);
  }
  function finish({ status, answer }) {
    if (status === 'found' || status === 'none') solved = { key, status, answer };
    if (status === 'found') found(answer, 'solver');
    else if (status === 'none') answerScreen('<h2>この手数では解けません</h2><p>すべての置き方を調べましたが、クリアになる手順はありませんでした。</p>');
    else if (status === 'error') answerScreen('<h2>解答を探せませんでした</h2><p>ブラウザが探索の処理に対応していない可能性があります。最新版でお試しください。</p>');
    else {
      answerScreen('<h2>見つかりませんでした</h2><p>途中で終わったため、解がないとは限りません。</p><button data-do="more" class="primary">続きから探す(時間制限なし)</button>',
        { more: () => begin(0) });
    }
  }
}

function showAnswer(answer, shown, from) {
  let k = 0;
  const lines = applyAnswer(problem.moves, answer).flatMap((m, i) => {
    if (m.type === 'empty' || k >= shown) return [];
    if (m.type === 'pair') k++;
    return [`<li><span class="no">${i + 1}</span><span>${moveIcons(m)}</span><strong>${moveText(m)}</strong>${m.type === 'pair' ? `<span class="note">軸ぷよを${m.col}列目、回転ぷよは${'上右下左'[m.dir]}</span>` : ''}</li>`];
  });
  const all = shown >= answer.length;
  answerScreen(`<h2>${all ? `解答(${answer.length}手)` : 'ヒント'}</h2><ol>${lines.join('')}</ol>
    <p class="note">${from === 'registered' ? '問題に登録されている解答です。' : '自動で見つけた解答です。出題者の想定とは違うことがあります。'}</p>
    ${all ? '<button data-do="play" class="primary">盤面で再生</button>' : '<button data-do="more">もう1手見る</button><button data-do="all">すべて表示</button>'}
    ${tab === 'edit' ? '<button data-do="register">この解答を問題に登録</button>' : ''}`, {
    more: () => showAnswer(answer, shown + 1, from),
    all: () => showAnswer(answer, answer.length, from),
    play: () => { dialog.close(); playAnswer(answer); },
    register: () => { problem.answer = answer; dialog.close(); toast('解答を登録しました'); render(); },
  });
}

function playAnswer(answer) {
  ownGame = game;
  game = new Game({ ...problem, moves: applyAnswer(problem.moves, answer) });
  tab = 'play';
  autoplay = 500;
  update();
}
function leaveAnswer() {
  if (!ownGame) return;
  stopAutoplay();
  game = ownGame;
  game.landed = []; // 解答の盤面の弾む動きを引き継がない
  ownGame = null;
}
$('answer-open').addEventListener('click', openAnswer);
$('answer-check').addEventListener('click', openAnswer);
$('answer-exit').addEventListener('click', () => { leaveAnswer(); render(); });

// ---- 共有 ----
const shareMode = () => document.querySelector('[name=mode]:checked').value;
function renderShare() {
  const registered = verifyAnswer(problem, problem.answer) ? problem.answer : null;
  const answer = registered ?? currentAnswer();
  const mode = shareMode();
  $('share-note').textContent = mode !== 'answer' ? ''
    : answer ? (registered ? '登録された解答を付けます。' : '今の手順を解答として付けます。')
      : 'クリアになる解答がまだありません。「作る」で登録するか、自分で解いてから作ってください。';
  const usable = mode !== 'answer' || !!answer;
  const base = location.origin + location.pathname;
  const url = usable ? `${base}?${encode({ ...problem, answer: mode === 'problem' ? null : mode === 'answer' ? answer : registered }, mode)}` : '';
  $('share-url').value = url;
  $('share-copy').disabled = !usable;
  $('share-x').hidden = !usable;
  $('share-x').href = `https://twitter.com/intent/tweet?${new URLSearchParams({ text: document.title, url, hashtags: 'なぞぷよ' })}`;
}
$('share-mode').addEventListener('change', render);
$('share-copy').addEventListener('click', async () => {
  const input = $('share-url');
  let ok = false;
  try { await navigator.clipboard.writeText(input.value); ok = true; } catch {
    // https でない場合(同じWi-Fiのスマホなど)は従来の方法を使う
    input.focus();
    input.setSelectionRange(0, input.value.length);
    ok = document.execCommand('copy');
  }
  toast(ok ? 'URLをコピーしました' : 'コピーできませんでした。URLを選択してコピーしてください');
});
// 隠し機能: 問題ページのURLも読み込める(付属のサーバーで開いているときだけ)。画面では案内しない
async function fetchNazo(no) {
  let data;
  try { data = await (await fetch(new URL(`nazo/${no}`, document.baseURI))).json(); } catch {
    throw new Error('ぷよシミュレータのURL(https://ishikawapuyo.net/simu/)を入力してください');
  }
  if (data.error) throw new Error(data.error);
  return data.query;
}
$('import').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('import-error').textContent = '';
  const button = e.target.querySelector('button');
  button.disabled = true;
  try {
    const text = $('import-url').value, no = nazoNumber(text);
    const query = queryFromInput(no ? await fetchNazo(no) : text);
    if (query !== urlQuery()) {
      // 前の問題は控えに残っているので、ブラウザの「戻る」で続きから再開できる
      history.pushState(null, '', `?${query}`);
    } else if (changedFromUrl('moves') && !confirm('最初の状態に戻しますか?置いた手順や編集した内容は消えます。')) return;
    load(query);
    showOpenedUrl();
    render();
    toast('問題を読み込みました');
  } catch (err) { $('import-error').textContent = err.message; } finally { button.disabled = false; }
});
$('image-make').addEventListener('click', () => {
  const s = 32, pairs = game.next(settings.next), canvas = document.createElement('canvas');
  canvas.width = s * 6 + 32 + (pairs.length ? pairs.length * s * 1.3 + 12 : 0);
  canvas.height = s * 16 + 32;
  const g = canvas.getContext('2d');
  g.fillStyle = '#bfe8ff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  D.drawPlay(g, game, 16, 16, s, { symbols: symbols(), topRow: problem.topRow });
  D.drawNext(g, pairs, s * 6 + 32, 16 + s * 3, s, symbols());
  $('image').src = $('image-save').href = canvas.toDataURL('image/png');
  $('image').hidden = $('image-save').hidden = false;
});

// ---- 設定 ----
$('settings').innerHTML = Object.entries(SETTINGS).map(([k, [label, , options]]) =>
  `<label>${label}<select data-setting="${k}">${options.map(([v, t]) => option(v, t, settings[k] === v)).join('')}</select></label>`).join('');
$('settings').addEventListener('change', ({ target: t }) => {
  settings[t.dataset.setting] = SETTINGS[t.dataset.setting][2].find(([v]) => String(v) === t.value)[0];
  writeStore(localStorage, 'nazopuyo-settings', settings);
});

// ---- 入力 ----
$('tabs').addEventListener('click', (e) => {
  const next = e.target.closest('[data-tab]')?.dataset.tab;
  if (!next || next === tab) return;
  stopAutoplay();
  leaveAnswer();
  game.finish();
  tab = next;
  if (tab === 'edit') { padMoves(); game.reset(); }
  $('image').hidden = $('image-save').hidden = true;
  update();
  scrollTo(0, 0);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) act(b.dataset.act);
});
$('autoplay').addEventListener('click', () => act('autoplay'));
$('speed').addEventListener('change', () => { if (autoplay) { autoplay = +$('speed').value; schedule(); } });
$('log-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-jump]');
  if (!b) return;
  stopAutoplay();
  game.jump(+b.dataset.jump);
  render();
});

const PLAY_KEYS = {
  4: 'left', b: 'left', arrowleft: 'left', 6: 'right', m: 'right', arrowright: 'right',
  1: 'ccw', z: 'ccw', k: 'ccw', 3: 'cw', 5: 'cw', x: 'cw', l: 'cw', arrowup: 'cw',
  2: 'put', n: 'put', arrowdown: 'put', 7: 'first', 8: 'undo', h: 'undo', 9: 'next', 0: 'clear',
};
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || dialog.open || e.target.closest('input, select')) return;
  // テンキーと、日本語入力中のキーにも対応する
  const key = /^(Numpad|Digit)\d$/.test(e.code) ? e.code.slice(-1)
    : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase();
  if (tab === 'play' && key in PLAY_KEYS) { e.preventDefault(); act(PLAY_KEYS[key]); }
  if (tab === 'edit') {
    const c = /^\d$/.test(key) ? +key : EDIT_KEYS[key];
    if (c !== undefined) { brush = c; render(); }
  }
});
new ResizeObserver(() => { if (tab === 'play') drawBoard(); }).observe($('stage'));
addEventListener('resize', render);
document.fonts?.addEventListener('loadingdone', render); // 文字の幅と高さが変わるため

$('import-url').addEventListener('focus', (e) => requestAnimationFrame(() => e.target.select()));
// ブラウザの「戻る」「進む」で、その問題の続きに切り替える
addEventListener('popstate', () => {
  if (dialog.open) dialog.close();
  tab = urlQuery() ? 'play' : 'edit';
  load(draft());
  showOpenedUrl();
  render();
});

if (tab === 'edit') { padMoves(); game.reset(); }
showOpenedUrl();
render();

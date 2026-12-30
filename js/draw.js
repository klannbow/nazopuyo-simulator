// ぷよと盤面の描画。画像ファイルは使わず、全てここで描く。
import { EMPTY, OJAMA, WALL, IRON, HARD, POP } from './engine.js';

const FILL = { 1: '#ff6359', 2: '#52cc62', 3: '#58b4ff', 4: '#ffdb4d', 5: '#c07ff2' };
const EDGE = { 1: '#b52820', 2: '#1f8230', 3: '#1d6fc0', 4: '#c69100', 5: '#7a3bb8' };
const GLOW = { 1: '#ffb3a6', 2: '#b4f2a8', 3: '#b5e6ff', 4: '#fff6b8', 5: '#e8c6ff' }; // 透けて明るく見える部分
const BOARD = '#21507a', TOP_ROW = '#33678f', DOT = '#2b5d88', AIR = '#e9f7ff';

function disc(g, x, y, r, fill, edge) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (edge) { g.strokeStyle = edge; g.lineWidth = Math.max(1, r * 0.12); g.stroke(); }
}

/** 中心から外へ消えていく光 */
function glow(g, x, y, r, color) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(0.5, `${color}80`);
  light.addColorStop(1, `${color}00`);
  disc(g, x, y, r, light);
}

function symbol(g, c, x, y, r) {
  const poly = (n, turn, radius = r) => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = turn + (i * 2 * Math.PI) / n;
      g.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    }
    g.closePath();
  };
  g.fillStyle = '#fff';
  g.strokeStyle = EDGE[c];
  g.lineWidth = Math.max(1, r * 0.2);
  if (c === 1) { g.beginPath(); g.arc(x, y, r * 0.85, 0, 7); }
  if (c === 2) poly(3, -Math.PI / 2, r * 1.1);
  if (c === 3) poly(4, Math.PI / 4, r * 1.1);
  if (c === 4) poly(4, 0, r * 1.15);
  if (c === 5) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.5 : r * 1.2;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
  }
  g.fill();
  g.stroke();
}

/** 大福のような形。上は丸く、重みで下が横に広がり、底は平ら。grow で輪郭を太らせる */
function mochi(g, x, y, s, grow) {
  const cx = x + s / 2, a = s * 0.45 + grow, top = y + s * 0.16 - grow, side = y + s * 0.6, bottom = y + s * 0.935 + grow;
  g.moveTo(cx, top);
  g.bezierCurveTo(cx + a * 0.58, top, cx + a, y + s * 0.35, cx + a, side);
  g.bezierCurveTo(cx + a, y + s * 0.8, cx + a * 0.78, bottom, cx + a * 0.3, bottom);
  g.lineTo(cx - a * 0.3, bottom);
  g.bezierCurveTo(cx - a * 0.78, bottom, cx - a, y + s * 0.8, cx - a, side);
  g.bezierCurveTo(cx - a, y + s * 0.35, cx - a * 0.58, top, cx, top);
  g.closePath();
}

/** 大福の形と、隣へ伸びるくびれた橋をつないだ形 */
function blob(g, cells, s, grow) {
  g.beginPath();
  for (const { x, y, right, down } of cells) {
    const cx = x + s / 2;
    mochi(g, x, y, s, grow);
    if (right) {
      const top = y + s * 0.25 - grow, bottom = y + s * 0.92 + grow;
      g.moveTo(cx + s * 0.2, top);
      g.quadraticCurveTo(cx + s / 2, top + s * 0.3, cx + s * 0.8, top);
      g.lineTo(cx + s * 0.8, bottom);
      g.quadraticCurveTo(cx + s / 2, bottom - s * 0.1, cx + s * 0.2, bottom);
      g.closePath();
    }
    if (down) {
      const upper = s * 0.41 + grow, lower = s * 0.33 + grow, waist = s * 0.24 + grow;
      g.moveTo(cx + upper, y + s * 0.74);
      g.quadraticCurveTo(cx + waist, y + s * 1.06, cx + lower, y + s * 1.3);
      g.lineTo(cx - lower, y + s * 1.3);
      g.quadraticCurveTo(cx - waist, y + s * 1.06, cx - upper, y + s * 0.74);
      g.closePath();
    }
  }
}

/** つながらないぷよ1つ分の、ふちと塗り */
function body(g, x, y, s, fill, edge) {
  for (const [grow, color] of [[s * 0.045, edge], [-s * 0.005, fill]]) {
    g.beginPath();
    mochi(g, x, y, s, grow);
    g.fillStyle = color;
    g.fill();
  }
}

/** 同じ色のぷよをまとめて描く。cells は { x, y, right, down }(左上の座標と、右・下につながるか) */
function drawColor(g, c, cells, s, symbols) {
  if (!cells.length) return;
  blob(g, cells, s, s * 0.045);
  g.fillStyle = EDGE[c];
  g.fill();
  blob(g, cells, s, -s * 0.005);
  g.fillStyle = FILL[c];
  g.fill();
  for (const { x, y } of cells) {
    const cx = x + s / 2, cy = y + s / 2;
    // 光が透けて、下の内側が明るく見える
    glow(g, cx, cy + s * 0.08, s * 0.4, GLOW[c]);
    // 淡いテカリ
    g.fillStyle = '#ffffff73';
    g.beginPath();
    g.ellipse(cx - s * 0.15, cy - s * 0.16, s * 0.1, s * 0.055, -0.6, 0, 7);
    g.fill();
    if (symbols) symbol(g, c, cx, cy + s * 0.07, s * 0.2);
  }
}

/** (x,y) を左上とする1マスに描く */
export function drawPuyo(g, c, x, y, s, symbols = false) {
  const cx = x + s / 2, cy = y + s / 2, r = s * 0.44;
  if (c >= 1 && c <= 5) {
    drawColor(g, c, [{ x, y }], s, symbols);
  } else if (c === OJAMA) {
    body(g, x, y, s, '#c9ced8', '#8b93a3');
    glow(g, cx, cy + s * 0.08, s * 0.4, '#f1f4f9');
  } else if (c === HARD) {
    body(g, x, y, s, '#8d95a5', '#4e5667');
    g.strokeStyle = '#eef1f6';
    g.lineWidth = Math.max(1.5, s * 0.08);
    g.strokeRect(cx - r * 0.42, cy + s * 0.05 - r * 0.42, r * 0.84, r * 0.84);
  } else if (c === IRON) {
    g.fillStyle = '#59657d';
    g.strokeStyle = '#a4aec2';
    g.lineWidth = Math.max(1, s * 0.06);
    g.beginPath();
    g.rect(x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8);
    g.fill();
    g.stroke();
    for (const [i, j] of [[0.26, 0.26], [0.74, 0.26], [0.26, 0.74], [0.74, 0.74]]) disc(g, x + s * i, y + s * j, s * 0.06, '#d5dbe8');
  } else if (c === WALL) {
    g.fillStyle = '#8a6a50';
    g.fillRect(x, y, s, s);
    g.strokeStyle = '#5f4634';
    g.lineWidth = Math.max(1, s * 0.05);
    g.beginPath();
    for (const [a, b, c2, d] of [[0, 0.5, 1, 0.5], [0.5, 0, 0.5, 0.5], [0.25, 0.5, 0.25, 1], [0.75, 0.5, 0.75, 1]]) {
      g.moveTo(x + s * a, y + s * b);
      g.lineTo(x + s * c2, y + s * d);
    }
    g.stroke();
    g.strokeRect(x, y, s, s);
  } else if (c === POP) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      disc(g, cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32, s * 0.09, '#fff');
    }
  }
}

/**
 * 着地したぷよの変形。k は正でつぶれ、負で伸びる。
 * 積み重なって落ちたものは、下のぷよがつぶれた分(drop、マス単位)だけ上も下がる。鉄は変形しない
 */
function bounceShapes(field, { cells, k }) {
  const shapes = new Map(), landed = new Set(cells);
  for (const bottom of landed) {
    if (landed.has(bottom + 8)) continue;
    let n = 1;
    while (landed.has(bottom - n * 8)) n++;
    const squash = k * Math.min(1, 2 / n); // 高く積まれていても沈みすぎないようにする
    for (let i = 0, drop = 0; i < n; i++) {
      const p = bottom - i * 8, q = field[p] === IRON ? 0 : squash;
      shapes.set(p, { drop, sx: 1 + q * 0.6, sy: 1 - q });
      drop += q;
    }
  }
  return shapes;
}

/** 13段の盤面。(x0,y0) が13段目の左上。bounce は { cells: 着地したマス, k: つぶれ具合 } */
export function drawField(g, field, x0, y0, s, { symbols, topRow = 0, bounce } = {}) {
  g.fillStyle = BOARD;
  g.fillRect(x0, y0, s * 6, s * 13);
  g.fillStyle = TOP_ROW;
  g.fillRect(x0, y0, s * 6, s);
  for (let y = 1; y < 13; y++) for (let x = 0; x < 6; x++) disc(g, x0 + (x + 0.5) * s, y0 + (y + 0.5) * s, s * 0.085, DOT);
  // 3列目の12段目が埋まると終わり
  g.strokeStyle = '#ff9db0';
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.5, s * 0.08);
  g.beginPath();
  g.moveTo(x0 + s * 2.3, y0 + s * 1.3); g.lineTo(x0 + s * 2.7, y0 + s * 1.7);
  g.moveTo(x0 + s * 2.7, y0 + s * 1.3); g.lineTo(x0 + s * 2.3, y0 + s * 1.7);
  g.stroke();
  const at = (x, y) => field[y * 8 + x];
  const shapes = bounce ? bounceShapes(field, bounce) : new Map();
  // 弾んでいる間は隣とつながず、落ち着いてからくっつく
  const joins = (x, y, c) => at(x, y) === c && !shapes.has(y * 8 + x);
  // 色ぷよ(13段目はつながらない)
  for (let c = 1; c <= 5; c++) {
    const cells = [];
    for (let y = topRow ? 1 : 0; y <= 12; y++) for (let x = 1; x <= 6; x++) {
      if (!joins(x, y, c)) continue;
      cells.push({ x: x0 + (x - 1) * s, y: y0 + y * s, right: y > 0 && x < 6 && joins(x + 1, y, c), down: y > 0 && y < 12 && joins(x, y + 1, c) });
    }
    drawColor(g, c, cells, s, symbols);
  }
  for (let y = 0; y <= 12; y++) for (let x = 1; x <= 6; x++) {
    const c = at(x, y), px = x0 + (x - 1) * s, py = y0 + y * s;
    if (c === EMPTY) continue;
    if (y === 0 && topRow === 1) continue;
    if (y === 0 && topRow === 2 && c !== WALL) {
      g.fillStyle = '#fff';
      g.font = `bold ${s * 0.7}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('?', px + s / 2, py + s / 2);
      continue;
    }
    const shape = shapes.get(y * 8 + x);
    if (shape) {
      // マスの底の中央を支点に変形する
      g.save();
      g.translate(px + s / 2, py + s * (1 + shape.drop));
      g.scale(shape.sx, shape.sy);
      drawPuyo(g, c, -s / 2, -s, s, symbols);
      g.restore();
    } else if (c > 5) drawPuyo(g, c, px, py, s);
  }
}

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

/** 操作中の組ぷよ(3段分)+盤面 */
export function drawPlay(g, game, x0, y0, s, opts) {
  g.fillStyle = AIR;
  g.fillRect(x0, y0, s * 6, s * 3);
  const m = game.current;
  if (m?.type === 'pair') {
    const { col, dir } = game;
    drawPuyo(g, m.a, x0 + (col - 1) * s, y0 + s, s, opts.symbols);
    drawPuyo(g, m.b, x0 + (col - 1 + DX[dir]) * s, y0 + s + DY[dir] * s, s, opts.symbols);
  } else if (m?.type === 'ojama') {
    drawPuyo(g, OJAMA, x0 + 2 * s, y0 + s, s);
  }
  drawField(g, game.field, x0, y0 + s * 3, s, opts);
}

export function drawNext(g, pairs, x0, y0, s, symbols) {
  pairs.forEach((m, i) => {
    drawPuyo(g, m.b, x0 + i * s * 1.3, y0, s, symbols);
    drawPuyo(g, m.a, x0 + i * s * 1.3, y0 + s, s, symbols);
  });
}

/** おじゃまぷよ数を6種類の予告に分けて描く */
const OJAMA_UNITS = [[400, '王', '#e0a800'], [300, '月', '#7a6fd0'], [200, '星', '#d9822b'], [30, '岩', '#c0392b'], [6], [1]];
export function drawOjama(g, count, s, width) {
  let x = 0;
  for (const [unit, label, color] of OJAMA_UNITS) {
    for (; count >= unit; count -= unit) {
      const r = unit === 1 ? s * 0.28 : s * 0.46;
      if (x + r * 2 > width) return;
      if (!label) drawPuyo(g, OJAMA, x, s / 2 - r, r * 2);
      else {
        disc(g, x + r, s / 2, r, color);
        g.fillStyle = '#fff';
        g.font = `bold ${s * 0.55}px sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(label, x + r, s / 2 + 1);
      }
      x += r * 2 + 2;
    }
  }
}

/** 表示サイズを決めて描画用コンテキストを返す */
export function prepare(canvas, w, h) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  return g;
}

const icons = new Map();
/** 一覧などに並べる小さな画像のタグ */
export function icon(c, symbols, label) {
  const key = `${c}${symbols}`;
  if (!icons.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    drawPuyo(canvas.getContext('2d'), c, 0, 0, 48, symbols);
    icons.set(key, canvas.toDataURL());
  }
  return `<img class="puyo" src="${icons.get(key)}" alt="${label}">`;
}

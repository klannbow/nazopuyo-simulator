// ぷよと盤面の描画。画像ファイルは使わず、全てここで描く。
import { EMPTY, OJAMA, WALL, IRON, HARD, POP } from './engine.js';

const FILL = { 1: '#ff6359', 2: '#52cc62', 3: '#58b4ff', 4: '#ffdb4d', 5: '#c07ff2' };
const EDGE = { 1: '#b52820', 2: '#1f8230', 3: '#1d6fc0', 4: '#c69100', 5: '#7a3bb8' };
const BOARD = '#21507a', TOP_ROW = '#33678f', DOT = '#2b5d88', AIR = '#e9f7ff';

function disc(g, x, y, r, fill, edge) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (edge) { g.strokeStyle = edge; g.lineWidth = Math.max(1, r * 0.12); g.stroke(); }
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

/** 円と、隣へ伸びるくびれた橋をつないだ形。grow で輪郭を太らせる */
function blob(g, cells, s, grow) {
  const r = s * 0.42 + grow, w = s * 0.38 + grow, n = s * 0.2 + grow;
  g.beginPath();
  for (const { x, y, right, down } of cells) {
    const cx = x + s / 2, cy = y + s / 2;
    g.moveTo(cx + r, cy);
    g.arc(cx, cy, r, 0, Math.PI * 2);
    if (right) {
      g.moveTo(cx + s * 0.16, cy - w);
      g.quadraticCurveTo(cx + s / 2, cy - n, cx + s * 0.84, cy - w);
      g.lineTo(cx + s * 0.84, cy + w);
      g.quadraticCurveTo(cx + s / 2, cy + n, cx + s * 0.16, cy + w);
      g.closePath();
    }
    if (down) {
      g.moveTo(cx + w, cy + s * 0.16);
      g.quadraticCurveTo(cx + n, cy + s / 2, cx + w, cy + s * 0.84);
      g.lineTo(cx - w, cy + s * 0.84);
      g.quadraticCurveTo(cx - n, cy + s / 2, cx - w, cy + s * 0.16);
      g.closePath();
    }
  }
}

/** 同じ色のぷよをまとめて描く。cells は { x, y, right, down }(左上の座標と、右・下につながるか) */
function drawColor(g, c, cells, s, symbols) {
  if (!cells.length) return;
  blob(g, cells, s, s * 0.05);
  g.fillStyle = EDGE[c];
  g.fill();
  blob(g, cells, s, -s * 0.02);
  g.fillStyle = FILL[c];
  g.fill();
  for (const { x, y } of cells) {
    const cx = x + s / 2, cy = y + s / 2;
    g.strokeStyle = `${EDGE[c]}59`;
    g.lineWidth = s * 0.09;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy, s * 0.29, 0.35, 1.9);
    g.stroke();
    g.fillStyle = '#ffffffd9';
    g.beginPath();
    g.ellipse(cx - s * 0.13, cy - s * 0.18, s * 0.13, s * 0.08, -0.6, 0, 7);
    g.fill();
    disc(g, cx + s * 0.05, cy - s * 0.25, s * 0.035, '#ffffffd9');
    if (symbols) symbol(g, c, cx, cy + s * 0.03, s * 0.2);
  }
}

/** (x,y) を左上とする1マスに描く */
export function drawPuyo(g, c, x, y, s, symbols = false) {
  const cx = x + s / 2, cy = y + s / 2, r = s * 0.44;
  if (c >= 1 && c <= 5) {
    drawColor(g, c, [{ x, y }], s, symbols);
  } else if (c === OJAMA) {
    disc(g, cx, cy, r, '#c9ced8', '#8b93a3');
    disc(g, cx - r * 0.35, cy - r * 0.35, r * 0.2, '#ffffffc0');
  } else if (c === HARD) {
    disc(g, cx, cy, r, '#8d95a5', '#4e5667');
    g.strokeStyle = '#eef1f6';
    g.lineWidth = Math.max(1.5, s * 0.08);
    g.strokeRect(cx - r * 0.42, cy - r * 0.42, r * 0.84, r * 0.84);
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

/** 13段の盤面。(x0,y0) が13段目の左上 */
export function drawField(g, field, x0, y0, s, { symbols, topRow = 0 } = {}) {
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
  // 色ぷよ(13段目はつながらない)
  for (let c = 1; c <= 5; c++) {
    const cells = [];
    for (let y = topRow ? 1 : 0; y <= 12; y++) for (let x = 1; x <= 6; x++) {
      if (at(x, y) !== c) continue;
      cells.push({ x: x0 + (x - 1) * s, y: y0 + y * s, right: y > 0 && x < 6 && at(x + 1, y) === c, down: y > 0 && y < 12 && at(x, y + 1) === c });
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
    if (c > 5) drawPuyo(g, c, px, py, s);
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
const OJAMA_UNITS = [[400, '王', '#e0a800'], [300, '月', '#7a6fd0'], [200, '星', '#d9822b'], [30, '岩', '#c0392b'], [6, '', '#8b93a3'], [1, '', '#8b93a3']];
export function drawOjama(g, count, s, width) {
  let x = 0;
  for (const [unit, label, color] of OJAMA_UNITS) {
    for (; count >= unit; count -= unit) {
      const r = unit === 1 ? s * 0.28 : s * 0.46;
      if (x + r * 2 > width) return;
      disc(g, x + r, s / 2, r, label ? color : '#c9ced8', label ? '' : color);
      if (label) {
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

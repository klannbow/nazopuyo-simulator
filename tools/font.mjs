// 画面で使う文字だけを含むフォント(Zen Maru Gothic)を作り直す。
// 画面の文言に新しい文字を足したら node tools/font.mjs を実行する。
import { readFile, readdir, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

/** index.html と js/ に出てくる文字(コメントは除く。ASCIIは全て) */
export async function usedChars() {
  const files = ['index.html', ...(await readdir(new URL('js/', root))).map((f) => `js/${f}`)];
  const text = (await Promise.all(files.map((f) => readFile(new URL(f, root), 'utf8')))).join('')
    .replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''); // コメントは画面に出ない
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
  return [...new Set([...ascii, ...text])].filter((c) => c >= ' ').sort().join('');
}

if (import.meta.main) {
  const chars = await usedChars();
  // woff2 を返してもらうため、一般的なブラウザのUser-Agentを付ける
  const headers = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' };
  for (const weight of [500, 900]) {
    const css = await fetch(`https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@${weight}&text=${encodeURIComponent(chars)}`, { headers });
    const urls = [...(await css.text()).matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('woff2'\)/g)];
    if (!css.ok || urls.length !== 1) throw new Error(`フォントを取得できませんでした (HTTP ${css.status}, ${urls.length}件)`);
    const font = await fetch(urls[0][1]);
    if (!font.ok) throw new Error(`HTTP ${font.status}`);
    const data = Buffer.from(await font.arrayBuffer());
    await writeFile(new URL(`fonts/zen-maru-gothic-${weight}.woff2`, root), data);
    console.log(weight, `${Math.round(data.length / 1024)}KB`);
  }
  await writeFile(new URL('fonts/chars.txt', root), chars);
}

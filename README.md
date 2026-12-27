# なぞぷよシミュレータ

なぞぷよを解く・作る・共有できる、ブラウザで動くシミュレータ。スマホにも対応。仕様は [要件定義.md](要件定義.md) を参照。

## 手元で動かす

Node.js 20.11 以降が必要(`nvm use` で `.nvmrc` の版に切り替わる)。追加のパッケージは不要。

```sh
nvm use
npm start            # http://localhost:8080/ (このパソコンからだけ開ける)
npm run start:lan    # 同じWi-Fiのスマホからも開ける。表示されたURLをスマホで開く
npm test             # ルール・判定・URL・解答探索のテスト
```

終了は Ctrl+C。ポートは `PORT=3000 npm start` のように変えられる。
静的なファイルだけで動くので、`index.html`・`css`・`js` を任意のWebサーバーに置いても使える。

隠し機能: ishikawapuyo.net の問題ページ(`/nazo/detail.html?…no=番号`)のURLも読み込める(画面では案内していない)。URLは番号しか含まないため、付属のサーバーが同サイトから問題データを取り寄せる。
GitHub Pagesなど他のWebサーバーに置いた場合はこの読み込みだけ使えない(シミュレータのURLは読み込める)。

## 構成

| ファイル | 役割 |
|---|---|
| js/engine.js | 落下・消去・得点・設置可否のルール |
| js/conditions.js | クリア条件の定義と判定 |
| js/game.js | 1問の進行(設置、連鎖、戻る) |
| js/codec.js | URLとの変換 |
| js/solver.js, solver-worker.js, solve-manager.js | 解答の探索と並列処理 |
| js/draw.js | ぷよと盤面の描画 |
| js/app.js | 画面の制御 |

## 権利と謝辞

個人が制作した非公式のファン作品で、株式会社セガとは関係ない。「ぷよぷよ」は株式会社セガの登録商標。画像とコードは独自に作成した。

機能とURL形式は、しろまさん制作の[ぷよシミュレータ](https://ishikawapuyo.net/simu/)を参考にした。

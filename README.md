# なぞぷよシミュレータ

**公開ページ: https://klannbow.github.io/nazopuyo-simulator**

なぞぷよを解く・作る・共有できる、ブラウザで動くシミュレータ。スマホにも対応。仕様は [要件定義.md](要件定義.md) を参照。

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

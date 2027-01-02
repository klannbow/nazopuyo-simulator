# なぞぷよシミュレータ

**公開ページ: https://klannbow.github.io/nazopuyo-simulator**

なぞぷよを解く・作る・共有できる、ブラウザで動くシミュレータ。スマホにも対応。仕様は [要件定義.md](要件定義.md) を参照。

## 例題
- 4連鎖するべし
https://klannbow.github.io/nazopuyo-simulator/?o00g00i009A0_01G1s1q1__u04

- 8連鎖するべし
https://klannbow.github.io/nazopuyo-simulator/?k00k00z00904b02j04q0xh2i9_i121C1__u08

- ぷよ全て消すべし
https://klannbow.github.io/nazopuyo-simulator/?k3ra1cy_6121g1__200

- 4色同時に消すべし
https://klannbow.github.io/nazopuyo-simulator/?10330240b40sy1ih1_o1o101__E04

- 紫ぷよ10連結以上で消すべし
https://klannbow.github.io/nazopuyo-simulator/?E00EwwoorJBtB_S1Q1I1__R5a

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

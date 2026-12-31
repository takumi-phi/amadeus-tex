# Amadeus TeX

LaTeX で文書を組み立てるエディタ。.tex の原稿を書くと、番号・相互参照・数式つきの紙面がその場で出る。
[Amadeus（論文執筆支援）](https://github.com/takumi-phi/amadeus) とは独立したアプリで、見た目・保存規則・演出を受け継ぐ。

対象は拓未本人。iPad・iPhone の Safari と PC のブラウザ。

## できること

| 画面 | 内容 |
| --- | --- |
| DOCUMENTS | 文書の一覧・検索・複製・削除、.tex の読み込み（UTF-8・Shift_JIS・EUC-JP） |
| NEW | ひな形（哲学論文・学会要旨・学会発表スライド・論理学ノート・本／学位論文・白紙）と組版エンジン（LuaLaTeX／upLaTeX）を選ぶ |
| 編集 | 左に原稿、右に紙面（狭い画面では切り替え）。紙面を押すとその行へ移る。`\begin{…}` の行で改行すると `\end{…}` を補う |
| たたむ | 原稿欄の左の ▾ で部・章・節・プリアンブルをたたむ。「たたむ／ひらく」で一括、⌘⌥[（Ctrl+Alt+[）でいまいる節。状態は端末内だけに残る |
| 色分け | 命令・見出し・数式・参照・コメントを色で分け、環境と波括弧は始めと終わりが同じ色。カーソル位置の相手が原稿と紙面の両方で分かる |
| 挿入・記号・参照・検索 | 定理環境・数式・表などの部品、論理記号、`\ref`・`\cite` の一覧からの挿入、文献の追加、置換 |
| CHECK | 閉じ忘れ、参照先・文献の欠落、`\label` の重複、パッケージの読み忘れなどを行番号つきで示す |
| OUTLINE | 部・章・節を文書内のフォルダとして並べ、開け閉めする。見出しと本文を検索し、件数をフォルダごとに出す。開閉の状態は端末内（localStorage `atex.fold`）にだけ残り、バックアップには入らない |
| ファイル（OUTLINE の下） | .tex を加えると親に `\input` を書き足して一つの文書に組み上げる。並べ替え・名前の変更・外す・削除。子から孫を読む形と `\include` も使える |
| VERSIONS | 名前付きの版を残す・戻す |
| EXPORT | PDF の書き出し（紙面をブラウザの印刷から保存）、.tex の書き出し（複数なら .zip か、1つにまとめた .tex）、コピー、TeX での組み方の案内 |
| BACKUP | JSON の書き出しと復元 |

## 限界

- **PDF は紙面から作る。TeX の組版ではない。** 改ページ・行送り・書体は TeX と違い、脚注は最後にまとまる。提出用は書き出した .tex を LuaLaTeX か upLaTeX で組む。
- スライド（beamer）のプレビューは段階表示を全部出した状態で示す。`\usetheme` などのテーマの形は反映せず、`\definecolor{…}{HTML}{…}` と `\setbeamercolor` の色だけを使う。
- .bib・画像・TikZ はプレビューに出ない（原稿にはそのまま残る）。
- `\includeonly`・`\subfile` と、波括弧のない `\input 名前` は読み込まない。置換は開いているファイルの中だけに効く。
- 知らない命令は印を付けて表示する。パッケージが足す命令の多くはこれに当たる。

## 保存

ブラウザ内（IndexedDB `amadeus-tex`）。外部へは何も送らない（CSP で通信先なし）。

JSON形式（schema 2。1 も読める）：`{app: 'amadeus-tex', schema: 2, exported, data: {docs, snapshots}, deleted: {ストア名: [{id, deleted}]}}`

- `docs`：`{id, created, updated, name, source（親の .tex の全文）, parts: [{id, name（拡張子なし）, source}]}`
- `snapshots`：`{id, created, updated, docId, name, source, parts}`

## 構成

`js/tex.js` 構文解析（純粋関数）→ `js/render.js` 紙面（KaTeX 0.19.1、MIT、`vendor/katex/` に同梱。woff2 だけを残し、katex.mjs を katex.js に改名）。`js/project.js` 複数の .tex をつなぐ純粋関数、`js/app.js` 画面、`js/editor.js` 原稿欄（textarea の上に色の層を重ねる。全文が正本で、textarea にはたたんだ表示が入る）、`js/source.js` その純粋関数、`js/store.js`・`js/merge.js`・`js/backup.js` は AWS（amadeus-writing）から引き継いだ保存規則。

## 試験

```
npm install && npx playwright install chromium
npm test                 # 構文解析・画面・保存
node tests/compile.js    # 実際の TeX で組み、番号を突き合わせる（TeX Live が必要）
```

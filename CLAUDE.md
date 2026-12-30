# Amadeus TeX 開発メモ（エージェント向け）

- 要件・進捗・引き継ぎの正本は Notion「Amadeus TeX｜LaTeXエディタ 開発・引き継ぎ」。範囲外の機能を足さない。
- Amadeus（論文執筆支援）とは独立したアプリ。Amadeus 側のコード・データには手を入れない（2026-12-22 拓未の指示）。使えると分かってから統合を検討する。
- 原稿の正本は .tex の全文（親は `docs.source`、子は `docs.parts`。`js/project.js` が `\input` の位置でつなぎ、解析・紙面・目次はつないだ原稿の行番号で動く。ファイルの行との変換は `asm.from`・`asm.to`）。プレビュー・目次・番号は毎回そこから作り、別に保存しない。
- 原稿の読み書きは `js/editor.js` を通す（`src.value` が全文）。textarea の value はたたんだ表示なので、保存・解析に使わない。原稿欄を変えたら `tests/editor.js` を通す。
- ビルドなし・外部通信なし。CSP を緩めない。外部ライブラリは数式表示の KaTeX だけ（`vendor/katex/`、MIT、版は package.json でなく README に記す）。
- 見た目は Amadeus を踏襲する（css/style.css は複製、固有の分は css/tex.css）。
- 保存は A-R01・A-R02・A-R04 の規則（版の照合、競合時は書かずに退避、書けない入力が残る間は移動を止める）。
- 番号の付け方を変えたら `node tests/compile.js`（LuaLaTeX・upLaTeX が必要）で TeX の番号と突き合わせる。
- 原稿データ・JSONバックアップをコミットしない。変更したら `npm test` を通す。入力欄16px以上・iPhone幅で横はみ出しなしを保つ。
- データの形を変えたら `js/schema.js` の `SCHEMA` と `migrate()`、README の JSON形式を更新する。
- 画面の明るさは `js/theme.js`（全アプリで同じファイル）が `<html data-tone>` に入れる。明るい表示の色は `css/style.css` の末尾の `:root[data-tone=light]` に集める。色を直に書かず、`var(--名前,暗い表示の色)` で書く。直すときは全アプリをそろえる。
- 時計・ニキシー管の数字・世界線は `js/nixie.js` と `css/nixie.css`（全アプリで同じファイル）。直すときは全アプリをそろえる。

// 画面の試験：新規→編集→プレビュー→挿入→書き出し→読み込み→復元、スマホ幅、外部通信なし
const fs = require('fs'), {serve, launch, ok, finish, watch, freshPage} = require('./helpers');
(async () => {
  const {server, url} = await serve(), b = await launch(), errs = [], dialogs = [];
  const p = await freshPage(b, {viewport: {width: 1180, height: 820}, acceptDownloads: true}); watch(p, url, errs, dialogs);
  const val = () => p.inputValue('#source'), paper = () => p.textContent('.paper'), settle = () => p.waitForTimeout(400);
  const caret = async t => { await p.evaluate(t => { const s = document.getElementById('source'), i = s.value.indexOf(t) + t.length; s.focus(); s.setSelectionRange(i, i); }, t); };
  await p.goto(url); await p.waitForSelector('html[data-ready]');
  ok(await p.isVisible('#docEmpty'), '空の一覧'); await p.click('#newLink'); await p.fill('#newTitle', '差異論'); await p.click('[data-kind=paper]');
  await p.waitForSelector('.paper .thm'); let t = await paper();
  ok(/差異論/.test(t) && /定義 2\.1/.test(t) && /命題 3\.1/.test(t), '題名と定理番号'); ok(/定義2\.1と公理2\.2から/.test(t), '相互参照'); ok(/\[1, 12頁\]/.test(t), '文献の参照');
  ok((await p.textContent('#checkBtn')) === 'CHECK', 'ひな形に誤りなし');

  await caret('この論文が答える問いを書く。'); await p.keyboard.type('$\\alpha'); await settle();
  ok(/CHECK 1/.test(await p.textContent('#checkBtn')), '誤りの数が出る'); await p.click('#checkBtn'); ok(/行　\$ が閉じられていない/.test(await p.textContent('#sheetBody')), '誤りの行番号');
  await p.click('#sheetBody .error'); ok(/alpha/.test(await p.evaluate(() => getSelection().toString() || (s => s.value.slice(s.selectionStart, s.selectionEnd))(document.getElementById('source')))), '誤りの行へ移る');
  await caret('$\\alpha'); await p.keyboard.type('$'); await settle(); ok(await p.locator('.paper .katex').count() === 1, '数式が組まれる'); await p.click('#sheetClose');

  await caret('\\section{展望}\n'); await p.keyboard.type('\\begin{itemize}'); await p.keyboard.press('Enter'); await p.keyboard.type('一'); await p.keyboard.press('Enter'); await p.keyboard.type('二');
  ok((await val()).includes('\\begin{itemize}\n  \\item 一\n  \\item 二\n\\end{itemize}'), '\\end と \\item の補完');
  await caret('\\end{itemize}\n'); await p.click('[data-sheet=insert]'); await p.click('#sheetBody button:text-is("定理")'); await p.keyboard.type('内容'); ok(/\\begin\{theorem\}\\label\{thm:\}\n  内容\n\\end/.test(await val()), '部品の挿入とカーソル位置');
  await p.click('[data-sheet=symbols]'); await p.keyboard.type('$$'); await caret('内容$'); await p.click('#sheetBody [title="\\\\Box"]'); await p.keyboard.type(' p'); await settle(); ok((await val()).includes('内容$\\Box p$'), '記号の挿入');
  await p.click('#undo'); ok(!(await val()).includes('\\Box p$'), '元に戻す'); await p.click('#redo'); ok((await val()).includes('\\Box p$'), 'やり直す');
  await caret('内容$\\Box p$'); await p.click('[data-sheet=refs]'); await p.fill('#bib-author', 'ウィトゲンシュタイン'); await p.fill('#bib-title', '哲学探究 & 100%'); await p.fill('#bib-key', 'pu'); await p.click('text=加えて引用する'); await settle();
  t = await val(); ok(t.includes('内容$\\Box p$\\cite{pu}') && t.includes('\\bibitem{pu} ウィトゲンシュタイン『哲学探究 \\& 100\\%』'), '文献の追加と引用');
  ok((await p.textContent('#checkBtn')) === 'CHECK', '挿入後も誤りなし ' + await p.textContent('#checkBtn'));
  await p.click('#sheetBody button:has-text("prop:main")'); ok((await val()).includes('\\cite{pu}\\ref{prop:main}'), '参照の挿入');
  await p.click('[data-sheet=find]'); await p.fill('#findQ', '反論'); await p.fill('#findR', '批判'); const n = (await val()).split('反論').length - 1; await p.click('text=すべて置換'); ok(!(await val()).includes('反論') && (await val()).split('批判').length - 1 === n, '一括置換'); await p.click('#undo'); ok((await val()).includes('反論'), '一括置換を戻す');

  await p.click('[data-sheet=versions]'); await p.click('text=いまの版を残す'); await p.fill('#askInput', '初稿'); await p.click('#askOk'); await p.waitForSelector('.ver'); const v1 = await val();
  await caret('\\section{結論}\n'); await p.keyboard.type('追記'); await p.click('.ver button:text-is("戻す")'); await p.click('#askOk'); await p.waitForFunction(() => document.querySelectorAll('.ver').length === 2); ok(await val() === v1, '版を戻す'); ok(/復元前/.test(await p.textContent('#sheetBody')), '戻す前の原稿が残る');
  await p.click('[data-sheet=export]'); let [d] = await Promise.all([p.waitForEvent('download'), p.click('text=.tex を書き出す')]); const tex = fs.readFileSync(await d.path(), 'utf8'); ok(tex === await val(), '.tex は原稿と同じ（BOMなし）'); ok(d.suggestedFilename() === '差異論.tex', 'ファイル名 ' + d.suggestedFilename());
  await p.waitForFunction(() => /保存済み|書き出した/.test(document.getElementById('status').textContent)); await p.waitForTimeout(700); await p.reload(); await p.waitForSelector('.paper .thm'); ok(await val() === v1, '再読み込み後も残る');

  // 原稿の中の HTML は文字として出る
  await caret('\\section{結論}\n'); await p.keyboard.type('<img src=x onerror=alert(1)>'); await settle(); ok(/<img src=x/.test(await paper()) && !await p.locator('.paper img').count(), 'HTML を実行しない');
  await p.click('.paper .ref >> nth=0'); ok(await p.locator('.paper .flash').count() === 1, '参照から飛ぶ');

  // 読み込み（Shift_JIS）
  await p.click('#home'); await p.waitForSelector('#docList li'); const sj = Buffer.concat([Buffer.from('\\documentclass{jsarticle}\\begin{document}'), Buffer.from([0x93, 0xfa, 0x96, 0x7b]), Buffer.from('\\end{document}')]);
  await p.setInputFiles('#importFile', {name: '古い.tex', mimeType: 'text/plain', buffer: sj}); await p.waitForSelector('.paper p'); ok(/日本/.test(await val()), 'Shift_JIS の .tex');
  // バックアップ → 別環境へ復元
  await p.click('#dataLink'); [d] = await Promise.all([p.waitForEvent('download'), p.click('#jsonOut')]); const json = await d.path();
  const q = await freshPage(b, {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}); watch(q, url, errs, dialogs); await q.goto(url + '#data'); await q.waitForSelector('#jsonIn'); await q.setInputFiles('#jsonFile', {name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(json)}); await q.click('#importGo'); await q.click('#home');
  await q.click('#docList a:has-text("差異論")'); await q.waitForSelector('.ed-body'); ok((await q.inputValue('#source')).includes('<img src=x'), '別環境に復元');
  const over = () => q.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(await over() <= 0, 'スマホ幅で横にはみ出さない（SOURCE）'); await q.click('[data-pane=preview]'); ok(await q.isVisible('.paper') && await over() <= 0, 'スマホ幅で横にはみ出さない（PREVIEW）');
  ok(await q.evaluate(() => [...document.querySelectorAll('input,textarea,select')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)), '入力欄16px以上');
  await q.click('#home'); q.once('x', () => {}); await q.click('#docList li:has-text("古い") .danger'); await q.click('#askOk'); await q.waitForFunction(() => document.querySelectorAll('#docList li').length === 1); ok(true, '文書の削除');
  // 起動演出
  const c = await b.newContext(), s = await c.newPage(); watch(s, url, errs); await s.goto(url); ok(await s.isVisible('#splash'), '起動演出が出る'); await s.click('#splash'); await s.waitForSelector('#splash', {state: 'hidden'}); ok(await s.isVisible('#newLink'), '演出のあと一覧');
  ok(!errs.length, '例外・CSP違反・外部通信なし ' + errs.join(' / ')); ok(!dialogs.length, 'ブラウザ標準のダイアログを使わない');
  await b.close(); server.close(); finish();
})().catch(e => { console.log('FAIL 途中で停止 ' + e.stack); process.exit(1); });

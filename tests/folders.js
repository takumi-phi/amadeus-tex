// 文書内フォルダ（OUTLINE）の試験：開閉・記憶・検索・現在地・スマホ幅
const {serve, launch, ok, finish, watch, freshPage} = require('./helpers');
(async () => {
  const {server, url} = await serve(), b = await launch(), errs = [], c = {viewport: {width: 1180, height: 820}};
  const p = await freshPage(b, c); watch(p, url, errs);
  await p.goto(url + '#new'); await p.waitForSelector('html[data-ready]'); await p.fill('#newTitle', '本'); await p.click('[data-kind=book]'); await p.waitForSelector('.paper .sec0');
  const before = await p.inputValue('#source'), names = () => p.locator('.fold .go').allTextContents(), sel = () => p.evaluate(() => { const s = document.getElementById('source'); return s.value.slice(s.selectionStart, s.selectionEnd); });
  const tog = n => p.click('.fold .tw-btn[aria-label="' + n + ' の中"]'), top = ['はじめに', '第1章　問題', '第2章　議論', '第3章　結論', '付録A　補足', '参考文献'];
  await p.click('[data-sheet=outline]'); ok((await names()).join() === 'はじめに,第1章　問題,1.1　背景,1.2　用語,第2章　議論,2.1　主張,2.2　反論への応答,第3章　結論,付録A　補足,参考文献', '章と節が並ぶ ' + await names());
  await tog('問題'); ok(!(await names()).includes('1.1　背景') && (await names()).includes('2.1　主張') && (await names()).includes('第1章　問題中に2'), '章を閉じる'); ok(await p.evaluate(() => document.activeElement.getAttribute('aria-expanded')) === 'false', '開閉の後も焦点が残る');
  await p.click('.fold .go:has-text("第2章")'); ok(/chapter\{議論\}/.test(await sel()), '見出しへ移る'); ok(/第2章/.test(await p.textContent('.fold.here')), '現在地の印');
  await p.evaluate(() => { const s = document.getElementById('source'), i = s.value.indexOf('先行研究'); s.focus(); s.setSelectionRange(i, i); }); await p.waitForFunction(() => /第1章/.test(document.querySelector('.fold.here')?.textContent)); ok(true, '閉じたフォルダの中にいるときは、そのフォルダに印');
  await p.fill('#outlineQ', '定義'); ok((await names()).join() === '第1章　問題,1.2　用語1件,第2章　議論1件', '本文の検索（閉じた章の中も探す） ' + await names());
  await p.click('.fold .go:has-text("用語")'); ok(/定義をここに書く/.test(await sel()), '見つかった行へ移る');
  await p.fill('#outlineQ', 'ないことば'); ok(/見つからない/.test(await p.textContent('.folders')), '見つからないとき'); await p.fill('#outlineQ', ''); ok(!(await names()).includes('1.1　背景'), '検索を消すと開閉が元に戻る');
  await p.click('text=すべて閉じる'); ok((await names()).map(s => s.replace(/中に\d+/, '')).join() === top.join(), 'すべて閉じる');
  ok(await p.inputValue('#source') === before, '原稿は変わらない');
  await p.reload(); await p.waitForSelector('.paper .sec0'); await p.click('[data-sheet=outline]'); ok((await names()).length === 6, '開閉を覚えている'); await p.click('text=すべて開く'); ok((await names()).length === 10, 'すべて開く');
  await p.click('[data-sheet=insert]'); await p.evaluate(() => { const s = document.getElementById('source'), i = s.value.indexOf('\\chapter{結論}'); s.focus(); s.setSelectionRange(i, i); }); await p.click('#sheetBody button:text-is("章")'); await p.keyboard.type('追加'); await p.click('[data-sheet=outline]'); ok((await names()).includes('第3章　追加') && (await names()).includes('第4章　結論'), '章の挿入で番号が動く');
  if (process.env.SHOT) await p.screenshot({path: process.env.SHOT + '/wide.png'});
  await p.setViewportSize({width: 390, height: 844}); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('sheet').scrollWidth <= document.getElementById('sheet').clientWidth), 'スマホ幅で横にはみ出さない');
  if (process.env.SHOT) await p.screenshot({path: process.env.SHOT + '/narrow.png'});
  await p.click('.fold .go:has-text("第2章")'); ok(await p.isHidden('#sheet') && await p.isVisible('#source'), 'スマホ幅では移ると欄が閉じる');
  await p.setViewportSize(c.viewport); await p.goto(url + '#new'); await p.click('[data-kind=paper]'); await p.waitForSelector('.paper .sec1'); await p.click('[data-sheet=insert]'); ok(!await p.locator('#sheetBody button:text-is("章")').count(), '章のないクラスでは「章」を出さない');
  ok(!errs.length, '例外・外部通信なし ' + errs.join(' / ')); await b.close(); server.close(); finish();
})().catch(e => { console.log('FAIL 途中で停止 ' + e.stack); process.exit(1); });

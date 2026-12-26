// スライドの試験：ひな形の表示・配色・枚数・たたむ・挿入・入りきらない印
const {serve, launch, ok, finish, watch, freshPage} = require('./helpers');
(async () => {
  const {server, url} = await serve(), b = await launch(), errs = []; const p = await freshPage(b, {viewport: {width: 1180, height: 820}, colorScheme: 'dark'}); watch(p, url, errs);
  await p.goto(url + '#new'); await p.waitForSelector('html[data-ready]'); await p.fill('#newTitle', '差異論'); await p.click('[data-kind=slides]'); await p.waitForSelector('.slide');
  const css = (s, k) => p.locator(s).first().evaluate((e, k) => getComputedStyle(e)[k], k), full = () => p.evaluate(() => source.editor.value), t0 = await full();
  ok(await p.locator('.slide').count() === 10 && (await p.textContent('#checkBtn')) === 'CHECK', 'ひな形は10枚、誤りなし'); ok(!await p.locator('.slide.over').count(), 'どれも1枚に入る');
  ok(await css('.slide', 'backgroundColor') === 'rgb(0, 0, 0)' && await css('.slide', 'color') === 'rgb(232, 230, 227)' && await css('.block .blk-t', 'backgroundColor') === 'rgb(179, 18, 46)', 'Amadeus の配色');
  const app = await p.evaluate(() => { const c = getComputedStyle(document.documentElement); return ['--bg', '--fg', '--accent', '--soft'].map(k => c.getPropertyValue(k).trim().slice(1)); }); ok(app.every(c => new RegExp('\\{HTML\\}\\{' + (c.length === 3 ? c.replace(/./g, '$&$&') : c) + '\\}', 'i').test(t0)), 'ひな形の色がアプリの色と同じ ' + app);
  const r = await p.locator('.slide').first().boundingBox(); ok(Math.abs(r.width / r.height - 16 / 9) < 0.02, '16:9');
  ok(await p.locator('.s-alert').isVisible() && await css('.s-alert', 'color') === 'rgb(255, 90, 114)', '強調した語が見える'); const [x, y] = await p.locator('.column').evaluateAll(e => e.map(c => c.getBoundingClientRect())); ok(x.top === y.top && x.right < y.left, '2段組が横に並ぶ');
  await p.click('[data-sheet=outline]'); const n = await p.locator('.fold .go').allTextContents(); ok(n[0] === '1枚目　表紙' && n.includes('1　問い') && n.includes('4枚目　先行研究の立場'), 'OUTLINE にスライドが並ぶ ' + n); await p.click('#sheetClose');
  await p.locator('.ln', {hasText: 'この発表が答える問い'}).locator('.fd').click(); ok(!(await p.inputValue('#source')).includes('なぜ問題に') && (await p.inputValue('#source')).includes('先行研究の立場') && await full() === t0, 'スライドを1枚ずつたたむ');
  await p.evaluate(() => { const E = source.editor, i = E.value.indexOf('\\section{論証}'); E.focus(); E.setSelectionRange(i, i); }); await p.click('[data-sheet=insert]'); await p.click('#sheetBody button:text-is("スライド")'); await p.keyboard.type('追加'); await p.waitForFunction(() => document.querySelectorAll('.slide').length === 11); ok(true, 'スライドの挿入');
  await p.keyboard.press('ArrowDown'); await p.keyboard.type('とても長い文。\n\n'.repeat(3)); await p.evaluate(() => { const E = source.editor, i = E.selectionStart; E.edit(i, i, '長い段落。\n\n'.repeat(20)); }); await p.waitForSelector('.slide.over'); ok(await p.locator('.slide.over').count() === 1, '入りきらないスライドに印');
  await p.setViewportSize({width: 390, height: 844}); await p.click('[data-pane=preview]'); await p.waitForTimeout(200); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await p.locator('.slide.over').count() === 1, 'スマホ幅でも同じ');
  await p.goto(url + '#new'); await p.setViewportSize({width: 1180, height: 820}); await p.click('[data-kind=paper]'); await p.waitForSelector('.paper .sec1'); await p.click('[data-sheet=insert]'); ok(!await p.locator('#sheetBody button:text-is("スライド")').count() && !await p.locator('.slide').count(), '論文では出さない');
  ok(!errs.length, '例外・外部通信なし ' + errs.join(' / ')); await b.close(); server.close(); finish();
})().catch(e => { console.log('FAIL 途中で停止 ' + e.stack); process.exit(1); });

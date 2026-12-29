// PDF 書き出しの試験：用紙の大きさ・枚数・改ページ・ファイル名。中身の検査は Chromium の PDF 出力で行う
const fs = require('fs'), {serve, launch, ok, finish, watch, freshPage} = require('./helpers');
(async () => {
  const {server, url} = await serve(), b = await launch(), errs = [], p = await freshPage(b, {viewport: {width: 1180, height: 820}}); watch(p, url, errs);
  await p.addInitScript(() => { self.__printed = []; self.print = () => { self.__printed.push(document.title); dispatchEvent(new Event('beforeprint')); }; });
  const make = async (kind, name) => { await p.goto(url + '#new'); await p.waitForSelector('html[data-ready]'); await p.fill('#newTitle', name); await p.click('[data-kind=' + kind + ']'); await p.waitForFunction(() => source.value && document.querySelector('.paper')); };
  const out = async file => { await p.click('[data-sheet=export]'); await p.click('#sheetBody button:has-text("PDF を書き出す")'); await p.waitForFunction(() => __printed.length); const t = await p.evaluate(() => __printed.splice(0)[0]); const buf = await p.pdf({preferCSSPageSize: true}); if (process.env.SHOT) fs.writeFileSync(process.env.SHOT + '/' + file + '.pdf', buf); const s = buf.toString('latin1'), box = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(s); return {t, n: (s.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, w: Math.round(box[1] / 72 * 25.4), h: Math.round(box[2] / 72 * 25.4)}; };
  const put = (find, text) => p.evaluate(([f, t]) => { const E = source.editor, i = E.value.indexOf(f); E.edit(i, i, t); }, [find, text]);
  await make('paper', '差異論'); let r = await out('paper'); ok(r.w === 210 && r.h === 297, '論文は A4 ' + JSON.stringify(r)); ok(r.t === '差異論', 'ファイル名は文書名');
  await make('logic', '改ページ'); const n = (await out('one')).n; await put('\\section{対応}', '\\newpage\n\\clearpage\n'); r = await out('break'); ok(n === 1 && r.n === 2, '\\newpage で改ページし、続けても空白のページを作らない ' + n + '→' + r.n);
  await p.emulateMedia({media: 'print'}); ok(await p.evaluate(() => !['.bar', '.ed-source', '.attractor', '.nixclock', '.tone', '.sheet'].some(s => [...document.querySelectorAll(s)].some(e => e.offsetParent || getComputedStyle(e).display !== 'none'))), '画面の部品は PDF に出ない'); ok(await p.evaluate(() => getComputedStyle(document.querySelector('.paper')).fontSize) === (11 * 96 / 72).toFixed(4) + 'px', '字の大きさは原稿の 11pt ' + await p.evaluate(() => getComputedStyle(document.querySelector('.paper')).fontSize)); await p.emulateMedia({media: null});
  await p.click('#home'); await p.waitForSelector('#docList li'); ok(await p.title() === 'Amadeus TeX', '一覧に戻ると題名が戻る');
  await make('slides', '発表'); r = await out('slides'); ok(r.w === 160 && r.h === 90 && r.n === 10, 'スライドは 16:9 で1枚1ページ ' + JSON.stringify(r));
  await p.evaluate(() => { const E = source.editor, t = 'aspectratio=169,', i = E.value.indexOf(t, E.value.indexOf('\\documentclass')); E.edit(i, i + t.length, ''); }); await p.waitForTimeout(400); r = await out('s43'); ok(r.w === 128 && r.h === 96 && r.n === 10, '4:3 のスライド ' + JSON.stringify(r));
  await make('book', '本'); r = await out('book'); ok(r.w === 210 && r.n === 8, '本は表紙・目次・章・文献で改ページ ' + JSON.stringify(r));
  await make('abstract', '要旨'); r = await out('abstract'); ok(r.n === 1, '要旨は1枚 ' + JSON.stringify(r));
  await p.setViewportSize({width: 390, height: 844}); await make('logic', 'ノート'); r = await out('logic'); ok(r.w === 210 && r.n >= 1 && await p.evaluate(() => [...document.fonts].some(f => /KaTeX/.test(f.family) && f.status === 'loaded')), 'スマホ幅で原稿を開いたままでも、数式の字形つきで出る ' + JSON.stringify(r));
  ok(!errs.length, '例外・CSP違反・外部通信なし ' + errs.join(' / ')); await b.close(); server.close(); finish();
})().catch(e => { console.log('FAIL 途中で停止 ' + e.stack); process.exit(1); });

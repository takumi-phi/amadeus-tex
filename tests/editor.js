// 原稿欄の試験：たたむ・色分け・対応箇所・元に戻す・日本語変換。どの操作でも全文（保存されるもの）が壊れないこと
const {serve, launch, ok, finish, watch, freshPage} = require('./helpers');
(async () => {
  const {server, url} = await serve(), b = await launch(), errs = [], big = {viewport: {width: 1180, height: 820}};
  const p = await freshPage(b, big); watch(p, url, errs); const cdp = await p.context().newCDPSession(p);
  await p.goto(url + '#new'); await p.waitForSelector('html[data-ready]'); await p.fill('#newTitle', '本'); await p.click('[data-kind=book]'); await p.waitForSelector('.paper .sec0');
  const full = () => p.evaluate(() => source.editor.value), shown = () => p.inputValue('#source'), layer = () => p.evaluate(() => [...document.querySelectorAll('.src-layer .tx')].map(e => e.textContent).join('\n'));
  const at = (t, end = true, focus = true) => p.evaluate(([t, end]) => { const s = document.getElementById('source'), i = s.value.indexOf(t) + (end ? t.length : 0); s.focus(); s.setSelectionRange(i, i); }, [t, end]);
  const fd = t => p.locator('.ln', {hasText: t}).first().locator('.fd').click(), t0 = await full(), saved = () => p.waitForFunction(() => /保存済み/.test(status.textContent || document.getElementById('status').textContent));
  ok(await layer() === await shown() && !await p.locator('.src.plain').count(), '色の層が原稿と一致');
  await fd('\\chapter{問題}'); let s = await shown(); ok(/chapter\{問題\}\\label\{chap:problem\} ⋯ \d+行 \n\\chapter\{議論\}/.test(s) && !s.includes('背景'), '章をたたむ'); ok(await full() === t0, '全文は変わらない'); ok(await layer() === s, 'たたんだ後も層が一致'); ok(/背景/.test(await p.textContent('.paper')), '紙面には出たまま');
  if (process.env.SHOT) { await at('\\begin{prop'); await p.waitForTimeout(400); await p.screenshot({path: process.env.SHOT + '/ed-wide.png'}); }
  await at('\\chapter{議論}'); await p.keyboard.type('追記'); let t = await full(); ok(t === t0.replace('\\chapter{議論}', '\\chapter{議論}追記'), 'たたんだまま下を編集'); await saved();
  const db = () => p.evaluate(() => new Promise(r => { const o = indexedDB.open('amadeus-tex'); o.onsuccess = () => { const g = o.result.transaction('docs').objectStore('docs').getAll(); g.onsuccess = () => { o.result.close(); r(g.result[0].source); }; }; })); ok(await db() === t, '保存されるのは全文');
  await p.keyboard.press('Control+z'); ok(await full() === t0 && !(await shown()).includes('背景'), '元に戻す（たたんだまま）'); await p.keyboard.press('Control+Shift+z'); ok(await full() === t, 'やり直す'); await p.click('#undo');
  // 印に触れる操作
  await p.evaluate(() => { const s = document.getElementById('source'), i = s.value.indexOf('行 \n') + 2; s.focus(); s.setSelectionRange(i, i); }); await p.keyboard.press('Backspace'); ok(await full() === t0 && (await shown()).includes('背景'), '印の直後で消しても、中身は消えずに開く');
  await fd('\\chapter{問題}'); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); ok(await full() === t0, '全選択して消しても、まず開く'); 
  await fd('\\chapter{問題}'); await p.evaluate(() => { const s = document.getElementById('source'), i = s.value.indexOf('\\chapter{問題}'); s.focus(); s.setSelectionRange(i, s.value.indexOf('\\chapter{議論}')); });
  const clip = await p.evaluate(() => { const d = new DataTransfer(), e = new ClipboardEvent('cut', {clipboardData: d, cancelable: true, bubbles: true}); document.getElementById('source').dispatchEvent(e); return d.getData('text/plain'); });
  const ch = t0.slice(t0.indexOf('\\chapter{問題}'), t0.indexOf('\\chapter{議論}')); ok(clip === ch && await full() === t0.replace(ch, () => ''), 'たたんだ章を中身ごと切り取る'); await p.keyboard.press('Control+z'); ok(await full() === t0, '切り取りを戻す');
  // 日本語変換
  await p.evaluate(() => source.editor.openAll()); await fd('\\chapter{問題}'); await at('主な主張をここに書く。');
  for (const x of ['s', 'さ', 'さい', '差異']) await cdp.send('Input.imeSetComposition', {text: x, selectionStart: x.length, selectionEnd: x.length});
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); // 下線は次の描画で付く。描画を待ってから確かめる
  { const n = await p.locator('.d-comp').count(), same = await layer() === await shown(); ok(n > 0 && same, '変換中の文字と下線が出る' + (n > 0 && same ? '' : ' 下線' + n + '・層一致' + same)); } await cdp.send('Input.insertText', {text: '差異'}); ok(await full() === t0.replace('主な主張をここに書く。', '主な主張をここに書く。差異'), '変換の確定'); await p.keyboard.press('Control+z'); ok(await full() === t0, '変換は一度で戻る');
  await p.evaluate(() => { const s = document.getElementById('source'), i = s.value.indexOf('\\chapter{問題}'); s.focus(); s.setSelectionRange(i, s.value.indexOf('\\chapter{議論}')); }); await cdp.send('Input.imeSetComposition', {text: 'あ', selectionStart: 1, selectionEnd: 1}); ok(await full() === t0, '印を含む選択の上で変換中'); await cdp.send('Input.insertText', {text: 'あ'}); ok((await full()).includes('先行研究の立場') && (await full()).includes('あ'), '確定しても、たたんだ中身は残る'); await p.keyboard.press('Control+z'); ok(await full() === t0, 'それも戻せる ');
  // 目次・検索・対応箇所
  await p.click('#foldAll'); await p.waitForTimeout(100); s = await shown(); ok(!s.includes('usepackage') && !s.includes('背景') && (await p.textContent('#foldAll')) === 'ひらく', 'すべてたたむ'); await p.click('[data-sheet=outline]'); await p.click('.fold .go:has-text("1.2")'); s = await shown(); ok(s.includes('\\section{用語}') && !s.includes('usepackage') && !s.includes('主な主張'), 'OUTLINE から移ると、その章だけ開く'); await p.click('#sheetClose');
  await p.click('#foldAll'); await p.click('#foldAll'); await p.click('[data-sheet=find]'); await p.fill('#findQ', '先行研究'); await p.click('text=次へ'); ok((await shown()).includes('先行研究'), '検索はたたんだ中も探して開く'); await p.click('#sheetClose');
  await saved(); await p.reload(); await p.waitForSelector('.paper .sec0'); s = await shown(); ok(!s.includes('usepackage') && s.includes('先行研究') && !s.includes('主な主張'), 'たたみ方を覚えている'); ok(await full() === t0, '再読み込み後も全文は同じ');
  await p.evaluate(() => source.editor.openAll()); await at('\\ref{def:te'); await p.waitForTimeout(80); ok(await p.locator('.d-key').count() === 2, '参照と \\label が光る'); await fd('\\chapter{問題}'); await at('\\ref{def:te'); await p.waitForTimeout(80); ok(await p.locator('.d-key').count() === 2, '相手がたたまれていれば印が光る');
  await at('主な主張'); await p.waitForTimeout(80); ok(await p.locator('.d-around').count() === 2, 'いまいる環境の始めと終わり'); ok(/主な主張/.test(await p.textContent('.paper .now')), '紙面の対応箇所');
  await at('\\chapter{問題}\\label{chap:problem}'); await p.waitForTimeout(60); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); await p.keyboard.press('ArrowRight'); ok(await p.evaluate(() => { const s = document.getElementById('source'); return s.value.slice(s.selectionStart).startsWith('\\chapter{議論}'); }), '矢印は印を一つとして越える');
  { const q = await p.locator('.t-fold').first().boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height / 2); ok((await shown()).includes('背景'), '印を押すと開く'); }
  // 乱暴な操作：控えと突き合わせる
  const r = await p.evaluate(t0 => { // 画面の入力と同じ経路（beforeinput → 値の変更 → input）を通す
    const ta = document.getElementById('source'), E = ta.editor; let seed = 11; const rnd = k => Math.floor((seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff * k) % k; const cmd = (c, v) => document.execCommand(c, false, v); let n = 0;
    ta.focus(); const start = E.value;
    for (let i = 0; i < 1500; i++) {
      const before = E.value, op = rnd(9); let a = rnd(ta.value.length + 1), z = op === 3 ? Math.min(ta.value.length, a + rnd(40)) : a; const f = [...document.querySelectorAll('.fd')];
      if (op < 3 && f.length) { f[rnd(f.length)].click(); if (E.value !== before) return 'fold ' + i; }
      else if (op === 8) { E.undo(); if (rnd(2)) { E.redo(); if (E.value !== before && E.value.length !== before.length) return 'redo ' + i; } }
      else {
        ta.setSelectionRange(a, z); const x = E.selectionStart, y = E.selectionEnd, w = ['あ', '\n', '\\section{x}\n', '{', '⋯ 3行', ' '][rnd(6)];
        if (op === 4) cmd('delete'); else if (op === 5) cmd('forwardDelete'); else cmd('insertText', w);
        const v = E.value, cut = op === 4 ? before.slice(0, x - 1) + before.slice(x) : op === 5 ? before.slice(0, x) + before.slice(x + 1) : before.slice(0, x) + w + before.slice(y);
        const lost = before.length + (op === 4 || op === 5 ? 0 : w.length) - v.length, sel = op === 4 || op === 5 ? 1 : z - a; // 消えてよいのは、見えていて選んだ字数まで
        if (v !== before && v !== cut && (lost > sel || lost < 0 || !v.startsWith(before.slice(0, x - 1)) || !v.endsWith(before.slice(y + 1)))) return 'edit ' + i + ' op' + op + ' ' + JSON.stringify([before.slice(x - 20, y + 20), v.slice(x - 20, y + 20)]); if (v !== before) n++;
      }
      if ([...document.querySelectorAll('.src-layer .tx')].map(e => e.textContent).join('\n') !== ta.value) return 'layer ' + i;
    }
    for (let i = 0; i < 5000; i++) E.undo(); return [n, E.value === start];
  }, t0);
  ok(Array.isArray(r) && r[1] && r[0] > 300, '乱暴な操作1500回で全文が壊れず、全部戻すと元どおり ' + JSON.stringify(r));
  // 大きな原稿
  const slow = await p.evaluate(() => { const E = document.getElementById('source').editor, h = '\\documentclass{ltjsarticle}\n\\begin{document}\n', B = Array.from({length: 400}, (_, i) => '\\section{節' + i + '}\\label{s' + i + '}\n' + '本文$x^2$と\\emph{強調}を書く。長めの行にして折り返しも起こす。English words are mixed here.\n\n'.repeat(12)).join(''); let t = performance.now(); E.load(h + B + '\\end{document}\n'); const load = performance.now() - t; const ta = E.ta; ta.focus(); const i = ta.value.indexOf('節200'); ta.setSelectionRange(i, i); const ts = []; for (let k = 0; k < 10; k++) { t = performance.now(); document.execCommand('insertText', false, 'あ'); ts.push(performance.now() - t); } t = performance.now(); E.foldAll(); const fold = performance.now() - t; E.openAll(); return {lines: E.value.split('\n').length, load: Math.round(load), key: Math.round(ts.sort((a, b) => a - b)[5]), fold: Math.round(fold), plain: ta.parentElement.classList.contains('plain')}; });
  ok(slow.key < 100 && slow.load < 4000 && !slow.plain, '約1万行でも打てる ' + JSON.stringify(slow));
  for (const w of [390, 700, 1024]) { await p.setViewportSize({width: w, height: 800}); await p.waitForTimeout(300); const h = await p.evaluate(() => [document.querySelector('.src-layer').offsetHeight, source.scrollHeight, document.documentElement.scrollWidth - innerWidth]); ok(Math.abs(h[0] - h[1]) < 3 && h[2] <= 0, '折り返しが層と一致（幅' + w + '） ' + h); }
  ok(!errs.length, '例外なし ' + errs.slice(0, 3).join(' / ')); await b.close(); server.close(); finish();
})().catch(e => { console.log('FAIL 途中で停止 ' + e.stack); process.exit(1); });

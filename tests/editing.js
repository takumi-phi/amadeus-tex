// 保存の回帰試験：Amadeus の紅莉栖班レビュー A-R01（追記の消失）・A-R02（別タブの上書き）・A-R04（競合中の移動）
const {serve, launch, ok, finish, watch, noSplash} = require('./helpers');
(async () => {
  const {server, url} = await serve(), b = await launch(), errs = [], c = await b.newContext({viewport: {width: 1180, height: 820}}); await noSplash(c);
  const A = await c.newPage(), B = await c.newPage(); watch(A, url, errs); watch(B, url, errs);
  const saved = p => p.waitForFunction(() => /保存済み/.test(document.getElementById('status').textContent)), val = p => p.inputValue('#source');
  const db = p => p.evaluate(() => new Promise(r => { const o = indexedDB.open('amadeus-tex'); o.onsuccess = () => { const g = o.result.transaction('docs').objectStore('docs').getAll(); g.onsuccess = () => { o.result.close(); r(g.result); }; }; }));
  const type = async (p, s) => { await p.focus('#source'); await p.evaluate(() => { const s = document.getElementById('source'); s.setSelectionRange(s.value.length, s.value.length); }); await p.keyboard.type(s); };
  await A.goto(url + '#new'); await A.waitForSelector('.branch'); await A.click('[data-kind=blank]'); await A.waitForSelector('.paper'); const h = await A.evaluate(() => location.hash), id = h.slice(5);
  await type(A, '%初稿'); await saved(A); await type(A, '＋追記'); await A.waitForTimeout(900); ok((await db(A))[0].source.endsWith('%初稿＋追記'), 'A-R01 保存後の追記も残る');
  await A.evaluate(() => { self.__slow = 500; }); await type(A, '甲'); await A.waitForTimeout(750); await type(A, '乙'); await A.waitForTimeout(1900); ok((await db(A))[0].source.endsWith('甲乙'), 'A-R01 保存中の入力も残る'); await A.evaluate(() => { self.__slow = 0; });
  await type(A, '丙'); await A.click('#home'); await A.waitForSelector('#docList li'); ok((await db(A))[0].source.endsWith('甲乙丙'), '移動前に書き切る');
  await A.goto(url + h); await B.goto(url + h); await A.waitForSelector('.paper'); await B.waitForSelector('.paper');
  await type(A, '［A1］'); await saved(A); await B.waitForFunction(() => document.getElementById('source').value.endsWith('［A1］')); ok(true, '入力していないタブは追従する');
  await type(B, '［B］'); await type(A, '［A2］'); await Promise.all([A.waitForTimeout(1000), B.waitForTimeout(1000)]);
  const ca = await A.isVisible('#conflict'), W = ca ? A : B, mine = ca ? '［A2］' : '［B］', theirs = ca ? '［B］' : '［A2］';
  ok(ca !== await B.isVisible('#conflict'), 'A-R02 片方だけが競合になる'); let all = await db(A); ok(all.length === 1 && all[0].source.endsWith(theirs), 'A-R02 先の保存を上書きしない'); ok(!/保存済み/.test(await W.textContent('#status')), '競合中に保存済みと出ない');
  await W.click('#home'); await W.waitForSelector('#conflictLeave:visible'); ok((await val(W)).endsWith(mine) && (await W.evaluate(() => location.hash)) === h, 'A-R04 移動を止めて入力を残す');
  await W.click('#conflictCopy'); await W.waitForFunction(h => location.hash !== h && location.hash.startsWith('#doc-'), h); all = await db(A); ok(all.length === 2 && all.some(d => d.id !== id && d.source.endsWith(mine)) && all.find(d => d.id === id).source.endsWith(theirs), 'A-R04 別の文書として退避');
  // 保存失敗
  await A.goto(url + h); await A.waitForSelector('.paper'); await A.evaluate(() => { self.__put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await type(A, '［失敗］'); await A.waitForSelector('#conflict:visible'); ok(await A.isVisible('#conflictRetry') && (await val(A)).endsWith('［失敗］'), '保存失敗を表示し入力を残す');
  await A.click('#home'); await A.waitForSelector('#conflictLeave:visible'); await A.evaluate(() => { IDBObjectStore.prototype.put = self.__put; }); await A.click('#conflictRetry'); await A.waitForSelector('#docList li'); ok((await db(A)).find(d => d.id === id).source.endsWith('［失敗］'), '再試行で保存し移動を続ける');
  // 別タブで削除
  await A.goto(url + h); await A.waitForSelector('.paper'); await type(A, '［残］'); await saved(A); await B.goto(url + '#'); await B.waitForSelector('#docList li'); await B.click('#docList li:has(a[href="' + h + '"]) .danger'); await B.click('#askOk'); await A.waitForSelector('#conflict:visible'); ok((await val(A)).endsWith('［残］') && /削除/.test(await A.textContent('#conflictMsg')), '別タブで削除されても画面の原稿は残る');
  const real = errs.filter(e => e !== 'pageerror: full'); /* わざと起こした保存失敗 */ ok(!real.length, '例外なし ' + real.join(' / ')); await b.close(); server.close(); finish();
})().catch(e => { console.log('FAIL 途中で停止 ' + e.stack); process.exit(1); });

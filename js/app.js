import * as store from './store.js';
import * as backup from './backup.js';
import katex from '../vendor/katex/katex.js';
import {newDoc, newSnapshot, newParts, uid, now} from './schema.js';
import {VERSION, SPLASH, BRANCH, PREVIEW_DELAY} from './config.js';
import {parse, plain} from './tex.js';
import {render, slideWidth} from './render.js';
import {TEMPLATES, build, escapeTex} from './templates.js';
import {BLOCKS, SYMBOLS} from './palette.js';
import {createEditor} from './editor.js';
import {assemble, refs, place, unlink, relink, swap, bodyOf, partName, matchName, groupFiles, lf} from './project.js';
import {saveFile, makeZip, safeName, decodeTex, embedded} from './files.js';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width:900px)');
const wait = ms => new Promise(r => setTimeout(r, ms));
const status = (s, warn = false) => { $('status').textContent = s; $('status').className = 'status' + (warn ? ' warn' : ''); };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, fn, cls) => { const b = el('button', text, cls); b.onclick = fn; return b; };
const when = t => new Date(t).toLocaleString('ja-JP', {year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'});
const src = createEditor($('source'), {
  onFold: keys => { if (ed.rec) saveFold(foldKey(), keys); foldLabel(); },
  onNotice: s => status(s),
});
const foldLabel = () => { const b = $('foldAll'); b.textContent = src.folded ? 'ひらく' : 'たたむ'; b.setAttribute('aria-label', src.folded ? '原稿の章・節をすべて開く' : '原稿の章・節をすべてたたむ'); };

// 確認と入力。試用ページでは confirm・prompt が使えないため、画面の中に出す
function ask(msg, {ok = 'OK', value = null} = {}) {
  const d = $('ask'), i = $('askInput');
  $('askMsg').textContent = msg; $('askOk').textContent = ok; i.hidden = value === null; i.value = value ?? '';
  return new Promise(r => {
    const end = v => { d.onclose = null; if (d.open) d.close(); r(v); };
    $('askOk').onclick = () => end(value === null ? true : i.value.trim());
    $('askNo').onclick = () => end(null); d.onclose = () => { if (!d.open) end(null); }; // 前の確認の close が、続けて開いた後に届くことがある
    i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('askOk').click(); } };
    d.showModal(); if (value !== null) i.select(); else $('askOk').focus();
  });
}

function show(name) {
  document.body.classList.toggle('editing', name === 'edit');
  for (const s of document.querySelectorAll('.screen')) {
    const on = s.dataset.screen === name;
    if (on && s.hidden) { s.hidden = false; s.classList.remove('entering'); void s.offsetWidth; if (name !== 'edit') s.classList.add('entering'); }
    else if (!on) s.hidden = true;
  }
  fit();
}

// ---- 編集中の文書の保存（Amadeus の A-R01・A-R02・A-R04 と同じ規則） ----------
// rec は保存後も差し替えず、開いたときの版 base を保存先と同じトランザクションで照合して書く。
// 競合・保存失敗で書けない入力が残るときは画面の移動を止める。
const MSG = {
  deleted: 'この文書は別のタブで削除された。この画面の入力は保存していない。',
  changed: 'この文書は別のタブで先に保存された。上書きを防ぐため、この画面の入力は保存していない。',
  error: 'この文書を保存できなかった（端末の保存領域を確認）。入力は画面に残っている。',
};
let pendingMove = '';
const resumeMove = () => { const to = pendingMove; pendingMove = ''; if (to && to !== location.hash) location.hash = to; };
const ed = {rec: null, base: '', edits: 0, saved: 0, saving: null, timer: 0, conflict: null, cur: ''}; // cur：開いているファイル（'' は親、ほかは子の id）
const foldKey = () => 'src:' + ed.rec.id + (ed.cur ? ':' + ed.cur : '');
const dirty = () => ed.edits !== ed.saved;
function hideConflict() { ed.conflict = null; $('conflict').hidden = true; $('conflictLeave').hidden = true; }
function showConflict(reason, held = false) {
  if (reason) ed.conflict = reason;
  $('conflictMsg').textContent = MSG[ed.conflict] + (held ? ' 保存していない入力があるため、移動を止めた。' : '');
  $('conflictRetry').hidden = ed.conflict !== 'error'; $('conflictLeave').hidden = !held; $('conflict').hidden = false;
  status(ed.conflict === 'error' ? '保存に失敗' : '競合のため未保存', true);
}
async function openDoc(id) {
  const r = await store.get('docs', id);
  if (!r) return false;
  r.source = lf(r.source); r.parts = (r.parts || []).map(p => ({...p, source: lf(p.source)}));
  if (ed.rec?.id !== id || !r.parts.some(p => p.id === ed.cur)) ed.cur = ''; // 開き直しなら、いたファイルに戻る
  Object.assign(ed, {rec: r, base: r.updated, edits: 0, saved: 0}); hist.clear(); hideConflict();
  $('docName').value = r.name; document.title = r.name || '無題'; src.load(textOf(ed.cur), folds()[foldKey()]); fileMenu(); status(''); refresh();
  return true;
}
function changed() {
  if (!ed.rec) return;
  setText(ed.cur, src.value); ed.rec.name = $('docName').value; document.title = ed.rec.name || '無題';
  ed.edits++; clearTimeout(ed.timer);
  if (ed.conflict && ed.conflict !== 'error') return; // 競合中は自動保存しない。保存失敗なら入力のたびに再試行する
  status('未保存…'); ed.timer = setTimeout(save, 600);
}
async function save() {
  clearTimeout(ed.timer); ed.timer = 0;
  if (!ed.rec || (ed.conflict && ed.conflict !== 'error') || !dirty()) return;
  if (ed.saving) { await ed.saving; return save(); }
  const r = ed.rec, n = ed.edits, snap = structuredClone(r);
  ed.saving = (async () => {
    try {
      if (self.__slow) await wait(self.__slow); // 試験用：保存中の入力を再現する
      const res = await store.putIfUnchanged('docs', snap, ed.base);
      if (r !== ed.rec) return;
      if (!res.ok) return showConflict(res.reason);
      ed.base = r.updated = res.updated; ed.saved = n;
      if (ed.conflict === 'error') hideConflict();
      await backup.markChanged();
      if (dirty()) { status('未保存…'); clearTimeout(ed.timer); ed.timer = setTimeout(save, 600); }
      else status((store.storageOK ? '保存済み · ' : '一時保存（閉じると消える） · ') + new Date().toLocaleTimeString('ja-JP', {hour: '2-digit', minute: '2-digit'}), !store.storageOK);
    } catch { if (r === ed.rec) showConflict('error'); }
  })();
  try { await ed.saving; } finally { ed.saving = null; }
}
async function flush() {
  if (ed.saving) await ed.saving;
  if (ed.rec && dirty() && (!ed.conflict || ed.conflict === 'error')) await save();
  return !ed.rec || !dirty();
}
function closeDoc() { clearTimeout(ed.timer); clearTimeout(previewTimer); ed.timer = 0; ed.saved = ed.edits; hideConflict(); ed.rec = null; ed.cur = ''; hist.clear(); closeSheet(); document.title = 'Amadeus TeX'; }
$('conflictRetry').onclick = async () => { await save(); if (!dirty()) { hideConflict(); resumeMove(); } };
$('conflictLeave').onclick = async () => { if (await ask('この画面の保存していない入力を破棄して移動する？', {ok: '破棄して移動'})) { closeDoc(); resumeMove(); } };
$('conflictCopy').onclick = async () => {
  const t = now(), copy = {...structuredClone(ed.rec), id: uid(), created: t, updated: t, name: ed.rec.name + '（退避）'};
  try { if (!(await store.put('docs', copy, {touch: false}))) throw 0; } catch { status('退避に失敗。入力は画面に残っている', true); return; }
  await backup.markChanged(); pendingMove = ''; closeDoc(); location.hash = '#doc-' + copy.id;
};
$('conflictReload').onclick = async () => {
  if (dirty() && !await ask('この画面の保存していない入力は消える。最新を開き直す？', {ok: '開き直す'})) return;
  const id = ed.rec.id; pendingMove = '';
  if (await openDoc(id)) status('最新を開き直した'); else { closeDoc(); location.hash = '#'; }
};
store.onChange(async msg => {
  if (!ed.rec) { if (!document.querySelector('[data-screen=docs]').hidden) await renderDocs(); return; }
  if (msg?.store !== 'docs' || (msg.id && msg.id !== ed.rec.id) || (msg.ids && !msg.ids.includes(ed.rec.id))) return;
  const latest = await store.get('docs', ed.rec.id);
  if (latest?.updated === ed.base) return;
  if (!latest) return showConflict('deleted');
  if (dirty() || ed.saving) { if (!ed.saving) showConflict('changed'); return; }
  const y = src.scrollTop, c = src.selectionStart; await openDoc(ed.rec.id); src.setSelectionRange(c, c); src.scrollTop = y; status('別のタブの変更を反映した');
});

// ---- 経路（#　#new　#data　#doc-<id>） ------------------------------------
async function route() {
  const h = location.hash.slice(1), id = h.startsWith('doc-') ? h.slice(4) : '';
  if (ed.rec && ed.rec.id !== id) {
    if (!await flush()) { pendingMove = location.hash || '#'; history.replaceState(null, '', '#doc-' + ed.rec.id); showConflict(null, true); return; }
    closeDoc();
  }
  pendingMove = ''; if (!id) status('');
  if (id) { if (ed.rec?.id === id) show('edit'); else if (await openDoc(id)) { show('edit'); const b = src.value.indexOf('\\begin{document}'); gotoRange(...(b < 0 ? [0, 0] : [b, b]), false); } else { location.hash = '#'; return; } }
  else if (h === 'new') { renderNew(); show('new'); $('newTitle').focus({preventScroll: true}); }
  else if (h === 'data') { await renderData(); show('data'); }
  else { await renderDocs(); show('docs'); }
  await renderAlert();
}
addEventListener('hashchange', route);

async function renderAlert() {
  const s = await backup.backupState(), a = $('alert');
  a.textContent = !store.storageOK ? 'このブラウザでは端末内に保存できない。閉じる前に .tex か JSON を書き出すこと。'
    : s.warn ? (s.last ? '最後のバックアップから' + s.days + '日。' : 'まだバックアップがない。') + 'BACKUP から JSON を書き出しておくと安全。' : '';
  a.hidden = !a.textContent;
}

// ---- 文書一覧 -----------------------------------------------------------
async function renderDocs() {
  const all = (await store.getAll('docs')).sort((a, b) => b.updated.localeCompare(a.updated)), q = $('docSearch').value.trim().toLowerCase();
  const hit = q ? all.filter(d => [d.name, ...texts(d)].join('\n').toLowerCase().includes(q)) : all;
  $('docSearchBox').hidden = !all.length;
  $('docEmpty').hidden = hit.length > 0;
  $('docEmpty').textContent = all.length ? '一致する文書がない。' : 'まだ文書がない。NEW でひな形を選ぶか、手元の .tex を読み込む。';
  $('docList').replaceChildren(...hit.map(d => {
    const li = el('li'), a = el('a', d.name || '無題'); a.href = '#doc-' + d.id;
    a.append(el('small', when(d.updated) + ' · ' + lineCount(d)));
    li.append(a, btn('複製', async () => { await store.put('docs', newDoc((d.name || '無題') + ' のコピー', d.source, d.parts)); await backup.markChanged(); renderDocs(); }), btn('削除', async () => {
      if (!await ask('「' + (d.name || '無題') + '」を削除する？\n保存した版も消える。', {ok: '削除'})) return;
      const vs = (await store.getAll('snapshots')).filter(v => v.docId === d.id), t = now();
      await store.removeMany('snapshots', Object.fromEntries(vs.map(v => [v.id, t]))); await store.remove('docs', d.id); for (const k of Object.keys(folds())) if (k === d.id || k.startsWith('src:' + d.id)) saveFold(k, []); await backup.markChanged(); renderDocs();
    }, 'danger'));
    return li;
  }));
}
$('docSearch').oninput = renderDocs;
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  let last = null; const bad = [], files = [];
  for (const f of e.target.files) try { files.push({name: f.name, text: decodeTex(await f.arrayBuffer()).text}); } catch { bad.push(f.name); }
  for (const g of groupFiles(files)) try { const d = newDoc(g.name.replace(/\.[^.]+$/, ''), g.text, g.parts); await store.put('docs', d); if (!last || g.parts.length) last = d; } catch { bad.push(g.name); } // 親と子をまとめて選ぶと一つの文書になる
  e.target.value = ''; if (last) await backup.markChanged();
  await renderDocs(); status(bad.length ? '読み込めない：' + bad.join('、') : '読み込んだ', bad.length > 0);
  if (last && !bad.length) location.hash = '#doc-' + last.id;
};

// ---- 新規：A-UI-02 Branch Resolve ----------------------------------------
let resolving = false;
function renderNew() {
  resolving = false; const nav = $('branches'); nav.classList.remove('resolving');
  nav.replaceChildren(...Object.entries(TEMPLATES).map(([k, t]) => { const b = el('button', null, 'branch'); b.dataset.kind = k; b.append(el('b', t.name), el('span', t.desc)); return b; }));
}
async function choose(b) {
  if (resolving) return; resolving = true;
  const box = $('branches').getBoundingClientRect(), r = b.getBoundingClientRect();
  if (!reduced.matches) { b.style.setProperty('--dx', (box.left + box.width / 2 - (r.left + r.width / 2)) + 'px'); b.style.setProperty('--dy', (box.top + box.height / 2 - (r.top + r.height / 2)) + 'px'); }
  b.classList.add('chosen'); $('branches').classList.add('resolving');
  const name = $('newTitle').value.trim() || '無題', d = newDoc(name, build(b.dataset.kind, $('newEngine').value, name));
  try { await store.put('docs', d); await backup.markChanged(); } catch { status('保存できない', true); renderNew(); return; }
  await wait(reduced.matches ? 80 : BRANCH.fadeMs + 120);
  $('newTitle').value = ''; location.hash = '#doc-' + d.id;
}
$('branches').addEventListener('click', e => { const b = e.target.closest('.branch'); if (b) choose(b); });
$('branches').addEventListener('keydown', e => {
  const list = [...$('branches').children], i = list.indexOf(document.activeElement), step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
  if (i < 0 || !step || resolving) return; e.preventDefault(); list[(i + step + list.length) % list.length].focus();
});

// ---- 編集 ---------------------------------------------------------------
let doc = null, diags = [], previewTimer = 0, sheet = '', asm = assemble(''); // asm：子をつないだ原稿。紙面・目次・点検の行番号はこの上のもの
const where = n => { const x = asm.from(n); return (ed.rec?.parts.length ? fileName(x.f) + ' ' : '') + x.line + '行'; };
function refresh() {
  clearTimeout(previewTimer); previewTimer = 0;
  if (!ed.rec) return;
  const box = $('previewBox'), y = box.scrollTop;
  try {
    asm = assemble(ed.rec.source, ed.rec.parts); doc = parse(asm.text, {where});
    const r = render(doc), own = asm.errs.map(e => ({sev: 'error', line: asm.to(e.f, e.line) || 1, msg: e.msg}));
    for (const p of ed.rec.parts) if (bodyOf(p.source) !== null) own.push({sev: 'error', line: asm.to(p.id, 1) || 1, msg: p.name + '.tex に \\begin{document} がある。子のファイルには本文だけを書く'});
    diags = [...own, ...doc.diags, ...r.diags].sort((a, b) => a.line - b.line);
    if (!r.root.childNodes.length) r.root.append(el('div', '本文を書くと、ここに紙面が出る', 'empty-paper'));
    box.replaceChildren(r.root); box.scrollTop = y; fitSlides();
  } catch (e) { console.error(e); diags = [{sev: 'warn', line: 1, msg: 'プレビューを作れなかった（原稿は無事）：' + e.message}]; }
  const n = diags.filter(d => d.sev === 'error').length;
  $('checkBtn').textContent = 'CHECK' + (n ? ' ' + n : ''); $('checkBtn').classList.toggle('has-error', n > 0);
  foldLabel(); $('foldAll').hidden = !src.foldable;
  $('checkBtn').setAttribute('aria-label', '点検：誤り' + n + '件');
  cursor(); if (['check', 'outline'].includes(sheet)) renderSheet();
}
// 1枚に入りきらない見込みのスライドに印を付ける（字の大きさは紙に対する比なので、画面の幅によらない）
function fitSlides() { for (const s of $('previewBox').querySelectorAll('.slide')) if (s.clientHeight) s.classList.toggle('over', s.firstChild.scrollHeight > s.firstChild.clientHeight + 2); }
const cursorLine = () => { let n = 1; const v = src.value, e = src.selectionStart; for (let i = 0; i < e; i++) if (v.charCodeAt(i) === 10) n++; return n; };
const asmLine = () => asm.to(ed.cur, cursorLine()); // カーソルの、つないだ原稿での行。組み込まれていないファイルなら 0
function cursor() { $('cursorInfo').textContent = cursorLine() + '行 · 本文' + (doc?.chars ?? 0).toLocaleString() + '字'; if (sheet === 'outline') markHere(); markNow(); }
src.addEventListener('input', () => { changed(); clearTimeout(previewTimer); previewTimer = setTimeout(() => { refresh(); follow(); }, PREVIEW_DELAY); });
$('docName').addEventListener('input', changed);
document.addEventListener('selectionchange', () => { if (src.focused) cursor(); });

// 元に戻す履歴に残る形で書き換える（位置は全文でのもの）
function replace(a, b, text, selA = a + text.length, selB = selA) { src.focus({preventScroll: true}); src.edit(a, b, text, selA, selB); cursor(); }
function insert(snippet, block = false) {
  src.commit(); // 変換中の文字を確定してから入れる
  const a = src.selectionStart, b = src.selectionEnd, v = src.value, sel = v.slice(a, b);
  let pre = block && a > 0 && v[a - 1] !== '\n' ? '\n' : '', text = snippet;
  if (!block && /\\[a-zA-Z]+$/.test(text) && /[a-zA-Z]/.test(v[b] || '')) text += ' '; // \to の直後に文字が続くと別の命令になる
  if (!block && /[a-zA-Z]$/.test(text) === false) pre = '';
  const at = text.indexOf('|');
  if (at < 0) return replace(a, b, pre + text);
  text = pre + text.replace('|', () => sel);
  const c = a + pre.length + at + sel.length;
  replace(a, b, text, c);
}
// つないだ原稿の n 行目へ。別のファイルなら開き、たたんだ中なら開く
function gotoLine(n, select = true) {
  const x = asm.from(n); openFile(x.f); n = x.line;
  const v = src.value; let p = 0; for (let i = 1; i < n; i++) { const q = v.indexOf('\n', p); if (q < 0) break; p = q + 1; }
  const e = v.indexOf('\n', p), end = e < 0 ? v.length : e;
  if (!wide.matches) pane('source');
  gotoRange(p, select ? end : p);
}
function gotoRange(a, b, focus = true) {
  if (focus) src.focus({preventScroll: true});
  src.setSelectionRange(a, b);
  src.scrollTop = Math.max(0, src.topOf(a) + 27 - src.clientHeight * (focus ? 0.3 : 0.12)); cursor();
}
// 書いている行に対応する紙面が見えていなければ、そこまで送る
const blockAt = n => { let best = null; for (const e of $('previewBox').querySelectorAll('[data-line]')) if (+e.dataset.line <= n && (!best || +e.dataset.line >= +best.dataset.line)) best = e; return best; };
function follow(force = false) {
  if (!wide.matches && !force) return;
  const box = $('previewBox'), best = blockAt(asmLine());
  if (!best) return;
  const r = best.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (r.bottom < b.top + 20 || r.top > b.bottom - 60) box.scrollTop += r.top - b.top - box.clientHeight * 0.3;
}
// 書いている行に当たる紙面に印を付ける
let nowRaf = 0;
function markNow() { nowRaf ||= requestAnimationFrame(() => { nowRaf = 0; const e = blockAt(asmLine()), o = $('previewBox').querySelector('.now'); if (o === e) return; o?.classList.remove('now'); e?.classList.add('now'); }); }
$('previewBox').addEventListener('click', e => {
  if (String(getSelection())) return; // 文字を選んでいるときは動かさない
  const t = e.target.closest('[data-target]');
  if (t) {
    const to = $('previewBox').querySelector('[data-anchor="' + CSS.escape(t.dataset.target) + '"]');
    if (to) { to.scrollIntoView({block: 'center', behavior: reduced.matches ? 'auto' : 'smooth'}); to.classList.remove('flash'); void to.offsetWidth; to.classList.add('flash'); }
    return;
  }
  const l = e.target.closest('[data-line]'); if (l) gotoLine(+l.dataset.line, false);
});
$('previewBox').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.target) e.target.click(); });

src.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return; // 変換中の Enter は触らない
  const mod = e.metaKey || e.ctrlKey, a = src.selectionStart, v = src.value;
  if (mod && e.altKey && e.code === 'BracketLeft') { e.preventDefault(); src.foldHere(); cursor(); return; } // いまいる節をたたむ・開く
  if (mod && !e.altKey) {
    const k = e.key.toLowerCase(), f = {z: () => (e.shiftKey ? src.redo() : src.undo()), y: () => src.redo(), b: () => insert('\\textbf{|}'), i: () => insert('\\emph{|}'), m: () => insert('$|$'), f: () => openSheet('find')}[k];
    if (f) { e.preventDefault(); f(); }
    return;
  }
  if (e.key === 'Escape') { sheet ? closeSheet() : src.blur(); return; }
  if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); replace(a, src.selectionEnd, '  '); return; }
  if (e.key !== 'Enter' || a !== src.selectionEnd) return;
  const line = v.slice(v.lastIndexOf('\n', a - 1) + 1, a), ind = /^[ \t]*/.exec(line)[0], m = /\\begin\{([^}]+)\}(\[[^\]]*\]|\{[^}]*\})*(\\label\{[^}]*\})?\s*$/.exec(line);
  const count = (w, s) => v.split('\\' + w + '{' + s + '}').length - 1;
  if (m && count('begin', m[1]) > count('end', m[1])) { // \begin{…} の行で改行したら \end{…} を補う
    e.preventDefault(); const item = /^(itemize|enumerate|description)$/.test(m[1]) ? '\\item ' : '', head = '\n' + ind + '  ' + item;
    replace(a, a, head + '\n' + ind + '\\end{' + m[1] + '}', a + head.length); return;
  }
  const it = /^([ \t]*)\\item(\s*)(.*)$/.exec(line);
  if (it && it[3].trim() && !v.slice(a).split('\n')[0].trim()) { e.preventDefault(); replace(a, a, '\n' + it[1] + '\\item '); return; } // 次の \item
  if (ind) { e.preventDefault(); replace(a, a, '\n' + ind); }
});
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && ed.rec) { e.preventDefault(); save(); } });
// 挿入ボタンを押しても原稿の選択とキーボードを保つ
$('edBody').addEventListener('mousedown', e => { if (src.focused && e.target.closest('.strip button, .sheet.low button')) e.preventDefault(); });
$('foldAll').onclick = () => { src.folded ? src.openAll() : src.foldAll(); cursor(); };
$('undo').onclick = () => { src.focus({preventScroll: true}); src.undo(); };
$('redo').onclick = () => { src.focus({preventScroll: true}); src.redo(); };

function pane(p) { $('edBody').dataset.pane = p; for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', b.dataset.pane === p); if (p === 'preview') { if (previewTimer) refresh(); fitSlides(); follow(true); } }
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => pane(b.dataset.pane);

// ---- 補助の欄 -------------------------------------------------------------
const TITLES = {check: 'CHECK', outline: 'OUTLINE', versions: 'VERSIONS', export: 'EXPORT', insert: '挿入', symbols: '記号', refs: '参照', find: '検索と置換'};
const LOW = ['insert', 'symbols', 'refs', 'find']; // 原稿を見ながら使うものは下から出す
let symTab = '論理';
for (const b of document.querySelectorAll('[data-sheet]')) { b.setAttribute('aria-expanded', 'false'); b.onclick = () => sheet === b.dataset.sheet ? closeSheet() : openSheet(b.dataset.sheet); }
function openSheet(name) {
  if (previewTimer) refresh();
  if (LOW.includes(name) && !wide.matches) pane('source');
  sheet = name; $('sheet').hidden = false; $('sheet').className = 'sheet' + (LOW.includes(name) ? ' low' : ''); $('sheet').scrollTop = 0;
  $('sheetTitle').textContent = TITLES[name];
  for (const b of document.querySelectorAll('[data-sheet]')) b.setAttribute('aria-expanded', b.dataset.sheet === name);
  renderSheet();
}
function closeSheet() { sheet = ''; $('sheet').hidden = true; for (const b of document.querySelectorAll('[data-sheet]')) b.setAttribute('aria-expanded', 'false'); }
$('sheetClose').onclick = closeSheet;
const jump = n => { if (!wide.matches) closeSheet(); gotoLine(n); follow(); };
const group = (cls, items) => { const d = el('div', null, cls); d.append(...items); return d; };

async function renderSheet() {
  const box = $('sheetBody'), name = sheet, id = ed.rec?.id; let out = [];
  if (name === 'check') {
    const lab = {error: '誤り', warn: '注意', info: '情報'};
    out = diags.length ? [group('rowlist', diags.map(d => { const b = btn('', () => jump(d.line), d.sev); b.append(el('span', lab[d.sev], 'sev'), where(d.line) + '　' + d.msg); return b; }))]
      : [el('p', '誤りは見つからない。')];
    out.push(el('p', '「誤り」は TeX で組むと止まるか、番号が ?? になるもの。ここで見つからない誤りもあるので、最後は .tex を組んで確かめる。', 'muted small'));
  } else if (name === 'outline') {
    out = outlineView();
  } else if (name === 'insert') {
    out = [group('grid', BLOCKS.filter(b => !b[3] || doc?.[b[3]]).map(([n, s, b]) => btn(n, () => insert(s, !!b))))];
  } else if (name === 'symbols') {
    const tabs = group('grid', Object.keys(SYMBOLS).map(k => { const b = btn(k, () => { symTab = k; renderSheet(); }); b.setAttribute('aria-pressed', k === symTab); return b; })); tabs.classList.add('seg');
    const g = group('grid sym', SYMBOLS[symTab].map(s => { const [show, put] = Array.isArray(s) ? s : [s, s], b = btn('', () => insert(put)); b.title = put.replace('|', ''); b.setAttribute('aria-label', b.title); try { katex.render(show, b, {strict: false}); } catch { b.textContent = show; } return b; }));
    out = [tabs, el('h3', '数式（$…$ など）の中に入れる'), g];
  } else if (name === 'refs') {
    const kind = {part: '部', chap: '章', sec: '節', thm: '定理など', eq: '式', figure: '図', table: '表', item: '項目'};
    const ls = [...(doc?.labels || [])].map(([k, l]) => { const b = btn('', () => insert(l.kind === 'eq' ? '\\eqref{' + k + '}' : '\\ref{' + k + '}')); b.append((kind[l.kind] || '') + ' ' + l.num, el('small', k)); return b; });
    const bs = [...(doc?.bib || [])].map(([k, x]) => { const b = btn('', () => insert('\\cite{' + k + '}')); b.append('[' + x.n + '] ' + bibText(x.id), el('small', k)); return b; });
    out = [el('h3', '番号を参照する'), ls.length ? group('rowlist', ls) : el('p', '\\label{…} を付けた節・定理・式がここに並ぶ。', 'muted small'), el('h3', '文献を引く'), bs.length ? group('rowlist', bs) : el('p', 'まだ文献がない。', 'muted small'), el('h3', '文献を加える'), bibForm()];
  } else if (name === 'find') out = findForm();
  else if (name === 'versions') out = await versions(id);
  else if (name === 'export') out = exportPanel();
  if (sheet !== name || ed.rec?.id !== id) return;
  box.replaceChildren(...out); if (name === 'outline') markHere();
  if (name === 'find') box.querySelector('input').focus();
}
// ---- ファイル：親の .tex に子をつなぐ。順番は親にある \input の順 ------------------
const hist = new Map(); // 開いていないファイルの、戻す履歴とカーソル
const part = f => ed.rec.parts.find(p => p.id === f);
const texts = d => [d.source, ...(d.parts || []).map(p => p.source)];
const lineCount = d => texts(d).reduce((n, s) => n + s.split('\n').length, 0) + '行' + (d.parts?.length ? ' · ' + (d.parts.length + 1) + 'ファイル' : '');
const mainFile = () => { let n = safeName(ed.rec.name); while (ed.rec.parts.some(p => p.name.toLowerCase() === n.toLowerCase())) n = 'main_' + n; return n + '.tex'; };
const fileName = f => f ? (part(f)?.name ?? '？') + '.tex' : mainFile();
const textOf = f => f ? part(f)?.source ?? '' : ed.rec.source;
function setText(f, s) { if (f) { const p = part(f); if (p) p.source = s; } else ed.rec.source = s; }
function openFile(f) {
  if (f === ed.cur || (f && !part(f))) return;
  src.commit(); if (src.value !== textOf(ed.cur)) changed(); // 変換中だった文字を取りこぼさない
  hist.set(ed.cur, src.state()); ed.cur = f; src.load(textOf(f), folds()[foldKey()], hist.get(f)); fileMenu(); foldLabel(); $('foldAll').hidden = !src.foldable; cursor();
}
// 開いているファイルは戻せる形で、ほかはそのまま書き換える
function editText(f, next) {
  const v = textOf(f); if (next === v) return;
  if (f !== ed.cur) { setText(f, next); hist.delete(f); changed(); return; }
  let a = 0, x = v.length, y = next.length; while (a < x && a < y && v[a] === next[a]) a++; while (x > a && y > a && v[x - 1] === next[y - 1]) { x--; y--; }
  const c = src.selectionStart, k = c <= a ? c : c >= x ? c + y - x : a; src.edit(a, x, next.slice(a, y), k);
}
function fileMenu() {
  const s = $('fileSel'), ps = ed.rec.parts, order = [...new Set(assemble(ed.rec.source, ps).used.map(u => u.id))]; s.hidden = !ps.length;
  s.replaceChildren(...['', ...order, ...ps.map(p => p.id).filter(i => !order.includes(i))].map(f => { const o = el('option', fileName(f)); o.value = f; return o; })); s.value = ed.cur;
}
$('fileSel').onchange = e => { openFile(e.target.value); follow(); if (sheet === 'outline') renderSheet(); };
const filesChanged = () => { changed(); fileMenu(); refresh(); if (sheet === 'outline') renderSheet(); };
const linked = name => ['', ...ed.rec.parts.map(p => p.id)].some(f => refs(textOf(f)).some(r => r.name === name));
function link(name) { if (linked(name)) return; const [at, t] = place(ed.rec.source, name), s = ed.rec.source; editText('', s.slice(0, at) + t + s.slice(at)); }
function addPart(name, source) { const [p] = newParts([{name, source: lf(source)}]); ed.rec.parts.push(p); link(name); return p; }
$('partFile').onchange = async e => {
  const id = ed.rec?.id, files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'ja', {numeric: true})), bad = []; e.target.value = ''; let n = 0; // 選んだ順は端末しだいなので、名前の順（1、2、10）に並べる
  for (const f of files) {
    let text; try { text = decodeTex(await f.arrayBuffer()).text; } catch { bad.push(f.name); continue; }
    const body = bodyOf(text);
    if (body !== null) { if (!await ask('「' + f.name + '」はそれだけで組める原稿（\\documentclass がある）。\n本文だけを取り出して加える？ プリアンブルの定義やパッケージは入らない。', {ok: '本文を加える'})) continue; text = body; }
    if (ed.rec?.id !== id) return;
    const name = matchName(f.name, assemble(ed.rec.source, ed.rec.parts).missing.map(m => m.name)) || 'file-' + (ed.rec.parts.length + 1), old = ed.rec.parts.find(p => p.name === name);
    if (old) { if (!await ask('「' + name + '.tex」はすでにある。中身を置き換える？', {ok: '置き換える'}) || ed.rec?.id !== id) continue; editText(old.id, lf(text)); link(name); } else addPart(name, text);
    n++;
  }
  if (ed.rec?.id !== id) return; if (n) filesChanged(); status(bad.length ? '読み込めない：' + bad.join('、') : n ? n + '件を加えた' : '加えなかった', bad.length > 0);
};
async function namePart(msg, value, self = null) { // 使える名前が決まるまで聞く
  for (;;) {
    const id = ed.rec.id, v = await ask(msg, {ok: '決める', value}); if (v === null || ed.rec?.id !== id) return null; const n = partName(v);
    if (!n) { msg = '名前を入れる'; continue; } if (ed.rec.parts.some(p => p !== self && p.name.toLowerCase() === n.toLowerCase())) { msg = '「' + n + '.tex」はすでにある。別の名前にする'; value = v; continue; } return n;
  }
}
async function newPart(name) {
  if (!name) { let k = ed.rec.parts.length + 1; while (ed.rec.parts.some(p => p.name === 'chapter-' + k)) k++; name = await namePart('新しいファイルの名前（.tex は付けなくてよい）', 'chapter-' + k); if (!name) return; }
  const head = doc?.deck ? '\\begin{frame}{' : doc?.book ? '\\chapter{' : '\\section{', p = addPart(name, head + (doc?.deck ? '}\n\n\\end{frame}\n' : '}\n\n'));
  openFile(p.id); filesChanged(); if (!wide.matches) { closeSheet(); pane('source'); } gotoRange(head.length, head.length); status(name + '.tex を作った');
}
let fileOpen = ''; // 操作を開いている行
function filesView() {
  const ps = ed.rec.parts, tops = () => refs(ed.rec.source).filter(r => ps.some(p => p.name === r.name)), top = tops(), seen = new Set(), rows = [], show = f => { if (!wide.matches) { closeSheet(); pane('source'); } openFile(f); follow(); if (sheet) renderSheet(); };
  const row = (f, depth, note) => {
    const p = part(f), r = el('div', null, 'filerow' + (f === ed.cur ? ' here' : '')), go = btn(fileName(f), () => show(f), 'go'); r.style.setProperty('--d', depth); if (note) go.append(el('small', note)); r.append(go); if (f === ed.cur) go.setAttribute('aria-current', 'true'); rows.push(r); if (!p) return;
    const i = depth === 1 ? top.findIndex(t => t.name === p.name) : -1, move = (d, t, label) => { const b = btn(t, () => { const now = tops(), k = now.findIndex(t => t.name === p.name); if (k >= 0 && now[k + d]) { editText('', swap(ed.rec.source, now[k], now[k + d])); filesChanged(); } }); b.disabled = i < 0 || !top[i + d]; b.setAttribute('aria-label', fileName(f) + ' を' + label); return b; };
    const more = btn('⋯', () => { fileOpen = fileOpen === f ? '' : f; renderSheet(); }); more.setAttribute('aria-label', fileName(f) + ' の操作'); more.setAttribute('aria-expanded', fileOpen === f); r.append(move(-1, '↑', '前へ'), move(1, '↓', '後ろへ'), more);
    if (fileOpen !== f) return; const every = fn => { for (const g of ['', ...ed.rec.parts.map(p => p.id)]) editText(g, fn(textOf(g))); };
    rows.push(group('actions fileacts', [
      btn('名前を変える', async () => { const n = await namePart('ファイルの名前', p.name, p); if (!n || n === p.name || part(f) !== p) return; const old = p.name; p.name = n; every(s => relink(s, old, n)); filesChanged(); }),
      linked(p.name) ? btn('組み込みから外す', () => { every(s => unlink(s, p.name)); filesChanged(); status(p.name + '.tex を外した（ファイルは残っている）'); }) : btn('組み込む', () => { link(p.name); filesChanged(); }),
      btn('削除', async () => { if (!await ask('「' + p.name + '.tex」を削除する？\n中身も消え、↶ では戻せない。', {ok: '削除'}) || part(f) !== p) return; if (ed.cur === f) openFile(''); every(s => unlink(s, p.name)); hist.delete(f); ed.rec.parts = ed.rec.parts.filter(x => x !== p); fileOpen = ''; saveFold('src:' + ed.rec.id + ':' + f, []); filesChanged(); }, 'danger')]));
  };
  row('', 0, '親'); for (const u of asm.used) if (part(u.id) && !seen.has(u.id)) { seen.add(u.id); row(u.id, u.depth + 1, u.cmd === 'include' ? '改ページ' : ''); }
  for (const p of ps) if (!seen.has(p.id)) row(p.id, 1, '組み込まれていない');
  for (const name of new Set(asm.missing.map(m => m.name))) if (partName(name) === name) { const r = el('div', null, 'filerow'), go = btn(name + '.tex', () => jump(asm.to(...(m => [m.f, m.line])(asm.missing.find(m => m.name === name)))), 'go'); r.style.setProperty('--d', 1); go.append(el('small', 'まだない')); r.append(go, btn('作る', () => newPart(name), 'make')); rows.push(r); }
  return [el('h3', 'ファイル'), group('files', rows), group('actions', [btn('.tex を加える', () => $('partFile').click(), 'primary'), btn('新しいファイル', () => newPart())]),
    el('p', '加えた .tex は親の \\input に自動で書き足され、上から順に一つの紙面になる。番号・参照・目次は全体で通る。', 'muted small')];
}
// 文書内のフォルダ：部・章・節を入れ子にして折りたたむ。原稿は一つの .tex のままで、開閉の状態だけを端末に覚える
const FOLD = 'atex.fold';
const folds = () => { try { return JSON.parse(localStorage.getItem(FOLD)) || {}; } catch { return {}; } };
let foldId = '', closed = new Set(), outQ = '';
function saveFold(id, keys) { const f = folds(); if (keys.length) f[id] = keys; else delete f[id]; try { localStorage.setItem(FOLD, JSON.stringify(f)); } catch { /* 覚えられなくても使える */ } }
function folderTree() {
  const stack = [], seen = new Map(), rows = (doc?.outline || []).map(o => {
    while (stack.length && stack.at(-1).o.level >= o.level) stack.pop();
    const up = stack.at(-1), base = (up ? up.key + '/' : '') + o.level + ':' + o.text, k = (seen.get(base) || 0) + 1; seen.set(base, k);
    const r = {o, up, key: k > 1 ? base + '#' + k : base, depth: stack.length, kids: 0}; if (up) up.kids++; stack.push(r); return r;
  });
  return rows;
}
function outlineView() {
  if (foldId !== ed.rec.id) { foldId = ed.rec.id; closed = new Set(folds()[foldId] || []); outQ = ''; }
  if (!doc?.outline.length) return [el('p', '\\section{…} を書くと、節ごとのフォルダがここに並ぶ。', 'muted'), ...filesView()];
  const q = el('input'), list = el('div', null, 'folders'), acts = el('div', null, 'actions'), rows = folderTree();
  q.id = 'outlineQ'; q.type = 'search'; q.placeholder = '見出しと本文から探す'; q.value = outQ; q.setAttribute('aria-label', '見出しと本文から探す');
  const lines = asm.text.toLowerCase().split('\n'); rows.forEach((r, i) => { r.end = rows[i + 1]?.o.line ?? lines.length + 1; }); // 自分の見出しから次の見出しの前まで
  const set = keys => { closed = new Set(keys); saveFold(foldId, [...closed]); draw(); };
  const open = r => { for (let p = r.up; p; p = p.up) if (closed.has(p.key)) return false; return true; };
  function draw(focus = '') {
    const s = outQ.trim().toLowerCase(); let show, hits = new Map();
    if (s) {
      for (const r of rows) {
        let n = 0, first = 0; const to = Math.max(r.end - 1, r.o.line); // 同じ行に見出しが続くこともある
        for (let i = r.o.line - 1; i < to; i++) { const k = (lines[i] || '').split(s).length - 1; if (k && !first) first = i + 1; n += k; }
        if (!n && (r.o.num + ' ' + r.o.text).toLowerCase().includes(s)) { n = 1; first = r.o.line; }
        if (n) hits.set(r, {n, first});
      }
      const keep = new Set(); for (const r of hits.keys()) for (let p = r; p; p = p.up) keep.add(p);
      show = rows.filter(r => keep.has(r));
    } else show = rows.filter(open);
    acts.hidden = !!s || !rows.some(r => r.kids); let file = '';
    list.replaceChildren(...show.map(r => {
      const h = hits.get(r), row = el('div', null, 'fold d' + Math.min(r.depth, 6)), name = r.o.text || '（見出しなし）'; row.dataset.at = r.o.line;
      if (r.kids && !s) {
        const c = closed.has(r.key), t = btn(c ? '▸' : '▾', () => { const n = new Set(closed); n.has(r.key) ? n.delete(r.key) : n.add(r.key); closed = n; saveFold(foldId, [...n]); draw(r.key); }, 'tw-btn');
        t.setAttribute('aria-expanded', !c); t.setAttribute('aria-label', name + ' の中'); t.dataset.key = r.key; row.append(t);
      }
      const go = btn((r.o.slide ? r.o.slide + '枚目　' : r.o.num ? r.o.num + '　' : '') + name, () => jump(h ? h.first : r.o.line), 'go');
      if (h) go.append(el('small', h.n + '件')); else if (closed.has(r.key) && r.kids && !s) go.append(el('small', '中に' + r.kids));
      const f = asm.from(r.o.line).f; if (asm.multi && f !== file) go.append(el('small', fileName(f))); file = f; // ファイルが変わるところに名前を出す
      row.append(go); return row;
    }));
    if (!show.length) list.append(el('p', '見つからない。', 'muted small'));
    if (focus) [...list.querySelectorAll('.tw-btn')].find(b => b.dataset.key === focus)?.focus({preventScroll: true});
    markHere();
  }
  q.oninput = () => { outQ = q.value; draw(); };
  acts.append(btn('すべて閉じる', () => set(rows.filter(r => r.kids).map(r => r.key))), btn('すべて開く', () => set([])));
  draw(); return [q, acts, list, ...filesView()];
}
// いま書いている場所のフォルダに印を付ける。閉じていれば、それを含むフォルダに付く
function markHere() {
  const n = asmLine(); let at = null;
  for (const r of document.querySelectorAll('#sheetBody .fold')) { r.classList.remove('here'); r.querySelector('.go').removeAttribute('aria-current'); if (+r.dataset.at <= n) at = r; }
  if (at && !outQ.trim()) { at.classList.add('here'); at.querySelector('.go').setAttribute('aria-current', 'true'); }
}
const bibText = id => { let t = ''; (function f(ns) { for (const n of ns || []) { if (n.t === 'bib') for (const i of n.items) if (i.id === id) t = plain(i.c).trim(); if (n.c) f(n.c); } })(doc.nodes); return t.slice(0, 80); };

// 文献：著者・書名などから \bibitem を作り、thebibliography に足す（なければ作る）
function bibForm() {
  const f = {}; const mk = (k, ph) => { const i = el('input'); i.id = 'bib-' + k; i.placeholder = ph; i.setAttribute('aria-label', ph); i.autocomplete = 'off'; f[k] = i; return i; };
  const add = btn('加えて引用する', () => {
    const v = k => f[k].value.trim(); if (!v('author') && !v('title')) { status('著者か書名を入れる', true); return; }
    let key = v('key').replace(/[\s,{}\\%#]+/g, '') || 'ref' + ((doc?.bib.size || 0) + 1); while (doc?.bib.has(key)) key += 'a';
    const e = k => escapeTex(v(k)), item = '  \\bibitem{' + key + '} ' + e('author') + (v('title') ? '『' + e('title') + '』' : '') + [e('publisher'), v('year') && e('year') + '年'].filter(Boolean).join('、') + '。\n';
    const cite = '\\cite{' + key + '}', has = ['', ...ed.rec.parts.map(p => p.id)].find(f => /\\end\{thebibliography\}/.test(textOf(f))), home = has ?? ''; // 文献一覧のあるファイル。なければ親に作る
    const a = src.selectionStart, s = textOf(home), close = s.lastIndexOf('\\end{thebibliography}'), end = s.lastIndexOf('\\end{document}');
    const at = close >= 0 ? s.lastIndexOf('\n', close) + 1 : end >= 0 ? end : s.length;
    const text = close >= 0 ? item : (at && s[at - 1] !== '\n' ? '\n' : '') + '\\begin{thebibliography}{99}\n' + item + '\\end{thebibliography}\n\n';
    if (home !== ed.cur) { editText(home, s.slice(0, at) + text + s.slice(at)); replace(a, a, cite); }
    else replace(at, at, text); // 先に後ろへ足せば、本文側の位置は動かない
    if (home === ed.cur && a <= at && a > s.indexOf('\\begin{document}')) replace(a, a, cite);
    refresh(); renderSheet(); status('文献を加えた');
  }, 'primary');
  return group('', [mk('author', '著者'), mk('title', '書名・論文名'), mk('publisher', '出版社・掲載誌'), mk('year', '年'), mk('key', '引用キー（例：wittgenstein1953。空欄なら自動）'), add]);
}

let findQ = '', findR = '';
function findForm() {
  const q = el('input'), r = el('input'); q.id = 'findQ'; q.placeholder = '探す文字'; q.value = findQ; r.id = 'findR'; r.placeholder = '置き換える文字'; r.value = findR;
  q.setAttribute('aria-label', '探す文字'); r.setAttribute('aria-label', '置き換える文字');
  q.oninput = () => { findQ = q.value; count(); }; r.oninput = () => { findR = r.value; };
  const info = el('p', '', 'muted small'), n = () => q.value ? src.value.split(q.value).length - 1 : 0, count = () => { info.textContent = q.value ? n() + '件' : ''; };
  const next = (keep = false) => { if (!q.value) return; const v = src.value; let p = v.indexOf(q.value, src.selectionEnd); if (p < 0) p = v.indexOf(q.value); if (p < 0) return; gotoRange(p, p + q.value.length); if (keep) q.focus(); };
  q.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); next(true); } if (e.key === 'Escape') closeSheet(); };
  count();
  return [q, r, group('actions', [btn('次へ', () => next(), 'primary'), btn('置換', () => { const a = src.selectionStart, b = src.selectionEnd; if (q.value && src.value.slice(a, b) === q.value) replace(a, b, r.value); next(); count(); }), btn('すべて置換', () => { const k = n(); if (!k) return; replace(0, src.value.length, src.value.split(q.value).join(r.value), 0); info.textContent = k + '件を置き換えた（↶ で戻せる）'; })]), info, ...(ed.rec.parts.length ? [el('p', 'いま開いているファイルの中だけを探す。全体から探すときは OUTLINE の検索を使う。', 'muted small')] : [])];
}

async function versions(id) {
  const list = (await store.getAll('snapshots')).filter(v => v.docId === id).sort((a, b) => b.created.localeCompare(a.created));
  const keep = async (name) => { const v = newSnapshot(id, name, ed.rec.source, ed.rec.parts); if (!await store.put('snapshots', v)) throw Error(); await backup.markChanged(); };
  const add = btn('いまの版を残す', async () => { const n = await ask('版の名前', {ok: '残す', value: '第' + (list.length + 1) + '稿'}); if (n === null) return; try { await keep(n || '無題の版'); status('版を残した'); } catch { status('版を保存できない', true); } renderSheet(); }, 'primary');
  const rows = list.map(v => { const n = el('div', v.name); n.append(el('small', when(v.created) + ' · ' + lineCount(v), 'muted')); n.lastChild.style.display = 'block';
    return group('ver', [n, btn('戻す', async () => { if (!await ask('「' + v.name + '」に戻す？\nいまの原稿は「復元前」の版として残る。', {ok: '戻す'})) return; try { await keep('復元前'); } catch { status('いまの版を残せないため、戻すのをやめた', true); return; } if (ed.rec.parts.length || v.parts?.length) { ed.rec.source = lf(v.source); ed.rec.parts = structuredClone(v.parts || []); hist.clear(); ed.cur = ''; src.load(ed.rec.source, folds()[foldKey()]); fileMenu(); changed(); } else replace(0, src.value.length, v.source, 0); refresh(); renderSheet(); status('版を戻した'); }),
      btn('削除', async () => { if (await ask('「' + v.name + '」の版を削除する？', {ok: '削除'})) { await store.remove('snapshots', v.id); await backup.markChanged(); renderSheet(); } }, 'danger')]); });
  return [add, rows.length ? group('', rows) : el('p', 'まだ版がない。提出や大きな書き換えの前に残しておく。', 'muted small')];
}

// PDF：いまの紙面を、原稿の用紙とスライドの判型に合わせてブラウザの印刷から保存する。原稿は端末の外に出ない。
// ファイル名には document.title（編集中は文書名）が使われる
let pageRule = null;
function setPage() {
  const sheet = [...document.styleSheets].find(s => s.href?.endsWith('css/tex.css')); if (!sheet || !doc) return;
  if (pageRule !== null) { sheet.deleteRule(pageRule); pageRule = null; }
  const plainPage = /^[^%\n]*\\pagestyle\s*\{empty\}/m.test(asm.text), w = doc.deck && slideWidth(doc.deck.ar);
  const rule = w ? '@page{size:' + w + 'mm ' + Math.round(w / doc.deck.ar * 100) / 100 + 'mm;margin:0}' : '@page{size:' + doc.page.size + ';margin:25mm' + (plainPage ? '' : ';@bottom-center{content:counter(page);font:10pt serif}') + '}';
  pageRule = sheet.insertRule(rule, sheet.cssRules.length);
}
async function exportPDF() {
  closeSheet(); if (previewTimer) refresh(); if (!wide.matches) pane('preview'); // 隠れた紙面は数式の字形をまだ読み込んでいない
  await Promise.race([document.fonts.ready, wait(3000)]); await new Promise(r => requestAnimationFrame(() => r())); setPage(); print();
}
addEventListener('beforeprint', () => { if (ed.rec) setPage(); }); // ブラウザのメニューから印刷したときも同じ形にする
function exportPanel() {
  const n = diags.filter(d => d.sev === 'error').length, up = /uplatex/i.test(ed.rec.source.slice(0, 600)), multi = ed.rec.parts.length > 0, file = mainFile();
  if (previewTimer) refresh(); const whole = multi ? asm.text : src.value;
  const save1 = btn(multi ? '1つの .tex にまとめて書き出す' : '.tex を書き出す', async () => { const ok = await saveFile(whole, file, 'application/x-tex;charset=utf-8'); status(ok ? file + ' を書き出した' : '書き出せなかった。コピーを使う', !ok); }, multi ? '' : 'primary');
  const zip = btn('全ファイルを .zip で書き出す', async () => { const name = safeName(ed.rec.name) + '.zip', ok = await saveFile(makeZip([{name: file, text: ed.rec.source}, ...ed.rec.parts.map(p => ({name: p.name + '.tex', text: p.source}))]), name, 'application/zip'); status(ok ? name + ' を書き出した' : '書き出せなかった', !ok); }, 'primary');
  const copy = btn('原稿をコピー', async () => { try { await navigator.clipboard.writeText(whole); status('コピーした'); } catch { if (multi) { status('コピーできない。書き出しを使う', true); return; } src.focus(); src.setSelectionRange(0, src.value.length); status('コピーできないため全選択した', true); } });
  const out = [group('actions', [...(multi ? [zip] : []), save1, copy]), ...(multi ? [el('p', '.zip には親の ' + file + ' と子の .tex が入る。Overleaf にはそのまま上げられる。1つにまとめたものは、子の中身を \\input の位置に入れた .tex。', 'muted small')] : [])], boxes = $('previewBox').querySelectorAll('.ph').length;
  if (n) out.push(el('p', 'まだ誤りが' + n + '件ある。CHECK で確かめてから書き出すとよい。'));
  if (!embedded()) out.push(el('h3', 'PDF を書き出す'), btn(doc?.deck ? 'スライドの PDF を書き出す' : 'PDF を書き出す', exportPDF, 'primary'),
    el('p', '開いた画面で「PDF に保存」を選ぶ。iPad・iPhone では共有ボタンから「ファイルに保存」。原稿は端末の外に出ない。', 'small'),
    el('p', '右の紙面をそのまま PDF にする。改ページ・行送り・書体は TeX と違い、脚注は' + (doc?.deck ? '各スライドの下に出る。段階表示は全部出した1枚になる。' : '最後にまとまる。') + (boxes ? '画像・TikZ など' + boxes + '件は枠だけになる。' : ''), 'muted small'));
  out.push(el('h3', '提出用に TeX で組む'), el('p', up ? 'uplatex を2回通してから dvipdfmx に渡す。2回目で番号と目次が決まる。' : 'lualatex を2回通す。2回目で番号と目次が決まる。', 'small'),
    el('pre', up ? 'uplatex ' + file + '\nuplatex ' + file + '\ndvipdfmx ' + file.replace(/tex$/, 'dvi') : 'lualatex ' + file + '\nlualatex ' + file, 'small'),
    el('p', 'Overleaf や Cloud LaTeX に .tex を入れても組める。Overleaf では Compiler を ' + (up ? 'LaTeX にし、latexmkrc で uplatex を指定する。' : 'LuaLaTeX にする。'), 'muted small'));
  return out;
}

// ---- バックアップ ----------------------------------------------------------
async function renderData() {
  const s = await backup.backupState(), n = (await store.getAll('docs')).length, v = (await store.getAll('snapshots')).length;
  $('dataState').textContent = '文書' + n + '件・版' + v + '件。最後の書き出し：' + (s.last ? when(s.last) : 'なし');
  $('version').textContent = VERSION; $('importPlan').hidden = true;
}
$('jsonOut').onclick = async () => { const b = await backup.exportJSON(); status(b ? '書き出した' : '書き出せなかった', !b); await renderData(); await renderAlert(); };
$('jsonIn').onclick = () => $('jsonFile').click();
let plan = null;
$('jsonFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    plan = await backup.planImport(await f.text()); const t = Object.values(plan.stores).reduce((a, p) => ({added: a.added + p.added, updated: a.updated + p.updated, removed: a.removed + p.removed}), {added: 0, updated: 0, removed: 0});
    $('importMsg').textContent = '追加' + t.added + '件・更新' + t.updated + '件・削除' + t.removed + '件' + (plan.bad ? '（壊れた記録' + plan.bad + '件は除く）' : '') + '。端末側のほうが新しい記録は残す。'; $('importPlan').hidden = false;
  } catch (err) { status('読み込めない：' + err.message, true); }
};
$('importGo').onclick = async () => { await backup.applyImport(plan); plan = null; await renderData(); status('取り込んだ'); };
$('importCancel').onclick = () => { plan = null; $('importPlan').hidden = true; };

// ---- 高さ・終了時 -----------------------------------------------------------
function fit() {
  const vv = self.visualViewport; document.documentElement.style.setProperty('--vh', (vv ? vv.height : innerHeight) + 'px');
  document.documentElement.style.setProperty('--bar', document.querySelector('.bar').offsetHeight + 'px');
  if (document.body.classList.contains('editing')) scrollTo(0, 0);
}
self.visualViewport?.addEventListener('resize', fit); addEventListener('resize', fit);
new ResizeObserver(fit).observe(document.querySelector('.bar')); // 上のメニューの中身が変わったときも測り直す
wide.addEventListener('change', () => { if (previewTimer) refresh(); });
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('beforeunload', e => { if (ed.rec && dirty() && ed.conflict) { e.preventDefault(); e.returnValue = ''; } });

// ---- A-UI-01 起動演出（?splash=1 で必ず表示） ------------------------------
async function splash() {
  const KEY = 'atex.splashShown', force = new URLSearchParams(location.search).has('splash'); let seen = false;
  try { seen = !!sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, '1'); } catch { /* 使えなければ毎回出す */ }
  if (!SPLASH.enabled || (seen && SPLASH.oncePerLaunch && !force)) return;
  const s = $('splash'); s.hidden = false;
  await new Promise(r => { const t = setTimeout(r, reduced.matches ? 500 : SPLASH.ms), skip = () => { clearTimeout(t); r(); }; s.onclick = skip; addEventListener('keydown', skip, {once: true}); });
  s.classList.add('out'); await wait(350); s.hidden = true;
}

await store.open();
await Promise.all([splash(), route()]);
document.documentElement.dataset.ready = '1';

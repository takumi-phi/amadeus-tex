// 原稿欄。入力は普通の textarea が受け、色と「たたむ」印だけを上の層に描く。
// 正本は text（全文）。textarea には、たたんだ部分を印（⋯ 12行）に置き換えた文字列が入る。
// 外から見える位置（selectionStart など）はすべて全文での位置。たたんだ中身を消す操作は受け付けず、代わりに開く。
import {lex, same, START, bare, foldables, pairs} from './source.js';

const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const lf = s => s.replace(/\r\n?/g, '\n');

export function createEditor(ta, {onFold = () => {}, onNotice = () => {}} = {}) {
  const wrap = ta.parentElement, layer = mk('div', 'src-layer'), under = mk('div', 'src-under'); wrap.prepend(under); wrap.append(layer);
  let text = '', shown = '', folds = [], segs = [], lines = [], starts = [0], cache = null, able = [], ableAt = null;
  let composing = false, comp = null, pointer = false, lastCaret = 0, width = 0, raf = 0, timer = 0, undo = [], redo = [], group = 0;
  const masked = () => cache?.t === text ? cache.s : (cache = {t: text, s: bare(text)}).s;
  const marks = () => ableAt === text ? able : (ableAt = text, able = foldables(text, masked()));

  // ---- 全文と表示の対応 ----
  function build() { // folds（入れ子もある）から、いちばん外側のものだけを印にする
    folds.sort((x, y) => x.a - y.a || y.b - x.b); segs = []; let out = '', p = 0;
    for (const f of folds) { if (f.a < p) continue; out += text.slice(p, f.a); const m = ' ⋯ ' + (text.slice(f.a, f.b).split('\n').length - 1) + '行 '; segs.push({va: out.length, vb: out.length + m.length, a: f.a, b: f.b}); out += m; p = f.b; }
    shown = segs.length ? out + text.slice(p) : text;
  }
  const toFull = v => { let k = 0; for (const s of segs) { if (v <= s.va) break; if (v < s.vb) return s.a; k = s.b - s.vb; } return v + k; };
  const toShown = f => { let k = 0; for (const s of segs) { if (f <= s.a) break; if (f < s.b) return s.va; k = s.vb - s.b; } return f + k; };
  const keep = () => onFold(marks().filter(m => folds.some(f => f.a === m.a)).map(m => m.key));

  // ---- 描画：変わった行だけ作り直す ----
  function draw() {
    const next = shown.split('\n'), old = lines, by = new Map(); let i = 0, a = 0;
    const pos = [0]; for (const l of next) pos.push(pos.at(-1) + l.length + 1);
    for (const s of segs) { let lo = 0, hi = next.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (pos[m] <= s.va) lo = m; else hi = m - 1; } by.set(lo, [s.va - pos[lo], s.vb - pos[lo]]); }
    const eq = (o, n, at) => o.t === n && String(o.f) === String(by.get(at));
    while (a < old.length && a < next.length && eq(old[a], next[a], a)) a++;
    let x = old.length, y = next.length; while (x > a && y > a && eq(old[x - 1], next[y - 1], y - 1)) { x--; y--; }
    const mid = []; for (i = a; i < y; i++) { const r = i - a < x - a ? old[i] : null; mid.push({el: r?.el || newLine(), t: next[i], f: by.get(i), in: null}); }
    for (i = a + mid.length; i < x; i++) old[i].el.remove();
    if (mid.length > x - a) { const ref = old[x]?.el || null, fr = document.createDocumentFragment(); for (const m of mid.slice(x - a)) fr.append(m.el); layer.insertBefore(fr, ref); }
    lines = old.slice(0, a).concat(mid, old.slice(x)); starts = pos;
    let st = a ? lines[a - 1].out : START;
    for (i = a; i < lines.length; i++) { const l = lines[i]; if (i >= a + mid.length && l.in && same(l.in, st)) break; paint(l, st); st = l.out; }
  }
  function newLine() { const e = mk('div', 'ln'), t = mk('span', 'tx'); t.setAttribute('aria-hidden', 'true'); e.append(t); return e; }
  function paint(l, st) {
    l.in = st; let toks;
    if (l.f) { const [p, mid] = lex(l.t.slice(0, l.f[0]), st), [q, out] = lex(l.t.slice(l.f[1]), mid); toks = [...p, ['fold', l.t.slice(...l.f)], ...q]; l.out = out; }
    else [toks, l.out] = lex(l.t, st);
    const sig = toks.map(k => k[0] + '\0' + k[1]).join('\x01'); if (sig === l.sig) return; l.sig = sig; // 色が同じなら触らない
    l.el.firstChild.replaceChildren(...toks.map(([c, s]) => { if (!c) return document.createTextNode(s); const e = mk('span', 't-' + c); e.textContent = s; return e; }));
  }
  const lineAt = v => { let lo = 0, hi = lines.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= v) lo = m; else hi = m - 1; } return lo; };
  function buttons() {
    const want = new Map(), hid = p => segs.some(s => p > s.a && p <= s.b);
    for (const m of marks()) if (!hid(m.s)) want.set(lineAt(toShown(m.s)), m);
    lines.forEach((l, i) => {
      const m = want.get(i); let b = l.btn; if (!m) { if (b) { b.remove(); l.btn = null; } const x = l.el.querySelector('.fd'); if (x) x.remove(); return; }
      b ||= l.el.querySelector('.fd'); if (!b) { b = mk('button', 'fd'); b.type = 'button'; b.tabIndex = -1; l.el.append(b); } l.btn = b;
      const c = folds.some(f => f.a === m.a); b.classList.toggle('closed', c); b.setAttribute('aria-expanded', !c); b.setAttribute('aria-label', (m.title || '見出し') + ' の原稿'); b.onclick = () => toggle(m.s);
    });
  }
  // カーソルに対応する箇所と、変換中の下線
  const node = (v, end) => { // 表示位置 → 文字の節
    const i = lineAt(v); let k = v - starts[i]; const w = document.createTreeWalker(lines[i].el.firstChild, NodeFilter.SHOW_TEXT); let n, l = null;
    while ((n = w.nextNode())) { if (k < n.length || (end && k === n.length)) return [n, k]; k -= n.length; l = n; } return l ? [l, l.length] : [lines[i].el, 0];
  };
  const rects = (a, b) => { const r = document.createRange(); r.setStart(...node(a, false)); r.setEnd(...node(b, true)); return [...r.getClientRects()]; };
  function decorate() {
    raf = 0; if (!ta.clientWidth) return; const o = layer.getBoundingClientRect(), out = [], add = (a, b, cls) => { if (b > a) for (const r of rects(a, b)) { const d = mk('div', cls); Object.assign(d.style, {left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px'}); out.push(d); } };
    if (comp && comp.b <= shown.length) add(comp.a, comp.b, 'd-comp');
    else if (ta.selectionStart === ta.selectionEnd && !composing) for (const m of pairs(text, toFull(ta.selectionStart), masked()).slice(0, 300)) {
      const s = segs.find(s => m.a > s.a && m.a < s.b); s ? add(s.va, s.vb, 'd-' + m.kind) : add(toShown(m.a), toShown(m.b), 'd-' + m.kind); // 相手がたたまれていれば、その印を光らせる
    }
    under.replaceChildren(...out);
  }
  const later = () => { if (!raf) raf = requestAnimationFrame(decorate); };
  const scroll = () => { const t = 'translateY(' + -ta.scrollTop + 'px)'; layer.style.transform = t; under.style.transform = t; };
  function settle() { clearTimeout(timer); timer = 0; buttons(); check(); }
  // iOS の textarea は左右に少し余白を足すことがある。幅を実測して層をそろえる
  let extra = null;
  function measure() {
    const cs = getComputedStyle(ta), s = 'm'.repeat(20), d = mk('div'), t = mk('textarea'), base = {position: 'absolute', visibility: 'hidden', left: 0, top: 0, padding: 0, border: 0, minHeight: 0, height: 0, font: cs.font, lineHeight: cs.lineHeight, overflow: 'hidden', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', boxSizing: 'content-box'};
    Object.assign(d.style, base, {width: 'max-content'}); d.textContent = s; Object.assign(t.style, base); t.value = s; t.tabIndex = -1; wrap.append(d, t);
    const w = Math.ceil(d.getBoundingClientRect().width), one = parseFloat(cs.lineHeight) * 1.5; let k = 0; for (; k < 16; k++) { t.style.width = w + k + 'px'; if (t.scrollHeight < one) break; }
    d.remove(); t.remove(); return k === 16 ? 0 : k;
  }
  function layout() {
    if (!ta.clientWidth) return; if (extra === null) extra = measure();
    if (width !== ta.clientWidth) { width = ta.clientWidth; layer.style.width = width - extra + 'px'; layer.style.marginLeft = extra / 2 + 'px'; }
    scroll();
  }
  // 層と入力欄の高さが合わないときは、色をやめて入力欄の文字をそのまま見せる
  function check() { if (!ta.clientWidth) return; layout(); wrap.classList.toggle('plain', layer.offsetHeight > ta.clientHeight + 30 && Math.abs(layer.offsetHeight - ta.scrollHeight) > 30); }
  new ResizeObserver(() => { layout(); clearTimeout(timer); timer = setTimeout(settle, 100); later(); }).observe(ta);

  // 全文か folds が変わった後、入力欄と層をそろえる
  function sync(a, b = a) {
    build(); if (ta.value !== shown) { const y = ta.scrollTop; ta.value = shown; ta.scrollTop = y; }
    if (a != null) { const x = toShown(a), y = toShown(b); if (ta.selectionStart !== x || ta.selectionEnd !== y) ta.setSelectionRange(x, y); lastCaret = x; }
    draw(); layout(); later();
  }

  // ---- 書き換え ----
  function apply(p, q, ins) { // 全文の [p, q) を ins に。範囲に触れた折りたたみは開く
    const d = ins.length - (q - p); let opened = 0;
    folds = folds.filter(f => { if (q <= f.a) { f.a += d; f.b += d; return true; } if (p >= f.b) return true; opened++; return false; });
    text = text.slice(0, p) + ins + text.slice(q);
    const n = folds.length; folds = folds.filter(f => { const s = text.lastIndexOf('\n', f.a - 1) + 1; return text[f.a] === '\n' && /\\(part|chapter|(sub){0,2}section|(sub)?paragraph|documentclass|begin\{(thebibliography|frame)\})/.test(text.slice(s, f.a)); }); // 見出しでなくなったら開く
    if (opened || n !== folds.length) keep();
  }
  function record(p, del, ins, before, after, typed) {
    const l = undo.at(-1), t = Date.now(); redo = [];
    const run = typed && l && l.typed && !/\n/.test(ins + del) && ((composing || group) && l.group === group || (!group && !l.group && t - l.t < 1000));
    if (run && !del && p === l.p + l.ins.length) { l.ins += ins; l.after = after; l.t = t; return; } // 続けて打った文字
    if (run && p >= l.p && p + del.length <= l.p + l.ins.length) { const i = p - l.p; l.ins = l.ins.slice(0, i) + ins + l.ins.slice(i + del.length); l.after = after; l.t = t; return; } // 変換中の置き換え
    if (run && !ins && !l.ins && p + del.length === l.p) { l.p = p; l.del = del + l.del; l.after = after; l.t = t; return; } // 続けて消した文字
    undo.push({p, del, ins, before, after, typed, group, t}); let size = 0, i = undo.length; while (i > 0 && size < 2e7 && undo.length - i < 2000) size += undo[--i].del.length + undo[i].ins.length; if (i) undo.splice(0, i);
  }
  let selBefore = [0, 0];
  function read() { // 入力欄に直接入った変更を全文へ移す
    const v = ta.value; if (v === shown) return;
    let a = 0, x = shown.length, y = v.length; const caret = ta.selectionEnd;
    const max = Math.min(x, y, caret); while (a < max && shown[a] === v[a]) a++;
    while (x > a && y > a && shown[x - 1] === v[y - 1]) { x--; y--; }
    const ins = v.slice(a, y), hit = segs.filter(s => (a < s.vb && x > s.va) || (a === x && a > s.va && a < s.vb));
    if (hit.length) {
      if (composing) return; // 変換が終わってから直す（それまで全文は変えない）
      const p = toFull(a), q = Math.max(p, x > hit.at(-1).va && x < hit.at(-1).vb ? hit.at(-1).b : toFull(x)), hidden = hit.map(s => text.slice(s.a, s.b)).join(''), put = ins + hidden, del = text.slice(p, q);
      if (put !== del) record(p, del, put, selBefore, [p + ins.length, p + ins.length], false);
      apply(p, q, put); folds = folds.filter(f => !hit.some(s => f.a >= s.a && f.b <= s.b)); sync(p + ins.length); keep(); settle(); onNotice('たたんだ部分は消さずに開いた'); return;
    }
    const p = toFull(a), q = a === x ? p : toFull(x), del = text.slice(p, q), c = p + ins.length;
    record(p, del, ins, selBefore, [c, c], true); apply(p, q, ins); build();
    if (shown === v) { draw(); layout(); later(); } else if (!composing) sync(c); // 見出しが変わって開いたとき
    clearTimeout(timer); timer = setTimeout(settle, 200);
  }
  const fire = () => ta.dispatchEvent(new Event('input', {bubbles: true}));
  function commit() { if (composing) { ta.blur(); composing = false; comp = null; group = 0; read(); ta.focus({preventScroll: true}); } else read(); }
  function edit(a, b, ins, sa = a + ins.length, sb = sa) {
    commit(); ins = lf(ins); const del = text.slice(a, b);
    if (del !== ins) { record(a, del, ins, [api.selectionStart, api.selectionEnd], [sa, sb], false); apply(a, b, ins); }
    reveal(sa, sb); sync(sa, sb); lines.length && settle(); selBefore = [sa, sb]; if (del !== ins) fire();
  }
  function step(from, to, back) {
    commit(); const e = from.pop(); if (!e) return; to.push(e);
    const [del, ins, sel] = back ? [e.ins, e.del, e.before] : [e.del, e.ins, e.after]; e.t = 0; apply(e.p, e.p + del.length, ins);
    reveal(...sel); sync(...sel); settle(); selBefore = sel; show(sel[1]); fire();
  }
  // カーソルが見えていなければ、そこまで送る
  function show(p) { const y = api.topOf(p); if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - 60) ta.scrollTop = Math.max(0, y - ta.clientHeight * 0.3); scroll(); }

  // ---- たたむ・開く ----
  function reveal(a, b = a) { const n = folds.length; folds = folds.filter(f => !((a > f.a && a < f.b) || (b > f.a && b < f.b) || (a <= f.a && b >= f.b && a !== b))); if (n !== folds.length) { keep(); return true; } return false; }
  function change(list, anchor) { // anchor（全文の位置）の画面上の高さを保つ
    commit(); const y = anchor == null ? 0 : api.topOf(anchor) - ta.scrollTop; let a = api.selectionStart, b = api.selectionEnd; folds = list;
    for (const f of folds) if ((a > f.a && a < f.b) || (b > f.a && b < f.b)) a = b = f.a;
    sync(a, b); selBefore = [a, b]; if (anchor != null) ta.scrollTop = Math.max(0, api.topOf(anchor) - y); scroll(); settle(); keep();
  }
  function toggle(s) { commit(); const m = marks().find(m => m.s === s); if (!m) return; const on = folds.some(f => f.a === m.a); change(on ? folds.filter(f => f.a !== m.a) : [...folds, {a: m.a, b: m.b}], m.s); }

  // ---- 入力の受け口 ----
  const touch = (a, b) => segs.some(s => a < s.vb && b > s.va);
  ta.addEventListener('beforeinput', e => {
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); e.inputType === 'historyUndo' ? api.undo() : api.redo(); return; }
    if (composing) return; read(); let a = ta.selectionStart, b = ta.selectionEnd; selBefore = [toFull(a), toFull(b)];
    if (a === b && /^delete.*Backward$/.test(e.inputType)) a--; else if (a === b && /^delete.*Forward$/.test(e.inputType)) b++;
    if (e.cancelable && touch(a, b)) { e.preventDefault(); if (e.inputType === 'deleteByCut') return; openIn(a, b); onNotice('たたんだ部分を開いた。もう一度操作する'); }
  });
  function openIn(a, b) { const hit = segs.filter(s => a < s.vb && b > s.va), x = toFull(ta.selectionStart), y = toFull(ta.selectionEnd); change(folds.filter(f => !hit.some(s => f.a === s.a)), hit[0].a); sync(x, y); selBefore = [x, y]; }
  ta.addEventListener('input', e => { if (composing && comp && typeof e.data === 'string') comp.b = comp.a + e.data.length; read(); later(); });
  ta.addEventListener('compositionstart', () => { read(); composing = true; group = Date.now(); selBefore = [toFull(ta.selectionStart), toFull(ta.selectionEnd)]; comp = {a: ta.selectionStart, b: ta.selectionStart}; });
  ta.addEventListener('compositionend', () => { if (!composing) return; const had = ta.value !== shown; composing = false; comp = null; read(); group = 0; later(); if (had) fire(); });
  for (const k of ['copy', 'cut']) ta.addEventListener(k, e => { // たたんだ部分を含む選択は、中身ごと写す
    const a = ta.selectionStart, b = ta.selectionEnd; if (a === b || !touch(a, b)) return;
    const hit = segs.filter(s => a < s.vb && b > s.va), x = Math.min(toFull(a), hit[0].a), y = Math.max(toFull(b), hit.at(-1).b);
    e.preventDefault(); e.clipboardData.setData('text/plain', text.slice(x, y)); if (k === 'cut') edit(x, y, '');
  });
  ta.addEventListener('scroll', scroll, {passive: true});
  wrap.addEventListener('scroll', () => { wrap.scrollTop = 0; wrap.scrollLeft = 0; }); // 外枠は動かさない（層とずれるため）
  ta.addEventListener('pointerdown', () => { pointer = true; }); addEventListener('pointerup', () => setTimeout(() => { pointer = false; }, 50)); addEventListener('pointercancel', () => { pointer = false; });
  ta.addEventListener('click', () => { const v = ta.selectionStart; if (v !== ta.selectionEnd) return; const s = segs.find(s => v > s.va && v < s.vb); if (s) change(folds.filter(f => f.a !== s.a), text.lastIndexOf('\n', s.a - 1) + 1); }); // 印を押すと開く
  document.addEventListener('selectionchange', () => {
    if (document.activeElement !== ta || composing) return; const v = ta.selectionStart;
    if (v === ta.selectionEnd && !pointer) { const s = segs.find(s => v > s.va && v < s.vb); if (s) { const to = lastCaret <= s.va ? s.vb : s.va; ta.setSelectionRange(to, to); lastCaret = to; later(); return; } }
    lastCaret = v; later();
  });
  layer.addEventListener('mousedown', e => { if (e.target.closest('.fd')) e.preventDefault(); }); // 押しても原稿の選択とキーボードを保つ
  document.fonts?.addEventListener?.('loadingdone', () => { width = 0; extra = null; settle(); });

  const api = {
    ta, get value() { return text; }, get focused() { return document.activeElement === ta; }, get composing() { return composing; },
    get selectionStart() { return toFull(ta.selectionStart); }, get selectionEnd() { const e = ta.selectionEnd; return Math.max(toFull(ta.selectionStart), toFull(e)); },
    get scrollTop() { return ta.scrollTop; }, set scrollTop(y) { ta.scrollTop = y; scroll(); }, get clientHeight() { return ta.clientHeight; },
    // 別のファイルへ移るときに、戻す履歴とカーソルを預けておく。中身が変わっていたら使わない
    state() { return {text, undo, redo, sel: [api.selectionStart, api.selectionEnd], top: ta.scrollTop}; },
    load(s, keys = [], old = null) { text = lf(s); if (old?.text !== text) old = null; composing = false; comp = null; group = 0; undo = old?.undo || []; redo = old?.redo || []; const k = new Set(keys); folds = marks().filter(m => k.has(m.key)).map(m => ({a: m.a, b: m.b})); selBefore = [0, 0]; sync(0); settle(); if (old) { api.setSelectionRange(...old.sel); ta.scrollTop = old.top; scroll(); } },
    setSelectionRange(a, b = a) { if (reveal(a, b)) { sync(a, b); settle(); } else ta.setSelectionRange(toShown(a), toShown(b)); lastCaret = ta.selectionStart; later(); },
    focus: o => ta.focus(o), blur: () => ta.blur(), addEventListener: (...a) => ta.addEventListener(...a),
    edit, commit, undo: () => step(undo, redo, true), redo: () => step(redo, undo, false),
    topOf(p) { layout(); const v = toShown(p), l = lines[lineAt(v)].el, r = document.createRange(), n = node(v, false); r.setStart(...n); r.collapse(true); const q = r.getClientRects()[0] || l.getBoundingClientRect(); return q.top - layer.getBoundingClientRect().top; },
    foldAll() { change(marks().map(m => ({a: m.a, b: m.b})), null); ta.scrollTop = Math.min(ta.scrollTop, Math.max(0, api.topOf(api.selectionStart) - ta.clientHeight * 0.3)); scroll(); }, openAll() { change([], api.selectionStart); },
    foldHere() { const p = api.selectionStart, m = marks().filter(m => p >= m.s && p <= m.b).at(-1); if (m) toggle(m.s); },
    get folded() { return folds.length; }, get foldable() { return marks().length; },
  };
  ta.editor = api; // 試験用：全文と操作を外から確かめる
  return api;
}

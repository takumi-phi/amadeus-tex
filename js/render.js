// 構文解析の結果を画面の要素にする。文字列はすべて textContent で入れる（原稿の中の HTML は文字として出る）。
import katex from '../vendor/katex/katex.js';
import {plain} from './tex.js';

const TAGS = {b: 'strong', em: 'em', tt: 'code', u: 'u', sup: 'sup', sub: 'sub', span: 'span', sc: 'span', sf: 'span', kenten: 'span'};
const INLINE = new Set(['text', 'math', 'br', 'ref', 'cite', 'fn', 'unk', 'ruby', ...Object.keys(TAGS)]);
const BLOCKISH = n => !INLINE.has(n.t);

export function render(doc) {
  const diags = [], $e = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const autoWord = {sec: '', chap: '', part: '', eq: '式', figure: '図', table: '表'};
  const secLevel = l => Math.max(2, Math.min(l + (doc.book ? 2 : 1), 6)); // 題名を1とした見出しの段
  const refText = k => doc.labels.get(k)?.num ?? '??';
  const go = (e, id) => { if (id) { e.dataset.target = id; e.tabIndex = 0; e.setAttribute('role', 'link'); } return e; };

  function math(n, display) {
    const e = $e(display ? 'div' : 'span', display ? 'dmath' : 'imath');
    const tex = n.tex.replace(/\\(eq)?ref\s*\{([^}]*)\}/g, (_, q, k) => q ? '(' + refText(k.trim()) + ')' : refText(k.trim()));
    try { katex.render(tex, e, {displayMode: display, throwOnError: true, strict: false, macros: {...doc.macros}, output: 'htmlAndMathml'}); }
    catch (err) {
      e.replaceChildren(); e.classList.add('bad'); e.textContent = n.tex.trim() || '（空の数式）';
      if (!n.bad) diags.push({sev: /Undefined control sequence/.test(err.message) ? 'warn' : 'error', line: n.line, msg: explain(err.message)});
    }
    if (display) { e.dataset.line = n.line; if (n.id) e.dataset.anchor = n.id; }
    return e;
  }
  function inline(n) {
    switch (n.t) {
      case 'text': return document.createTextNode(n.v);
      case 'math': return math(n, false);
      case 'br': return $e('br');
      case 'unk': return $e('span', 'unk', n.v);
      case 'fn': return go($e('sup', 'fnref', String(n.no)), 'fn-' + n.n);
      case 'ref': {
        const l = doc.labels.get(n.key), t = n.page ? '?' : refText(n.key);
        return go($e('span', 'ref' + (l ? '' : ' bad'), n.paren ? '(' + t + ')' : (n.auto && l ? (l.kind === 'thm' ? '' : autoWord[l.kind] || '') : '') + t), l?.id);
      }
      case 'cite': {
        const e = $e('span', 'cite'); e.append('[');
        n.keys.forEach((k, i) => { const b = doc.bib.get(k); if (i) e.append(', '); e.append(go($e('span', b ? 'ref' : 'ref bad', b ? b.n : k), b?.id)); });
        if (n.note.length) { e.append(', '); n.note.forEach(x => e.append(inline(x))); }
        e.append(']'); return e;
      }
      case 'ruby': { const r = $e('ruby'); fill(r, n.c); r.append($e('rt', '', n.rt)); return r; }
      default: {
        if (n.c?.some(BLOCKISH)) { const d = $e('div', n.t); blocks(d, n.c); return d; }
        const e = $e(TAGS[n.t] || 'span', n.t === 'span' ? '' : n.t); fill(e, n.c); return e;
      }
    }
  }
  const fill = (e, ns) => { for (const n of ns || []) if (n.t !== 'par') e.append(BLOCKISH(n) ? block(n) : inline(n)); return e; };
  const heading = (cls, level, n) => { const h = $e('div', cls); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', level); if (n?.line) h.dataset.line = n.line; if (n?.id) h.dataset.anchor = n.id; return h; };

  // 連続する文中要素を段落にまとめる。別行立て数式は段落を切らない
  function blocks(box, ns, lead = null) {
    let p = null, broke = true;
    const open = line => { if (!p) { p = $e('p', broke ? '' : 'cont'); if (line) p.dataset.line = line; if (lead) { p.append(...lead); p.className = 'lead-p'; lead = null; } box.append(p); } return p; };
    if (lead && (!ns.length || BLOCKISH(ns.find(n => n.t !== 'par' && !(n.t === 'text' && !n.v.trim())) || {t: 'x'}))) open();
    for (const n of ns) {
      if (n.t === 'par') { p = null; broke = true; continue; }
      if (BLOCKISH(n)) { p = null; box.append(block(n)); broke = false; continue; }
      if (!p && n.t === 'text' && !n.v.trim()) continue;
      open(n.line).append(inline(!p.childNodes.length && n.t === 'text' ? {...n, v: n.v.replace(/^ +/, '')} : n));
    }
    return box;
  }
  function block(n) {
    let e;
    switch (n.t) {
      case 'dmath': return math(n, true);
      case 'sec': { e = heading('sec sec' + n.level, secLevel(n.level), n); if (n.num) e.append($e('span', 'no', n.num)); return fill(e, n.c); }
      case 'title': {
        e = $e('div', 'titleblock'); e.dataset.line = n.line;
        const t = heading('doc-title', 1); fill(t, doc.meta.title || []); e.append(t);
        if (doc.meta.author) e.append(fill($e('div', 'doc-author'), doc.meta.author));
        if (!doc.meta.date) e.append($e('div', 'doc-date', new Date().toLocaleDateString('ja-JP', {year: 'numeric', month: 'long', day: 'numeric'})));
        else if (doc.meta.date.length) e.append(fill($e('div', 'doc-date'), doc.meta.date));
        return e;
      }
      case 'toc': { e = $e('div', 'toc'); e.append(heading('sec sec' + (doc.book ? 0 : 1), 2, {line: n.line})); e.firstChild.textContent = '目次'; for (const o of doc.outline) if (o.num && o.level <= 3) { const r = go($e('div', 'toc' + o.level), o.id); r.append($e('span', 'no', o.num), o.text); e.append(r); } return e; }
      case 'thm': case 'proof': {
        e = $e('div', n.t); e.dataset.line = n.line; if (n.id) e.dataset.anchor = n.id;
        const h = $e('span', 'thm-head');
        if (n.t === 'thm') { h.append(n.title + (n.num ? ' ' + n.num : '')); if (n.note.length) { const s = $e('span', 'thm-note'); s.append('（'); fill(s, n.note); s.append('）'); h.append(s); } }
        else fill(h, n.head);
        blocks(e, n.c, [h]);
        if (n.t === 'proof') { const q = $e('span', 'qed', '□'), last = e.lastElementChild; (last?.tagName === 'P' ? last : e).append(q); }
        return e;
      }
      case 'list': {
        e = $e('div', 'tl ' + n.kind); e.setAttribute('role', 'list'); e.dataset.line = n.line;
        for (const it of n.items) { const li = $e('div', 'li'), m = $e('span', 'mark'), b = $e('div', 'body'); li.setAttribute('role', 'listitem'); li.dataset.line = it.line; if (it.id) li.dataset.anchor = it.id; if (it.mark) fill(m, it.mark); else m.textContent = '・'; blocks(b, it.c); li.append(m, b); e.append(li); }
        return e;
      }
      case 'table': {
        const w = $e('div', 'tw'), t = $e('table'); w.dataset.line = n.line;
        n.rows.forEach((r, i) => { const tr = $e('tr', (r.top ? 'top ' : '') + (n.bottom && i === n.rows.length - 1 ? 'bot' : '')); let k = 0; for (const c of r.cells) { const td = $e('td', c.align || n.cols[k] || ''); if (c.span > 1) td.colSpan = c.span; k += c.span; fill(td, c.c); tr.append(td); } t.append(tr); });
        w.append(t); return w;
      }
      case 'caption': { e = $e('div', 'caption'); e.dataset.anchor = n.id; e.append($e('span', 'cap-no', n.head)); return fill(e, n.c); }
      case 'float': e = $e('div', 'float'); break;
      case 'box': return Object.assign($e('div', 'ph', n.v));
      case 'verb': return $e('pre', '', n.v);
      case 'rule': return $e('hr');
      case 'abstract': e = $e('div', 'abstract'); e.append($e('div', 'abs-head', n.title)); break;
      case 'bib': {
        e = $e('div', 'bib'); const h = heading('sec sec' + n.level, 2, n); h.textContent = n.title; e.append(h);
        for (const it of n.items) { const li = $e('div', 'li'), b = $e('div', 'body'); li.dataset.line = it.line; li.dataset.anchor = it.id; blocks(b, it.c); li.append($e('span', 'mark', '[' + it.n + ']'), b); e.append(li); }
        return e;
      }
      default: e = $e('div', n.cls || '');
    }
    if (n.line) e.dataset.line = n.line;
    return blocks(e, n.c || []);
  }

  const root = blocks($e('div', 'paper'), doc.nodes);
  if (doc.footnotes.length) {
    const f = $e('div', 'fns');
    doc.footnotes.forEach((c, i) => { const r = $e('div', 'li'), b = $e('div', 'body'); r.dataset.anchor = 'fn-' + (i + 1); blocks(b, c || []); r.append($e('span', 'mark', String(doc.fnNo[i])), b); f.append(r); });
    root.append(f);
  }
  return {root, diags};
}

function explain(m) {
  m = m.replace(/^KaTeX parse error: /, '');
  const u = /Undefined control sequence: (\\\S+)/.exec(m);
  if (u) return '数式の ' + u[1] + ' が未定義（綴りの誤りか、プレビュー未対応の命令）';
  if (/Expected '\}'|Unexpected end of input|expected '\}'/i.test(m)) return '数式の波括弧・環境が閉じられていない';
  if (/Double (super|sub)script/.test(m)) return '数式で上付き・下付きが二重になっている（{ } で括る）';
  if (/\\right|\\left/.test(m)) return '数式の \\left と \\right が対応していない';
  return '数式の誤り：' + m.slice(0, 120);
}
export {plain};

// 原稿欄のための純粋関数：色分けの字句、たためる範囲、対応する箇所。DOM に依存しない
import {maskComments} from './tex.js';

const MATH = /^(equation|align|gather|multline|displaymath|math|eqnarray|alignat|flalign)\*?$/, VERB = /^(verbatim\*?|lstlisting|comment)$/;
const HEAD = /^(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?$/;
const KEYS = 'label|ref|eqref|autoref|cref|Cref|pageref|cite|citep|citet|parencite|textcite|autocite|bibitem';
export const START = {v: '', m: '', d: 0, b: 0}; // v：そのまま表示する環境　m：数式の閉じ方　d：環境の深さ　b：波括弧の深さ

// 1行を [種類, 文字列] に分ける。文字列をつなぐと必ず元の行に戻る
export function lex(t, st = START) {
  let {v, m, d, b} = st, i = 0, title = -1; const out = [];
  if (!t.trim()) return [t ? [['', t]] : [], v ? st : {v, m: m === '$' ? '' : m, d, b: 0}]; // 空行で段落が終わる
  const put = (c, s) => { if (!s) return; const l = out.at(-1); if (l && l[0] === c) l[1] += s; else out.push([c, s]); i += s.length; };
  const env = /\\(begin|end)\{([^{}]*)\}/y, cmd = /\\([a-zA-Z@]+\*?|[\s\S]?)/y, key = new RegExp('(\\\\(?:' + KEYS + ')\\*?)((?:\\[[^\\]]*\\])*)\\{([^{}]*)\\}', 'y'), verb = /\\verb\*?([^a-zA-Z*\s])/y, run = /[^\\%${}]+/y;
  const at = r => { r.lastIndex = i; return r.exec(t); };
  while (i < t.length) {
    if (v) { const e = t.indexOf('\\end{' + v + '}', i); if (e < 0) { put('verb', t.slice(i)); break; } put('verb', t.slice(i, e)); v = ''; d = Math.max(0, d - 1); put('env' + d % 4, at(env)[0]); continue; }
    const c = t[i]; let r;
    if (c === '%') { put('com', t.slice(i)); break; }
    if (c === '\\') {
      if ((r = at(env))) {
        if (r[1] === 'begin') { put('env' + d % 4, r[0]); d++; if (VERB.test(r[2])) v = r[2]; else if (MATH.test(r[2])) m = r[2]; }
        else { d = Math.max(0, d - 1); put('env' + d % 4, r[0]); if (m === r[2]) m = ''; }
        continue;
      }
      if ((r = at(verb))) { const e = t.indexOf(r[1], i + r[0].length); put('verb', e < 0 ? t.slice(i) : t.slice(i, e + 1)); continue; }
      if ((r = at(key))) { put('ref', r[1]); put('', r[2]); put('ref', '{'); put('key', r[3]); put('ref', '}'); continue; }
      r = at(cmd);
      if (r[1] === '(' || r[1] === '[') { put('math', r[0]); m = r[1] === '(' ? ')' : ']'; continue; }
      if (r[1] === ')' || r[1] === ']') { put('math', r[0]); if (m === r[1]) m = ''; continue; }
      if (HEAD.test(r[1])) { put('head', r[0]); title = b; continue; }
      put(m ? 'mcmd' : 'cmd', r[0]); continue;
    }
    if (c === '$') { const s = t[i + 1] === '$' && m !== '$' ? '$$' : '$'; put('math', s); m = m === s ? '' : m || s; continue; }
    if (c === '{') { put(title >= 0 ? 'head' : 'br' + b % 4, c); b++; continue; }
    if (c === '}') { b = Math.max(0, b - 1); put(title >= 0 ? 'head' : 'br' + b % 4, c); if (title >= 0 && b <= title) title = -1; continue; }
    put(title >= 0 ? 'title' : m ? 'math' : '', at(run)[0]);
  }
  return [out, {v, m, d, b}];
}
export const same = (a, b) => a.v === b.v && a.m === b.m && a.d === b.d && a.b === b.b;

// コメントと、そのまま表示する部分を NUL で埋める（長さは変えない）
export function bare(src) {
  const nul = s => s.replace(/[^\n]/g, '\0');
  return maskComments(src).replace(/(\\begin\{(verbatim\*?|lstlisting|comment)\})([\s\S]*?)(?=\\end\{\2\})/g, (_, a, n, c) => a + nul(c)).replace(/\\verb\*?([^a-zA-Z*\s\0])[^\n]*?\1/g, nul);
}

// たためる範囲。a は見出しの行の終わり、b は次の同格の見出しの直前（どちらも改行の位置）。間の [a, b) を隠す
const LV = {part: -1, chapter: 0, section: 1, subsection: 2, subsubsection: 3, paragraph: 4, subparagraph: 5};
// スライドは 6（どの見出しよりも内側）
export function foldables(src, s = bare(src)) {
  const deck = /\\documentclass\s*(\[[^\]]*\])?\s*\{beamer\}/.test(s), heads = [], re = /\\(?:(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?\s*(?:\[[^\]\n]*\]\s*)?\{([^\n]*)|(begin)\{(document|thebibliography|frame)\}(?:<[^>\n]*>)?(?:\[[^\]\n]*\])*(?:\{([^\n]*))?|(end)\{document\}|(documentclass|appendix|frontmatter|mainmatter|backmatter)(?![a-zA-Z@]))/g;
  const book = /\\documentclass\s*(\[[^\]]*\])?\s*\{[^}]*(book|report)\}|\\documentclass\s*\[[^\]]*(book|report)[^\]]*\]\s*\{jlreq\}/.test(s), bd = s.indexOf('\\begin{document}'); let last = -1;
  for (const m of s.matchAll(re)) {
    if (m.index < bd && !m[7] && m[4] !== 'document') continue; // プリアンブルの中の定義は見出しではない
    const ls = src.lastIndexOf('\n', m.index - 1) + 1; if (ls === last) continue; last = ls;
    const e = src.indexOf('\n', m.index), end = e < 0 ? src.length : e;
    if (m[1]) heads.push({s: ls, a: end, level: LV[m[1]], title: /^(?:[^{}]|\{[^{}]*\})*/.exec(m[2])[0]});
    else if (m[4] === 'frame') heads.push({s: ls, a: end, level: 6, title: /^(?:[^{}]|\{[^{}]*\})*/.exec(m[5] || '')[0] || 'スライド'});
    else if (m[4] === 'thebibliography' && deck) last = -1; // スライドの中の文献は見出しにならない
    else if (m[4] === 'thebibliography') heads.push({s: ls, a: end, level: book ? 0 : 1, title: '参考文献'});
    else if (m[7] === 'documentclass') heads.push({s: ls, a: end, level: -2, title: 'プリアンブル'});
    else heads.push({s: ls, a: end, level: -3}); // 区切るだけで、たためない
  }
  const out = [], up = [], seen = new Map();
  heads.forEach((h, i) => {
    let j = i + 1; while (j < heads.length && heads[j].level > h.level) j++;
    if (h.level < -2) { up.length = 0; return; }
    const b = j < heads.length ? heads[j].s - 1 : src.length;
    while (up.length && up.at(-1).level >= h.level) up.pop();
    const k = (up.length ? up.at(-1).key + '/' : '') + h.level + ':' + h.title, n = (seen.get(k) || 0) + 1; seen.set(k, n);
    const f = {...h, b, key: n > 1 ? k + '#' + n : k}; up.push(f); if (b > h.a) out.push(f);
  });
  return out;
}

// カーソル位置に対応する箇所。[{a, b, kind}]（kind：key 同じ名前の参照、env 環境の始めと終わり、br 括弧、around いまいる環境）
export function pairs(src, p, s = bare(src)) {
  const ls = src.lastIndexOf('\n', p - 1) + 1, le = (e => e < 0 ? src.length : e)(src.indexOf('\n', p)), esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = () => new RegExp('\\\\(' + KEYS + ')\\*?(?:\\[[^\\]]*\\])*\\{([^{}]*)\\}', 'g');
  for (const m of s.slice(ls, le).matchAll(names())) {
    const a = ls + m.index, z = a + m[0].length; if (p < a || p > z) continue;
    let off = z - 1 - m[2].length, pick = ''; for (const k of m[2].split(',')) { if (!pick || p >= off) pick = k.trim(); off += k.length + 1; }
    if (!pick) break;
    const bib = /cit|bibitem/.test(m[1]), out = [];
    for (const n of s.matchAll(names())) {
      if (/cit|bibitem/.test(n[1]) !== bib) continue;
      const at = n.index + n[0].length - 1 - n[2].length, q = new RegExp('(^|,)(\\s*)' + esc(pick) + '(?=\\s*(,|$))').exec(n[2]);
      if (q) out.push({a: at + q.index + q[1].length + q[2].length, b: at + q.index + q[1].length + q[2].length + pick.length, kind: 'key'});
    }
    return out;
  }
  let near = null; const st = [], around = [];
  for (const m of s.matchAll(/\\(begin|end)\{([^{}]*)\}/g)) {
    const t = {a: m.index, b: m.index + m[0].length, n: m[2]};
    if (m[1] === 'begin') { st.push(t); continue; }
    let i = st.length - 1; while (i >= 0 && st[i].n !== t.n) i--; if (i < 0) { if (p >= t.a && p <= t.b) near = [t]; continue; }
    const o = st[i]; st.length = i;
    if ((p >= o.a && p <= o.b) || (p >= t.a && p <= t.b)) near = [o, t];
    else if (p > o.b && p < t.a && t.n !== 'document' && !around.length) around.push(o, t);
  }
  if (near) return near.map(({a, b}) => ({a, b, kind: 'env'}));
  const odd = i => { let k = 0; while (s[i - 1 - k] === '\\') k++; return k % 2 === 1; };
  for (const i of [p - 1, p]) {
    if (!'{}'.includes(s[i] || ' ') || odd(i)) continue;
    const dir = s[i] === '{' ? 1 : -1; let k = 0;
    for (let j = i, n = 0; j >= 0 && j < s.length && n < 50000; j += dir, n++) if ((s[j] === '{' || s[j] === '}') && !odd(j)) { k += s[j] === '{' ? 1 : -1; if (!k) return [Math.min(i, j), Math.max(i, j)].map(a => ({a, b: a + 1, kind: 'br'})); }
    return [{a: i, b: i + 1, kind: 'bad'}];
  }
  if (s[p - 1] === '$' || s[p] === '$') { // 段落の中で $ を前から組にする
    const ps = s.lastIndexOf('\n\n', p - 1) + 1, q = s.indexOf('\n\n', p), ds = [];
    for (const m of s.slice(ps, q < 0 ? s.length : q).matchAll(/\\[\s\S]|\$\$?/g)) if (m[0][0] === '$') ds.push({a: ps + m.index, b: ps + m.index + m[0].length, kind: 'br'});
    for (let i = 0; i < ds.length; i += 2) { const g = ds.slice(i, i + 2); if (g.some(x => p >= x.a && p <= x.b)) return g.length === 2 ? g : [{...g[0], kind: 'bad'}]; }
  }
  return around.map(({a, b}) => ({a, b, kind: 'around'}));
}

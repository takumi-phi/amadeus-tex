// 複数の .tex からなる文書。親（docs.source）と子（docs.parts）を \input・\include の位置でつないで1本にする純粋関数。
// つないだ原稿の行と、元のファイルの行との対応も返す。解析・紙面・番号・検索はつないだ原稿で行い、保存と編集はファイルごとに行う。
import {bare} from './source.js';

const LIMIT = 500; // 読み込みの回数の上限（互いに何度も呼び合う原稿で止まらないように）
export const lf = s => s.replace(/\r\n?/g, '\n');
// ファイル名：拡張子と先頭の ./ を除いた形で持つ。TeX の引数で困る文字は - にする
export const partName = s => String(s).trim().replace(/\\/g, '/').replace(/\.(tex|ltx|txt)$/i, '').replace(/[{}%#~$^&"'`|<>:*?,;\s\0]+/g, '-').split('/').filter(x => x && !/^\.+$/.test(x)).join('/').replace(/^-+|-+$/g, '').slice(0, 80);
const refName = s => s.replace(/\0/g, '').trim().replace(/^(\.\/)+/, '').replace(/\.tex$/, '');
const lastName = s => s.split('/').at(-1);

// 原稿の中の \input{…}・\include{…}（コメントと、そのまま表示する部分は除く）
export function refs(src) {
  const s = bare(src), out = [];
  for (const m of s.matchAll(/\\(input|include)\s*\{([^{}]*)\}/g)) { let k = 0; while (s[m.index - 1 - k] === '\\') k++; if (k % 2) continue; const name = refName(m[2]); if (name) out.push({a: m.index, b: m.index + m[0].length, cmd: m[1], name}); }
  return out;
}

export function assemble(source, parts = []) {
  const by = new Map(parts.map(p => [p.name, p])), out = [], map = [{f: '', line: 1}], back = new Map(), used = [], missing = [], errs = []; let count = 0, blank = true, over = false;
  const mark = (f, line) => { let b = back.get(f); if (!b) back.set(f, b = []); b[line] ??= map.length; };
  const emit = (s, f, line) => { // 元の line 行目から始まる文字列を足す。返り値は次の行番号
    out.push(s); const ls = s.split('\n'); if (blank) map[map.length - 1] = {f, line}; mark(f, line);
    for (let i = 1; i < ls.length; i++) { map.push({f, line: line + i}); mark(f, line + i); }
    blank = (ls.length > 1 || blank) && !ls.at(-1).trim(); return line + ls.length - 1;
  };
  (function walk(f, text, stack) {
    let at = 0, line = 1; const all = refs(text), end = f ? -1 : bare(text).indexOf('\\end{document}');
    for (const r of all) {
      if (end >= 0 && r.a > end) break;
      const p = by.get(r.name); if (!p) { missing.push({name: r.name, f, line: line + text.slice(at, r.a).split('\n').length - 1}); continue; }
      line = emit(text.slice(at, r.a), f, line); at = r.b; const n = text.slice(r.a, r.b).split('\n').length - 1;
      if (stack.includes(p.id)) errs.push({f, line, msg: p.name + '.tex が自分自身を読み込んでいる'});
      else if (++count > LIMIT) { if (!over) errs.push({f, line, msg: '\\input の回数が多すぎる（' + LIMIT + '回まで）'}); over = true; }
      else {
        used.push({id: p.id, by: f, depth: stack.length, cmd: r.cmd}); const page = r.cmd === 'include';
        if (page) out.push('\\clearpage ');
        walk(p.id, lf(p.source).replace(/\n$/, ''), [...stack, p.id]); // 末尾の改行は、読み込んだ行の改行と重なって段落を切らないように除く
        if (page || (at < text.length && text[at] !== '\n')) { out.push(page ? '\n\\clearpage ' : '\n'); map.push({f, line: line + n}); blank = !page; }
      }
      line += n;
    }
    emit(text.slice(at), f, line);
  })('', lf(source), []);
  return {
    text: out.join(''), used, missing, errs, multi: used.length > 0,
    from: n => map[Math.min(Math.max(n, 1), map.length) - 1],                                   // つないだ行 → {f: ファイル, line}
    to: (f, line) => { const b = back.get(f); for (let i = Math.min(line, (b?.length || 0) - 1); i > 0; i--) if (b[i]) return b[i]; return 0; }, // ファイルの行 → つないだ行（使われていなければ 0）
  };
}

// 親に \input{name} の行を足す：本文の最後の \input・\include の次。なければ付録・文献・\end{document} の手前。[位置, 文字列] を返す
export function place(src, name) {
  const s = bare(src), bd = s.indexOf('\\begin{document}'), end = (e => e < 0 ? s.length : e)(s.indexOf('\\end{document}')), cmd = '\\input{' + name + '}';
  const last = refs(src).filter(r => r.a > bd && r.a < end).at(-1);
  if (last) { const e = src.indexOf('\n', last.b); return e < 0 ? [src.length, '\n' + cmd + '\n'] : [e, '\n' + cmd]; }
  const m = /\\(?:appendix|backmatter|printbibliography|bibliography\s*\{|begin\{thebibliography\}|end\{document\})/g; m.lastIndex = Math.max(bd, 0); const h = m.exec(s), at = h ? src.lastIndexOf('\n', h.index) + 1 : src.length;
  return [at, (at && src[at - 1] !== '\n' ? '\n' : '') + cmd + '\n' + (h ? '\n' : '')];
}
// name を読み込む命令を消す。その行に他に何もなければ行ごと消す
export function unlink(src, name) {
  for (const r of refs(src).filter(r => r.name === name).reverse()) {
    const a = src.lastIndexOf('\n', r.a - 1) + 1, e = src.indexOf('\n', r.b), z = e < 0 ? src.length : e;
    src = !src.slice(a, r.a).trim() && !src.slice(r.b, z).trim() ? src.slice(0, a) + src.slice(Math.min(z + 1, src.length)) : src.slice(0, r.a) + src.slice(r.b);
  }
  return src;
}
export function relink(src, name, next) { for (const r of refs(src).filter(r => r.name === name).reverse()) src = src.slice(0, r.a) + '\\' + r.cmd + '{' + next + '}' + src.slice(r.b); return src; }
// 親が読み込む順で、a 番目と b 番目の命令を入れ替える
export function swap(src, x, y) { const [p, q] = x.a < y.a ? [x, y] : [y, x]; return src.slice(0, p.a) + src.slice(q.a, q.b) + src.slice(p.b, q.a) + src.slice(p.a, p.b) + src.slice(q.b); }

// それだけで組める .tex から本文だけを取り出す（子のファイルに \documentclass があると組めない）
export function bodyOf(src) {
  const s = bare(src), a = s.indexOf('\\begin{document}'); if (a < 0) return null;
  const e = s.indexOf('\\end{document}', a); return src.slice(a + 16, e < 0 ? src.length : e).replace(/^\s*\n/, '').trimEnd() + '\n';
}
// 読み込んだファイルの名前を、原稿にある \input{chapters/ch1} の形に合わせる
export const matchName = (file, wanted) => { const n = partName(file); return wanted.includes(n) ? n : wanted.find(w => lastName(w) === lastName(n)) || n; };
// まとめて読み込んだ .tex を、親と、親から（孫も含めて）読み込まれる子に分ける。files：[{name, text}]
export function groupFiles(files) {
  const heads = files.filter(f => bodyOf(f.text) !== null), taken = new Set();
  const docs = heads.map(h => {
    const parts = new Map(), todo = [h.text];
    while (todo.length) for (const r of refs(todo.pop())) {
      if (parts.has(r.name)) continue; const f = files.find(f => !heads.includes(f) && partName(f.name) === partName(r.name)) || files.find(f => !heads.includes(f) && lastName(partName(f.name)) === lastName(partName(r.name)));
      if (f) { parts.set(r.name, f.text); taken.add(f); todo.push(f.text); }
    }
    return {name: h.name, text: h.text, parts: [...parts].map(([name, source]) => ({name, source}))};
  });
  return [...docs, ...files.filter(f => !heads.includes(f) && !taken.has(f)).map(f => ({...f, parts: []}))];
}

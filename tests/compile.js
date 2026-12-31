// 実際の TeX で組む試験（lualatex・uplatex・dvipdfmx が要る。npm test には含めない）
// 1. ひな形がすべて組める　2. 番号（\newlabel）がプレビューの番号と一致する　3. 挿入ボタンの部品を全部入れても組める
const {execFile} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const {ok, finish} = require('./helpers');
const run = (cmd, args, cwd) => new Promise(r => execFile(cmd, args, {cwd, maxBuffer: 1e8, timeout: 170000}, (e, out) => r({ok: !e, out: String(out)})));
(async () => {
  const {parse} = await import('../js/tex.js'), {ENGINES, TEMPLATES, build} = await import('../js/templates.js'), {BLOCKS, SYMBOLS} = await import('../js/palette.js');
  const num = fs.readFileSync(path.join(__dirname, 'numbering.tex'), 'utf8');
  const fill = s => s.replace(/\{(ex|sec|def|ax|prop|lem|thm|eq|tab|fig):\}/g, (_, k) => '{' + k + ':' + Math.random().toString(36).slice(2) + '}').replace('|', 'x');
  const all = e => build('blank', e, '部品').replace('\\section{はじめに}\n', () => '\\section{はじめに}\n' + BLOCKS.filter(b => !b[3]).map(b => fill(b[1]).replace('{x}\n  \\caption', '{example-image}\n  \\caption')).join('\n').replace('\\ruby[g]{x}{}', '\\ruby[g]{x}{y}')
    + '\n' + Object.values(SYMBOLS).flat().map(s => '$' + (Array.isArray(s) ? s[0].replace(/□/g, '2') : s) + '$').join(' '));
  const jobs = [], deck = e => build('slides', e, '部品').replace('\\end{document}', () => BLOCKS.filter(b => b[3] === 'deck').map(b => { const t = fill(b[1]); return /begin\{frame/.test(t) ? t : '\\begin{frame}\n' + t + '\n\\end{frame}'; }).join('\n') + '\n\\end{document}');
  for (const e of Object.keys(ENGINES)) jobs.push(['deck-parts', e, deck(e)]);
  for (const e of Object.keys(ENGINES)) { for (const k of Object.keys(TEMPLATES)) jobs.push([k, e, build(k, e, '差異論 & 100%')]); jobs.push(['parts', e, all(e)]); }
  jobs.push(['numbering', 'lualatex', num]);
  const chap = fs.readFileSync(path.join(__dirname, 'chapters.tex'), 'utf8'), as = (o, c) => chap.replace('[a4paper,11pt]{ltjsbook}', () => '[' + o + ']{' + c + '}');
  jobs.push(['chapters', 'lualatex', chap], ['chapters-jlreq', 'lualatex', as('book', 'jlreq')], ['chapters-jsbook', 'uplatex', as('uplatex,dvipdfmx', 'jsbook')], ['chapters-ltjbook', 'lualatex', as('a4paper', 'ltjbook')]);
  // 子のファイルに分けた原稿：TeX には分けたまま渡し、プレビューはつないだ原稿で番号を比べる
  const {assemble} = await import('../js/project.js'), cut = chap.split(/(?=^\\chapter\{)/m), names = cut.slice(1).map((_, i) => 'ch' + (i + 1)), tail = cut.at(-1).indexOf('\\end{document}');
  const kids = cut.slice(1).map((c, i) => ({id: names[i], name: names[i], source: i === cut.length - 2 ? c.slice(0, tail) : c})), sec = kids[0].source.search(/^\\section/m); kids.push({id: 'sub', name: 'sub', source: kids[0].source.slice(sec)}); kids[0].source = kids[0].source.slice(0, sec) + '\\input{sub}% 孫\n';
  for (const c of ['input', 'include']) jobs.push(['files-' + c, 'lualatex', cut[0] + names.map(n => '\\' + c + '{' + n + '}\n').join('') + cut.at(-1).slice(tail), kids]);
  ok(kids.length >= 4, '分けた原稿の子は' + kids.length + '本');
  const one = async ([k, e, src, parts = []]) => {
    const tex = assemble(src, parts).text;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atex-')); fs.writeFileSync(path.join(dir, 'a.tex'), src); for (const p of parts) fs.writeFileSync(path.join(dir, p.name + '.tex'), p.source);
    let r; for (let i = 0; i < 2; i++) r = await run(e, ['-interaction=nonstopmode', '-halt-on-error', 'a.tex'], dir);
    if (r.ok && e === 'uplatex') r = await run('dvipdfmx', ['a.dvi'], dir);
    ok(r.ok && fs.existsSync(path.join(dir, 'a.pdf')), k + '/' + e + ' が組める' + (r.ok ? '' : '\n' + r.out.slice(-900)));
    const log = fs.readFileSync(path.join(dir, 'a.log'), 'utf8'); ok(!/undefined references|multiply.defined/.test(log), k + '/' + e + ' 未解決の参照なし');
    const aux = fs.readdirSync(dir).filter(f => f.endsWith('.aux')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'), d = parse(tex), diff = []; let n = 0;
    for (const m of aux.matchAll(/\\newlabel\{([^}@]+)\}\{\{((?:[^{}]|\{[^{}]*\})*)\}/g)) { if (/@/.test(m[1])) continue; n++; const mine = d.labels.get(m[1])?.num, real = m[2].replace(/\\inhibitglue\s*|[{}]/g, '').replace(/（\s*/g, '（').replace(/\s*）/g, '）').replace(/ /g, ''); if (mine !== real) diff.push(m[1] + ' TeX=' + real + ' preview=' + mine); }
    ok(!diff.length, k + '/' + e + ' 番号が一致（' + n + '件）' + diff.join(' / '));
    const er = d.diags.filter(x => x.sev === 'error'); ok(!er.length, k + '/' + e + ' 組める原稿を誤りと言わない ' + JSON.stringify(er));
    if (process.env.KEEP) fs.copyFileSync(path.join(dir, 'a.pdf'), path.join(process.env.KEEP, k + '-' + e + '.pdf'));
    fs.rmSync(dir, {recursive: true});
  };
  const q = jobs.slice(); await Promise.all([1, 2, 3].map(async () => { while (q.length) await one(q.shift()); }));
  finish();
})();

// 試験を並べて実行する: node tests/all.js （merge・tex 以外は Playwright + Chromium が必要）
// 実際の TeX で組む試験は別：node tests/compile.js
const {spawn} = require('child_process'), path = require('path');
const files = ['merge', 'tex', 'smoke', 'editing', 'folders', 'source', 'editor', 'slides', 'pdf', 'project'];
const run = f => new Promise(r => {
  const p = spawn(process.execPath, [path.join(__dirname, f + '.js')]); let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => {
    const l = out.split('\n'), fails = l.filter(x => x.startsWith('FAIL'));
    console.log((code === 0 ? 'OK   ' : 'NG   ') + f + '.js  PASS ' + l.filter(x => x.startsWith('PASS')).length + (fails.length ? '  ' + fails.join(' / ') : ''));
    if (code !== 0 && !fails.length) console.log(out.slice(-800));
    r(code === 0 ? null : f);
  });
});
run('tex').then(first => Promise.all(files.filter(f => f !== 'tex').map(run)).then(rest => {
  const bad = [first, ...rest].filter(Boolean); console.log(bad.length ? 'FAILURES: ' + bad.join(', ') : 'ALL OK'); process.exit(bad.length ? 1 : 0);
}));

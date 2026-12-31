// ファイルの書き出しと読み込み。
// 通常は <a download>。claude.ai の試用ページでは普通のダウンロードが塞がれているため、そのページが用意する保存機能を使う。
export const embedded = () => typeof self.claude?.use === 'function';

export async function saveFile(content, name, type) {
  if (embedded()) {
    const d = await self.claude.use('downloads');
    if (!d) return false;
    try { await d.save({filename: name, data: new Blob([content], {type})}); return true; } catch { return false; }
  }
  const u = URL.createObjectURL(new Blob([content], {type})), a = document.createElement('a');
  a.href = u; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
  return true;
}
// 複数の .tex を1つの .zip にする（圧縮なし）。files：[{name, text}]
export function makeZip(files) {
  const enc = new TextEncoder(), table = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = b => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }, pack = f => { const v = new DataView(new ArrayBuffer(f.reduce((n, [s]) => n + s, 0))); let p = 0; for (const [s, x] of f) { s === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += s; } return new Uint8Array(v.buffer); };
  const t = new Date(), time = t.getHours() << 11 | t.getMinutes() << 5 | t.getSeconds() >> 1, day = (t.getFullYear() - 1980) << 9 | (t.getMonth() + 1) << 5 | t.getDate(), out = [], dir = []; let at = 0, size = 0;
  for (const f of files) {
    const n = enc.encode(f.name), b = enc.encode(f.text), same = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]]; // 0x800：名前は UTF-8
    const h = pack([[4, 0x04034b50], ...same]), d = pack([[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
    out.push(h, n, b); dir.push(d, n); at += h.length + n.length + b.length; size += d.length + n.length;
  }
  return new Blob([...out, ...dir, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], {type: 'application/zip'});
}
export const safeName = s => (s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^[_.]+|_+$/g, '').slice(0, 60) || 'untitled';

// 古い .tex は Shift_JIS・EUC-JP のことがある。UTF-8 として読めなければ順に試す
export function decodeTex(buf) {
  for (const enc of ['utf-8', 'shift_jis', 'euc-jp']) {
    try { return {text: new TextDecoder(enc, {fatal: true}).decode(buf).replace(/\r\n?/g, '\n'), enc}; } catch { /* 次へ */ }
  }
  throw Error('文字コードを判別できません');
}

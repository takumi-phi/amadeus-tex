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
export const safeName = s => (s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^[_.]+|_+$/g, '').slice(0, 60) || 'untitled';

// 古い .tex は Shift_JIS・EUC-JP のことがある。UTF-8 として読めなければ順に試す
export function decodeTex(buf) {
  for (const enc of ['utf-8', 'shift_jis', 'euc-jp']) {
    try { return {text: new TextDecoder(enc, {fatal: true}).decode(buf).replace(/\r\n?/g, '\n'), enc}; } catch { /* 次へ */ }
  }
  throw Error('文字コードを判別できません');
}

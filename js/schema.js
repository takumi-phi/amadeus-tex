// データの形。JSONバックアップの schema 版番号もここで管理する。
// 原稿データはリポジトリに入れない（端末のIndexedDBとJSONバックアップだけに置く）。
import {isDate} from './merge.js';
import {partName} from './project.js';

export const APP = 'amadeus-tex';
export const SCHEMA = 2;            // JSONバックアップの形式版。形を変えたら上げ、migrate() に変換を足す
export const DB_NAME = 'amadeus-tex';
export const DB_VERSION = 1;        // IndexedDBの版。ストアを増やしたら上げる
export const STORES = ['docs', 'snapshots'];
export const BACKUP_WARN_DAYS = 7;

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

const str = v => typeof v === 'string' ? v : '';
const base = x => {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) throw Error('IDがない');
  return {id: x.id, created: isDate(x.created) ? x.created : '', updated: isDate(x.updated) ? x.updated : ''};
};
// 子の .tex：[{id, name（拡張子なし）, source}]。同じ名前は初めの1件だけ残す
function normalizeParts(v) {
  const out = [], names = new Set();
  for (const p of Array.isArray(v) ? v : []) { const name = partName(str(p?.name)); if (!name || names.has(name) || typeof p.source !== 'string') continue; names.add(name); out.push({id: str(p.id) || uid(), name, source: p.source}); }
  return out;
}
// 文書：source は親の .tex の全文、parts はそこから \input で読み込む子（これが正本。プレビューや目次は毎回ここから作る）
function normalizeDoc(x) { return {...base(x), name: str(x.name), source: str(x.source), parts: normalizeParts(x.parts)}; }
// 名前付きの版：docId の文書の、その時点の全文
function normalizeSnapshot(x) { return {...base(x), docId: str(x.docId), name: str(x.name), source: str(x.source), parts: normalizeParts(x.parts)}; }

export const NORMALIZE = {docs: normalizeDoc, snapshots: normalizeSnapshot};

export const newParts = list => list.map(p => ({id: uid(), name: p.name, source: p.source}));
export function newDoc(name, source, parts = []) { const t = now(); return {id: uid(), created: t, updated: t, name, source, parts: newParts(parts)}; }
export function newSnapshot(docId, name, source, parts = []) { const t = now(); return {id: uid(), created: t, updated: t, docId, name, source, parts: structuredClone(parts)}; }

export function migrate(data) {
  if (data.schema === SCHEMA) return data;
  if (data.schema === 1) return {...data, schema: SCHEMA}; // 2で parts を足した。ない記録は normalize が空で補う
  throw Error('対応していない形式版です（schema ' + data.schema + '）');
}

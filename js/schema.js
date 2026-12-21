// データの形。JSONバックアップの schema 版番号もここで管理する。
// 原稿データはリポジトリに入れない（端末のIndexedDBとJSONバックアップだけに置く）。
import {isDate} from './merge.js';

export const APP = 'amadeus-tex';
export const SCHEMA = 1;            // JSONバックアップの形式版。形を変えたら上げ、migrate() に変換を足す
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
// 文書：source は .tex の全文（これが正本。プレビューや目次は毎回ここから作る）
function normalizeDoc(x) { return {...base(x), name: str(x.name), source: str(x.source)}; }
// 名前付きの版：docId の文書の、その時点の全文
function normalizeSnapshot(x) { return {...base(x), docId: str(x.docId), name: str(x.name), source: str(x.source)}; }

export const NORMALIZE = {docs: normalizeDoc, snapshots: normalizeSnapshot};

export function newDoc(name, source) { const t = now(); return {id: uid(), created: t, updated: t, name, source}; }
export function newSnapshot(docId, name, source) { const t = now(); return {id: uid(), created: t, updated: t, docId, name, source}; }

export function migrate(data) {
  if (data.schema === SCHEMA) return data;
  throw Error('対応していない形式版です（schema ' + data.schema + '）');
}

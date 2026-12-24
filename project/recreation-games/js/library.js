const DB_NAME = 'moyeora-media-v1';
let connection;
function openDatabase() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('items', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { connection = null; reject(request.error); };
  });
  return connection;
}
async function transaction(mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('items', mode);
    const request = action(tx.objectStore('items'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('파일 저장이 취소되었습니다.'));
  });
}
export const getMedia = () => transaction('readonly', store => store.getAll());
export const saveMedia = item => transaction('readwrite', store => store.put(item));
export const deleteMedia = id => transaction('readwrite', store => store.delete(id));

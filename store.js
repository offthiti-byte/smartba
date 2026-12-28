// ที่เก็บข้อมูล: ปกติเก็บในเครื่องของผู้ใช้เอง (IndexedDB)
// ถ้าเปิดในหน้าทดลองของ Claude จะเก็บในพื้นที่ส่วนตัวของหน้านั้นแทน
// ทั้งสองแบบมีคำสั่งเหมือนกัน: load, putDoc, delDoc, putFile, getFile, delFile
(function () {
  const reqP = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

  async function openLocal() {
    const open = indexedDB.open('acadeva', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('docs'); open.result.createObjectStore('files'); };
    const db = await reqP(open);
    // รอให้ transaction เสร็จจริงก่อนบอกว่าบันทึกแล้ว
    const write = (store, fn) => new Promise((ok, no) => {
      const tx = db.transaction(store, 'readwrite');
      fn(tx.objectStore(store));
      tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error);
    });
    const read = store => db.transaction(store).objectStore(store);
    navigator.storage?.persist?.().catch(() => {});
    return {
      mode: 'device',
      async load() {
        const s = read('docs');
        const [keys, vals] = await Promise.all([reqP(s.getAllKeys()), reqP(s.getAll())]);
        return Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
      },
      putDoc: (id, d) => write('docs', s => s.put(d, id)),
      delDoc: id => write('docs', s => s.delete(id)),
      async putFile(blob, id = 'f' + crypto.randomUUID()) {
        const buf = await blob.arrayBuffer();
        await write('files', s => s.put({ type: blob.type, buf }, id));
        return id;
      },
      async getFile(id) {
        const f = await reqP(read('files').get(id));
        return f ? new Blob([f.buf], { type: f.type }) : null;
      },
      delFile: id => write('files', s => s.delete(id)),
    };
  }

  async function openClaude() {
    const [db, user, assets] = await Promise.all(['db', 'user', 'assets'].map(n => window.claude.use(n)));
    const uid = user && await user.id();
    if (!db || !assets || !uid) return null;
    const col = db.collection('data/users/' + uid);
    return {
      mode: 'claude',
      load: () => new Promise((ok, no) => {
        const stop = col.onSnapshot(snap => {
          if (snap.metadata.fromCache) return;   // รอข้อมูลจริง ไม่ใช้สำเนาเก่า
          setTimeout(() => stop());
          ok(Object.fromEntries(snap.docs.map(d => [d.id, structuredClone(d.data())])));
        }, no);
      }),
      putDoc: (id, d) => col.doc(id).set(d),
      delDoc: id => col.doc(id).delete(),
      putFile: async blob => (await assets.upload(blob)).id,
      async getFile(id) {
        const r = await fetch('/_blob/' + id);
        return r.ok ? r.blob() : null;
      },
      delFile: id => assets.delete(id),
    };
  }

  window.openStore = async function () {
    if (window.claude?.use) {
      const s = await openClaude();
      if (s) return s;
    }
    return openLocal();
  };
})();

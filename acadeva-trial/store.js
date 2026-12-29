// ที่เก็บข้อมูล: ปกติเก็บในเครื่องของผู้ใช้เอง (IndexedDB)
// ถ้าเปิดในหน้าทดลองของ Claude จะเก็บในพื้นที่ส่วนตัวของหน้านั้นแทน
// ทั้งสองแบบมีคำสั่งเหมือนกัน: load, putDoc, delDoc, putFile, getFile, delFile
(function () {
  const reqP = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

  // หลายอาจารย์ใช้เครื่องเดียวกัน: แยกฐานข้อมูลรายคน รายชื่ออยู่ใน localStorage
  const BASE = 'acadeva-trial', LIST = 'bafolio-users', NOW = 'bafolio-user';
  const bytes = s => new TextEncoder().encode(s);
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const seal = async (key, buf) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, buf: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, buf) }; };
  const unseal = (key, x) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: x.iv }, key, x.buf);
  async function derive(password, salt) {
    const raw = await crypto.subtle.importKey('raw', bytes(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const Users = window.Users = {
    list() { try { const l = JSON.parse(localStorage.getItem(LIST)); if (l?.length) return l; } catch { /* ใช้ค่าเริ่มต้น */ } return [{ id: '', name: '' }]; },
    write(l) { try { localStorage.setItem(LIST, JSON.stringify(l)); return true; } catch { return false; } },
    get current() { try { return sessionStorage.getItem(NOW); } catch { return null; } },
    set current(id) { try { id === null ? sessionStorage.removeItem(NOW) : sessionStorage.setItem(NOW, id); } catch { /* จะถามใหม่ครั้งหน้า */ } },
    update(id, patch) { return Users.write(Users.list().map(u => u.id === id ? { ...u, ...patch } : u)); },
    add() { const id = crypto.randomUUID().slice(0, 8); Users.write([...Users.list(), { id, name: '' }]); Users.current = id; return id; },
    remove(id) { const l = Users.list().filter(u => u.id !== id); Users.write(l.length ? l : [{ id: '', name: '' }]); Users.current = null; },
    // คืนกุญแจถ้ารหัสถูก ไม่ถูกคืน null
    async unlock(u, password) {
      const key = await derive(password, unb64(u.salt));
      try { await unseal(key, { iv: unb64(u.check.iv), buf: unb64(u.check.buf) }); return key; } catch { return null; }
    },
    async newLock(password) {
      const salt = crypto.getRandomValues(new Uint8Array(16)), key = await derive(password, salt), c = await seal(key, bytes('ok'));
      return { key, salt: b64(salt), check: { iv: b64(c.iv), buf: b64(c.buf) } };
    },
  };

  async function openLocal(id = '', key = null) {
    const open = indexedDB.open(id ? `${BASE}-u-${id}` : BASE, 1);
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
    // ข้อมูลที่เข้ารหัสมี iv ข้อมูลเดิมที่ไม่เข้ารหัสยังอ่านได้ตามปกติ
    const openDoc = async v => v?.sealed ? JSON.parse(new TextDecoder().decode(await unseal(key, v))) : v;
    const putDocWith = async (k, docId, d) => { const v = k ? { sealed: true, ...await seal(k, bytes(JSON.stringify(d))) } : d; await write('docs', s => s.put(v, docId)); };
    const putBufWith = async (k, fileId, type, buf) => { const v = { type, ...(k ? await seal(k, buf) : { buf }) }; await write('files', s => s.put(v, fileId)); };
    const getBuf = f => f.iv ? unseal(key, f) : f.buf;
    const store = {
      mode: 'device',
      async load() {
        const s = read('docs');
        const [keys, vals] = await Promise.all([reqP(s.getAllKeys()), reqP(s.getAll())]);
        const out = {};
        for (let i = 0; i < keys.length; i++) out[keys[i]] = await openDoc(vals[i]);
        return out;
      },
      putDoc: (docId, d) => putDocWith(key, docId, d),
      delDoc: docId => write('docs', s => s.delete(docId)),
      async putFile(blob, fileId = 'f' + crypto.randomUUID()) {
        await putBufWith(key, fileId, blob.type, await blob.arrayBuffer());
        return fileId;
      },
      async getFile(fileId) {
        const f = await reqP(read('files').get(fileId));
        return f ? new Blob([await getBuf(f)], { type: f.type }) : null;
      },
      delFile: fileId => write('files', s => s.delete(fileId)),
      // เข้ารหัส (หรือถอดรหัส) ทุกรายการด้วยกุญแจใหม่ ถ้าค้างกลางทางยังอ่านได้ทั้งสองแบบ
      async rekey(next) {
        const all = await store.load();
        for (const [docId, d] of Object.entries(all)) await putDocWith(next, docId, d);
        for (const fileId of await reqP(read('files').getAllKeys())) {
          const f = await reqP(read('files').get(fileId));
          await putBufWith(next, fileId, f.type, await getBuf(f));
        }
        key = next;
      },
      async wipe() { await write('docs', s => s.clear()); await write('files', s => s.clear()); },
    };
    return store;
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

  window.openStore = async function (id, key) {
    if (window.claude?.use) {
      const s = await openClaude();
      if (s) return s;
    }
    return openLocal(id, key);
  };
})();

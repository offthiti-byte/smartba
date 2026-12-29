// สำเนาหลักฐานลง Google Drive ของอาจารย์แต่ละท่าน
// ใช้สิทธิ์ drive.file: แอปเห็นเฉพาะไฟล์ที่แอปสร้างเอง ไม่เห็นไฟล์อื่นใน Drive
// เครื่องของผู้ใช้เป็นสำเนาหลัก Drive เป็นสำเนาที่ใช้ข้ามเครื่อง
(function () {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3/', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const FOLDER = 'application/vnd.google-apps.folder', OWNER = 'acadeva-drive-account', PRIVATE = 'acadeva-private-device', UNTIL = 'acadeva-private-until';
  let token = '', until = 0, googleName = '', unlocked = false, verified = '', person = null;

  const loadGis = () => window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = ok; s.onerror = () => { s.remove(); no(new Error('ติดต่อ Google ไม่ได้ กรุณาตรวจอินเทอร์เน็ต')); };
    document.head.append(s);
  });

  // ขั้นที่ 1: เข้าด้วย Google แล้วให้หลังบ้านตรวจทะเบียนอาจารย์ (ส่งเฉพาะบัตรยืนยันตัวตน ไม่ส่งสิทธิ์เข้า Drive)
  const WHY = { domain: 'กรุณาเข้าด้วยอีเมลมหาวิทยาลัยของคุณ', login: 'การเข้าระบบหมดเวลา กรุณาลองอีกครั้ง',
    list: 'อีเมลนี้ไม่อยู่ในทะเบียนอาจารย์ที่ใช้แอปได้ ถ้าคุณเป็นอาจารย์กรุณาติดต่อผู้ดูแลแอป' };
  async function verify(credential) {
    let r;
    try { r = await (await fetch(STAFF_API, { method: 'POST', body: JSON.stringify({ credential }) })).json(); }   // text/plain จึงไม่ต้องมี preflight
    catch { throw new Error('ติดต่อหลังบ้านไม่ได้ กรุณาลองอีกครั้ง'); }
    if (!r.ok) throw new Error(WHY[r.why] || 'หลังบ้านตรวจรายชื่อไม่สำเร็จ กรุณาลองอีกครั้ง');
    const owner = localStorage.getItem(OWNER);
    if (owner && owner !== r.email) throw new Error(`เครื่องนี้มีหลักฐานของ ${owner} อยู่ กรุณาเข้าด้วยบัญชีเดิม`);
    verified = r.email; person = r.person;
  }
  async function signInButton(box, done, fail) {
    await loadGis();
    google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, hd: window.ALLOWED_DOMAIN || undefined, auto_select: false,
      callback: r => verify(r.credential).then(done, fail) });
    google.accounts.id.renderButton(box, { theme: 'filled_black', size: 'large', text: 'signin_with', locale: 'th', width: Math.min(box.clientWidth || 300, 360) });
  }

  // ขั้นที่ 2: ขอสิทธิ์เก็บไฟล์ใน Drive ของบัญชีเดียวกัน
  async function connect() {
    if (window.STAFF_API && !verified && !Drive.unlocked) throw new Error('กรุณาเข้าด้วย Google ก่อน');
    await loadGis();
    const r = await new Promise((ok, no) => {
      google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID, scope: SCOPE, hd: window.ALLOWED_DOMAIN || undefined, login_hint: verified || localStorage.getItem(OWNER) || undefined, callback: ok,
        error_callback: () => no(new Error('ยังไม่ได้เชื่อม Google Drive')),
      }).requestAccessToken();
    });
    if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) throw new Error('ยังไม่ได้อนุญาตให้เก็บไฟล์ใน Google Drive');
    token = r.access_token; until = Date.now() + (r.expires_in - 60) * 1000;
    const { user } = await call(API + 'about?fields=user(emailAddress,displayName)');
    if (window.ALLOWED_DOMAIN && !user.emailAddress.toLowerCase().endsWith('@' + ALLOWED_DOMAIN)) { token = ''; throw new Error(`กรุณาเข้าด้วยอีเมล @${ALLOWED_DOMAIN}`); }
    if (verified && user.emailAddress.toLowerCase() !== verified) { token = ''; throw new Error(`กรุณาอนุญาตด้วยบัญชี ${verified}`); }
    googleName = user.displayName || '';
    const owner = localStorage.getItem(OWNER);
    // กันไม่ให้หลักฐานของท่านหนึ่งไปอยู่ใน Drive ของอีกท่านเมื่อใช้เครื่องร่วมกัน
    if (owner && owner !== user.emailAddress) { token = ''; throw new Error(`เครื่องนี้มีหลักฐานของ ${owner} อยู่ กรุณาเข้าด้วยบัญชีเดิม หรือให้เจ้าของบัญชีออกจากระบบก่อน`); }
    localStorage.setItem(OWNER, user.emailAddress);
    unlocked = true;
  }

  async function call(url, opt = {}, raw) {
    let r;
    try { r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + token, ...opt.headers } }); }
    catch { throw new Error('ติดต่อ Google Drive ไม่ได้ ข้อมูลยังอยู่ในเครื่อง'); }
    if (r.status === 401) { token = ''; throw new Error('การเชื่อม Google Drive หมดเวลา กดเชื่อมอีกครั้ง'); }
    if (!r.ok) {
      const t = await r.text();
      throw new Error(/storageQuota/.test(t) ? 'พื้นที่ Google Drive ของคุณเต็ม' : `Google Drive ตอบกลับว่ามีปัญหา (${r.status}) ข้อมูลยังอยู่ในเครื่อง`);
    }
    return raw ? r : r.json();
  }
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  async function listAll() {
    const out = [];
    let page = '';
    do {
      const r = await call(`${API}files?q=${encodeURIComponent('trashed=false')}&pageSize=1000&fields=nextPageToken,files(id,name,appProperties)${page && '&pageToken=' + page}`);
      out.push(...r.files); page = r.nextPageToken || '';
    } while (page);
    return out;
  }
  async function upload(meta, blob, id) {
    const b = 'acadeva' + crypto.randomUUID();
    const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${blob.type}\r\n\r\n`, blob, `\r\n--${b}--`]);
    return call(`${UP}${id ? '/' + id : ''}?uploadType=multipart&fields=id`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
  }
  const safe = s => s.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 90);

  // รวมข้อมูลสองฝั่ง: รายการเดียวกันใช้ฉบับที่แก้ล่าสุด รายการที่ลบแล้วไม่กลับมา
  function merge(a, b) {
    const dead = { ...(a.dead?.ids || {}) };
    for (const [k, t] of Object.entries(b.dead?.ids || {})) dead[k] = Math.max(t, dead[k] || 0);
    const out = {};
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (id === 'dead') continue;
      const x = [a[id], b[id]].filter(Boolean).sort((p, q) => (q.mod || 0) - (p.mod || 0))[0];
      if (!(dead[id] >= (x.mod || 0))) out[id] = x;
    }
    out.dead = { ids: dead };
    return out;
  }

  // io = {docs, store, folderName(ev), fileName(ev, i)} -> docs ฉบับรวม
  async function sync(io, say = () => {}) {
    if (!Drive.ready) await connect();
    say('กำลังตรวจ Drive');
    const all = await listAll(), by = k => all.find(f => f.appProperties?.acadeva === k);
    const folder = async (key, name, parent) => {
      const f = by(key); if (f) return f.id;
      const n = await call(API + 'files?fields=id', json('POST', { name, mimeType: FOLDER, appProperties: { acadeva: key }, ...(parent && { parents: [parent] }) }));
      all.push({ id: n.id, name, appProperties: { acadeva: key } });
      return n.id;
    };
    const root = await folder('root', 'BA Folio แฟ้มประเมิน');
    const data = by('data');
    const remote = data ? await (await call(`${API}files/${data.id}?alt=media`, {}, true)).json() : {};
    const docs = merge(io.docs(), remote);

    const evs = Object.entries(docs).filter(([k]) => k.startsWith('ev-'));
    let n = 0; const total = evs.reduce((s, [, e]) => s + e.files.length, 0);
    for (const [, ev] of evs) for (const [i, f] of ev.files.entries()) {
      say(`Drive ${++n}/${total}`);
      const there = by(f.id), here = await io.store.getFile(f.id);
      if (!there && here) {
        const dir = await folder('round-' + ev.periods[0], io.folderName(ev), root);
        const r = await upload({ name: safe(io.fileName(ev, i)), parents: [dir], appProperties: { acadeva: f.id } }, here);
        all.push({ id: r.id, appProperties: { acadeva: f.id } });
      } else if (there && !here) {
        await io.store.putFile(await (await call(`${API}files/${there.id}?alt=media`, {}, true)).blob(), f.id);
      } else if (there && there.name && there.name !== safe(io.fileName(ev, i))) {
        await call(`${API}files/${there.id}`, json('PATCH', { name: safe(io.fileName(ev, i)) }));
      }
    }
    const blob = new Blob([JSON.stringify(docs)], { type: 'application/json' });
    await upload(data ? {} : { name: 'ข้อมูลแอป (อย่าลบ).json', parents: [root], appProperties: { acadeva: 'data' } }, blob, data?.id);
    // ไฟล์ที่ผู้ใช้สั่งลบในแอป ย้ายไปถังขยะของ Drive
    const used = new Set(evs.flatMap(([, e]) => e.files.map(f => f.id)));
    for (const f of all) {
      const k = f.appProperties?.acadeva;
      if (k && docs.dead.ids[k] && !used.has(k)) await call(`${API}files/${f.id}`, json('PATCH', { trashed: true }));
    }
    return docs;
  }

  window.Drive = {
    get on() { return !!window.GOOGLE_CLIENT_ID && !window.claude?.use; },
    // จำกัดโดเมนไว้แต่ยังตั้งค่าไม่ครบ จึงตรวจไม่ได้ว่าใครเข้า: ยังไม่เปิดให้ใช้
    get closed() { return !(window.GOOGLE_CLIENT_ID && window.STAFF_API) && !!window.ALLOWED_DOMAIN && !window.claude?.use; },
    get ready() { return !!token && Date.now() < until; },
    get owner() { return localStorage.getItem(OWNER) || ''; },
    // เปิดดูข้อมูลได้เมื่อเข้าระบบในครั้งนี้แล้ว หรือเจ้าของระบุว่าเป็นเครื่องส่วนตัว
    get unlocked() { return !!Drive.owner && (unlocked || (localStorage.getItem(PRIVATE) === Drive.owner && Date.now() < +localStorage.getItem(UNTIL))); },
    // เครื่องส่วนตัวต้องเข้าระบบและตรวจทะเบียนใหม่ทุก 30 วัน
    setPrivate(on) {
      if (on) { localStorage.setItem(PRIVATE, Drive.owner); localStorage.setItem(UNTIL, Date.now() + 30 * 864e5); }
      else { localStorage.removeItem(PRIVATE); localStorage.removeItem(UNTIL); }
    },
    get verified() { return verified; },
    get person() { return person; },
    signInButton,
    get googleName() { return googleName; },
    sync, merge,
    // ย้ายโฟลเดอร์ของแอปทั้งหมดไปถังขยะ
    async clear() {
      if (!Drive.ready) await connect();
      const root = (await listAll()).find(f => f.appProperties?.acadeva === 'root');
      if (root) await call(`${API}files/${root.id}`, json('PATCH', { trashed: true }));
    },
    forget() { token = verified = ''; person = null; unlocked = false; for (const k of [OWNER, PRIVATE, UNTIL]) localStorage.removeItem(k); },
  };
})();

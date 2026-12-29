// หน้าจอทั้งหมดของแอป
(function () {
  const $ = id => document.getElementById(id);
  // ทุกข้อของทั้งสองสถานภาพ เรียงให้ใช้ลำดับเดียวกันได้ทั้งคู่
  const ALL = [...KPIS.filter(k => k.part === 1), ...HEAD_KPIS, ...KPIS.filter(k => k.part > 1)];
  const kpi = code => ALL.find(k => k.code === code);
  const order = code => ALL.findIndex(k => k.code === code);
  const inClaude = !!window.claude?.use;
  const aiOn = window.AI_ENABLED === true;

  // สร้าง element โดยใส่ข้อความเป็นข้อความล้วนเสมอ
  function h(tag, props, ...kids) {
    const [name, ...cls] = tag.split('.');
    const e = document.createElement(name);
    if (cls.length) e.className = cls.join(' ');
    if (name === 'button') e.type = 'button';
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && k !== 'list' && k !== 'rows') e[k] = v; else e.setAttribute(k, v);
    }
    e.append(...kids.flat(9).filter(x => x != null && x !== false && x !== ''));
    return e;
  }

  function icon(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name];        // ข้อความคงที่จาก icons.js เท่านั้น
    return s;
  }

  const title = (ic, text, c = '') => h('h2.ttl', null, h('span.chip' + (c && '.' + c), null, icon(ic)), text);
  const banner = () => h('div.banner', null, h('img', { src: 'logo.png', alt: 'ตราคณะบริหารธุรกิจ' }), h('div', null, h('b', null, 'BA Folio'), h('span', null, 'แฟ้มผลงานอาจารย์ คณะบริหารธุรกิจ มทร.รัตนโกสินทร์')));

  /* ---------- วันที่และรอบ ---------- */
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  window.thaiDate = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y + 543}`; };
  const periodOf = p => { const [y, r] = p.split('-').map(Number); return { y, r }; };
  window.periodLine = p => { const { y, r } = periodOf(p);
    return `รอบที่ ${r}  ปีงบประมาณ ${y}  (${r === 1 ? `1 ตุลาคม ${y - 1} – 31 มีนาคม ${y}` : `1 เมษายน ${y} – 30 กันยายน ${y}`})`; };
  const shortPeriod = p => { const { y, r } = periodOf(p); return `รอบ ${r}/${y}`; };
  const step = p => { const { y, r } = periodOf(p); return y * 2 + r; };
  // วันสุดท้ายของรอบ
  const periodEnd = p => { const { y, r } = periodOf(p); return r === 1 ? new Date(y - 543, 2, 31) : new Date(y - 543, 8, 30); };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function currentPeriod(d = new Date()) {
    const y = d.getFullYear() + 543, m = d.getMonth() + 1;
    return m >= 10 ? `${y + 1}-1` : m <= 3 ? `${y}-1` : `${y}-2`;
  }

  /* ---------- ข้อมูล ---------- */
  let store, tab = 'home', docs = {}, suggestions = {};
  let period = currentPeriod();
  const profile = () => { const p = docs.profile || {}; return p.major && Edpex.current(p.major) !== p.major ? { ...p, major: Edpex.current(p.major) } : p; };
  const allEvs = () => Object.entries(docs).filter(([k]) => k.startsWith('ev-')).map(([id, d]) => ({ id, ...d })).sort((a, b) => a.at - b.at);
  const evs = () => allEvs().filter(e => !e.trashed);
  const KEEP_DAYS = 30;                // วันที่เก็บในถังขยะก่อนลบจริง
  const inTrash = () => allEvs().filter(e => e.trashed);
  const current = () => evs().filter(e => e.periods.includes(period));
  const ROLES = { lecturer: 'อาจารย์ในสาขา', head: 'หัวหน้าสาขา' };
  const roleOf = (p = period) => docs['sel-' + p]?.role || 'lecturer';
  const isHead = () => roleOf() === 'head';
  const setOf = (p = period) => SETS[roleOf(p)];
  const FIELD = { lecturer: 'codes', head: 'head' };      // คะแนนของสองสถานภาพเก็บแยกกัน สลับไปมาแล้วไม่หาย
  const mustOf = role => Object.fromEntries(SETS[role].must.map(c => [c, {}]));
  const selOf = (p, role = roleOf(p)) => ({ ...mustOf(role), ...docs['sel-' + p]?.[FIELD[role]] });
  const sel = () => selOf(period);
  const inSet = (c, p = period) => setOf(p).kpis.some(k => k.code === c);
  const mine = ev => ev.kpis.filter(c => inSet(c));       // ข้อของสถานภาพรอบนี้
  // เลขข้อตามแบบฟอร์ม: ข้อ 2.2 ของหัวหน้าสาขาเรียง 2.2.1-2.2.4 และบอกเลขเดิมของตำแหน่งวิชาการ (วช.)
  const isPick = c => c[0] === '2';
  function short(code, s = sel(), role = roleOf()) {
    if (role !== 'head' || !isPick(code)) return code.replace(/^H/, '');
    const i = Object.keys(s).filter(isPick).sort((a, b) => order(a) - order(b)).indexOf(code);
    return i < 0 ? '2.2' : `2.2.${i + 1}`;
  }
  const label = (code, s = sel(), role = roleOf()) => role === 'head' && isPick(code) ? `${short(code, s, role)} (วช. ${code})` : code.replace(/^H/, '');
  const full = (code, s, role) => `${label(code, s, role)} ${kpi(code).name}`;
  const points = n => Math.round(n * 100) / 100;
  const inPart = (n, s = sel()) => Object.keys(s).filter(c => kpi(c)?.part === n).sort((a, b) => order(a) - order(b));
  // ข้อมูลผู้ประเมินและความเห็นของรอบนี้ ถ้ายังไม่กรอกใช้ชื่อผู้ประเมินจากรอบล่าสุดก่อนหน้า
  function formOf(p = period) {
    const last = Object.keys(docs).filter(k => k.startsWith('sel-') && step(k.slice(4)) < step(p) && docs[k].form?.evName && roleOf(k.slice(4)) === roleOf(p)).sort((a, b) => step(a.slice(4)) - step(b.slice(4))).pop();
    const { evName, evPos, evAff } = docs[last]?.form || {};
    return { evName, evPos, evAff, ...docs['sel-' + p]?.form };
  }
  const evOf = code => current().filter(e => e.kpis.includes(code));

  /* ---------- ประวัติการแก้ไข ---------- */
  const LOG_MAX = 500;
  let snaps = {}, quiet = false;       // snaps = ค่าที่บันทึกล่าสุด ไว้เทียบว่าแก้อะไร
  const snapAll = () => { snaps = Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])); };
  const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
  function changes(id, old, d) {
    if (id === 'profile') return [old ? 'แก้ข้อมูลเจ้าของแฟ้ม' : 'กรอกข้อมูลเจ้าของแฟ้ม'];
    if (id.startsWith('ev-')) {
      const name = `หลักฐาน "${d.title || 'ไม่มีชื่อ'}"`;
      if (!old) return [`เพิ่ม${name}`];
      if (d.trashed && !old.trashed) return [`ลบ${name} (ย้ายไปถังขยะ)`];
      if (!d.trashed && old.trashed) return [`กู้คืน${name}`];
      const what = [['title', 'ชื่อ'], ['date', 'วันที่'], ['kpis', `ตัวชี้วัดเป็น ${mine(d).map(c => label(c)).join(', ') || 'ยังไม่เลือก'}`], ['note', 'บันทึกเพิ่มเติม'], ['link', 'ลิงก์'], ['periods', 'รอบที่ใช้'], ['amount', 'จำนวนเงิน'], ['team', 'ผู้ร่วมผลงาน'], ['ref', 'เลขอ้างอิง'], ['impact', 'ผลที่เกิดขึ้น']]
        .filter(([k]) => !same(old[k], d[k])).map(([, label]) => label);
      const files = x => x.files.map(f => [f.id, f.range || '']);
      if (!same(files(old), files(d))) what.push('ไฟล์แนบหรือหน้าที่พิมพ์');
      return what.length ? [`แก้${name}: ${what.join(', ')}`] : [];
    }
    if (!id.startsWith('sel-')) return [];
    const out = [], round = shortPeriod(id.slice(4)), role = d.role || 'lecturer', base = mustOf(role);
    const a = { ...base, ...old?.[FIELD[role]] }, b = { ...base, ...d[FIELD[role]] };
    if (d.role && d.role !== old?.role) out.push(`${round}: เลือกสถานภาพ ${ROLES[d.role]}`);
    for (const c of Object.keys({ ...a, ...b })) {
      const no = label(c, b[c] ? b : a, role);
      if (!a[c]) out.push(`${round}: เลือกตัวชี้วัด ${no}`);
      else if (!b[c]) out.push(`${round}: เอาตัวชี้วัด ${no} ออก`);
      const was = a[c]?.level, now = b[c]?.level;
      if (b[c] && !same(was, now)) out.push(`${round}: ให้คะแนนข้อ ${no} ${now ? `ระดับ ${now}` : 'ว่าง'}${was ? ` (เดิมระดับ ${was})` : ''}`);
      else if (a[c] && b[c] && !same(a[c], b[c])) out.push(`${round}: แก้รายละเอียดข้อ ${no}`);
    }
    if (!same(old?.form, d.form)) out.push(`${round}: แก้ข้อมูลผู้ประเมินหรือความเห็น`);
    return out;
  }
  // บันทึกประวัติไม่สำเร็จต้องไม่ทำให้งานหลักล้ม
  async function note(texts) {
    if (quiet || !texts.length) return;
    const items = [...(docs.log?.items || [])], now = Date.now();
    for (const text of texts) {
      const last = items[items.length - 1];
      if (last?.text === text && now - last.t < 6e4) last.t = now; else items.push({ t: now, text });
    }
    const d = { items: items.slice(-LOG_MAX), mod: now };
    docs.log = d;
    try { await store.putDoc('log', d); } catch (e) { console.error(e); }
  }
  const lastSaved = () => Math.max(0, ...Object.values(docs).map(d => d.mod || 0));
  const when = t => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  function showLog() {
    const items = [...(docs.log?.items || [])].reverse();
    sheet('dlg', 'ประวัติการแก้ไข', [
      h('p.muted', null, `ใหม่สุดอยู่บน เก็บในแฟ้มนี้และรวมในไฟล์สำรอง ไม่เกิน ${LOG_MAX} รายการ`),
      items.length ? h('ul.log', null, items.map(i => h('li', null, h('small.muted', null, when(i.t)), h('div', null, i.text))))
        : h('p', null, 'ยังไม่มีรายการ ประวัติเริ่มเก็บตั้งแต่การแก้ไขครั้งถัดไป'),
    ]);
  }
  const savedLine = () => lastSaved() > 0 && h('div.row.between.saved', null, h('span.muted', null, `บันทึกล่าสุด ${when(lastSaved())}`), h('button.link', { onclick: showLog }, 'ดูประวัติการแก้ไข'));

  async function save(id, d) {
    d = { ...d, mod: Date.now() };
    try {
      await store.putDoc(id, d);
      const texts = changes(id, snaps[id] && JSON.parse(snaps[id]), d);
      docs[id] = d; snaps[id] = JSON.stringify(d); await note(texts); changed(); return true;
    }
    catch (e) { console.error(e); toast('บันทึกไม่สำเร็จ พื้นที่เก็บอาจเต็มหรือเชื่อมต่อไม่ได้ ข้อมูลเดิมยังอยู่'); return false; }
  }
  // จดรายการที่ลบ เพื่อให้สำเนาใน Drive และเครื่องอื่นลบตาม
  async function bury(ids) {
    const d = { ids: { ...(docs.dead?.ids || {}) } }, t = Date.now();
    for (const i of ids) d.ids[i] = t;
    await store.putDoc('dead', d); docs.dead = d; changed();
  }
  const dropFile = async id => { await bury([id]); await store.delFile(id).catch(() => {}); };

  /* ---------- Google Drive ---------- */
  let me = '';                                 // รหัสแฟ้มของอาจารย์ที่เปิดอยู่
  const SAFE = 'acadeva-last-safe-copy';     // เวลาที่มีสำเนานอกเครื่องล่าสุด
  const safeKey = () => me ? `${SAFE}-${me}` : SAFE;
  const lastSafe = () => +(localStorage.getItem(safeKey()) || 0);
  // หลักฐานที่ยังไม่มีสำเนานอกเครื่องนี้
  const unsafe = () => inClaude ? [] : evs().filter(e => (e.mod || e.at) > lastSafe());
  let dirty = false, syncing = false, syncTimer;
  function changed() {
    if (!Drive.on) return;
    dirty = true; clearTimeout(syncTimer);
    if (Drive.ready) syncTimer = setTimeout(() => { if (!$('dlg').open) sync().catch(e => toast(e.message)); else changed(); }, 4000);
  }
  async function sync(say) {
    if (syncing) return;
    syncing = true; dirty = false;
    try {
      const merged = await Drive.sync({ docs: () => docs, store, folderName: e => shortPeriod(e.periods[0]).replace('/', '-'),
        fileName: (e, i) => `${mine(e)[0] ? label(mine(e)[0]) : 'รอเลือก'} ${e.title}${e.files.length > 1 ? ` (${i + 1})` : ''}.${e.files[i].type === 'pdf' ? 'pdf' : 'jpg'}` }, say);
      // ระหว่างซิงก์ผู้ใช้อาจแก้ต่อ จึงรวมกับข้อมูลล่าสุดอีกครั้งก่อนเขียนลงเครื่อง
      const next = Drive.merge(docs, merged);
      for (const [id, d] of Object.entries(next)) if (docs[id] !== d) await store.putDoc(id, d);
      for (const id of Object.keys(docs)) if (!next[id]) { for (const f of docs[id].files || []) await store.delFile(f.id).catch(() => {}); await store.delDoc(id); }
      docs = next; snapAll();
      localStorage.setItem(safeKey(), Date.now());
      if (!$('dlg').open) render();
    } catch (e) { dirty = true; throw e; }
    finally { syncing = false; }
  }
  const driveButton = cls => h('button.' + cls, { onclick: e => busy(e.target, 'กำลังเก็บลง Drive', async say => { await sync(say); toast('เก็บลง Google Drive ของคุณแล้ว'); }) },
    !Drive.owner ? 'เก็บลง Google Drive ของคุณ' : Drive.ready ? 'ซิงก์ Drive ตอนนี้' : 'เชื่อม Google Drive ต่อ');

  const saveSel = codes => save('sel-' + period, { codes: {}, ...docs['sel-' + period], [FIELD[roleOf()]]: codes });
  const saveForm = form => save('sel-' + period, { codes: {}, ...docs['sel-' + period], form });
  const saveEv = ({ id, ...d }) => save(id, d);

  // เลือกข้อนี้เพิ่มได้ไหมตามกติกาแต่ละส่วน -> null หรือเหตุผล
  function blocked(code, s = sel()) {
    if (s[code]) return null;
    const n = kpi(code).part, have = inPart(n, s);
    if (n === 1 && !isHead()) {
      const side = code.slice(0, 3), same = have.find(c => c.startsWith(side + '.'));
      return same ? `ด้าน ${side} เลือกข้อ ${same} ไว้แล้ว` : null;
    }
    const max = setOf().parts[n].count;
    return have.length >= max ? `ส่วนที่ ${n} เลือกครบ ${max} ข้อแล้ว` : null;
  }
  async function assign(ev, kpis) {
    const s = sel(), added = [], stuck = [];
    for (const c of kpis) if (!s[c]) { const why = blocked(c, s); if (why) stuck.push(`${label(c, s)} (${why})`); else { s[c] = {}; added.push(c); } }
    // ข้อของอีกสถานภาพที่เลือกไว้ในรอบอื่นคงอยู่ตามเดิม
    const other = (docs[ev.id]?.kpis || ev.kpis).filter(c => !inSet(c));
    if (!await saveEv({ ...ev, kpis: [...kpis, ...other] })) return false;
    if (added.length) await saveSel(s);
    toast(stuck.length ? `บันทึกแล้ว แต่ข้อ ${stuck.join(', ')} จะยังไม่ถูกพิมพ์จนกว่าจะสลับในหน้าตัวชี้วัด`
      : kpis.length ? `บันทึกเข้าข้อ ${kpis.map(c => label(c, s)).join(', ')} แล้ว` : 'บันทึกแล้ว');
    return true;
  }
  // ลบ = ย้ายไปถังขยะก่อน กู้คืนได้ภายใน KEEP_DAYS วัน
  async function trashEv(ev) {
    if (!await saveEv({ ...docs[ev.id], id: ev.id, trashed: Date.now() })) return false;
    delete suggestions[ev.id]; toast(`ย้ายไปถังขยะแล้ว กู้คืนได้ภายใน ${KEEP_DAYS} วัน`);
    return true;
  }
  const untrash = ({ trashed, ...ev }) => saveEv(ev);
  async function removeEv(ev) {
    try {
      await bury([ev.id, ...ev.files.map(f => f.id)]);
      await store.delDoc(ev.id); delete docs[ev.id]; delete suggestions[ev.id];
      for (const f of ev.files) await store.delFile(f.id).catch(() => {});
      await note([`ลบหลักฐาน "${ev.title || 'ไม่มีชื่อ'}" ถาวร`]);
      toast('ลบถาวรแล้ว');
      return true;
    } catch { toast('ลบไม่สำเร็จ ลองใหม่อีกครั้ง'); }
  }

  async function purge() {
    for (const e of inTrash()) if (Date.now() - e.trashed > KEEP_DAYS * 864e5) await removeEv(e);
  }

  // ลบทั้งรอบ: หลักฐานที่ใช้ในรอบอื่นด้วยจะยังอยู่ในรอบนั้น
  async function removeRound(p) {
    for (const e of evs().filter(e => e.periods.includes(p))) {
      if (e.periods.length > 1) await saveEv({ ...e, periods: e.periods.filter(x => x !== p) });
      else if (!await trashEv(e)) return;
    }
    if (docs['sel-' + p]) { await bury(['sel-' + p]); await store.delDoc('sel-' + p); delete docs['sel-' + p]; delete snaps['sel-' + p]; }
    await note([`ลบ${shortPeriod(p)}`]);
    toast(`ลบ${shortPeriod(p)} แล้ว หลักฐานอยู่ในถังขยะ ${KEEP_DAYS} วัน`);
  }
  async function removeAll() {
    if (Drive.on && Drive.owner) await Drive.clear();
    await wipeDevice(); toast('ล้างข้อมูลทั้งหมดแล้ว');
  }
  async function wipeDevice() {
    for (const e of allEvs()) for (const f of e.files) await store.delFile(f.id).catch(() => {});
    for (const id of Object.keys(docs)) await store.delDoc(id);
    docs = {}; snaps = {}; suggestions = {}; talk = []; draft = ''; Drive.forget(); AI.setKey(''); localStorage.removeItem(safeKey()); clearTimeout(syncTimer); dirty = false; tab = 'home';
  }

  /* ---------- กล่องโต้ตอบ ---------- */
  let toastTimer;
  function toast(t) {
    const e = $('toast'), open = [$('dlg2'), $('dlg')].find(d => d.open);
    (open || document.body).append(e);
    e.textContent = t; e.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.hidden = true; }, 5000);
  }
  function sheet(id, title, body, foot, { full, onclose, guard, closeText = 'ปิด' } = {}) {
    const d = $(id);
    d.className = full ? 'full' : '';
    guard ? d.dataset.edit = '1' : delete d.dataset.edit;
    const close = () => d.close();
    d.replaceChildren(h('div.sheet', { role: 'document' },
      h('header', null, h('h2', { id: id + '-t' }, title), h('button.link', { onclick: async () => { if (!guard || await guard()) close(); } }, closeText)), h('div', null, body), foot && h('footer', null, foot)));
    d.setAttribute('aria-labelledby', id + '-t');
    d.oncancel = e => { if (e.target === d && guard) { e.preventDefault(); guard().then(ok => ok && close()); } };   // ปุ่มย้อนกลับหรือ Esc
    d.onclose = () => { if ($('toast').parentElement === d) document.body.append($('toast')); onclose?.(); };
    if (!d.open) d.showModal();
    d.querySelector('.sheet > div').scrollTop = 0;
    return close;
  }
  const confirmBox = (title, text, yes) => new Promise(ok => {
    let answer = false;
    const close = sheet('dlg2', title, h('p', null, text), [
      h('button.btn', { onclick: () => close() }, 'ยกเลิก'),
      h('button.btn.danger', { onclick: () => { answer = true; close(); } }, yes)], { onclose: () => ok(answer) });
  });
  // เตือนก่อนทิ้งสิ่งที่กรอกไว้: snap() คืนค่าปัจจุบันของฟอร์ม
  const guardOf = snap => { const start = snap(); return async () => snap() === start || confirmBox('ยังไม่ได้บันทึก', 'สิ่งที่แก้หรือไฟล์ที่เพิ่งแนบในหน้านี้จะหายไป', 'ปิดโดยไม่บันทึก'); };
  const askDelete = async ev => {
    if (!await confirmBox('ลบหลักฐานนี้?', `"${ev.title}" จะย้ายไปถังขยะ กู้คืนได้ภายใน ${KEEP_DAYS} วัน`, 'ลบ')) return false;
    const ok = await trashEv(ev); render(); return ok;
  };
  async function busy(btn, label, fn) {
    btn = btn.closest('button'); const old = [...btn.childNodes]; btn.disabled = true; btn.textContent = label;
    try { return await fn(t => { btn.textContent = t; }); }
    catch (e) { console.error(e); toast(e.message || 'ทำไม่สำเร็จ ลองใหม่อีกครั้ง'); }
    finally { btn.disabled = false; btn.replaceChildren(...old); }
  }

  /* ---------- เพิ่มไฟล์ ---------- */
  function chooseFiles(opts, cb) {
    const i = h('input', { type: 'file', ...opts, style: 'display:none', onchange: () => { const f = [...i.files]; i.remove(); if (f.length) cb(f); } });
    if (opts.camera) { i.setAttribute('capture', 'environment'); i.accept = 'image/*'; }
    document.body.append(i); i.click();
  }
  async function storeFile(file) {
    const p = await Files.prepare(file);
    return { id: await store.putFile(p.blob), name: file.name, type: p.type, pages: p.pages, thumb: p.thumb };
  }
  const niceName = n => /^(img|dsc|image|photo|scan|pxl|line|\d|[0-9a-f-]{20,})[\w\s.()-]*$/i.test(n.replace(/\.\w+$/, '')) ? '' : n.replace(/\.\w+$/, '').replace(/_+/g, ' ');
  const newEv = files => ({ id: 'ev-' + crypto.randomUUID(), title: niceName(files[0]?.name || '') || 'ยังไม่ได้ตั้งชื่อ',
    auto: true, date: '', note: '', link: '', files, kpis: [], periods: [period], at: Date.now() });

  async function addFiles(list) {
    let together = false;
    if (list.length > 1) {
      together = await new Promise(ok => {
        let a = null;
        const close = sheet('dlg', `เลือกมา ${list.length} ไฟล์`, h('div.pick', null,
          h('button.opt', { onclick: () => { a = false; close(); } }, h('b', null, 'คนละกิจกรรม'), h('small', null, 'แยกเป็นหลักฐานไฟล์ละ 1 รายการ แล้วเลือกตัวชี้วัดทีละรายการ')),
          h('button.opt', { onclick: () => { a = true; close(); } }, h('b', null, 'กิจกรรมเดียวกัน'), h('small', null, 'รวมเป็นหลักฐาน 1 รายการที่มีหลายหน้า'))), null, { onclose: () => ok(a) });
      });
      if (together === null) return;
    }
    const made = [], fails = [];
    const files = [];
    for (const [i, f] of list.entries()) {
      toast(`กำลังเก็บไฟล์ ${i + 1}/${list.length}`);
      try {
        const s = await storeFile(f);
        if (together) files.push(s); else { const e = newEv([s]); if (await saveEv(e)) made.push(e); }
      } catch (e) { console.error(e); fails.push(`${f.name}: ${e.message || 'เก็บไฟล์ไม่สำเร็จ'}`); }
    }
    if (files.length) { const e = newEv(files); if (await saveEv(e)) made.push(e); }
    tab = 'ev'; render();
    if (fails.length) sheet('dlg', 'บางไฟล์เก็บไม่ได้', h('ul', null, fails.map(t => h('li', null, t))));
    else toast(`เก็บแล้ว ${made.length} รายการ`);
    if (AI.kind !== 'none' && !fails.length) await suggestMany(made);
    else if (AI.kind === 'none') await suggestMany(made);
  }

  // วางภาพหน้าจอ (Ctrl+V / ⌘V) หรือลากไฟล์มาวาง: ถ้าเปิดหน้าแก้หลักฐานอยู่จะแนบเข้ารายการนั้น
  let attach = null;
  function takeFiles(e, data) {
    const files = [...(data?.files || [])].filter(f => /^image\/|pdf$/.test(f.type));
    if (!files.length || !store || $('tabs').hidden) return;
    if ($('dlg').open && !attach) return;
    e.preventDefault(); (attach || addFiles)(files);
  }
  addEventListener('paste', e => takeFiles(e, e.clipboardData));
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); takeFiles(e, e.dataTransfer); });

  /* ---------- AI ---------- */
  const READ_MAX = 60;                 // จำนวนหน้าสูงสุดที่ให้ AI ไล่หาชื่อต่อไฟล์
  // หาชื่อเจ้าของแฟ้มใน PDF หลายหน้า เช่น คำสั่งแต่งตั้ง -> {pages, role, checked, total}
  async function findMe(f, blob, say) {
    const name = `${profile().first} ${profile().last}`;
    let pages = await Files.findText(blob, name).catch(() => []), role = '', checked = f.pages;
    const size = AI.kind === 'none' ? 0 : await AI.batch();
    if (pages.length && size) role = (await AI.findName(name, (await Files.pageImages({ ...f, range: pages.slice(0, size).join(',') }, blob, { max: 1500 })).map(p => p.blob))).role;
    else if (!pages.length) {
      if (!size) return { pages, role, checked: 0, total: f.pages };
      checked = Math.min(f.pages, READ_MAX);
      for (let a = 1; a <= checked; a += size) {
        const z = Math.min(a + size - 1, checked);
        say?.(`AI กำลังหาชื่อคุณ หน้า ${a}-${z} จาก ${f.pages}`);
        const r = await AI.findName(name, (await Files.pageImages({ ...f, range: `${a}-${z}` }, blob, { max: 1500 })).map(p => p.blob));
        pages.push(...r.pages.map(n => n + a)); role ||= r.role;
      }
    }
    return { pages, role, checked, total: f.pages };
  }
  // หน้าที่ควรพิมพ์: หน้าแรก หน้าที่มีชื่อ และหน้าสุดท้าย (ลงนาม)
  const usefulPages = (f, pages) => [...new Set([1, ...pages, f.pages])].sort((a, b) => a - b).join(',');
  async function suggest(ev, say) {
    const images = [], found = [];
    let me = null;
    for (const f of ev.files.slice(0, 3)) {
      const long = f.type === 'pdf' && f.pages > 2 && !f.range;
      if (AI.kind === 'none' && !long) continue;
      const blob = await store.getFile(f.id);
      if (!blob) continue;
      let range = f.range;
      if (long) {
        const r = await findMe(f, blob, say);
        found.push({ id: f.id, ...r });
        if (r.pages.length) { range = usefulPages({ pages: r.pages[0] }, r.pages); me ||= { name: `${profile().first} ${profile().last}`, role: r.role }; }
      }
      if (AI.kind !== 'none') images.push(...(await Files.pageImages({ ...f, range }, blob, { max: 1200, limit: 2 })).map(p => p.blob));
    }
    return { ...await AI.suggest({ ...ev, me }, images), found };
  }
  const applyFound = (files, found = []) => files.map(f => { const r = found.find(x => x.id === f.id && x.pages.length); return r && !f.range ? { ...f, range: usefulPages(f, r.pages) } : f; });
  const foundText = s => (s?.found || []).map(r => r.pages.length
    ? h('p.found', null, icon('circle-check'), `พบชื่อคุณในหน้า ${r.pages.join(', ')}${r.role ? ` บทบาท: ${r.role}` : ''} ตั้งให้พิมพ์หน้าแรก หน้าที่มีชื่อ และหน้าสุดท้ายแล้ว`)
    : h('p.warn', null, r.checked ? `ไม่พบชื่อคุณใน ${r.checked} หน้า${r.checked < r.total ? `แรก จาก ${r.total} หน้า` : ''} กรุณาตรวจว่าเป็นคำสั่งของคุณ` : aiOn ? 'ไฟล์นี้เป็นภาพสแกน ต้องเชื่อม AI ก่อนจึงจะค้นชื่อคุณได้' : 'ไฟล์นี้เป็นภาพสแกน ค้นชื่อคุณอัตโนมัติไม่ได้ ระบุหน้าที่จะพิมพ์ในช่อง "พิมพ์เฉพาะหน้า"'));
  let running = false;
  async function suggestMany(list) {
    if (running) return;
    running = true;
    try {
      for (const e of list) {
        suggestions[e.id] = { loading: true }; render();
        try {
          const s = suggestions[e.id] = await suggest(e, t => { suggestions[e.id] = { loading: true, say: t }; render(); });
          let now = docs[e.id];
          if (now && s.found.some(r => r.pages.length)) { const role = s.found.find(r => r.role)?.role; await save(e.id, { ...now, files: applyFound(now.files, s.found), note: now.note || (role ? `บทบาท: ${role}` : '') }); now = docs[e.id]; }
          // เติมชื่อและวันที่ให้เฉพาะที่ผู้ใช้ยังไม่ได้พิมพ์เอง
          if (now?.auto && s.by !== 'keyword' && (s.title || s.date)) await save(e.id, { ...now, title: s.title || now.title, date: now.date || s.date });
        } catch (err) {
          // AI ใช้ไม่ได้: บอกสาเหตุ เสนอจากคำในชื่อแทน และให้เลือกเองต่อได้
          for (const x of list.slice(list.indexOf(e))) suggestions[x.id] = { ...AI.byKeyword(x), error: err.message };
          render(); toast(err.message); break;
        }
        render();
      }
    } finally { running = false; render(); }
  }
  const BY = { gemini: 'Gemini เสนอ', claude: 'Claude เสนอ', keyword: 'แนะนำจากคำในชื่อ' };
  // ปุ่มตัวเลือกตัวชี้วัด: chosen = Set
  function choices(s, chosen, onpick) {
    if (!s) return null;
    if (s.loading) return h('p.muted', { role: 'status' }, s.say || 'AI กำลังอ่านหลักฐาน');
    if (s.error) return h('div.pick', null, h('p.warn', null, s.error), h('p.muted', null, 'เลือกตัวชี้วัดเองได้ตามปกติ'), s.list?.length ? choices({ ...s, error: '' }, chosen, onpick) : null);
    if (!s.list.length) return h('p.muted', null, s.by === 'keyword' ? '' : 'AI ยังไม่แน่ใจว่าตรงกับข้อใด กรุณาเลือกเอง');
    return h('div.pick', null, h('p.muted', null, `${BY[s.by]} แตะข้อที่ใช่`), s.list.map(x => {
      const why = blocked(x.code);
      return h('button.opt', { 'aria-pressed': String(chosen.has(x.code)), onclick: () => onpick(x.code) },
        h('b', null, full(x.code)), x.reason && h('small', null, x.reason), why && h('small', null, `หมายเหตุ: ${why}`));
    }));
  }
  // เบราว์เซอร์ที่ซ้อนในแอปอื่น (LINE, Facebook ฯลฯ) มักลงชื่อเข้า Google ไม่ได้
  const embedded = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|; wv\)/.test(navigator.userAgent);
  // แสดงลิงก์ให้กดค้างคัดลอกได้เสมอ เพราะเบราว์เซอร์ซ้อนบางแอปปิดคลิปบอร์ด
  const copy = (url, label) => {
    const box = h('input', { type: 'text', readOnly: true, value: url, 'aria-label': label, onfocus: e => e.target.select() });
    const said = h('small', { role: 'status' });
    return h('div.copy', null, h('b', null, label), box, h('button.btn', { onclick: async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(url); ok = true; }
      catch { box.focus(); box.setSelectionRange(0, url.length); try { ok = document.execCommand('copy'); } catch { /* ให้คัดลอกเอง */ } }
      said.textContent = ok ? 'คัดลอกแล้ว เปิด Chrome หรือ Safari แล้ววางในช่องที่อยู่เว็บ' : 'คัดลอกไม่สำเร็จ ให้กดค้างที่ลิงก์ด้านบนแล้วเลือก "คัดลอก" หรือพิมพ์ตามในช่องที่อยู่เว็บ';
    } }, 'คัดลอก'), said);
  };
  // ปุ่มเปิดหน้าสร้างคีย์: บน Android สั่งเปิดด้วย Chrome โดยตรง เครื่องอื่นเปิดแท็บใหม่
  const KEY_URL = 'https://aistudio.google.com/apikey';
  // ปุ่มหลักเป็นลิงก์ปกติ ใช้ได้ทุกเบราว์เซอร์ ส่วน Chrome เป็นทางสำรองและต้องไม่เงียบเมื่อเปิดไม่ได้
  const openKeyPage = () => {
    const said = h('p.warn', { role: 'status', hidden: true });
    const say = text => { said.textContent = text; said.hidden = false; };
    const main = h('a.btn.main', { href: KEY_URL, target: '_blank', rel: 'noopener',
      onclick: () => say('สร้างและคัดลอกคีย์แล้ว กลับมาหน้านี้เพื่อวาง ถ้าหน้าไม่เปิดหรือ Google ขึ้นข้อผิดพลาด ให้ใช้ลิงก์คัดลอกด้านล่าง') }, 'เปิดหน้าสร้างคีย์');
    const chrome = /Android/.test(navigator.userAgent) && h('a', { href: `intent://aistudio.google.com/apikey#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(KEY_URL)};end`,
      onclick: () => setTimeout(() => { if (!document.hidden) say('เบราว์เซอร์นี้สั่งเปิด Chrome ไม่ได้ ให้คัดลอกลิงก์ด้านล่าง เปิดแอป Chrome เอง แล้ววาง') }, 1500) }, 'ลองเปิดด้วย Chrome');
    return [main, chrome, said].filter(Boolean);
  };
  const openOutside = () => h('div.note', null,
    h('p', null, h('b', null, embedded ? 'ตอนนี้เปิดอยู่ในแอปอื่น จะลงชื่อเข้า Google ไม่ได้' : 'ถ้าลงชื่อเข้า Google แล้วขึ้น "มีข้อผิดพลาด"')),
    h('p', null, 'ให้เปิดแอป Chrome หรือ Safari โดยตรง (ไม่ใช่เปิดจากใน LINE หรือแอปอื่น) แล้ววางลิงก์'),
    h('details', { open: embedded }, h('summary', null, 'คัดลอกลิงก์'), aiOn && copy(KEY_URL, 'ลิงก์หน้าสร้างคีย์'), copy(location.origin + location.pathname, 'ลิงก์แอปนี้')));
  // การ์ดเชื่อม AI ตอนเปิดแอป: ข้ามได้ และหายเมื่อเชื่อมแล้ว
  const SKIP = 'acadeva-ai-skip';
  const skipped = () => { try { return !!localStorage.getItem(SKIP); } catch { return false; } };
  const aiWelcome = () => aiOn && AI.kind === 'none' && !inClaude && !skipped() && h('section.card.welcome', null,
    title('sparkles', 'เชื่อม AI ช่วยเลือกตัวชี้วัด (ไม่บังคับ)', 'c3'),
    h('p', null, h('b', null, '1) '), 'เปิดหน้าสร้างคีย์ กด "Create API key" แล้วคัดลอก'),
    openKeyPage(), h('details', null, h('summary', null, 'เปิดไม่ได้? คัดลอกลิงก์ไปเปิดใน Chrome'), copy(KEY_URL, 'ลิงก์หน้าสร้างคีย์'), h('small', null, 'ไม่ต้องย้ายแอป สร้างคีย์ใน Chrome แล้วคัดลอกคีย์กลับมาวางที่นี่ ข้อมูลในแฟ้มยังอยู่')),
    h('p', null, h('b', null, '2) '), 'กลับมาที่นี่ แล้วกดปุ่มนี้'),
    h('button.btn.main', { onclick: e => busy(e.currentTarget, 'กำลังทดสอบคีย์', async () => {
      let k = '';
      try { k = AI.cleanKey(await navigator.clipboard.readText()); } catch { /* ไปวางเองในหน้าเชื่อม */ }
      if (!k) { aiSettings(); toast('วางอัตโนมัติไม่ได้ ให้กดค้างที่ช่องแล้วเลือก "วาง"'); return; }
      try { await AI.test(k); }
      catch (err) { if (err.status !== 429) { aiSettings(); toast(err.message); return; } }
      AI.setKey(k); render(); toast('เชื่อม Gemini แล้ว');
    }) }, 'วางคีย์และเชื่อม'),
    h('button.link', { onclick: () => { try { localStorage.setItem(SKIP, '1'); } catch { /* ปิดเฉพาะครั้งนี้ */ } render(); } }, 'ข้าม ไม่ใช้ AI ตอนนี้'));

  function aiSettings() {
    const input = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, value: AI.getKey(), placeholder: 'วาง API key ที่นี่' });
    const bad = h('p.warn', { role: 'alert', hidden: true });
    const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
    const close = sheet('dlg', 'เชื่อม Gemini ของคุณ', [
      h('p', null, 'ไม่เชื่อมก็ใช้แอปได้ครบ โดยเลือกตัวชี้วัดเอง Gemini แค่ช่วยเสนอข้อให้'),
      openKeyPage(),
      h('ol', null,
        h('li', null, 'กดปุ่มด้านบน หรือเปิด ', link('https://aistudio.google.com/apikey', 'aistudio.google.com/apikey'), ' ด้วย Chrome หรือ Safari'),
        h('li', null, 'เข้าด้วยบัญชี Google แล้วกดยอมรับข้อตกลง'),
        h('li', null, 'กด "Create API key" (สร้างคีย์) แล้วกดปุ่มคัดลอก'),
        h('li', null, 'กลับมาที่หน้านี้ วางในช่องด้านล่าง แล้วกด "บันทึกและทดสอบ"')),
      h('div.note', null, h('p', null, 'ถ้าเข้าด้วยอีเมลมหาวิทยาลัยแล้วขึ้นว่าไม่มีสิทธิ์ ให้ใช้ Gmail ส่วนตัวสร้างคีย์แทนได้ (การเข้าแอปกับคีย์ Gemini เป็นคนละบัญชีได้) หรือแจ้งผู้ดูแลระบบของมหาวิทยาลัยให้เปิด Google AI Studio')),
      openOutside(),
      h('button.btn', { onclick: async () => {
        let v = '';
        try { v = AI.cleanKey(await navigator.clipboard.readText()); } catch { /* เบราว์เซอร์ไม่ให้อ่านคลิปบอร์ด */ }
        bad.hidden = !!v; bad.textContent = v ? '' : 'วางอัตโนมัติไม่ได้ ให้กดค้างที่ช่อง Gemini API key ด้านล่างแล้วเลือก "วาง"';
        if (v) { input.value = v; toast('วางคีย์แล้ว กด "บันทึกและทดสอบ"'); } else input.focus();
      } }, 'วางคีย์ที่คัดลอกมา'),
      h('label.f', null, 'Gemini API key', input, h('small', null, 'เก็บในเครื่องนี้เท่านั้น อย่าใช้บนเครื่องสาธารณะ และอย่าส่งคีย์ให้ผู้อื่น')),
      bad,
      h('p.muted', null, 'รูปและเอกสารที่ให้ AI อ่านจะถูกส่งไปที่ Google แพ็กเกจฟรีอาจมีเจ้าหน้าที่ของ Google อ่านและนำไปพัฒนาบริการ จึงไม่ควรส่งเอกสารลับหรือข้อมูลส่วนบุคคลของนักศึกษา'),
      AI.getKey() && h('button.btn.danger', { onclick: () => { AI.setKey(''); close(); render(); toast('ลบคีย์ออกจากเครื่องแล้ว'); } }, 'ลบคีย์ออกจากเครื่องนี้'),
    ], [h('button.btn.main', { onclick: ev => busy(ev.target, 'กำลังทดสอบคีย์', async () => {
      const k = AI.cleanKey(input.value);
      bad.hidden = true;
      try {
        if (!k) throw new Error('กรุณาวาง API key ก่อน');
        await AI.test(k);
      } catch (e) {
        // โควตาเต็มแปลว่าคีย์ใช้ได้ จึงบันทึกไว้
        if (e.status !== 429) { bad.textContent = e.message; bad.hidden = false; bad.scrollIntoView({ block: 'center' }); return; }
      }
      AI.setKey(k); close(); render(); toast('เชื่อม Gemini แล้ว');
    }) }, 'บันทึกและทดสอบ')]);
  }

  /* ---------- หน้าหลักฐาน ---------- */
  const thumb = ev => { const f = ev.files[0]; return f?.thumb ? h('img.thumb', { src: f.thumb, alt: '' }) : h('span.thumb', null, 'ลิงก์'); };
  const evMeta = ev => [ev.date && thaiDate(ev.date), ev.files.length > 1 ? `${ev.files.length} ไฟล์` : ev.files[0]?.type === 'pdf' && `PDF ${ev.files[0].pages} หน้า`].filter(Boolean).join(' · ');
  const evCard = (ev, extra) => h('article.card', { 'data-ev': ev.id },
    h('div.ev', null, thumb(ev), h('div', null, h('h3', null, ev.title), h('p.muted', null, evMeta(ev)),
      mine(ev).length > 1 && h('p.warn', null, `อยู่ใน ${mine(ev).length} ข้อ: ${mine(ev).map(c => label(c)).join(', ')}`))), extra,
    h('div.row.fill', null, h('button.btn.small', { onclick: () => editEv(ev) }, 'ดู / แก้ไข'), h('button.btn.small.danger', { onclick: () => askDelete(ev) }, 'ลบ')));

  function viewEv() {
    const all = current(), waiting = all.filter(e => !mine(e).length), s = sel();
    const old = evs().filter(e => !e.periods.includes(period) && e.kpis.some(c => {
      const last = Math.max(...e.periods.map(step)), first = Math.min(...e.periods.map(step));
      return step(period) > last && step(period) - first < kpi(c).rounds; }));
    const codes = [...new Set(all.flatMap(mine))].sort((a, b) => order(a) - order(b));
    return [
      h('section.add', { 'aria-label': 'เพิ่มหลักฐาน' },
        h('div.row.fill', null, h('button.btn.main', { onclick: () => chooseFiles({ camera: true }, addFiles) }, icon('camera'), 'ถ่ายรูป'),
          h('button.btn.main', { onclick: () => chooseFiles({ multiple: true, accept: 'image/*,application/pdf,.pdf' }, addFiles) }, icon('image-plus'), 'เลือกรูปหรือ PDF')),
        h('p.muted.wide', null, 'บนคอมพิวเตอร์ลากไฟล์มาวาง หรือวางภาพหน้าจอด้วย Ctrl+V / ⌘V ได้'),
        h('div.row.between', null, h('button.link', { onclick: () => editEv({ ...newEv([]), title: '' }) }, 'เพิ่มเป็นลิงก์'),
          aiOn && !inClaude && h('button.link', { onclick: aiSettings }, AI.kind === 'gemini' ? 'ตั้งค่า Gemini' : 'เชื่อม Gemini ของคุณ')),
        Drive.on && (Drive.ready ? h('p.muted', null, `เก็บใน Google Drive ของ ${Drive.owner}`) : h('div.row.between', null,
          h('span.muted', null, Drive.owner ? 'ยังไม่ได้ซิงก์กับ Drive ในครั้งนี้' : 'ตอนนี้เก็บในเครื่องนี้เท่านั้น'), driveButton('link')))),
      waiting.length > 0 && h('section.group', null,
        h('div.row.between', null, h('h2', null, `รอเลือกตัวชี้วัด ${waiting.length} รายการ`),
          AI.kind !== 'none' && h('button.link', { disabled: running, onclick: () => suggestMany(waiting) }, running ? 'AI กำลังอ่าน' : 'ให้ AI ช่วยเลือก')),
        waiting.map(e => evCard(e, h('div.pick', null, foundText(suggestions[e.id]), choices(suggestions[e.id] || (!aiOn && AI.byKeyword(e)), new Set(), async c => { await assign(e, [c]); render(); }),
          h('button.link', { onclick: () => pickKpi([], async c => { await assign(e, c); render(); }) }, 'เลือกตัวชี้วัดเอง'))))),
      all.length > 6 && h('input.search', { type: 'search', placeholder: 'ค้นหาหลักฐาน', 'aria-label': 'ค้นหาหลักฐาน', oninput: e => {
        const t = e.target.value.trim().toLowerCase();
        for (const g of document.querySelectorAll('main .ev-group')) {
          for (const a of g.querySelectorAll('article')) a.hidden = !!t && !`${g.firstChild.textContent} ${a.textContent}`.toLowerCase().includes(t);
          g.hidden = !g.querySelector('article:not([hidden])');
        }
      } }),
      codes.map(c => h('section.group.ev-group', null, h('h2', null, full(c)),
        !s[c] && h('p.warn', null, 'ข้อนี้ยังไม่ได้เลือกใช้ในรอบนี้ หลักฐานจะไม่ถูกพิมพ์'), evOf(c).map(e => evCard(e)))),
      !all.length && h('div.card', null, title('camera', 'เริ่มจากถ่ายรูปหลักฐานสักชิ้น', 'c2'),
        h('p.muted', null, 'เช่น คำสั่งแต่งตั้ง เกียรติบัตร หรือรูปกิจกรรม เลือกหลายรูปพร้อมกันได้ แล้วเลือกตัวชี้วัดทีหลัง')),
      old.length > 0 && h('section.group', null, h('h2', null, 'จากรอบก่อนที่ยังใช้ได้'),
        old.map(e => h('article.card', null, h('div.ev', null, thumb(e), h('div', null, h('h3', null, e.title), h('p.muted', null, `ข้อ ${e.kpis.map(c => label(c, {}, inSet(c, e.periods.at(-1)) ? roleOf(e.periods.at(-1)) : 'lecturer')).join(', ')} · ${e.periods.map(shortPeriod).join(', ')}`))),
          h('button.btn.small', { onclick: async () => { await assign({ ...e, periods: [...e.periods, period] }, mine(e)); render(); } }, 'ใช้ในรอบนี้ด้วย')))),
      inTrash().length > 0 && h('details.card', null, h('summary', null, `ถังขยะ ${inTrash().length} รายการ`), h('div.group', null, inTrash().map(e => h('article', null, h('div.ev', null, thumb(e), h('div', null, h('h3', null, e.title),
        h('p.muted', null, `ลบถาวรในอีก ${Math.max(1, KEEP_DAYS - Math.floor((Date.now() - e.trashed) / 864e5))} วัน`))),
        h('div.row.fill', null, h('button.btn.small', { onclick: async () => { if (await untrash(e)) { render(); toast('กู้คืนแล้ว'); } } }, 'กู้คืน'),
          h('button.btn.small.danger', { onclick: async () => { if (await confirmBox('ลบถาวร?', `"${e.title}" จะกู้คืนไม่ได้อีก`, 'ลบถาวร')) { await removeEv(e); render(); } } }, 'ลบถาวร')))))),
    ];
  }

  function pickKpi(start, done) {
    const chosen = new Set(start), box = h('div.group'), q = h('input.search', { type: 'search', placeholder: 'ค้นหา เช่น วิทยากร หรือ 2.1.3', 'aria-label': 'ค้นหาตัวชี้วัด', oninput: draw });
    function draw() {
      const t = q.value.trim().toLowerCase();
      box.replaceChildren(...[1, 2, 3, 4].map(n => {
        const list = setOf().kpis.filter(k => k.part === n && (!t || `${label(k.code)} ${k.name} ${k.need}`.toLowerCase().includes(t)));
        return list.length ? h('section.pick', null, h('h3', null, `ส่วนที่ ${n} ${setOf().parts[n].short}`), list.map(k => {
          const why = blocked(k.code);
          return h('button.opt', { 'aria-pressed': String(chosen.has(k.code)), onclick: e => { chosen.has(k.code) ? chosen.delete(k.code) : chosen.add(k.code); e.currentTarget.setAttribute('aria-pressed', String(chosen.has(k.code))); } },
            h('b', null, full(k.code)), h('small', null, `หลักฐาน: ${k.need}`), why && h('small', null, `หมายเหตุ: ${why}`));
        })) : '';
      }));
      if (!box.textContent) box.append(h('p.muted', null, 'ไม่พบตัวชี้วัดที่ค้นหา'));
    }
    draw();
    const close = sheet('dlg2', 'เลือกตัวชี้วัด', [q, box], [h('button.btn.main', { onclick: () => { close(); done([...chosen].sort((a, b) => order(a) - order(b))); } }, 'ใช้ข้อที่เลือก')], { full: true });
  }

  /* ---------- แก้ไขหลักฐาน ---------- */
  function editEv(src) {
    const isNew = !docs[src.id], ev = { ...structuredClone(src), kpis: mine(src) }, added = [], removed = [];
    let sug = suggestions[ev.id], saved = false;
    const title = h('input', { value: ev.title === 'ยังไม่ได้ตั้งชื่อ' ? '' : ev.title, placeholder: 'เช่น วิทยากรอบรมการเขียนบทความวิจัย', maxLength: 200 });
    const date = h('input', { type: 'date', value: ev.date });
    const note = h('textarea', { value: ev.note, maxLength: 600 });
    const link = h('input', { type: 'url', inputMode: 'url', value: ev.link, placeholder: 'https://' });
    const files = h('div.files'), picks = h('div.pick');
    // ช่องเสริมสำหรับ EdPEx ไม่บังคับ
    const amount = h('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: ev.amount ?? '' });
    const team = h('input', { value: ev.team || '', maxLength: 300, placeholder: 'เช่น ชื่อ นามสกุล, ชื่อ นามสกุล' });
    const ref = h('input', { value: ev.ref || '', maxLength: 200, placeholder: 'เช่น DOI เลขที่คำสั่ง หรือเลขสัญญาทุน' });
    const impact = h('textarea', { value: ev.impact || '', maxLength: 600, placeholder: 'เช่น ผู้รับบริการ 40 คน หรือนำไปใช้ในรายวิชา' });
    const extra = () => [amount.value, team.value.trim(), ref.value.trim(), impact.value.trim()];
    const read = () => {
      const [a, m, r, im] = extra();
      return Object.assign(ev, { title: title.value.trim(), date: date.value, note: note.value.trim(), link: link.value.trim(), amount: a === '' ? undefined : Number(a), team: m || undefined, ref: r || undefined, impact: im || undefined });
    };

    async function addHere(l) {
      for (const f of l) try { toast(`กำลังเก็บ ${f.name}`); const s = await storeFile(f); added.push(s.id); ev.files.push(s); drawFiles(); toast('แนบไฟล์แล้ว กดบันทึกเมื่อเสร็จ'); } catch (e) { toast(e.message); }
    }
    function drawFiles() {
      files.replaceChildren(...ev.files.map((f, i) => h('div.group', null, h('div.file', null,
        h('img.thumb', { src: f.thumb, alt: '' }), h('span', null, `${i + 1}. ${f.name}${f.type === 'pdf' ? ` (${f.pages} หน้า)` : ''}`),
        h('div.row', null, h('button.link', { onclick: ev2 => busy(ev2.target, 'กำลังเปิด', () => viewFile(f)) }, 'เปิดดู'),
          h('button.link', { onclick: () => { ev.files.splice(i, 1); removed.push(f.id); drawFiles(); } }, 'เอาออก'))),
        f.type === 'pdf' && f.pages > 1 && h('label.f', null, 'พิมพ์เฉพาะหน้า', h('input', { value: f.range || '', placeholder: 'เว้นว่าง = ทุกหน้า หรือ 1-2,5', oninput: e => { f.range = e.target.value; } })))),
      h('button.btn', { onclick: () => chooseFiles({ multiple: true, accept: 'image/*,application/pdf,.pdf' }, addHere) }, ev.files.length ? 'เพิ่มหน้าหรือไฟล์' : 'แนบรูปหรือ PDF'));
    }
    function drawPicks() {
      const set = new Set(ev.kpis);
      const toggle = c => { set.has(c) ? set.delete(c) : set.add(c); ev.kpis = [...set].sort((a, b) => order(a) - order(b)); drawPicks(); };
      picks.replaceChildren(...[
        ...ev.kpis.map(c => h('button.opt', { 'aria-pressed': 'true', 'aria-label': `เอาข้อ ${label(c)} ออก`, onclick: () => toggle(c) }, h('b', null, full(c)), h('small', null, 'เลือกแล้ว แตะเพื่อเอาออก'))),
        ev.kpis.length > 1 && h('p.warn', null, 'เกณฑ์ให้แต่ละส่วนไม่ซ้ำกัน โปรดตรวจว่างานชิ้นนี้นับได้มากกว่า 1 ข้อ'),
        ...foundText(sug), choices(sug?.list?.length && sug.list.every(x => set.has(x.code)) ? null : sug && { ...sug, list: sug.list?.filter(x => !set.has(x.code)) }, set, toggle),
        h('div.row.fill', null,
          AI.kind !== 'none' && h('button.btn', { disabled: sug?.loading, onclick: async () => {
            read(); sug = { loading: true }; drawPicks();
            try { sug = await suggest(ev, t => { sug = { loading: true, say: t }; drawPicks(); }); ev.files = applyFound(ev.files, sug.found); drawFiles(); const role = sug.found.find(r => r.role)?.role; if (role && !note.value.trim()) note.value = `บทบาท: ${role}`; if (!title.value.trim()) title.value = sug.title || ''; if (!date.value) date.value = sug.date || ''; } catch (e) { sug = { ...AI.byKeyword(ev), error: e.message }; }
            drawPicks();
          } }, 'ให้ AI เสนอตัวชี้วัด'),
          h('button.btn', { onclick: () => pickKpi(ev.kpis, c => { ev.kpis = c; drawPicks(); }) }, 'เลือกตัวชี้วัดเอง'))].filter(Boolean));
    }
    if (!aiOn) {
      const hint = () => { if (!ev.kpis.length) { read(); sug = AI.byKeyword(ev); drawPicks(); } };
      title.addEventListener('input', hint); note.addEventListener('input', hint);
      if (!sug && !ev.kpis.length) sug = AI.byKeyword(ev);
    }
    drawFiles(); drawPicks();
    const guard = guardOf(() => JSON.stringify([title.value, date.value, note.value, link.value, extra(), ev.kpis, ev.files.map(f => [f.id, f.range || ''])]));
    const close = sheet('dlg', isNew ? 'เพิ่มหลักฐาน' : 'แก้ไขหลักฐาน', [
      files, h('label.f', null, 'ชื่อกิจกรรมหรือผลงาน', title), h('label.f', null, 'วันที่', date),
      h('section.group', null, h('h3', null, 'ตัวชี้วัด'), picks),
      h('label.f', null, 'บันทึกเพิ่มเติม', note, h('small', null, 'เช่น บทบาทของคุณ จะพิมพ์ใต้ชื่อหลักฐาน')), h('label.f', null, 'ลิงก์ (ถ้ามี)', link, h('small', null, 'ข้อมูลที่อยู่บนเว็บ เช่น ตารางสอน ให้จับภาพหน้าจอมาแนบหรือวางด้วย Ctrl+V / ⌘V คู่กับลิงก์ เพราะหน้าเว็บอาจเปลี่ยนภายหลัง')),
      h('details.group', { open: extra().some(Boolean) }, h('summary', null, 'ข้อมูลสำหรับ EdPEx (ไม่บังคับ)'),
        h('label.f', null, 'ผลที่เกิดขึ้น', impact),
        h('label.f', null, 'จำนวนเงิน (บาท)', amount, h('small', null, 'รายรับบริการวิชาการหรือทุนวิจัย ถ้ามี')),
        h('label.f', null, 'ผู้ร่วมผลงาน', team),
        h('label.f', null, 'เลขอ้างอิงผลงาน', ref, h('small', null, 'ถ้าทำร่วมกันหลายท่าน ให้ใส่เลขเดียวกัน ผู้รวมข้อมูลจะได้นับครั้งเดียว'))),
    ], [
      !isNew && h('button.btn.danger', { onclick: async () => { if (await askDelete(src)) { saved = true; close(); } } }, 'ลบ'),
      h('button.btn.main', { onclick: e => busy(e.target, 'กำลังบันทึก', async () => {
        read();
        if (!ev.title) { title.focus(); throw new Error('กรุณาใส่ชื่อกิจกรรมหรือผลงาน'); }
        if (!ev.files.length && !ev.link) throw new Error('กรุณาแนบไฟล์หรือใส่ลิงก์');
        ev.auto = false;
        if (!await assign(ev, ev.kpis)) return;
        saved = true;
        for (const id of removed) await dropFile(id);
        close(); render();
      }) }, 'บันทึก')], { full: true, closeText: 'ยกเลิก', guard, onclose: () => {
      attach = null;
      // ปิดโดยไม่บันทึก: ทิ้งไฟล์ที่เพิ่งแนบ แต่ไม่แตะของเดิม
      if (!saved) for (const id of added) store.delFile(id).catch(() => {});
    } });
    attach = addHere;
  }
  async function viewFile(f) {
    const blob = await store.getFile(f.id);
    if (!blob) throw new Error('ไม่พบไฟล์นี้');
    const urls = (await Files.pageImages({ ...f, range: '' }, blob, { max: 1500 })).map(p => URL.createObjectURL(p.blob));
    sheet('dlg2', f.name, h('div.pages', null, urls.map((u, i) => h('img', { src: u, alt: `หน้า ${i + 1}` }))), null, { full: true, onclose: () => urls.forEach(URL.revokeObjectURL) });
  }

  /* ---------- ตรวจความครบ ---------- */
  // -> [{code?, part, side?, text, kind, go}]
  function audit() {
    const s = sel(), out = [];
    for (const n of [1, 2, 3, 4]) {
      const have = inPart(n, s), P = setOf().parts[n];
      if (n === 1 && !isHead()) for (const [side, name] of [['1.2', 'การวิจัย'], ['1.3', 'บริการวิชาการ'], ['1.4', 'ทำนุบำรุงศิลปวัฒนธรรม']]) {
        if (!have.some(c => c.startsWith(side + '.'))) out.push({ part: n, kind: 'pick', title: `ด้าน ${side} ${name}`, text: 'ยังไม่ได้เลือกตัวชี้วัด', go: () => addKpi(n, side) });
      } else if (have.length < P.count) out.push({ part: n, kind: 'pick', title: `ขาดอีก ${P.count - have.length} ตัวชี้วัด`, text: P.rule, go: () => addKpi(n) });
      for (const c of have) {
        const miss = [!evOf(c).length && s[c].have !== 'yes' && 'หลักฐาน', !s[c].level && 'คะแนน'].filter(Boolean);
        if (miss.length) out.push({ part: n, kind: miss[0] === 'หลักฐาน' ? 'ev' : 'level', title: full(c), text: `ยังไม่มี${miss.join('และ')}`, go: () => editKpi(c) });
      }
    }
    return out;
  }
  function checkup() {
    const gaps = audit(), later = current().filter(e => !mine(e).length);
    const close = sheet('dlg', 'ตรวจความครบ', [
      h('p', null, h('b', null, gaps.length || later.length ? `ยังขาด ${gaps.length + later.length} จุด` : 'ครบทุกข้อแล้ว พร้อมพิมพ์แฟ้ม'), gaps.length > 0 && ' แตะรายการเพื่อไปเติม'),
      [1, 2, 3, 4].map(n => {
        const list = gaps.filter(g => g.part === n);
        return h('section.group', null, h('h3.part-h', null, icon(list.length ? 'triangle-alert' : 'circle-check'), `ส่วนที่ ${n} ${setOf().parts[n].short}`),
          list.length ? h('div.pick', null, list.map(g => h('button.opt', { onclick: () => { close(); g.go(); } }, h('b', null, g.title), h('small', null, g.text)))) : h('p.muted', null, 'ครบแล้ว'));
      }),
      later.length > 0 && h('section.group', null, h('h3.part-h', null, icon('triangle-alert'), `หลักฐานที่ยังไม่เลือกตัวชี้วัด ${later.length} รายการ`),
        h('button.opt', { onclick: () => { close(); goTab('ev'); } }, h('b', null, 'ไปเลือกตัวชี้วัด'))),
      h('button.btn', { onclick: () => { close(); goTab('ask'); } }, icon('message-circle'), 'ปรึกษา: ทำอย่างไรให้คะแนนเพิ่ม'),
    ], null, { full: true });
  }

  /* ---------- คำแนะนำเพิ่มคะแนน ---------- */
  // ข้อที่ยังเพิ่มระดับได้ และข้อที่ยังไม่ได้เลือกในส่วนที่ยังไม่ครบ
  function chances() {
    const s = sel(), out = [];
    const steps = c => kpi(c).score ? [5] : Object.keys(kpi(c).levels).map(Number).sort((a, b) => a - b);
    const next = (c, lv) => steps(c).find(n => n > lv);
    for (const p of [1, 2, 3, 4]) {
      const have = inPart(p, s);
      for (const c of have) {
        const lv = s[c].level || 0, to = lv ? next(c, lv) : steps(c).at(-1), got = evOf(c).length > 0 || s[c].have === 'yes';
        if (to) out.push({ code: c, lv, to, got });
      }
      if (have.length < setOf().parts[p].count) for (const k of setOf().kpis.filter(k => k.part === p && !s[k.code] && !blocked(k.code, s)).slice(0, 3))
        out.push({ code: k.code, lv: 0, to: steps(k.code).at(-1), got: false, fresh: true });
    }
    return out;
  }
  let talk = [], draft = '', thinking = false;
  const daysLeft = () => Math.max(0, Math.ceil((periodEnd(period) - new Date().setHours(0, 0, 0, 0)) / 864e5));
  const goal = c => kpi(c.code).score || kpi(c.code).levels[c.to];
  const state = c => c.fresh ? 'ยังไม่ได้เลือกข้อนี้' : c.lv ? `ตอนนี้ระดับ ${c.lv}` : c.got ? 'มีหลักฐานแล้ว ยังไม่ให้คะแนน' : 'ยังไม่มีหลักฐานและคะแนน';
  const tips = () => [...chances()].sort((a, b) => !!a.fresh - !!b.fresh || b.got - a.got || b.lv - a.lv);
  // คำตอบตามเกณฑ์ ใช้เมื่อยังไม่ได้เชื่อม AI หรือ AI ตอบไม่ได้
  const byRule = () => tips().slice(0, 5).map((c, i) => `${i + 1}) ข้อ ${full(c.code)}\n${state(c)} → ${c.lv ? 'ระดับถัดไป' : 'เป้าหมาย ระดับ'} ${c.to}: ${goal(c)}\nหลักฐาน: ${kpi(c.code).need}`).join('\n\n') || 'ทุกข้อที่เลือกอยู่ระดับสูงสุดแล้ว';
  const QUESTIONS = ['ควรทำอะไรก่อนให้คะแนนเพิ่ม', 'ข้อไหนเพิ่มคะแนนได้ง่ายที่สุด', 'ต้องเก็บหลักฐานอะไรเพิ่ม'];
  function ruleAnswer(q) {
    if (q === QUESTIONS[1]) {
      const easy = tips().filter(c => c.got);
      return easy.length ? `ข้อที่มีหลักฐานแล้ว ปรับคะแนนหรือเติมผลงานได้ก่อน\n\n${easy.slice(0, 5).map(c => `• ข้อ ${full(c.code)}\n${state(c)} → ${c.lv ? 'ระดับถัดไป' : 'เป้าหมาย ระดับ'} ${c.to}: ${goal(c)}`).join('\n\n')}`
        : 'ยังไม่มีข้อที่เก็บหลักฐานแล้วและเพิ่มระดับได้ ลองเก็บหลักฐานของข้อที่เลือกไว้ก่อน';
    }
    if (q === QUESTIONS[2]) {
      const need = tips().filter(c => !c.got && !c.fresh);
      return need.length ? `ข้อที่เลือกแล้วแต่ยังไม่มีหลักฐาน\n\n${need.map(c => `• ข้อ ${label(c.code)}: ${kpi(c.code).need}`).join('\n')}` : 'ข้อที่เลือกไว้ซึ่งยังเพิ่มระดับได้ มีหลักฐานครบแล้ว';
    }
    return byRule();
  }
  async function consult(q) {
    q = q.trim();
    if (!q || thinking) return;
    talk.push({ me: true, text: q }); draft = ''; thinking = true; render(); scrollTo(0, document.body.scrollHeight);
    let text;
    if (AI.kind === 'none') text = ruleAnswer(q);
    else try { text = await AI.chat(talk, tips().map(c => `${label(c.code)} | ${kpi(c.code).name} | ${state(c)} | ${c.lv ? 'ระดับถัดไป' : 'เป้าหมาย ระดับ'} ${c.to}: ${goal(c)} | ${kpi(c.code).need}`), daysLeft()); }
    catch (e) { text = `${e.message}\n\nระหว่างนี้ดูคำแนะนำตามเกณฑ์ได้\n\n${byRule()}`; }
    talk.push({ text }); thinking = false;
    if (tab === 'ask') { render(); document.querySelector('main .msg:last-of-type')?.scrollIntoView({ block: 'start' }); }
  }
  function viewAsk() {
    const input = h('textarea', { rows: 2, placeholder: 'พิมพ์คำถาม', 'aria-label': 'คำถามถึง AI', oninput: e => { draft = e.target.value; } });
    input.value = draft;
    return [
      h('div.card', null, title('message-circle', 'ปรึกษา', 'c3'), h('p.muted', null, `แตะคำถามเพื่อดูว่าควรทำอะไรเพิ่มให้คะแนนสูงขึ้น เหลือ ${daysLeft()} วันในรอบนี้`),
        h('div.note', null, h('p', null, 'เป็นคำแนะนำล่วงหน้า ไม่ใช่คะแนนจริง แอปไม่ปรับคะแนนให้ '))),
      aiOn && AI.kind === 'none' && !inClaude && h('button.link', { onclick: aiSettings }, 'เชื่อม AI เพื่อถามได้ทุกเรื่อง (ตอนนี้ตอบตามเกณฑ์)'),
      h('div.pick', null, QUESTIONS.map(q => h('button.opt', { disabled: thinking, onclick: () => consult(q) }, h('b', null, q)))),
      h('div.chat', { 'aria-live': 'polite' }, talk.map(m => h(m.me ? 'div.msg.me' : 'div.msg.ai', null, m.text)), thinking && h('p.muted', { role: 'status' }, 'กำลังคิดคำตอบ')),
      aiOn && h('div.askbar', null, input, h('button.btn.main', { disabled: thinking, onclick: () => consult(input.value) }, 'ส่ง')),
    ];
  }
  const adviceButton = () => h('button.btn', { onclick: () => goTab('ask') }, icon('message-circle'), 'ปรึกษา: ทำอย่างไรให้คะแนนเพิ่ม');

  /* ---------- สถานภาพรายรอบ ---------- */
  async function setRole(role) {
    const cur = docs['sel-' + period]?.role;
    if (cur === role) return;
    const has = current().length || Object.values(sel()).some(v => v.level);
    if (has && role !== roleOf() && !await confirmBox(`เปลี่ยนเป็น${ROLES[role]}?`, `${periodLine(period)}\nหลักฐานยังอยู่ครบ คะแนนของชุดเดิมเก็บไว้ แต่ละรอบมีได้สถานภาพเดียว และต้องเลือกตัวชี้วัดกับให้คะแนนตามชุดของสถานภาพนั้น`, 'เปลี่ยน')) return;
    await save('sel-' + period, { codes: {}, ...docs['sel-' + period], role }); talk = []; suggestions = {}; render();
  }
  const roleCard = () => h('section.card', null, title('user-round', `สถานภาพใน${shortPeriod(period)}`, 'c3'),
    h('p.muted', null, `${periodLine(period)} เลือกได้หนึ่งสถานภาพต่อรอบ`),
    h('div.row.fill', null, Object.entries(ROLES).map(([k, name]) => h('button.btn', { 'aria-pressed': String(docs['sel-' + period]?.role === k), onclick: () => setRole(k) }, name))));
  const mustPick = () => !docs['sel-' + period]?.role;
  const pickFirst = () => [roleCard(), h('div.note', null, h('p', null, 'เลือกสถานภาพของรอบนี้ก่อน จึงจะให้คะแนนและพิมพ์แฟ้มได้'))];

  /* ---------- หน้าสถิติรายรอบ ---------- */
  function rounds() {
    const list = evs();
    const all = new Set([currentPeriod(), ...Object.keys(docs).filter(k => k.startsWith('sel-')).map(k => k.slice(4)), ...list.flatMap(e => e.periods)]);
    return [...all].sort((a, b) => step(b) - step(a)).map(p => {
      const s = selOf(p), role = roleOf(p);
      const ev = list.filter(e => e.periods.includes(p));
      const rows = Object.keys(s).filter(kpi).sort((a, b) => order(a) - order(b)).map(c => ({ name: full(c, s, role), level: s[c].level || 0, n: ev.filter(e => e.kpis.includes(c)).length }));
      return { p, role, rows, total: total(s), ev: ev.length, used: !!(docs['sel-' + p] || ev.length) };
    }).filter(r => r.used);
  }
  function viewStat() {
    const list = rounds();
    if (!list.length) return [h('div.card', null, title('chart-column', 'สถิติรายรอบ', 'c3'), h('p.muted', null, 'ยังไม่มีข้อมูล เมื่อเลือกตัวชี้วัด ให้คะแนน หรือเก็บหลักฐาน รอบนั้นจะแสดงที่นี่'))];
    return [
      h('div.card', null, title('chart-column', 'คะแนนประเมินตนเองแต่ละรอบ', 'c3'),
        h('div.trend', null, list.map(r => h('div', null, h('span', null, shortPeriod(r.p), h('small', null, ROLES[r.role])), h('span', null, h('i', { style: `width:${r.total / 80 * 100}%` })), h('b', null, `${r.total}/80`)))),
        h('p.muted', null, 'เป็นคะแนนที่คุณให้ตนเอง ไม่ใช่คะแนนจากผู้ประเมิน')),
      list.map((r, i) => {
        // เทียบเฉพาะรอบก่อนที่เป็นสถานภาพเดียวกัน
        const before = list.slice(i + 1).find(x => x.role === r.role), d = before && points(r.total - before.total);
        return h('details.card.round', { open: i === 0 },
          h('summary', null, h('b', null, `${shortPeriod(r.p)} ${ROLES[r.role]}`), h('span', null, `${r.total}/80${before ? (d ? ` (${d > 0 ? '+' : ''}${d})` : ' เท่าเดิม') : ''}`)),
          h('p.muted', null, `เลือก ${r.rows.length} ตัวชี้วัด หลักฐาน ${r.ev} รายการ`),
          h('table', null, h('thead', null, h('tr', null, h('th', null, 'ตัวชี้วัด'), h('th', null, 'ระดับ'), h('th', null, 'หลักฐาน'))),
            h('tbody', null, r.rows.map(x => h('tr', null, h('td', null, x.name), h('td', null, x.level ? String(x.level) : '-'), h('td', null, String(x.n)))))),
          h('button.btn', { onclick: () => { period = r.p; fillPeriods(); goTab('kpi'); } }, 'เปิดรอบนี้'));
      }),
    ];
  }

  /* ---------- ติดตั้งลงหน้าจอมือถือ ---------- */
  let installer = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (store && tab === 'home') render(); });
  const NOINSTALL = 'acadeva-install-skip';
  function installCard() {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let off = false; try { off = !!localStorage.getItem(NOINSTALL); } catch { /* แสดงตามปกติ */ }
    if (inClaude || off || matchMedia('(display-mode: standalone)').matches || navigator.standalone || !(ios || /Android/.test(ua))) return null;
    return h('section.card.install', null,
      h('div.file', null, h('img.appicon', { src: 'icon-192.png', alt: '' }), h('span', null, h('b', null, 'ติดตั้ง BA Folio ลงหน้าจอมือถือ'), h('br'), 'เปิดครั้งต่อไปจากไอคอนคณะได้เลย')),
      installer ? h('button.btn.main', { onclick: async () => { const i = installer; installer = null; await i.prompt(); render(); } }, 'ติดตั้ง')
        : h('p', null, ios ? 'iPhone: เปิดใน Safari กดปุ่มแชร์ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"' : 'Android: กดเมนู ⋮ ของ Chrome แล้วเลือก "เพิ่มลงในหน้าจอหลัก"'),
      h('button.link', { onclick: () => { try { localStorage.setItem(NOINSTALL, '1'); } catch { /* ปิดเฉพาะครั้งนี้ */ } render(); } }, 'ไม่ต้องแสดงอีก'));
  }

  /* ---------- หน้าภาพรวม ---------- */
  const goTab = t => { tab = t; render(); scrollTo(0, 0); };
  function viewHome() {
    const s = sel(), all = current(), gaps = audit(), codes = [1, 2, 3, 4].map(n => inPart(n, s));
    const done = codes.flat().filter(c => evOf(c).length || s[c].have === 'yes').length;
    const days = Math.ceil((periodEnd(period) - new Date().setHours(0, 0, 0, 0)) / 864e5), un = unsafe(), pics = all.filter(e => e.files[0]?.thumb).slice(-8).reverse();
    const bar = c => h('button.bar', { title: full(c), 'aria-label': `${full(c)} ${s[c].level ? `ระดับ ${s[c].level}` : 'ยังไม่ให้คะแนน'} หลักฐาน ${evOf(c).length} รายการ`, onclick: () => editKpi(c) },
      h('span.num', { style: String(s[c].level || '').length > 1 && 'font-size:.6rem' }, s[c].level ? String(s[c].level) : ''), h('span.track', null, h('i', { style: `height:${(s[c].level || 0) * 20}%` })), h('span.dot' + (evOf(c).length || s[c].have === 'yes' ? '.on' : '')), h('span.code', null, short(c)));
    const gap = n => Array.from({ length: setOf().parts[n].count - codes[n - 1].length }, () => h('button.bar.none', { 'aria-label': `เลือกตัวชี้วัดส่วนที่ ${n}`, onclick: () => addKpi(n) }, h('span.num'), h('span.track'), h('span.dot'), h('span.code', null, '+')));
    const stat = (ic, n, t, on) => h('button.stat', { onclick: on }, icon(ic), h('b', null, String(n)), h('span', null, t));
    return [
      !docs['sel-' + period]?.role && roleCard(),
      aiWelcome(),
      savedLine(),
      installCard(),
      h('section.hero', null, banner(),
        h('div.hero-top', null, h('div', null, h('p', null, isHead() ? 'คะแนนหัวหน้าสาขา' : 'คะแนนประเมินตนเอง'), h('p.score', null, String(total(s)), h('small', null, '/80'))),
          h('p.when', null, icon('calendar-days'), days < 0 ? 'รอบนี้สิ้นสุดแล้ว' : days === 0 ? 'รอบนี้สิ้นสุดวันนี้' : `เหลือ ${days} วันในรอบนี้`)),
        h('div.bars', null, [1, 2, 3, 4].map(n => h('div.set', { style: `flex:${setOf().parts[n].count}` }, h('div.cols', null, codes[n - 1].map(bar), gap(n)), h('p', null, `ส่วน ${n}`)))),
        h('p.key', null, 'ความสูงคือระดับ 1 ถึง 5 จุดทึบคือมีหลักฐานแล้ว แตะแท่งเพื่อแก้ไข')),
      h('div.stats', null, stat('folder-open', all.length, 'หลักฐานรอบนี้', () => goTab('ev')), stat('circle-check', `${done}/16`, 'ข้อที่มีหลักฐาน', () => goTab('kpi')), stat('triangle-alert', gaps.length, 'จุดที่ยังขาด', checkup)),
      h('button.btn.main', { onclick: checkup }, icon('list-checks'), 'ตรวจว่าขาดตัวชี้วัดส่วนไหน'),
      adviceButton(),
      h('div.row.fill', null, h('button.btn', { onclick: () => chooseFiles({ camera: true }, addFiles) }, icon('camera'), 'ถ่ายรูป'),
        h('button.btn', { onclick: () => chooseFiles({ multiple: true, accept: 'image/*,application/pdf,.pdf' }, addFiles) }, icon('image-plus'), 'เลือกรูปหรือ PDF')),
      pics.length > 0 && h('section.group', null, h('div.row.between', null, h('h2', null, 'หลักฐานล่าสุด'), h('button.link', { onclick: () => goTab('ev') }, 'ดูทั้งหมด')),
        h('div.strip', null, pics.map(e => h('button', { onclick: () => editEv(e) }, h('img', { src: e.files[0].thumb, alt: '' }), h('span', null, e.title))))),
      !inClaude && evs().length > 0 && h('section.card.safe' + (un.length ? '.risk' : ''), null, h('h2.part-h', null, icon(un.length ? 'triangle-alert' : 'shield-check'), un.length ? `${un.length} รายการมีอยู่ในเครื่องนี้ที่เดียว` : 'หลักฐานมีสำเนานอกเครื่องแล้ว'),
        h('p.muted', null, lastSafe() ? `สำเนาล่าสุด ${new Date(lastSafe()).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}` : 'ยังไม่เคยเก็บสำเนา ถ้าเครื่องหายหรือล้างเบราว์เซอร์ หลักฐานจะหายไปด้วย'),
        un.length > 0 && (Drive.on ? driveButton('btn') : h('button.btn', { onclick: e => busy(e.currentTarget, 'กำลังสำรอง', backup) }, 'บันทึกไฟล์สำรองตอนนี้'))),
    ];
  }

  /* ---------- หน้าตัวชี้วัด ---------- */
  const total = s => points(Object.values(s).reduce((a, v) => a + (v.level || 0), 0));
  function viewKpi() {
    if (mustPick()) return pickFirst();
    const s = sel(), n = Object.keys(s).length;
    return [
      roleCard(),
      h('div.card', null, h('div.row.between', null, title('star', 'คะแนนประเมินตนเอง', 'c3'), h('span.lvl', null, `${total(s)}/80`)),
        h('p.muted', null, n < 16 ? `เลือกแล้ว ${n} จาก 16 ตัวชี้วัด` : 'เลือกครบ 16 ตัวชี้วัดแล้ว'),
        h('button.btn.main', { onclick: checkup }, icon('list-checks'), 'ตรวจว่าขาดส่วนไหน'),
        isHead() && h('p.muted', null, 'วช. คือเลขข้อในแบบของตำแหน่งวิชาการ (มทร.พม. 2/1-7)'), clashes().map(t => h('p.warn', null, t))),
      [1, 2, 3, 4].map(p => {
        const have = inPart(p, s), P = setOf().parts[p];
        return h('section.card', null, h('div.row.between', null, title(['book-open', 'list-checks', 'star', 'circle-check'][p - 1], `ส่วนที่ ${p} ${P.short}`, ['', 'c2', 'c3', 'c4'][p - 1]), h('span.muted', null, `${have.length}/${P.count} ข้อ`)), h('p.muted', null, P.rule),
          h('div', null, have.map(c => h('button.kpi', { onclick: () => editKpi(c) }, h('span', null, h('b', null, label(c)), ` ${kpi(c).name} `, setOf().must.includes(c) && h('span.tag', null, 'บังคับ'),
            h('small', { className: evOf(c).length ? 'muted' : 'warn', style: 'display:block' }, evOf(c).length ? `หลักฐาน ${evOf(c).length} รายการ` : 'ยังไม่มีหลักฐาน')),
          h('span.lvl', null, s[c].level ? `${s[c].level}/5` : h('small', null, 'ให้คะแนน'))))),
          h('button.btn', { onclick: () => addKpi(p) }, icon('book-open'), have.length < P.count ? `เปิดตัวเลือก ขาดอีก ${P.count - have.length} ข้อ` : 'เปิดตัวเลือกเพื่อสลับข้อ'));
      }),
    ];
  }
  const SIDES = ['', 'การเรียนการสอน', 'การวิจัย', 'บริการวิชาการ', 'ทำนุบำรุงศิลปวัฒนธรรม'];
  // เปิดตัวเลือกทั้งหมดของส่วน p: ส่วนที่ 1 เลือกด้านละข้อ ส่วนอื่นเลือกได้ตามจำนวน
  function addKpi(p, side = '') {
    const s = sel(), P = setOf().parts[p], head = isHead(), chosen = new Set(inPart(p, s)), start = [...chosen].join(), box = h('div.group'), count = h('p.count', { role: 'status' });
    const sideOf = c => head ? (p !== 2 ? '' : c[0] === 'H' ? 'H' : c.slice(0, 3)) : p < 3 ? c.slice(0, 3) : '';
    function tap(c) {
      if (chosen.has(c)) chosen.delete(c);
      else {
        if (p === 1 && !head) for (const x of [...chosen]) if (sideOf(x) === sideOf(c)) chosen.delete(x);   // สลับข้อในด้านเดียวกัน
        if (chosen.size >= P.count) return toast(`เลือกครบ ${P.count} ข้อแล้ว แตะข้อที่เลือกไว้เพื่อเอาออกก่อน`);
        chosen.add(c);
      }
      draw();
    }
    function draw() {
      count.textContent = `เลือกแล้ว ${chosen.size} จาก ${P.count} ข้อ`;
      const list = setOf().kpis;
      const groups = Map.groupBy ? Map.groupBy(list.filter(k => k.part === p), k => sideOf(k.code)) : list.filter(k => k.part === p).reduce((m, k) => m.set(sideOf(k.code), [...(m.get(sideOf(k.code)) || []), k]), new Map());
      box.replaceChildren(count, ...[...groups].map(([g, list]) => h('section.pick', { id: g && 'side-' + g },
        g && h('h3', null, g === 'H' ? '2.1 ภาระงานสอน ' : head ? `2.2 เลือกจากด้าน${SIDES[+g[2]]}` : `${g} ${SIDES[+g[2]]} `, p === 1 && h('span.tag', null, list.length > 1 ? 'บังคับเลือก 1 ข้อ' : 'บังคับ')),
        list.map(k => {
          const must = setOf().must.includes(k.code), no = head && isPick(k.code) ? `วช. ${k.code}` : label(k.code), n = evOf(k.code).length;
          return h('button.opt', { 'aria-pressed': String(chosen.has(k.code)), disabled: must, onclick: () => tap(k.code) }, h('b', null, `${no} ${k.name} `, must && h('span.tag', null, 'บังคับ')),
            h('small', null, `หลักฐาน: ${k.need}`), n > 0 && h('small', null, `มีหลักฐานแล้ว ${n} รายการ`));
        }))));
    }
    draw();
    const close = sheet('dlg', `ส่วนที่ ${p} ${P.short}`, [h('p.muted', null, P.rule), box], [h('button.btn.main', { onclick: async () => {
      const now = sel(), next = Object.fromEntries(Object.entries(now).filter(([c]) => kpi(c)?.part !== p || chosen.has(c)));
      for (const c of chosen) next[c] ||= {};
      const lost = Object.keys(now).filter(c => !next[c] && Object.keys(now[c]).length);
      if (lost.length && !await confirmBox('เอาตัวชี้วัดออก?', `คะแนนและข้อมูลที่กรอกในข้อ ${lost.map(c => label(c, now)).join(', ')} จะถูกลบ ส่วนหลักฐานยังอยู่`, 'เอาออก')) return;
      if (await saveSel(next)) { close(); render(); toast('บันทึกตัวชี้วัดแล้ว'); }
    } }, 'ใช้ข้อที่เลือก')], { full: true, closeText: 'ยกเลิก', guard: async () => [...chosen].join() === start || confirmBox('ยังไม่ได้บันทึก', 'ตัวชี้วัดที่เพิ่งเลือกจะไม่ถูกใช้', 'ปิดโดยไม่บันทึก') });
    if (side) document.getElementById('side-' + side)?.scrollIntoView();
  }
  // แถวปุ่มเลือก 1 ค่า แตะซ้ำเพื่อยกเลิก
  function choose(label, options, value, onpick, hint) {
    const row = h('div.seg', { role: 'group', 'aria-label': label });
    const draw = () => row.replaceChildren(...options.map(([v, t]) => h('button', { 'aria-pressed': String(value === v), onclick: () => { value = value === v ? undefined : v; onpick(value); draw(); } }, t)));
    draw();
    return h('div.f', null, h('b', null, label), row, hint && h('small', null, hint));
  }
  const LEVELS = [1, 2, 3, 4, 5].map(n => [n, String(n)]);
  function editKpi(code) {
    const k = kpi(code), s = sel(), v = structuredClone(s[code] || {}), must = setOf().must.includes(code), proof = evOf(code);
    v.review ||= [];
    const levels = h('div.pick');
    // ข้อที่แบบฟอร์มให้คำนวณเอง: กรอกค่าคะแนน 0 ถึง 5 มีทศนิยมได้
    const number = (text, value, on) => { const i = h('input', { type: 'number', inputMode: 'decimal', min: 0, max: 5, step: 0.01, value: value || '', 'aria-label': text, oninput: () => {
      const n = i.value === '' ? 0 : Number(i.value), ok = Number.isFinite(n) && n >= 0 && n <= 5;
      i.setCustomValidity(ok && i.validity.badInput !== true ? '' : 'กรอกได้ 0 ถึง 5'); on(ok ? points(n) : NaN); } }); return i; };
    if (k.score) levels.append(h('p.muted', null, k.score), h('label.f', null, 'ค่าคะแนนที่คำนวณได้ (0 ถึง 5)', number('ค่าคะแนนที่คำนวณได้', v.level, n => { v.level = n; }),
      h('small', null, 'แบบฟอร์มไม่ได้กำหนดเกณฑ์รายระดับของข้อนี้ คำนวณแล้วกรอกคะแนนเอง มีทศนิยมได้ เช่น 3.75')));
    const draw = () => k.score || levels.replaceChildren(...Object.entries(k.levels).map(([l, t]) => h('button.opt', { 'aria-pressed': String(v.level === +l),
      onclick: () => { v.level = v.level === +l ? undefined : +l; draw(); } }, h('b', null, `ระดับ ${l}`), t !== `ระดับ ${l}` && h('small', null, t))));
    draw();
    const area = (key, max) => h('textarea', { value: v[key] || '', maxLength: max, rows: 2, oninput: e => { v[key] = e.target.value; } });
    const base = area('base', 200), result = area('result', 300);
    const missing = h('input', { value: v.missing || '', maxLength: 120, oninput: e => { v.missing = e.target.value; } });
    const own = /^4\.1[23]$/.test(code) && h('input', { value: v.topic || '', maxLength: 160, oninput: e => { v.topic = e.target.value; } });
    const close = sheet('dlg', full(code), [
      own && h('label.f', null, 'เรื่องที่ตกลงร่วมกันกับผู้ประเมิน', own, h('small', null, 'พิมพ์ต่อท้ายชื่อตัวชี้วัดในทุกไฟล์')),
      k.items && h('section.group', null, h('h3', null, 'นับจากรายการเหล่านี้'), h('ol', null, k.items.map(t => h('li', null, t)))),
      h('section.group', null, h('h3', null, 'คะแนนประเมินตนเอง'), levels),
      h('section.group', null, h('h3', null, 'ข้อตกลงและผลงาน'),
        choose('ค่าเป้าหมายที่ตกลงไว้', LEVELS, v.target, n => { v.target = n; }),
        h('label.f', null, 'ผลการดำเนินงาน', result),
        proof.length > 0 && h('button.link', { onclick: () => { result.value = v.result = `${proof.length} รายการ: ${proof.map(e => e.title).join(', ')}`.slice(0, 300); } }, 'เติมจากชื่อหลักฐานที่แนบ'),
        h('label.f', null, 'ข้อมูลพื้นฐานในรอบที่ผ่านมา', base)),
      h('section.group', null, h('h3', null, 'หลักฐาน'), h('p.muted', null, `ต้องใช้: ${k.need}`, k.rounds > 1 && ` ใช้ได้ ${k.rounds} รอบ`),
        proof.map(e => h('div.ev', null, thumb(e), h('p', null, e.title))),
        choose('ช่องหลักฐานบนใบสรุป', [['yes', 'มี'], ['no', 'ไม่มี']], v.have, x => { v.have = x; }, `ไม่เลือก = ดูจากไฟล์ที่แนบ (ตอนนี้คือ "${proof.length ? 'มี' : 'ไม่มี'}") เลือก "มี" เองเมื่อส่งเป็นเล่มแยก`),
        h('label.f', null, 'หลักฐานที่ไม่มี', missing)),
      h('details', { open: v.review.some(Boolean) }, h('summary', null, 'คะแนนจากผู้ประเมิน (กรอกเมื่อทราบผล)'),
        h('div.group', null, [0, 1, 2].map(i => k.score ? h('label.f', null, `ผู้ประเมิน ${i + 1}`, number(`ผู้ประเมิน ${i + 1}`, v.review[i], n => { v.review[i] = n; })) : choose(`ผู้ประเมิน ${i + 1}`, LEVELS, v.review[i] || undefined, n => { v.review[i] = n || 0; })))),
    ], [
      !must && h('button.btn.danger', { onclick: async () => { delete s[code]; if (await saveSel(s)) { close(); render(); toast(`ไม่ใช้ข้อ ${label(code)} ในรอบนี้แล้ว หลักฐานยังอยู่`); } } }, 'ไม่ใช้ข้อนี้'),
      h('button.btn.main', { onclick: async () => {
        if ([v.level, ...v.review].some(Number.isNaN)) return toast('คะแนนต้องอยู่ระหว่าง 0 ถึง 5');
        const d = {};
        for (const [key, x] of Object.entries(v)) { const y = typeof x === 'string' ? x.trim() : key === 'review' ? (x.some(Boolean) ? [0, 1, 2].map(i => x[i] || 0) : null) : x; if (y) d[key] = y; }
        if (await saveSel({ ...s, [code]: d })) { close(); render(); toast('บันทึกแล้ว'); } } }, 'บันทึก')],
      { full: true, guard: guardOf(() => JSON.stringify([v.level, v.target, v.have, v.base || '', v.result || '', v.missing || '', v.topic || '', [0, 1, 2].map(i => v.review[i] || 0)])) });
  }
  // ช่องที่เหลือของแบบ มทร.พม.: ผู้ประเมิน วันที่ลงนาม และความเห็น
  function editForm() {
    const f = formOf(), i = {};
    const field = (key, label, o = {}, tag = 'input') => h('label.f', null, label, i[key] = h(tag, { value: f[key] || '', maxLength: tag === 'input' ? 100 : 500, autocomplete: 'off', ...o }));
    const read = () => Object.fromEntries(Object.entries(i).map(([k, e]) => [k, e.value.trim()]).filter(([, x]) => x));
    const parts = [
      field('evName', 'ชื่อผู้ประเมิน'), field('evPos', 'ตำแหน่งผู้ประเมิน', { list: 'pos-list', placeholder: isHead() ? 'เช่น รองคณบดี' : 'เช่น หัวหน้าสาขาวิชา' }),
      h('datalist', { id: 'pos-list' }, ['หัวหน้าสาขาวิชา', 'รองคณบดี', 'คณบดี', 'ผู้อำนวยการวิทยาลัย'].map(value => h('option', { value }))),
      field('evAff', 'สังกัดผู้ประเมิน'),
      field('agreed', 'วันที่ลงนามข้อตกลง', { type: 'date' }), field('signed', 'วันที่ลงนามผลการประเมิน', { type: 'date' }),
      h('details', { open: !!(f.good || f.grow) }, h('summary', null, 'ความเห็นเพิ่มเติมของผู้ประเมิน'), h('div.group', null,
        field('good', 'จุดเด่น หรือสิ่งที่ควรปรับปรุงแก้ไข', {}, 'textarea'), field('grow', 'ข้อเสนอแนะเกี่ยวกับวิธีส่งเสริมและพัฒนา', {}, 'textarea'))),
    ];
    const close = sheet('dlg', `ผู้ประเมินและการลงนาม ${shortPeriod(period)}`, [h('p.muted', null, 'เว้นว่างได้ทุกช่อง แล้วเขียนด้วยมือหลังพิมพ์ ลายเซ็นให้ลงบนกระดาษเสมอ'), parts],
      [h('button.btn.main', { onclick: async () => { if (await saveForm(read())) { close(); render(); toast('บันทึกแล้ว'); } } }, 'บันทึก')], { full: true, closeText: 'ยกเลิก', guard: guardOf(() => JSON.stringify(read())) });
  }

  /* ---------- เข้าระบบและเจ้าของแฟ้ม ---------- */
  const complete = p => !!(p.name && Edpex.inArea(p.area, p.major) && p.faculty && (!Drive.on || p.account === Drive.owner)
    && (!Drive.person || (p.first === Drive.person.first && p.last === Drive.person.last)));
  function viewLogin() {
    if (window.STAFF_API && !Drive.verified) {
      const box = h('div.google'), say = h('p.warn', { role: 'alert' });
      const fail = e => { console.error(e); say.textContent = e.message; };
      setTimeout(() => Drive.signInButton(box, render, fail).catch(fail));
      return h('section.card', null, h('img.faculty', { src: 'logo.png', alt: 'คณะบริหารธุรกิจ มหาวิทยาลัยเทคโนโลยีราชมงคลรัตนโกสินทร์' }), h('h2', null, 'เข้าใช้ด้วยบัญชี Google ของคุณ'),
        h('p', null, `สำหรับอาจารย์ที่อยู่ในทะเบียน ใช้อีเมล @${ALLOWED_DOMAIN} ของคุณเอง`), box, say,
        h('p.muted', null, 'แอปไม่เห็นรหัสผ่านของคุณ อาจารย์ท่านอื่นและผู้ดูแลแอปเปิดดูหลักฐานของคุณไม่ได้'));
    }
    const own = h('input', { type: 'checkbox' });
    return h('section.card', null, title('cloud', 'เก็บหลักฐานใน Google Drive ของคุณ'),
      Drive.verified && h('p', null, 'เข้าด้วย ', h('b', null, Drive.verified)),
      h('p', null, 'กดอนุญาตเพื่อให้แอปเก็บหลักฐานใน Drive ของคุณ แอปเห็นเฉพาะไฟล์ที่แอปสร้างเอง'),
      h('button.btn.main', { onclick: e => busy(e.target, 'กำลังเปิดแฟ้ม', async say => { await sync(say); Drive.setPrivate(own.checked); render(); }) }, 'เปิดแฟ้มของฉัน'),
      h('label.check', null, own, h('span', null, 'เครื่องนี้เป็นของฉันคนเดียว ไม่ต้องเข้าระบบทุกครั้งที่เปิด (ตรวจใหม่ทุก 30 วัน)')));
  }
  const FACULTY = 'คณะบริหารธุรกิจ';
  const POSITIONS = ['อาจารย์', 'ผู้ช่วยศาสตราจารย์', 'รองศาสตราจารย์', 'ศาสตราจารย์'];
  // ปุ่มเดียวได้ทั้งคำนำหน้าชื่อและตำแหน่ง
  const RANKS = { 'อ.': 0, 'อ.ดร.': 0, 'ผศ.': 1, 'ผศ.ดร.': 1, 'รศ.': 2, 'รศ.ดร.': 2, 'ศ.': 3, 'ศ.ดร.': 3 };
  // ข้อมูลที่เคยบันทึกด้วยคำเต็ม ให้ตรงกับปุ่ม
  const OLD = { 'อาจารย์': 'อ.', 'อาจารย์ ดร.': 'อ.ดร.' };
  const OTHER = 'อื่น ๆ';
  // กลุ่มปุ่มเลือกได้หนึ่งอย่าง
  function choices1(label, options, value, cls, onpick) {
    const box = h('div.' + cls, { role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button.btn', {
      'data-v': v, 'aria-pressed': String(v === value),
      onclick: () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); onpick(v); },
    }, text)));
    return box;
  }
  function ownerForm(done) {
    const reg = Drive.person, inputs = {};           // ทะเบียนอาจารย์ (ถ้าเข้าผ่านหลังบ้าน)
    const p = { ...reg, ...(profile().account === Drive.owner || !Drive.on ? profile() : {}), ...(reg && { first: reg.first, last: reg.last }) };
    const input = (key, o = {}) => inputs[key] = h('input', { value: p[key] || '', maxLength: 80, autocomplete: 'off', ...o });
    const field = (key, label, o) => h('label.f', null, label, input(key, o));

    // คำนำหน้าเดิมที่ไม่ตรงกับ 8 ปุ่ม (เช่น Mr.) มีปุ่ม "ใช้คำเดิม" เพิ่มให้ ข้อมูลจึงไม่หาย
    const old = OLD[p.title] || p.title;
    const fits = old in RANKS && (!p.position || POSITIONS[RANKS[old]] === p.position);
    let rank = fits ? old : p.position ? OTHER : '';
    const rankPick = choices1('ตำแหน่ง', [...Object.keys(RANKS).map(v => [v, v]), ...(!fits && p.position ? [[OTHER, `ใช้คำเดิม: ${p.title || p.position}`]] : [])], rank, 'ranks', v => { rank = v; });

    // เลือกพื้นที่ก่อน แล้วจึงแสดงสาขาของพื้นที่นั้น ค่าเดิมที่ไม่ตรงรายการต้องเลือกใหม่
    let area = p.area in Edpex.AREAS ? p.area : '';
    let major = Edpex.inArea(area, p.major) ? p.major : '';
    inputs.area = { value: area }; inputs.major = { value: major };
    const majorBox = h('div');
    const drawMajors = () => majorBox.replaceChildren(area
      ? choices1('สาขาวิชา', Edpex.AREAS[area].map(v => [v, v]), major, 'majors', v => { major = v; inputs.major.value = v; })
      : h('p.muted', null, 'แตะเลือกพื้นที่ก่อน'));
    const areaPick = choices1('พื้นที่', Object.keys(Edpex.AREAS).map(v => [v, v]), area, 'areas', v => {
      area = v; inputs.area.value = v;
      if (!Edpex.inArea(v, major)) major = inputs.major.value = '';
      drawMajors();
    });
    drawMajors();

    const sure = h('input', { type: 'checkbox', checked: p.account === Drive.owner && !!p.name });
    return [
      h('p.muted', null, 'พิมพ์เฉพาะชื่อและนามสกุล ที่เหลือแตะเลือก ข้อมูลนี้จะพิมพ์บนใบสรุปและแฟ้มของคุณ'),
      Drive.on && h('p', null, 'บัญชีที่ใช้อยู่ ', h('b', null, Drive.owner), Drive.googleName && ` ชื่อในบัญชี Google: ${Drive.googleName}`),
      h('div.group', null, h('h3', null, 'ตำแหน่ง'), rankPick),
      field('first', 'ชื่อ', { readOnly: !!reg }), field('last', 'นามสกุล', { readOnly: !!reg }),
      reg && h('p.muted', null, 'ชื่อและนามสกุลมาจากทะเบียนอาจารย์ ถ้าไม่ถูกต้องให้แจ้งผู้ดูแลแอป'),
      h('div.group', null, h('h3', null, 'พื้นที่'), p.major && !Edpex.inArea(p.area, p.major) && h('p.warn', null, `เคยบันทึกสาขา "${p.major}" ไว้ กรุณาเลือกพื้นที่และตรวจสาขาอีกครั้ง ข้อมูลอื่นยังอยู่ครบ`), areaPick),
      h('div.group', null, h('h3', null, 'สาขาวิชา'), majorBox),
      Drive.on && h('label.check', null, sure, h('span', null, 'ฉันเป็นเจ้าของบัญชีนี้ และชื่อด้านบนเป็นชื่อของฉัน')),
      h('button.btn.main', { onclick: async () => {
        const v = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim().replace(/\s+/g, ' ')]));
        v.title = rank === OTHER ? p.title || '' : rank;
        v.position = rank === OTHER ? p.position : rank ? POSITIONS[RANKS[rank]] : '';
        const need = [[v.position, rankPick.firstChild, 'กรุณาแตะเลือกตำแหน่ง'], [v.first, inputs.first, 'กรุณาพิมพ์ชื่อ'], [v.last, inputs.last, 'กรุณาพิมพ์นามสกุล'],
          [v.area, areaPick.firstChild, 'กรุณาแตะเลือกพื้นที่'],
          [v.major, majorBox.querySelector('button'), 'กรุณาแตะเลือกสาขาวิชา']].find(([x]) => !x);
        if (need) { need[1].focus(); return toast(need[2]); }
        if (Drive.on && !sure.checked) { sure.focus(); return toast('กรุณายืนยันว่าเป็นเจ้าของบัญชีนี้'); }
        // ตัวย่อตำแหน่งเขียนติดกับชื่อ ส่วนคำอื่นเว้นวรรคตามเดิม
        const prefix = v.title && `${v.title}${v.title in RANKS || /[\u0e00-\u0e7f]$/.test(v.title) ? '' : ' '}`;
        if (await save('profile', { ...v, faculty: FACULTY, name: `${prefix}${v.first} ${v.last}`.trim(), account: Drive.on ? Drive.owner : '' })) { toast('บันทึกแล้ว'); done(); }
      } }, 'บันทึก'),
    ];
  }
  const editOwner = () => { const close = sheet('dlg', 'เจ้าของแฟ้ม', ownerForm(() => { close(); render(); }), null, { full: true, closeText: 'ยกเลิก' }); };
  // ออกจากระบบ: เก็บลง Drive ให้ครบก่อน แล้วจึงลบสำเนาในเครื่อง
  async function logout(say) {
    await sync(say);
    if (dirty || syncing) throw new Error('ยังเก็บลง Drive ไม่ครบ กรุณาลองอีกครั้ง');
    await wipeDevice(); toast('ออกจากระบบแล้ว เครื่องนี้ไม่มีหลักฐานของคุณเหลืออยู่');
  }

  /* ---------- หน้าพิมพ์แฟ้ม ---------- */
  function book() {
    const s = sel();
    return { set: setOf(), head: isHead(), profile: { ...profile(), position: isHead() ? [profile().position, 'หัวหน้าสาขาวิชา'].filter(Boolean).join(' / ') : profile().position }, account: Drive.on ? Drive.owner : '', period, form: formOf(), rows: Object.keys(s).sort((a, b) => order(a) - order(b)).map(c => {
      const evs = evOf(c), v = s[c], k = kpi(c);
      const from = isHead() && isPick(c) ? ` (วช. ${c})` : '';
      return { ...v, id: c, kpi: { ...k, code: short(c, s), name: `${k.name}${v.topic ? `: ${v.topic}` : ''}${from}` }, evs, have: v.have ? v.have === 'yes' : evs.length > 0, review: v.review || [] };
    }) };
  }
  async function download(name, blob) {
    if (inClaude) {
      const d = await window.claude.use('downloads');
      if (!d) throw new Error('หน้านี้บันทึกไฟล์ไม่ได้ กรุณาเปิดในเบราว์เซอร์');
      try { await d.save({ filename: name, data: blob }); toast('บันทึกไฟล์แล้ว'); }
      catch (e) { throw new Error(e.code === 'declined' ? 'ยังไม่ได้บันทึกไฟล์' : 'บันทึกไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง'); }
      return;
    }
    const url = URL.createObjectURL(blob), a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('สร้างไฟล์แล้ว ดูในรายการดาวน์โหลดของเครื่อง');
  }
  const fileName = ext => { const { y, r } = periodOf(period); return `แฟ้มประเมิน_รอบ${r}_${y}${profile().name ? '_' + profile().name.replace(/[\\/:*?"<>|\s]+/g, '_') : ''}.${ext}`; };

  const makePages = async say => {
    const b = book(), pages = await Book.sheets(b, store.getFile, say);
    const front = Book.front(b, pages);
    // แถบสารบัญของ PDF: ปก สารบัญ ใบสรุป แล้วแต่ละตัวชี้วัด
    const marks = [['ปกแฟ้ม', 0], ['สารบัญ', 1], ['ใบสรุปคะแนน', front - 2], ...pages.flatMap((p, i) => p.first ? [[`${p.row.kpi.code} ${p.row.kpi.name}`, front + i]] : [])];
    const fields = [];
    return { jpegs: await Book.images(b, pages, say, fields), marks, fields };
  };
  async function preview(say) {
    const { jpegs, marks, fields } = await makePages(say), urls = jpegs.map(b => URL.createObjectURL(b));
    sheet('dlg', `แฟ้มทั้งหมด ${urls.length} แผ่น`, h('div.pages', null, urls.map((u, i) => h('img', { src: u, alt: `แผ่นที่ ${i + 1}`, loading: 'lazy' }))), [
      h('button.btn', { onclick: e => busy(e.target, 'กำลังสร้าง PDF', async () => download(fileName('pdf'), await Book.pdf(jpegs, marks, fields))) }, 'บันทึก PDF'),
      !inClaude && h('button.btn.main', { onclick: e => busy(e.target, 'กำลังเปิดหน้าพิมพ์', async () => {
        $('print').replaceChildren(...urls.map(u => h('img', { src: u, alt: '' })));
        await Promise.all([...$('print').children].map(i => i.decode()));
        window.print();
      }) }, 'พิมพ์')], { full: true, onclose: () => { $('print').replaceChildren(); urls.forEach(URL.revokeObjectURL); } });
  }

  const ownerCard = (...more) => {
    const p = profile();
    return h('section.card', null, title('user-round', 'เจ้าของแฟ้ม'), h('div', null, h('b', null, p.name), h('p', null, `สาขาวิชา${p.major}  พื้นที่${p.area}  ${p.faculty}`), p.account && h('p.muted', null, p.account)),
      h('button.btn', { onclick: editOwner }, 'แก้ไขชื่อและสาขา'), more);
  };
  let edYear = '';
  function edpexCard() {
    const years = [...new Set(evs().flatMap(e => e.periods.map(p => p.split('-')[0])))].sort().reverse();
    if (!years.includes(edYear)) edYear = '';
    // ใช้เฉพาะข้อของสถานภาพในรอบที่ส่งออก
    const list = evs().map(e => { const ps = e.periods.filter(p => !edYear || p.startsWith(edYear + '-')); return { ...e, kpis: e.kpis.filter(c => ps.some(p => inSet(c, p))) }; });
    const n = Edpex.rows(list, edYear).length;
    return h('section.card', null, title('file-spreadsheet', 'ข้อมูลสำหรับ EdPEx', 'c2'),
      h('p.muted', null, 'ไฟล์ Excel รูปแบบเดียวกันทุกท่าน ส่งให้ผู้ดูแลคณะรวม มีชื่อผลงานและข้อมูลของท่าน ไม่มีคะแนนประเมินตนเอง ไม่มีไฟล์หลักฐาน'),
      h('label.f', null, 'ช่วงข้อมูล', h('select', { onchange: e => { edYear = e.target.value; render(); } },
        [['', 'ทุกปีที่มีข้อมูล'], ...years.map(y => [y, `ปีงบประมาณ ${y}`])].map(([v, label]) => h('option', { value: v, selected: v === edYear }, label)))),
      h('p.muted', null, n ? `จะส่งออก ${n} ผลงาน เฉพาะรายการที่เลือกตัวชี้วัดแล้ว` : 'ยังไม่มีหลักฐานที่เลือกตัวชี้วัดในช่วงนี้'),
      h('button.btn', { disabled: !n, onclick: e => busy(e.currentTarget, 'กำลังสร้าง Excel', async () => {
        const who = (profile().name || '').replace(/[\\/:*?"<>|\s]+/g, '_');
        await download(`EdPEx_${edYear || 'ทุกปี'}${who ? '_' + who : ''}.xlsx`, await Edpex.workbook({ evs: list, year: edYear, profile: profile(), kpiName: c => `${c[0] === 'H' ? 'หัวหน้าสาขา ' : ''}${c.replace(/^H/, '')} ${kpi(c)?.name || ''}` }));
      }) }, icon('file-spreadsheet'), 'ส่งออกข้อมูล EdPEx'));
  }
  // ข้อที่เลือกคู่กันแล้วอาจเป็นงานเดียวกัน ซึ่งแบบฟอร์มห้ามนับซ้ำระหว่างส่วน
  const clashes = () => { const s = sel(); return setOf().pairs.filter(([a, b]) => s[a] && s[b]).map(([a, b]) => `ข้อ ${label(a)} กับข้อ ${label(b)} เป็นงานลักษณะเดียวกัน ตรวจว่าไม่ได้นับผลงานชิ้นเดียวกันซ้ำ`); };
  function viewOut() {
    if (mustPick()) return [...pickFirst(), ownerCard(), edpexCard(), !Drive.on && sharedCard()];
    const p = profile(), b = book(), warns = [];
    const waiting = current().filter(e => !mine(e).length).length, off = current().filter(e => mine(e).length && !mine(e).some(c => sel()[c])).length;
    if (b.rows.length < 16) warns.push(`เลือกตัวชี้วัดแล้ว ${b.rows.length} จาก 16 ข้อ`);
    const noLevel = b.rows.filter(r => !r.level), noEv = b.rows.filter(r => !r.have);
    if (noLevel.length) warns.push(`ยังไม่ให้คะแนน: ${noLevel.map(r => r.kpi.code).join(', ')}`);
    if (noEv.length) warns.push(`ยังไม่มีหลักฐาน: ${noEv.map(r => r.kpi.code).join(', ')}`);
    warns.push(...clashes());
    if (waiting) warns.push(`มีหลักฐาน ${waiting} รายการที่ยังไม่เลือกตัวชี้วัด จะไม่ถูกพิมพ์`);
    if (off) warns.push(`มีหลักฐาน ${off} รายการอยู่ในข้อที่ไม่ได้ใช้รอบนี้ จะไม่ถูกพิมพ์`);
    return [
      ownerCard(h('p.muted', null, b.form.evName ? `ผู้ประเมิน: ${b.form.evName}` : 'ยังไม่ได้ใส่ชื่อผู้ประเมิน'), h('button.btn', { onclick: editForm }, 'ผู้ประเมิน วันที่ลงนาม และความเห็น')),
      warns.length > 0 && h('div.note', null, h('b', null, 'พิมพ์ได้เลย แต่ควรตรวจก่อน'), h('ul', null, warns.map(t => h('li', null, t)))),
      h('section.card', null, title('printer', 'แฟ้ม A4', 'red'), h('p.muted', null, 'ปกแฟ้ม สารบัญพร้อมเลขหน้า ใบสรุป 2 แผ่น แล้วต่อด้วยหลักฐานเรียงตามเลขตัวชี้วัด หน้าละแผ่น ทุกแผ่นมีชื่อตัวชี้วัด กิจกรรม และวันที่'),
        h('p.muted', null, 'ตรวจแบบไม่ใช้กระดาษ: ส่งไฟล์ PDF ให้ผู้ประเมิน เปิดบน iPad หรือคอมพิวเตอร์ พิมพ์คะแนนลงในช่องหรือเขียนด้วยปากกาได้ แตะรายการในสารบัญเพื่อไปหน้านั้น'),
        h('button.btn.main', { onclick: e => busy(e.target, 'กำลังจัดแฟ้ม', preview) }, icon('printer'), inClaude ? 'เปิดดูทั้งแฟ้มและบันทึก PDF' : 'เปิดดูทั้งแฟ้มและพิมพ์'),
        h('button.btn', { onclick: e => busy(e.target, 'กำลังสร้าง Word', async say => { const bk = book(); await download(fileName('docx'), await Book.word(bk, await Book.sheets(bk, store.getFile, say))); }) }, icon('file-text'), 'บันทึกเป็น Word (แก้ไขได้)')),
      h('section.card', null, title('file-spreadsheet', 'แบบ มทร.พม. ' + setOf().form, 'c2'), h('p.muted', null, 'แบบข้อตกลงฉบับเต็มที่กรอกเป้าหมาย ผลการดำเนินงาน คะแนน และรายการหลักฐานให้แล้ว'),
        h('button.btn', { onclick: e => busy(e.currentTarget, 'กำลังสร้าง Excel', async () => download(fileName('xlsx').replace('แฟ้มประเมิน', 'แบบ_มทรพม_' + setOf().file), await Book.excel(book()))) }, icon('file-spreadsheet'), 'บันทึกเป็น Excel (แก้ไขได้)')),
      edpexCard(),
      Drive.on && h('section.card', null, title('cloud', 'Google Drive ของคุณ'),
        h('p.muted', null, Drive.owner ? `บัญชี ${Drive.owner} แยกโฟลเดอร์ตามรอบประเมิน` : 'หลักฐานจะอยู่ใน Drive ของคุณเอง แยกโฟลเดอร์ตามรอบ และเปิดใช้ได้ทุกเครื่อง แอปเห็นเฉพาะไฟล์ที่แอปสร้างเท่านั้น'), driveButton('btn'),
        h('button.btn', { onclick: async e => { const b = e.target; if (await confirmBox('ออกจากระบบ?', 'แอปจะเก็บลง Drive ให้ครบก่อน แล้วลบสำเนาออกจากเครื่องนี้', 'ออกจากระบบ')) { await busy(b, 'กำลังออก', logout); render(); } } }, 'ออกจากระบบ'),
        h('p.muted', null, 'ถ้าใช้เครื่องร่วมกับผู้อื่น ให้ออกจากระบบทุกครั้ง')),
      !Drive.on && sharedCard(),
      h('section.card', null, title('archive', 'ข้อมูลแต่ละรอบ', 'c3'), h('p.muted', null, 'รอบเก่าเก็บไว้ดูย้อนหลังได้ และหลักฐานที่ยังไม่หมดอายุจะขึ้นให้ใช้ซ้ำในรอบใหม่เอง'),
        [...new Set(evs().flatMap(e => e.periods))].sort().map(q => h('div.row.between', null, h('span', null, `${shortPeriod(q)} · ${evs().filter(e => e.periods.includes(q)).length} หลักฐาน`),
          h('button.btn.small.danger', { onclick: async () => {
            if (await confirmBox(`ลบทั้ง${shortPeriod(q)}?`, 'หลักฐานและคะแนนของรอบนี้จะถูกลบ หลักฐานที่ใช้ในรอบอื่นด้วยจะยังอยู่ ควรบันทึก Word หรือ PDF ไว้ก่อน', 'ลบทั้งรอบ')) { await removeRound(q); render(); }
          } }, 'ลบทั้งรอบ')))),
      h('section.card', null, title('shield-check', 'สำรองข้อมูล', 'c4'),
        h('p.muted', null, store.mode === 'device' && !(Drive.on && Drive.owner) ? 'หลักฐานเก็บอยู่ในเครื่องนี้เท่านั้น ถ้าล้างข้อมูลเบราว์เซอร์หรือเปลี่ยนเครื่อง ข้อมูลจะไม่ตามไป ควรบันทึกไฟล์สำรองไว้ใน Google Drive ของคุณ' : 'บันทึกไฟล์สำรองเพื่อย้ายไปเครื่องหรือเว็บอื่นได้'),
        h('div.row.fill', null, h('button.btn', { onclick: e => busy(e.target, 'กำลังสำรอง', backup) }, 'บันทึกไฟล์สำรอง'),
          h('button.btn', { onclick: e => { const btn = e.target; chooseFiles({ accept: 'application/json,.json' }, ([f]) => busy(btn, 'กำลังกู้คืน', () => restore(f))); } }, 'กู้คืนจากไฟล์')),
        h('button.link', { onclick: async e => { const b = e.target; if (await confirmBox('ล้างข้อมูลทั้งหมด?', `หลักฐาน คะแนน และชื่อทุกรอบจะถูกลบ${Drive.on && Drive.owner ? 'จากเครื่องนี้ และโฟลเดอร์ของแอปใน Drive จะย้ายไปถังขยะ' : ''} กู้คืนได้จากไฟล์สำรองเท่านั้น`, 'ล้างทั้งหมด')) { await busy(b, 'กำลังล้าง', removeAll); render(); } } }, 'ล้างข้อมูลทั้งหมด')),
    ];
  }

  /* ---------- สำรองและกู้คืน ---------- */
  const toData = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  function fromData(u) {
    const [head, body] = u.split(','), s = atob(body);
    return new Blob([Uint8Array.from(s, c => c.charCodeAt(0))], { type: head.slice(5).split(';')[0] });
  }
  async function backup() {
    const parts = [`{"app":"acadeva","version":1,"docs":${JSON.stringify(docs)},"files":{`];
    let n = 0;
    for (const e of allEvs()) for (const f of e.files) {
      const b = await store.getFile(f.id);
      if (b) parts.push(`${n++ ? ',' : ''}${JSON.stringify(f.id)}:"${await toData(b)}"`);
    }
    parts.push('}}');
    await download(`สำรอง_BAFolio_${new Date().toISOString().slice(0, 10)}.json`, new Blob(parts, { type: 'application/json' }));
    localStorage.setItem(safeKey(), Date.now()); render();
  }
  async function restore(file) {
    let j;
    try { j = JSON.parse(await file.text()); } catch { /* ตรวจด้านล่าง */ }
    if (j?.app !== 'acadeva' || !j.docs) throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ BA Folio');
    if (!await confirmBox('กู้คืนข้อมูล?', 'ชื่อเจ้าของแฟ้มและรายการเดียวกันจะถูกแทนด้วยข้อมูลจากไฟล์สำรอง รายการอื่นในเครื่องยังอยู่', 'กู้คืน')) return;
    let missing = 0;
    const old = Array.isArray(j.docs.log?.items) ? j.docs.log.items.filter(i => Number.isFinite(i?.t) && typeof i.text === 'string') : [];
    quiet = true;
    try {
    for (const [id, d] of Object.entries(j.docs)) {
      if (!/^(profile|sel-\d{4}-[12]|ev-[\w-]+)$/.test(id) || !d || typeof d !== 'object') continue;
      if (id.startsWith('ev-')) {
        if (!Array.isArray(d.files) || !Array.isArray(d.kpis) || !Array.isArray(d.periods)) continue;
        d.kpis = d.kpis.filter(kpi);
        const files = [];
        for (const f of d.files) {
          if (!j.files?.[f.id]) { missing++; continue; }
          files.push({ ...f, thumb: /^data:image\//.test(f.thumb) ? f.thumb : '', id: await store.putFile(fromData(j.files[f.id])) });
        }
        const old = docs[id]?.files || [];
        if (!await save(id, { ...d, files })) return;
        for (const f of old) await dropFile(f.id);
      } else if (id === 'profile' && Drive.on) continue;   // ชื่อต้องยืนยันกับบัญชีที่เข้าอยู่เสมอ
      else if (!await save(id, d)) return;
    }
    } finally { quiet = false; }
    const all = new Map([...old, ...(docs.log?.items || [])].map(i => [`${i.t}|${i.text}`, i]));
    docs.log = { items: [...all.values()].sort((a, b) => a.t - b.t), mod: Date.now() };
    await note(['กู้คืนข้อมูลจากไฟล์สำรอง']);
    render(); toast(missing ? `กู้คืนแล้ว แต่มี ${missing} ไฟล์ที่ไม่อยู่ในไฟล์สำรอง` : 'กู้คืนข้อมูลแล้ว');
  }

  /* ---------- ใช้เครื่องร่วมกัน ---------- */
  const meUser = () => Users.list().find(u => u.id === me) || { id: me };
  const shared = () => Users.list().length > 1 || !!meUser().salt;
  const switchUser = () => { Users.current = null; location.reload(); };
  // หน้าเลือกแฟ้ม: คืน {id, key}
  function chooseUser() {
    return new Promise(done => {
      $('tabs').hidden = true; $('who').textContent = '';
      const pick = u => { Users.current = u.id; done({ id: u.id, key: null }); };
      const ask = u => {
        const input = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'รหัสแฟ้ม' });
        const bad = h('p.warn', { role: 'alert', hidden: true }, 'รหัสไม่ถูกต้อง');
        const go = async e => {
          e.preventDefault(); bad.hidden = true;
          const key = await Users.unlock(u, input.value);
          if (!key) { bad.hidden = false; return; }
          Users.current = u.id; done({ id: u.id, key });
        };
        $('main').replaceChildren(h('section.card', null, title('shield-check', u.name || 'แฟ้มใหม่', 'c4'),
          h('form.group', { onsubmit: go }, h('label.f', null, 'รหัสแฟ้ม', input), bad, h('button.btn.main', { type: 'submit' }, 'เปิดแฟ้ม')),
          h('p.muted', null, 'ลืมรหัสแล้วกู้ไม่ได้ ต้องลบแฟ้มนี้แล้วกู้คืนจากไฟล์สำรอง'),
          h('button.link', { onclick: list }, 'กลับไปเลือกชื่อ'),
          h('button.link', { onclick: async () => {
            if (!await confirmBox('ลบแฟ้มนี้จากเครื่อง?', `หลักฐานและคะแนนของ ${u.name || 'แฟ้มนี้'} ในเครื่องนี้จะหายถาวร กู้คืนได้จากไฟล์สำรองเท่านั้น`, 'ลบถาวร')) return;
            await (await openStore(u.id)).wipe(); Users.remove(u.id); location.reload();
          } }, 'ลืมรหัส: ลบแฟ้มนี้')));
        input.focus();
      };
      const list = () => $('main').replaceChildren(h('section.card', null, banner(), title('user-round', 'เลือกแฟ้มของคุณ'),
        h('div.pick', null, Users.list().map(u => h('button.opt', { onclick: () => u.salt ? ask(u) : pick(u) }, h('b', null, u.name || 'แฟ้มใหม่'), h('small', null, u.salt ? 'มีรหัส' : 'ไม่ได้ตั้งรหัส')))),
        h('button.btn', { onclick: () => pick({ id: Users.add() }) }, 'เพิ่มอาจารย์ท่านใหม่')));
      const cur = Users.list().find(u => u.id === Users.current);
      if (cur) cur.salt ? ask(cur) : pick(cur); else list();
    });
  }
  function setLock() {
    const a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' });
    const close = sheet('dlg', 'ตั้งรหัสแฟ้ม', [
      h('div.note', null, h('p', null, 'ลืมรหัสแล้วกู้ไม่ได้ เพราะไม่มีระบบกลางเก็บรหัส ควรบันทึกไฟล์สำรองไว้ก่อน (ไฟล์สำรองไม่ถูกเข้ารหัส ให้เก็บในที่ส่วนตัว)')),
      h('label.f', null, 'รหัส (อย่างน้อย 6 ตัว)', a), h('label.f', null, 'พิมพ์รหัสอีกครั้ง', b),
    ], [h('button.btn.main', { onclick: e => busy(e.target, 'กำลังเข้ารหัสแฟ้ม', async () => {
      if (a.value.length < 6) throw new Error('รหัสต้องมีอย่างน้อย 6 ตัว');
      if (a.value !== b.value) throw new Error('รหัสสองช่องไม่ตรงกัน');
      const { key, salt, check } = await Users.newLock(a.value);
      // บันทึกตัวตรวจรหัสก่อน ถ้าค้างกลางทางยังเปิดได้ด้วยรหัสนี้
      if (!Users.update(me, { salt, check })) throw new Error('บันทึกการตั้งค่าไม่ได้ พื้นที่เก็บอาจเต็ม');
      Users.current = me;
      await store.rekey(key); close(); render(); toast('ตั้งรหัสแล้ว');
    }) }, 'ตั้งรหัส')]);
  }
  async function dropLock() {
    if (!await confirmBox('ยกเลิกรหัสแฟ้ม?', 'คนอื่นที่ใช้เบราว์เซอร์เดียวกันจะเปิดดูแฟ้มนี้ได้', 'ยกเลิกรหัส')) return;
    await store.rekey(null); Users.update(me, { salt: undefined, check: undefined }); render(); toast('ยกเลิกรหัสแล้ว');
  }
  async function leaveDevice(btn) {
    if (!await confirmBox('เลิกใช้เครื่องนี้?', 'ขั้นที่ 1 แอปจะบันทึกไฟล์สำรองของคุณก่อน ยังไม่ลบอะไร', 'บันทึกไฟล์สำรอง')) return;
    await busy(btn, 'กำลังสำรอง', backup);
    if (!await confirmBox('เห็นไฟล์สำรองแล้วใช่ไหม?', 'เปิดรายการดาวน์โหลดและตรวจว่ามีไฟล์ สำรอง_BAFolio แล้วย้ายออกจากคอมเครื่องนี้ (เช่น ใส่ Google Drive ของคุณ) เมื่อลบแล้วกู้คืนได้จากไฟล์นี้เท่านั้น', 'มีไฟล์แล้ว ลบข้อมูลของฉัน')) return;
    await store.wipe(); localStorage.removeItem(safeKey()); Users.remove(me); location.reload();
  }
  const sharedCard = () => !inClaude && h('section.card', null, title('user-round', 'ใช้คอมร่วมกับผู้อื่น', 'c4'),
    h('p.muted', null, 'คนที่ใช้เบราว์เซอร์เดียวกันเปิดดูข้อมูลได้ ให้ตั้งรหัสแฟ้ม หรือกด "เลิกใช้เครื่องนี้" เมื่อเสร็จ'),
    meUser().salt ? h('button.btn', { onclick: dropLock }, 'ยกเลิกรหัสแฟ้ม') : h('button.btn', { onclick: setLock }, 'ตั้งรหัสแฟ้ม'),
    shared() && h('button.btn', { onclick: switchUser }, 'ล็อกและสลับผู้ใช้'),
    h('button.btn', { onclick: () => { Users.add(); location.reload(); } }, 'เพิ่มอาจารย์ท่านอื่นในเครื่องนี้'),
    h('button.btn.danger', { onclick: e => leaveDevice(e.currentTarget) }, 'เลิกใช้เครื่องนี้'));
  // แฟ้มที่มีรหัส ล็อกเองเมื่อไม่ได้ใช้ 15 นาที
  let touched = Date.now();
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { touched = Date.now(); }, true);
  setInterval(() => { if (meUser().salt && Date.now() - touched > 15 * 6e4 && !$('dlg').open) switchUser(); }, 3e4);

  /* ---------- เริ่ม ---------- */
  function render() {
    const y = scrollY, p = profile();
    const gate = Drive.closed ? h('section.card', null, h('h2', null, 'แอปยังไม่เปิดใช้งาน'), h('p', null, 'ผู้ดูแลกำลังตั้งค่าการเข้าระบบด้วยบัญชี Google ของมหาวิทยาลัย'))
      : Drive.on && !Drive.unlocked ? viewLogin() : !complete(p) ? h('section.card', null, banner(), title('user-round', 'เจ้าของแฟ้มนี้คือใคร'), ownerForm(() => { render(); scrollTo(0, 0); }),
        !inClaude && h('p.muted', null, 'ข้อมูลเก็บในเบราว์เซอร์ของเครื่องนี้ ถ้าเป็นคอมที่ใช้ร่วมกัน ให้ตั้งรหัสแฟ้มในหน้า "พิมพ์แฟ้ม"'),
        !inClaude && !Drive.on && h('button.link', { onclick: () => chooseFiles({ accept: 'application/json,.json' }, ([f]) => restore(f).catch(e => toast(e.message))) }, 'มีไฟล์สำรองอยู่แล้ว: กู้คืน'),
        !inClaude && Users.list().length > 1 && h('button.link', { onclick: switchUser }, 'เลือกแฟ้มอื่น')) : null;
    $('who').textContent = gate ? '' : p.name;
    if (!gate && !inClaude && p.name && meUser().name !== p.name) Users.write(Users.list().some(u => u.id === me) ? Users.list().map(u => u.id === me ? { ...u, name: p.name } : u) : [{ id: me, name: p.name }]);
    $('tabs').hidden = !!gate;
    if (gate) { $('main').replaceChildren(gate); return; }
    for (const b of $('tabs').children) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    $('main').replaceChildren(...[{ home: viewHome, ev: viewEv, kpi: viewKpi, ask: viewAsk, stat: viewStat, out: viewOut }[tab]()].flat(9).filter(Boolean));
    if (embedded && (aiOn || Drive.on)) $('main').prepend(openOutside());
    scrollTo(0, y);
  }
  function fillPeriods() {
    const { y } = periodOf(currentPeriod()), set = new Set([period]);
    for (const [k, d] of Object.entries(docs)) { if (k.startsWith('sel-')) set.add(k.slice(4)); else if (k.startsWith('ev-') && !d.trashed) d.periods.forEach(p => set.add(p)); }
    for (let k = y - 1; k <= y + 1; k++) { set.add(k + '-1'); set.add(k + '-2'); }
    $('period').replaceChildren(...[...set].sort().map(p => h('option', { value: p, selected: p === period }, shortPeriod(p))));
  }
  $('period').addEventListener('change', e => { period = e.target.value; if (store) render(); });
  $('tabs').addEventListener('click', e => { const t = e.target.closest('button'); if (t && store) { tab = t.dataset.tab; render(); scrollTo(0, 0); } });

  for (const b of $('tabs').children) b.prepend(icon(b.dataset.icon));
  addEventListener('beforeunload', e => { if ($('dlg').open && $('dlg').dataset.edit || syncing || (dirty && Drive.ready)) e.preventDefault(); });
  (async () => {
    fillPeriods();
    const slow = setTimeout(() => { $('main').replaceChildren(h('p.muted', null, 'ยังเชื่อมต่อที่เก็บข้อมูลไม่ได้ กำลังลองต่อ')); }, 10000);
    try {
      AI.set = setOf;
      await AI.init();
      let who = { id: '', key: null };
      if (!inClaude) {
        const l = Users.list();
        if (l.length > 1 || l[0].salt) { clearTimeout(slow); who = await chooseUser(); }
        else who.id = l[0].id;
      }
      me = who.id;
      const s = await openStore(who.id, who.key);
      docs = await s.load(); store = s; snapAll();
      await purge(); $('toast').hidden = true;
      render();
    } catch (e) {
      console.error(e);
      $('main').replaceChildren(h('div.note', null, 'เปิดที่เก็บข้อมูลไม่ได้ ถ้าใช้โหมดส่วนตัว (Private) กรุณาเปิดในหน้าต่างปกติ'));
    } finally { clearTimeout(slow); }
  })();
})();

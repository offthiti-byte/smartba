// รวมไฟล์ EdPEx ของอาจารย์หลายท่าน ทำงานในเครื่องผู้ดูแลเท่านั้น
(function () {
  const { squash, groups, pack, MAP, NONE, AREAS, DEPTS, current } = window.Edpex;
  const $ = id => document.getElementById(id);
  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e ? e[k] = v : e.setAttribute(k, v);
    e.append(...kids.flat(9).filter(x => x != null && x !== false && x !== ''));
    return e;
  };
  const svg = (tag, attrs, ...kids) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...kids);
    return e;
  };

  /* ---------- อ่านไฟล์ ---------- */
  const xml = async (zip, path) => { const f = zip.file(path); return f && new DOMParser().parseFromString(await f.async('string'), 'application/xml'); };
  const tags = (el, name) => [...el.getElementsByTagNameNS('*', name)];
  const text = el => tags(el, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  // รองรับทั้งไฟล์จากแอป (inlineStr) และไฟล์ที่เปิดแล้วบันทึกใหม่ด้วย Excel (sharedStrings)
  async function readRows(file) {
    const zip = await JSZip.loadAsync(file);
    const book = await xml(zip, 'xl/workbook.xml'), rels = await xml(zip, 'xl/_rels/workbook.xml.rels');
    const sheet = book && tags(book, 'sheet').find(s => s.getAttribute('name') === 'ผลงาน');
    if (!sheet) throw new Error('ไม่พบแผ่น "ผลงาน"');
    const rid = sheet.getAttribute('r:id'), target = tags(rels, 'Relationship').find(r => r.getAttribute('Id') === rid).getAttribute('Target');
    const shared = await xml(zip, 'xl/sharedStrings.xml'), strings = shared ? tags(shared, 'si').map(text) : [];
    const doc = await xml(zip, target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    const grid = tags(doc, 'row').map(row => {
      const out = [];
      for (const c of tags(row, 'c')) {
        const col = [...c.getAttribute('r').replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const v = tags(c, 'v')[0]?.textContent ?? '', type = c.getAttribute('t');
        out[col] = type === 'inlineStr' ? text(c) : type === 's' ? strings[+v] ?? '' : v;
      }
      return out;
    });
    const head = grid.shift() || [];
    if (!head.includes('ชื่อกิจกรรมหรือผลงาน') || !head.includes('ตัวชี้วัด')) throw new Error('หัวตารางไม่ตรงกับไฟล์ของแอป');
    return grid.map(r => Object.fromEntries(head.map((k, i) => [k, String(r[i] ?? '').trim()]))).filter(r => r['ชื่อกิจกรรมหรือผลงาน']);
  }

  /* ---------- รวมและนับครั้งเดียว ---------- */
  // Excel อาจเปลี่ยนวันที่เป็นตัวเลขลำดับวันเมื่อบันทึกใหม่
  const isoDate = s => /^\d{5}(\.\d+)?$/.test(s) ? new Date(Math.round((+s - 25569) * 864e5)).toISOString().slice(0, 10) : s;
  const num = s => { const n = Number(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  // ปีงบประมาณ พ.ศ. ของผลงาน: ดูจากวันที่ก่อน ถ้าไม่มีใช้ปีงบประมาณแรกในไฟล์
  function fiscalYear(r) {
    const m = /^(\d{4})-(\d{2})/.exec(isoDate(r['วันที่']));
    if (m) return (+m[1] > 2400 ? +m[1] : +m[1] + 543) + (+m[2] >= 10 ? 1 : 0);
    return parseInt(r['ปีงบประมาณ'], 10) || 0;
  }
  // มีเลขอ้างอิง: เลขเดียวกันคือชิ้นเดียว ไม่มี: ชื่อเดียวกันและวันเดียวกัน (หรือปีเดียวกันถ้าไม่ระบุวัน)
  const keyOf = r => squash(r['เลขอ้างอิง']) ? 'r:' + squash(r['เลขอ้างอิง']) : `t:${squash(r['ชื่อกิจกรรมหรือผลงาน'])}|${isoDate(r['วันที่']) || fiscalYear(r)}`;
  const uniq = list => [...new Set(list.filter(Boolean))];
  let rows = [], split = new Set(), files = 0, area = '';
  function merge() {
    const map = new Map();
    rows.forEach((r, i) => {
      let k = keyOf(r);
      if (split.has(k)) k += '#' + (r['ชื่อ-นามสกุล'] || i);
      map.set(k, [...(map.get(k) || []), r]);
    });
    return [...map.entries()].map(([key, list]) => {
      const codes = uniq(list.flatMap(r => r['ตัวชี้วัด'].split(',').map(s => s.trim()))), amounts = uniq(list.map(r => num(r['จำนวนเงิน (บาท)'])));
      return {
        key, year: Math.min(...list.map(fiscalYear).filter(Boolean), 9999) % 9999, people: uniq(list.map(r => r['ชื่อ-นามสกุล'])), majors: uniq(list.map(r => current(r['สาขาวิชา']))), areas: uniq(list.map(r => r['พื้นที่'])),
        title: list[0]['ชื่อกิจกรรมหรือผลงาน'], date: isoDate(list[0]['วันที่']), codes, groups: groups(codes),
        amount: Math.max(0, ...amounts), differ: amounts.length > 1, ref: uniq(list.map(r => r['เลขอ้างอิง'])).join(', '), impact: uniq(list.map(r => r['ผลที่เกิดขึ้น'])).join(' / '),
      };
    });
  }

  /* ---------- ค่าเป้าหมายและคู่เทียบ (เก็บในเครื่องผู้ดูแล) ---------- */
  const SAVE = 'bafolio-edpex-goals';
  let goals = {};
  try { goals = JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { /* เริ่มว่าง */ }
  const MONEY = '7.5 เงิน';
  const METRICS = [...MAP.map(([id, label]) => ({ id, label: `${id} ${label}`, unit: 'ชิ้น' })), { id: MONEY, label: '7.5 จำนวนเงินรวม', unit: 'บาท' }];
  const goal = (id, year, kind) => { const v = goals[`${id}|${year}|${kind}`]; return v === undefined || v === '' ? null : num(v); };
  function setGoal(k, v) { goals[k] = v; try { localStorage.setItem(SAVE, JSON.stringify(goals)); } catch { /* ใช้ได้ในรอบนี้ */ } }
  const value = (items, m, year) => {
    const of = items.filter(x => x.year === year && x.groups.includes(m.id === MONEY ? '7.5' : m.id));
    return m.id === MONEY ? of.reduce((n, x) => n + x.amount, 0) : of.length;
  };
  const fmt = n => n.toLocaleString('th-TH');

  function chart(items, m, years) {
    const data = years.map(y => ({ y, v: value(items, m, y), t: goal(m.id, y, 't'), c: goal(m.id, y, 'c') }));
    const max = Math.max(1, ...data.flatMap(d => [d.v, d.t || 0, d.c || 0]));
    const W = 320, H = 170, base = 145, top = 22, slot = W / Math.max(years.length, 3), at = v => base - v / max * (base - top);
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${m.label}: ${data.map(d => `ปี ${d.y} ${d.v} ${m.unit}`).join(', ')}` },
      svg('line', { x1: 0, x2: W, y1: base, y2: base, stroke: 'var(--line)' }));
    data.forEach((d, i) => {
      const x = i * slot + slot / 2, w = Math.min(36, slot * .5), y = at(d.v), r = Math.min(4, base - y);
      const group = svg('g', {}, svg('title', {}, `ปี ${d.y}: ${fmt(d.v)} ${m.unit}${d.t != null ? `, เป้าหมาย ${fmt(d.t)}` : ''}${d.c != null ? `, คู่เทียบ ${fmt(d.c)}` : ''}`),
        svg('rect', { x: i * slot, y: 0, width: slot, height: base, fill: 'transparent' }),
        svg('path', { class: 'bar', d: `M${x - w / 2} ${base}V${y + r}q0 ${-r} ${r} ${-r}H${x + w / 2 - r}q${r} 0 ${r} ${r}V${base}Z` }));
      if (d.t != null) group.append(svg('line', { class: 'goal', x1: x - w / 2 - 8, x2: x + w / 2 + 8, y1: at(d.t), y2: at(d.t) }));
      if (d.c != null) group.append(svg('path', { class: 'peer', d: `M${x + w / 2 + 8} ${at(d.c) - 7}l7 7-7 7-7-7z` }));
      const label = svg('text', { x, y: y - 5, 'text-anchor': 'middle' });
      label.textContent = fmt(d.v);
      const year = svg('text', { x, y: H - 8, 'text-anchor': 'middle' });
      year.textContent = d.y;
      group.append(label, year);
      g.append(group);
    });
    return h('figure', null, h('figcaption', null, `${m.label} (${m.unit})`), g);
  }

  const table = (head, body) => h('div', { className: 'scroll' }, h('table', null, h('thead', null, h('tr', null, head.map(x => h('th', null, x)))), h('tbody', null, body.map(r => h('tr', null, r.map(x => h('td', null, x)))))));

  function byDept(items) {
    const names = area ? AREAS[area] : DEPTS;
    const other = items.filter(x => x.majors.some(m => !names.includes(m)) || !x.majors.length);
    return [...names.map(n => [n, items.filter(x => x.majors.includes(n))]), ...(other.length ? [['อื่น ๆ หรือไม่ระบุ (ไฟล์รุ่นเก่า)', other]] : [])];
  }

  function render() {
    const items = merge().filter(x => !area || x.areas.includes(area)), years = uniq(items.map(x => x.year)).sort(), shared = items.filter(x => x.people.length > 1);
    const merged = [...shared.map(x => x.key), ...[...split]];
    if (!rows.length) { $('out').replaceChildren(); return; }
    const people = uniq(rows.filter(r => !area || r['พื้นที่'] === area).map(r => r['ชื่อ-นามสกุล']));
    const count = (m, y) => uniq(items.filter(x => x.year === y && x.groups.includes(m.id)).flatMap(x => x.people)).length;
    $('out').replaceChildren(h('div', { className: 'group' },
      h('section', { className: 'card' }, h('h2', null, 'ภาพรวม'),
        h('label', { className: 'f' }, 'ดูข้อมูลของ', h('select', { id: 'area', onchange: e => { area = e.target.value; render(); } },
          [['', 'ทั้งคณะ (ทุกพื้นที่)'], ...Object.keys(AREAS).map(a => [a, `พื้นที่${a}`])].map(([v, t]) => h('option', { value: v, selected: v === area }, t)))),
        area && h('p', { className: 'muted' }, 'ค่าเป้าหมายและคู่เทียบที่กรอกเป็นของทั้งคณะ'),
        h('p', null, `${files} ไฟล์ อาจารย์ ${people.length} ท่าน ผลงานไม่ซ้ำ ${fmt(items.length)} ชิ้น (จาก ${fmt(rows.filter(r => !area || r['พื้นที่'] === area).length)} รายการที่ส่งมา)`),
        years.length < 3 && h('p', { className: 'warn' }, 'EdPEx ดูแนวโน้มอย่างน้อย 3 ปี ข้อมูลตอนนี้ยังไม่ถึง'),
        h('button', { className: 'btn main', type: 'button', onclick: () => save(items, years).catch(e => { $('status').textContent = e.message; }) }, area ? `บันทึกเป็น Excel ของพื้นที่${area}` : 'บันทึกเป็น Excel รวมของคณะ')),
      h('section', { className: 'card' }, h('h2', null, 'ค่าเป้าหมายและคู่เทียบ'),
        h('p', { className: 'muted' }, 'กรอกเฉพาะที่มี ค่าจะจำไว้ในเบราว์เซอร์เครื่องนี้'),
        h('label', { className: 'f' }, 'ชื่อคู่เทียบ', h('input', { type: 'text', value: goals.peer || '', onchange: e => setGoal('peer', e.target.value) })),
        table(['ตัวชี้วัด', ...years.flatMap(y => [`เป้า ${y}`, `คู่เทียบ ${y}`])], METRICS.map(m => [m.label, ...years.flatMap(y => ['t', 'c'].map(kind =>
          h('input', { type: 'number', min: 0, step: 'any', value: goals[`${m.id}|${y}|${kind}`] ?? '', 'aria-label': `${m.id} ${kind === 't' ? 'เป้าหมาย' : 'คู่เทียบ'} ${y}`, onchange: e => { setGoal(`${m.id}|${y}|${kind}`, e.target.value); render(); } })))]))),
      h('section', { className: 'card' }, h('h2', null, 'แนวโน้มรายปีงบประมาณ'),
        h('div', { className: 'key' }, [['#2a78d6', 'ผลของคณะ'], ['var(--ink)', 'เป้าหมาย (เส้นประ)'], ['#eb6834', `คู่เทียบ${goals.peer ? ` (${goals.peer})` : ''}`]].map(([c, t]) => h('span', null, h('i', { style: `background:${c}` }), t))),
        h('div', { className: 'charts' }, METRICS.map(m => chart(items, m, years))),
        h('h3', null, 'ตัวเลขเดียวกันในรูปตาราง'),
        table(['ตัวชี้วัด', ...years.map(y => `ปี ${y}`)], METRICS.map(m => [m.label, ...years.map(y => m.id === MONEY ? `${fmt(value(items, m, y))} บาท` : `${fmt(value(items, m, y))} ชิ้น, ${count(m, y)} คน`)])),
        items.some(x => x.groups.includes(NONE)) && h('p', { className: 'muted' }, `ยังไม่จัดหมวด ${items.filter(x => x.groups.includes(NONE)).length} ชิ้น (ไม่อยู่ในกราฟ แต่อยู่ในไฟล์ Excel รวม)`)),
      h('section', { className: 'card' }, h('h2', null, 'ผลงานตามสาขาวิชา'),
        h('p', { className: 'muted' }, 'ผลงานที่ทำร่วมกันข้ามสาขานับให้ทุกสาขาที่มีส่วนร่วม ผลรวมของแต่ละสาขาจึงอาจมากกว่าทั้งคณะ'),
        table(['สาขาวิชา', ...years.map(y => `ปี ${y}`)], byDept(items).map(([name, of]) => [name, ...years.map(y => `${fmt(of.filter(x => x.year === y).length)} ชิ้น`)]))),
      merged.length > 0 && h('section', { className: 'card' }, h('h2', null, 'ผลงานที่นับรวมเป็นชิ้นเดียว'),
        h('p', { className: 'muted' }, 'ตรวจด้วยตาอีกครั้ง ถ้าเป็นคนละผลงานให้ติ๊ก "นับแยก"'),
        table(['นับแยก', 'ผลงาน', 'อาจารย์'], uniq(merged).map(k => {
          const list = rows.filter(r => keyOf(r) === k), differ = uniq(list.map(r => num(r['จำนวนเงิน (บาท)']))).length > 1;
          return [h('input', { type: 'checkbox', checked: split.has(k), 'aria-label': `นับแยก ${list[0]['ชื่อกิจกรรมหรือผลงาน']}`, onchange: e => { e.target.checked ? split.add(k) : split.delete(k); render(); } }),
            h('div', null, list[0]['ชื่อกิจกรรมหรือผลงาน'], differ && h('div', { className: 'warn' }, 'จำนวนเงินที่แต่ละท่านกรอกไม่ตรงกัน ใช้ค่าสูงสุด')), uniq(list.map(r => r['ชื่อ-นามสกุล'])).join(', ')];
        })))));
  }

  async function save(items, years) {
    const list = [['ปีงบประมาณ', 'ชื่อกิจกรรมหรือผลงาน', 'วันที่', 'ตัวชี้วัด', 'หมวด EdPEx', 'จำนวนเงิน (บาท)', 'ผู้มีส่วนร่วม', 'พื้นที่', 'สาขาวิชา', 'เลขอ้างอิง', 'ผลที่เกิดขึ้น'],
      ...[...items].sort((a, b) => a.year - b.year).map(x => [x.year || '', x.title, x.date, x.codes.join(', '), x.groups.join(', '), x.amount || '', x.people.join(', '), x.areas.join(', '), x.majors.join(', '), x.ref, x.impact])];
    const sum = [['ตัวชี้วัด', 'ปีงบประมาณ', 'ผลของคณะ', 'หน่วย', 'เป้าหมาย', 'คู่เทียบ', 'ชื่อคู่เทียบ'],
      ...METRICS.flatMap(m => years.map(y => [m.label, y, value(items, m, y), m.unit, goal(m.id, y, 't') ?? '', goal(m.id, y, 'c') ?? '', goals.peer || '']))];
    const blob = await pack([['ผลงานรวม', list, [12, 50, 12, 16, 18, 16, 40, 22, 24, 22, 50]], ['สรุปรายปี', sum, [60, 14, 14, 8, 12, 12, 24]]]);
    const a = h('a', { href: URL.createObjectURL(blob), download: area ? `EdPEx_${area}.xlsx` : 'EdPEx_รวมคณะ.xlsx' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
  }

  $('files').addEventListener('change', async e => {
    const bad = [];
    rows = []; split = new Set(); files = 0; area = '';
    $('status').textContent = 'กำลังอ่านไฟล์';
    for (const f of e.target.files) {
      try { rows.push(...await readRows(f)); files++; } catch (err) { bad.push(`${f.name}: ${/[\u0e00-\u0e7f]/.test(err.message) ? err.message : 'ไม่ใช่ไฟล์ Excel ที่อ่านได้'}`); }
    }
    $('status').textContent = bad.length ? `อ่านไม่ได้ ${bad.length} ไฟล์ (${bad.join('; ')})` : `อ่านแล้ว ${files} ไฟล์`;
    render();
  });
})();

// สร้างแฟ้ม A4: ปกแฟ้ม สารบัญ ใบสรุป 2 แผ่น แล้วเรียงหลักฐานตามเลขตัวชี้วัด หลักฐานหน้าละแผ่น
// book = {set, head, profile, period, form, rows:[{id, kpi, level, target, base, result, have, missing, review:[3], evs}]}
(function () {
  const PT = 200 / 72;              // 200 จุดต่อนิ้ว
  const W = Math.round(595.3 * PT), H = Math.round(841.9 * PT);
  const FONT = 'TH Sarabun Print';
  const TITLE = book => ['ตารางสรุปตัวชี้วัดที่ดำเนินการ', 'ตามข้อตกลงการประเมินผลสัมฤทธิ์ของงาน ของพนักงานมหาวิทยาลัย', book.set.post];
  // ความกว้างคอลัมน์ใบปะหน้า (twips)
  const COLS = [3620, 560, 800, 800, 800, 800, 430, 550, 950, 1500];
  const REVIEW = [1, 2, 3].map(n => `คะแนนจากการตรวจสอบโดยผู้ประเมิน ${n}`);

  const who = p => [`ชื่อผู้รับการประเมิน ${p.name || '........................................'}`,
    `สาขาวิชา${p.major || '..............................'}  ${p.area ? `พื้นที่${p.area}  ` : ''}${p.faculty || 'คณะ....................'}`];
  const owner = b => [b.profile.name, b.account].filter(Boolean).join('  ');
  const score = l => l ? String(l) : '';
  const partRows = (book, n) => book.rows.filter(r => r.kpi.part === n);
  const round2 = n => Math.round(n * 100) / 100;
  const sum = rows => round2(rows.reduce((s, r) => s + (r.level || 0), 0));
  // รวมคะแนนผู้ประเมินเมื่อให้ครบทุกข้อเท่านั้น
  const sumBy = (rows, i) => { return rows.length && rows.every(r => r.review[i]) ? String(round2(rows.reduce((s, r) => s + r.review[i], 0))) : ''; };
  const kpiLine = r => `ตัวชี้วัด ${r.kpi.code} ${r.kpi.name}`;
  const levelLine = r => r.level
    ? `คะแนนประเมินตนเอง ${r.level} จาก 5${r.kpi.levels[r.level] ? ` : ${r.kpi.levels[r.level]}` : ''}` : 'คะแนนประเมินตนเอง ........ จาก 5';
  const evLine = p => `กิจกรรม/ผลงาน : ${p.ev.title}`;
  const evInfo = p => [`วันที่ : ${p.ev.date ? thaiDate(p.ev.date) : '........................'}`,
    `หลักฐานที่ ${p.i} จาก ${p.n}${p.pages > 1 ? ` (หน้า ${p.page}/${p.pages})` : ''}`, p.page === 1 && p.ev.note].filter(Boolean).join('   ');

  // รายการแผ่นหลักฐานทั้งหมดตามลำดับ (ภาพโหลดทีละชิ้น)
  async function sheets(book, getFile, progress) {
    const out = [], total = book.rows.reduce((s, r) => s + r.evs.length, 0);
    let done = 0;
    for (const row of book.rows) {
      let first = true;
      for (const [k, ev] of row.evs.entries()) {
        progress?.(`กำลังเตรียมหลักฐาน ${++done}/${total}`);
        const imgs = [];
        for (const f of ev.files) {
          const blob = await getFile(f.id);
          if (!blob) throw new Error(`ไม่พบไฟล์ "${f.name}" ของหลักฐาน "${ev.title}" กรุณาแนบใหม่`);
          imgs.push(...await Files.pageImages(f, blob));
        }
        if (!imgs.length) imgs.push(null);
        imgs.forEach((img, j) => {
          out.push({ row, ev, img, i: k + 1, n: row.evs.length, page: j + 1, pages: imgs.length, first });
          first = false;
        });
      }
    }
    return out;
  }

  /* ---------- ปกและสารบัญ ---------- */
  const COVER = ['แฟ้มหลักฐานประกอบการประเมิน', 'ผลสัมฤทธิ์ของงาน'];
  const ORG = 'มหาวิทยาลัยเทคโนโลยีราชมงคลรัตนโกสินทร์';
  const coverRows = b => [['ชื่อ-นามสกุล', b.profile.name], ['ตำแหน่ง', b.profile.position], ['สาขาวิชา', b.profile.major], ['พื้นที่', b.profile.area], ['คณะ', (b.profile.faculty || '').replace(/^คณะ/, '')],
    ['ผู้ประเมิน', b.form?.evName]].map(([k, v]) => [k, v || '........................................................']);
  // สารบัญแบ่งเป็นแผ่นด้วยจำนวนบรรทัดโดยประมาณ ใช้ชุดเดียวกันทั้ง Word และ PDF
  // -> {sheets: [[{text, page, kind, mark}]], front: จำนวนแผ่นก่อนหลักฐานแผ่นแรก}
  function contents(book, pages) {
    const list = [{ kind: 'kpi', text: 'ใบสรุปตัวชี้วัดและคะแนน', at: 'sum' }];
    for (const n of [1, 2, 3, 4]) {
      const rows = partRows(book, n);
      if (rows.length) list.push({ kind: 'part', text: book.set.parts[n].title });
      for (const row of rows) {
        const own = pages.map((p, i) => [p, i]).filter(([p]) => p.row === row && p.page === 1);
        list.push({ kind: 'kpi', text: `${row.kpi.code} ${row.kpi.name}`, at: own[0]?.[1], none: own.length ? '' : row.have ? 'ส่งแยกเล่ม' : 'ไม่มี' });
        for (const [p, i] of own) list.push({ kind: 'ev', text: `${p.i}) ${p.ev.title.slice(0, 120)}${p.ev.date ? ` (${thaiDate(p.ev.date)})` : ''}`, at: i });
      }
    }
    const size = x => Math.ceil(x.text.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '').length / 72) + (x.kind === 'part' ? 0.4 : 0);
    const sheets = [[]];
    let used = 0;
    for (const x of list) {
      const s = size(x);
      if (used + s > (x.kind === 'part' ? 32 : 34)) { sheets.push([]); used = 0; }
      sheets.at(-1).push(x); used += s;
    }
    const front = 3 + sheets.length;
    for (const x of list) x.page = x.at === 'sum' ? front - 1 : x.at == null ? null : front + x.at + 1;
    return { sheets, front };
  }

  /* ---------- Word ---------- */
  function word(book, pages, bufs) {
    const D = docx;
    const F = 'TH SarabunPSK';
    const run = (text, o = {}) => new D.TextRun({ text, font: { ascii: F, hAnsi: F, cs: F, eastAsia: F }, size: 28, ...o });
    // ระยะบรรทัดคงที่ เพื่อให้ใบปะหน้าอยู่ใน 2 แผ่นแม้เครื่องไม่มีฟอนต์ TH SarabunPSK
    const para = (text, { spacing, ...o } = {}, r = {}) => new D.Paragraph({ children: [run(text, r)], ...o,
      spacing: { before: 0, after: 0, line: Math.round((r.size || 28) * 11.5), lineRule: D.LineRuleType.EXACT, ...spacing } });
    const C = D.AlignmentType.CENTER;
    const cell = (text, o = {}, p = {}, r = {}) => new D.TableCell({
      margins: { left: 60, right: 60 }, verticalAlign: D.VerticalAlign.CENTER, children: [para(text, p, r)], ...o });
    const width = i => ({ size: COLS[i], type: D.WidthType.DXA });

    const head = () => [
      ...TITLE(book).map(t => para(t, { alignment: C }, { bold: true, size: 32 })),
      para(periodLine(book.period), { alignment: C }, { size: 32 }),
      para(who(book.profile).join('  '), { alignment: C, spacing: { after: 100 } }, { size: 30 }),
    ];
    const small = { size: 22 };
    const thin = n => String(n || '').length > 3 ? { size: 22 } : {};   // คะแนนทศนิยมให้อยู่บรรทัดเดียว
    const thead = () => [
      new D.TableRow({ tableHeader: true, cantSplit: true, children: [
        cell('ตัวชี้วัด', { rowSpan: 2, width: width(0) }, { alignment: C }, { bold: true }),
        cell('คะแนนเต็ม', { rowSpan: 2, width: width(1) }, { alignment: C }, small),
        cell('คะแนนประเมินตนเอง', { rowSpan: 2, width: width(2) }, { alignment: C }, small),
        ...REVIEW.map((t, i) => cell(t, { rowSpan: 2, width: width(3 + i) }, { alignment: C }, small)),
        cell('หลักฐานที่แนบประกอบ', { columnSpan: 2, width: { size: COLS[6] + COLS[7], type: D.WidthType.DXA } }, { alignment: C }, small),
        cell('หลักฐานที่ไม่มี', { rowSpan: 2, width: width(8) }, { alignment: C }, small),
        cell('หมายเหตุ', { rowSpan: 2, width: width(9) }, { alignment: C }, small),
      ] }),
      new D.TableRow({ tableHeader: true, cantSplit: true, children: [
        cell('มี', { width: width(6) }, { alignment: C }, small), cell('ไม่มี', { width: width(7) }, { alignment: C }, small)] }),
    ];
    const blue = { type: D.ShadingType.CLEAR, fill: 'C6D9F1', color: 'auto' };
    const part = n => {
      const P = book.set.parts[n], rows = partRows(book, n), b = { bold: true };
      const mk = (i, t, o = {}, p = {}, r = {}) => cell(t, { width: width(i), ...o }, p, r);
      return [
        new D.TableRow({ cantSplit: true, children: [
          mk(0, P.title, { shading: blue }, {}, b), mk(1, String(P.full), { shading: blue }, { alignment: C }, b),
          mk(2, sum(rows) ? String(sum(rows)) : '', { shading: blue }, { alignment: C }, { ...b, ...thin(sum(rows)) }),
          ...[0, 1, 2].map(i => mk(3 + i, sumBy(rows, i), { shading: blue }, { alignment: C }, { ...b, ...thin(sumBy(rows, i)) })),
          ...[6, 7, 8].map(i => mk(i, '', { shading: blue })),
          mk(9, P.remark, { rowSpan: rows.length + 1, verticalAlign: D.VerticalAlign.TOP }, {}, small),
        ] }),
        ...rows.map(r => new D.TableRow({ cantSplit: true, children: [
          mk(0, `${r.kpi.code} ${r.kpi.name}`, {}, {}, { size: book.head ? 24 : 26 }), mk(1, '5', {}, { alignment: C }), mk(2, score(r.level), {}, { alignment: C }, thin(r.level)),
          ...[0, 1, 2].map(i => mk(3 + i, score(r.review[i]), {}, { alignment: C }, thin(r.review[i]))),
          mk(6, r.have ? '✓' : '', {}, { alignment: C }, { font: 'Segoe UI Symbol', size: 22 }),
          mk(7, r.have ? '' : '✓', {}, { alignment: C }, { font: 'Segoe UI Symbol', size: 22 }),
          mk(8, r.missing || '', {}, {}, small),
        ] })),
      ];
    };
    const total = () => new D.TableRow({ cantSplit: true, height: { value: 560, rule: D.HeightRule.ATLEAST }, children: [
      cell('รวมคะแนน', { width: width(0) }, { alignment: C }, { bold: true }), cell('80', { width: width(1) }, { alignment: C }, { bold: true }),
      cell(sum(book.rows) ? String(sum(book.rows)) : '', { width: width(2) }, { alignment: C }, { bold: true, ...thin(sum(book.rows)) }),
      ...[0, 1, 2].map(i => cell(sumBy(book.rows, i), { width: width(3 + i) }, { alignment: C }, { bold: true, ...thin(sumBy(book.rows, i)) })),
      ...[6, 7, 8, 9].map(i => cell('', { width: width(i) }))] });
    const table = rows => new D.Table({ columnWidths: COLS, layout: D.TableLayoutType.FIXED, alignment: C,
      width: { size: COLS.reduce((a, b) => a + b), type: D.WidthType.DXA }, rows });

    const gap = () => new D.Paragraph({ children: [new D.PageBreak()], spacing: { before: 0, after: 0, line: 20, lineRule: D.LineRuleType.EXACT } });
    const none = { style: D.BorderStyle.NONE, size: 0, color: 'auto' }, clear = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
    const front = [
      para(ORG, { alignment: C, spacing: { before: 1800 } }, { size: 40, bold: true }),
      ...COVER.map((s, i) => para(s, { alignment: C, spacing: { before: i ? 0 : 900 } }, { size: 60, bold: true })),
      para(periodLine(book.period), { alignment: C, spacing: { before: 300, after: 1200 } }, { size: 36 }),
      new D.Table({ columnWidths: [2400, 6000], layout: D.TableLayoutType.FIXED, alignment: C, width: { size: 8400, type: D.WidthType.DXA }, borders: clear,
        rows: coverRows(book).map(([k, v]) => new D.TableRow({ children: [
          cell(k, { width: { size: 2400, type: D.WidthType.DXA }, borders: clear }, { spacing: { after: 160 } }, { size: 36, bold: true }),
          cell(v, { width: { size: 6000, type: D.WidthType.DXA }, borders: clear }, { spacing: { after: 160 } }, { size: 36 })] })) }),
      gap(),
    ];
    const toc = contents(book, pages);
    const ref = x => x.page == null ? [run(x.none)] : x.at === 'sum' ? [run(String(x.page))] : [new D.SimpleField(`PAGEREF ev${x.at} \\h`, String(x.page))];
    for (const rows of toc.sheets) front.push(
      para('สารบัญ', { alignment: C, spacing: { after: 160 } }, { size: 40, bold: true }),
      ...rows.map(x => new D.Paragraph({ tabStops: [{ type: D.TabStopType.RIGHT, position: 10700, leader: D.LeaderType.DOT }],
        indent: { left: x.kind === 'ev' ? 500 : 0, right: 700 }, spacing: { before: x.kind === 'part' ? 120 : 0, after: 0, line: 380, lineRule: D.LineRuleType.EXACT }, shading: x.kind === 'part' ? blue : undefined,
        children: x.kind === 'part' ? [run(x.text, { bold: true })] : [run(x.text, { bold: x.kind === 'kpi' }), run('\t'), ...ref(x)] })), gap());

    const cover = [
      ...front, ...head(), table([...thead(), ...part(1), ...part(2)]),
      new D.Paragraph({ children: [new D.PageBreak()] , spacing: { before: 0, after: 0, line: 20, lineRule: D.LineRuleType.EXACT } }),
      ...head(), table([...thead(), ...part(3), ...part(4), total()]),
      new D.Paragraph({ spacing: { before: 160 }, children: [run('หมายเหตุ', { bold: true, underline: {} }), run('  ให้ผู้ประเมินลงลายมือชื่อกำกับใต้คะแนนรวม')] }),
      para('ลงชื่อ............................................................ผู้รับการประเมิน', { alignment: D.AlignmentType.RIGHT, spacing: { before: 480 } }, { size: 32 }),
      para(`(${book.profile.name || '............................................................'})`, { alignment: D.AlignmentType.RIGHT, indent: { right: 900 } }, { size: 32 }),
    ];

    const body = pages.flatMap((p, k) => {
      const info = evInfo(p), lines = [];
      lines.push(new D.Paragraph({
        heading: p.first ? D.HeadingLevel.HEADING_1 : undefined, pageBreakBefore: k > 0, spacing: { before: 0, after: 0 },
        shading: blue, children: [new D.Bookmark({ id: 'ev' + k, children: [run(kpiLine(p.row), { bold: true, size: 32, color: '000000' })] })],
      }));
      if (p.first) lines.push(para(levelLine(p.row), {}, { size: 28 }));
      lines.push(para(evLine(p), {}, { bold: true, size: 30 }));
      if (info) lines.push(para(info, {}, { size: 26 }));
      if (p.ev.link && p.page === 1) lines.push(new D.Paragraph({ spacing: { before: 0, after: 0 }, children: [/^https?:\/\//i.test(p.ev.link)
        ? new D.ExternalHyperlink({ link: p.ev.link, children: [run(p.ev.link, { size: 26, color: '0563C1', underline: {} })] }) : run(p.ev.link, { size: 26 })] }));
      if (p.img) {
        // เผื่อที่ให้ข้อความด้านบนตามจำนวนบรรทัด เพื่อให้ภาพอยู่ในแผ่นเดียวกัน
        const text = [kpiLine(p.row), p.first && levelLine(p.row), evLine(p), info, p.page === 1 && p.ev.link].filter(Boolean)
          .reduce((s, t) => s + Math.ceil(t.length / 68) * 24, 0);
        const s = Math.min(500 / p.img.w, (700 - text) / p.img.h);
        lines.push(new D.Paragraph({ alignment: C, spacing: { before: 120, after: 0 }, children: [new D.ImageRun({
          type: 'jpg', data: bufs[k], transformation: { width: p.img.w * s * 96 / 72, height: p.img.h * s * 96 / 72 },
          altText: { name: p.ev.title, title: p.ev.title, description: evLine(p) } })] }));
      }
      return lines;
    });

    const page = margin => ({ page: { size: { width: 11906, height: 16838 }, margin } });
    const footer = () => ({ default: new D.Footer({ children: [new D.Paragraph({ alignment: C, children: [
      run(`${owner(book)}   แผ่นที่ `, { size: 24 }),
      new D.TextRun({ children: [D.PageNumber.CURRENT], font: F, size: 24 }), run('/', { size: 24 }),
      new D.TextRun({ children: [D.PageNumber.TOTAL_PAGES], font: F, size: 24 })] })] }) });
    return D.Packer.toBlob(new D.Document({
      title: 'แฟ้มหลักฐานการประเมินผลสัมฤทธิ์ของงาน', creator: book.profile.name || 'BA Folio',
      styles: { default: { document: { run: { font: F, size: 28, language: { value: 'en-US', bidirectional: 'th-TH' } } },
        heading1: { run: { font: F, size: 32, bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: 0 } } } } },
      sections: [
        { properties: page({ top: 764, bottom: 700, left: 540, right: 540, footer: 340 }), footers: footer(), children: cover },
        ...(body.length ? [{ properties: page({ top: 850, bottom: 850, left: 1134, right: 1134, footer: 400 }), footers: footer(), children: body }] : []),
      ],
    }));
  }

  /* ---------- หน้า A4 เป็นภาพ (ดูตัวอย่าง พิมพ์ และ PDF) ---------- */
  const seg = window.Intl?.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  function wrap(x, text, max) {
    const out = [];
    let line = '';
    const words = seg ? [...seg.segment(text)].map(s => s.segment) : text.split(/(\s+)/);
    const push = () => { out.push(line.trimEnd()); line = ''; };
    for (const w of words) {
      if (line && x.measureText(line + w).width > max) push();
      if (!line && !w.trim()) continue;
      if (x.measureText(w).width > max) {            // คำยาวมาก เช่น ลิงก์
        for (const ch of w) { if (line && x.measureText(line + ch).width > max) push(); line += ch; }
      } else line += w;
    }
    if (line.trim()) push();
    return out.length ? out : [''];
  }
  const font = (x, pt, bold) => { x.font = `${bold ? '700' : '400'} ${pt * PT}px "${FONT}"`; };
  function newPage() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.textBaseline = 'alphabetic';
    return [c, x];
  }
  function text(x, t, left, top, max, pt, { bold, align = 'left', lh = 1.12, color = '#000' } = {}) {
    font(x, pt, bold); x.fillStyle = color;
    const step = pt * lh * PT;
    const lines = wrap(x, t, max);
    lines.forEach((l, i) => {
      const w = x.measureText(l).width;
      x.fillText(l, align === 'center' ? left + (max - w) / 2 : align === 'right' ? left + max - w : left, top + step * (i + 0.76));
    });
    return top + step * lines.length;
  }
  const foot = (x, book, n, total) => text(x, `${owner(book)}   แผ่นที่ ${n}/${total}`, 0, H - 34 * PT, W, 12, { align: 'center' });

  function coverPage(book, parts, last, fields = []) {
    const [c, x] = newPage();
    const scale = PT / 20, cw = COLS.map(v => v * scale), left = (W - cw.reduce((a, b) => a + b)) / 2;
    const xs = [left]; cw.forEach(w => xs.push(xs.at(-1) + w));
    let y = 38 * PT;
    TITLE(book).forEach(t => { y = text(x, t, left, y, W - 2 * left, 16, { bold: true, align: 'center' }); });
    y = text(x, periodLine(book.period), left, y, W - 2 * left, 16, { align: 'center' });
    y = text(x, who(book.profile).join('  '), left, y, W - 2 * left, 15, { align: 'center' }) + 5 * PT;
    x.lineWidth = 0.6 * PT; x.strokeStyle = '#000';
    const pad = 3 * PT;
    const height = (t, i, pt, span = 1) => { font(x, pt); return wrap(x, t, xs[i + span] - xs[i] - 2 * pad).length * pt * 1.12 * PT + 4 * PT; };
    const box = (i, y0, h, t, { pt = 14, span = 1, fill, top, ...o } = {}) => {
      const w = xs[i + span] - xs[i];
      if (fill) { x.fillStyle = fill; x.fillRect(xs[i], y0, w, h); }
      x.strokeRect(xs[i], y0, w, h);
      if (t) text(x, t, xs[i] + pad, y0 + (top ? 2 * PT : (h - height(t, i, pt, span) + 4 * PT) / 2), w - 2 * pad, pt, o);
    };
    const num = (i, y0, h, t, o = {}) => box(i, y0, h, t, { align: 'center', ...o, ...(String(t).length > 3 ? { pt: 11 } : {}) });
    const tick = (i, y0, h) => {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = y0 + h / 2, s = 4 * PT;
      x.save(); x.lineWidth = 1.3 * PT; x.beginPath(); x.moveTo(cx - s, cy); x.lineTo(cx - s / 4, cy + s * 0.8); x.lineTo(cx + s, cy - s); x.stroke(); x.restore();
    };
    // ช่องคะแนนผู้ประเมินที่ยังว่าง ให้พิมพ์ลงใน PDF ได้
    const blank = (i, y0, h, name) => fields.push({ name, x: xs[i], y: y0, w: cw[i], h });
    const mid = { pt: 11, align: 'center' };
    const h1 = height('หลักฐานที่แนบประกอบ', 6, 11, 2), h2 = 16 * PT;
    const hh = Math.max(h1 + h2, ...REVIEW.map((t, i) => height(t, 3 + i, 11)), height('คะแนนประเมินตนเอง', 2, 11));
    box(0, y, hh, 'ตัวชี้วัด', { align: 'center', bold: true }); box(1, y, hh, 'คะแนนเต็ม', mid); box(2, y, hh, 'คะแนนประเมินตนเอง', mid);
    REVIEW.forEach((t, i) => box(3 + i, y, hh, t, mid));
    box(6, y, hh - h2, 'หลักฐานที่แนบประกอบ', { ...mid, span: 2 }); box(6, y + hh - h2, h2, 'มี', mid); box(7, y + hh - h2, h2, 'ไม่มี', mid);
    box(8, y, hh, 'หลักฐานที่ไม่มี', mid); box(9, y, hh, 'หมายเหตุ', mid);
    y += hh;
    // ลดขนาดชื่อตัวชี้วัดเมื่อตารางยาวเกินหน้า
    const rowH = (r, pt) => Math.max(20 * PT, height(`${r.kpi.code} ${r.kpi.name}`, 0, pt), height(r.missing || '', 8, 11));
    const room = H - 48 * PT - (last ? 150 * PT : 0) - y;
    const np = [14, 13, 12, 11, 10].find(pt => parts.reduce((s, n) => s + 20 * PT + partRows(book, n).reduce((a, r) => a + rowH(r, pt), 0), 0) <= room) || 10;
    for (const n of parts) {
      const P = book.set.parts[n], rows = partRows(book, n), fill = '#C6D9F1', y0 = y, b = { fill, bold: true, align: 'center' };
      const hs = [20 * PT, ...rows.map(r => rowH(r, np))];
      const need = height(P.remark, 9, 11), have = hs.reduce((a, v) => a + v);
      if (need > have) hs[hs.length - 1] += need - have;
      box(0, y, hs[0], P.title, { fill, bold: true }); box(1, y, hs[0], String(P.full), b); num(2, y, hs[0], sum(rows) ? String(sum(rows)) : '', b);
      for (let i = 3; i < 9; i++) num(i, y, hs[0], i < 6 ? sumBy(rows, i - 3) : '', b);
      for (let i = 0; i < 3; i++) if (!sumBy(rows, i)) blank(3 + i, y, hs[0], `ผู้ประเมิน ${i + 1} รวมส่วนที่ ${n}`);
      y += hs[0];
      rows.forEach((r, k) => {
        const h = hs[k + 1];
        box(0, y, h, `${r.kpi.code} ${r.kpi.name}`, { pt: np }); box(1, y, h, '5', { align: 'center' }); num(2, y, h, score(r.level));
        for (let i = 3; i < 8; i++) num(i, y, h, i < 6 ? score(r.review[i - 3]) : '');
        for (let i = 0; i < 3; i++) if (!r.review[i]) blank(3 + i, y, h, `ผู้ประเมิน ${i + 1} ข้อ ${r.kpi.code}`);
        tick(r.have ? 6 : 7, y, h);
        box(8, y, h, r.missing || '', { pt: 11 });
        y += h;
      });
      box(9, y0, y - y0, P.remark, { pt: 11, top: true });
    }
    if (last) {
      const h = 30 * PT, b = { bold: true, align: 'center' };
      box(0, y, h, 'รวมคะแนน', b); box(1, y, h, '80', b); num(2, y, h, sum(book.rows) ? String(sum(book.rows)) : '', b);
      for (let i = 3; i < 10; i++) num(i, y, h, i < 6 ? sumBy(book.rows, i - 3) : '', b);
      for (let i = 0; i < 3; i++) if (!sumBy(book.rows, i)) blank(3 + i, y, h, `ผู้ประเมิน ${i + 1} รวมคะแนน`);
      y = text(x, 'หมายเหตุ  ให้ผู้ประเมินลงลายมือชื่อกำกับใต้คะแนนรวม', left, y + h + 10 * PT, W, 14) + 28 * PT;
      const sw = 330 * PT, sx = W - left - sw;
      y = text(x, 'ลงชื่อ.............................................ผู้รับการประเมิน', sx, y, sw, 16, { align: 'center' });
      text(x, `(${book.profile.name || '.......................................................'})`, sx, y + 3 * PT, sw, 16, { align: 'center' });
    }
    return c;
  }

  function frontPage(book) {
    const [c, x] = newPage(), left = 70 * PT, max = W - 2 * left;
    x.fillStyle = '#2b2a7a'; x.fillRect(0, 0, W, 16 * PT);
    let y = text(x, ORG, left, 120 * PT, max, 22, { bold: true, align: 'center' }) + 60 * PT;
    for (const s of COVER) y = text(x, s, left, y, max, 30, { bold: true, align: 'center' });
    y = text(x, periodLine(book.period), left, y + 12 * PT, max, 17, { align: 'center' }) + 80 * PT;
    for (const [k, v] of coverRows(book)) {
      text(x, k, left, y, 110 * PT, 19, { bold: true });
      y = text(x, v, left + 115 * PT, y, max - 115 * PT, 19) + 10 * PT;
    }
    return c;
  }
  function contentsPage(rows, links) {
    const [c, x] = newPage(), left = 50 * PT, max = W - 2 * left, side = 62 * PT;
    let y = text(x, 'สารบัญ', left, 40 * PT, max, 20, { bold: true, align: 'center' }) + 8 * PT;
    for (const r of rows) {
      const y0 = y, part = r.kind === 'part', in0 = r.kind === 'ev' ? 22 * PT : 0;
      if (part) { y += 5 * PT; x.fillStyle = '#C6D9F1'; x.fillRect(left, y, max, 20 * PT); text(x, r.text, left + 4 * PT, y + PT, max, 15, { bold: true }); y += 22 * PT; continue; }
      const o = { bold: r.kind === 'kpi', lh: 1.25 };
      font(x, 14, o.bold);
      const lines = wrap(x, r.text, max - side - in0), end = left + in0 + x.measureText(lines.at(-1)).width;
      y = text(x, r.text, left + in0, y, max - side - in0, 14, o);
      const label = r.page == null ? r.none : String(r.page), base = y - 14 * 1.25 * PT;
      text(x, label, left + max - side, base, side, 14, { align: 'right', lh: 1.25 });
      const stop = left + max - x.measureText(label).width - 5 * PT;
      for (let d = end + 5 * PT; d < stop; d += 4 * PT) x.fillRect(d, base + 13 * PT, PT, PT);
      if (r.page != null) links.push({ to: r.page - 1, x: left, y: y0, w: max, h: y - y0 });
    }
    return c;
  }

  async function evidencePage(p) {
    const [c, x] = newPage(), left = 50 * PT, max = W - 2 * left;
    let y = 42 * PT;
    font(x, 16, true);
    const hh = wrap(x, kpiLine(p.row), max - 8 * PT).length * 16 * 1.12 * PT + 4 * PT;
    x.fillStyle = '#C6D9F1'; x.fillRect(left, y, max, hh);
    text(x, kpiLine(p.row), left + 4 * PT, y + PT, max - 8 * PT, 16, { bold: true });
    y += hh + 3 * PT;
    if (p.first) y = text(x, levelLine(p.row), left, y, max, 14);
    y = text(x, evLine(p), left, y, max, 15, { bold: true });
    const info = evInfo(p);
    if (info) y = text(x, info, left, y, max, 13);
    if (p.ev.link && p.page === 1) y = text(x, p.ev.link, left, y, max, 13, { color: '#0b4a9e' });
    if (p.img) {
      const im = await createImageBitmap(p.img.blob);
      y += 8 * PT;
      const s = Math.min(max / im.width, (H - 46 * PT - y) / im.height);
      x.drawImage(im, (W - im.width * s) / 2, y, im.width * s, im.height * s);
      im.close();
    }
    return c;
  }

  let fontsReady;
  const loadFonts = () => fontsReady ||= Promise.all([['400', 'sarabun'], ['700', 'sarabun-bold']].map(async ([weight, f]) => {
    const face = await new FontFace(FONT, `url(vendor/${f}.woff)`, { weight }).load();
    document.fonts.add(face);
  })).catch(e => { fontsReady = null; throw new Error('โหลดแบบอักษรไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่'); });

  // -> [Blob jpeg ต่อแผ่น]
  // fields[แผ่น] = ช่องที่พิมพ์ได้ของใบสรุป และลิงก์ในสารบัญ
  async function images(book, pages, progress, fields = []) {
    await loadFonts();
    const toc = contents(book, pages), total = pages.length + toc.front, out = [];
    const add = async c => {
      foot(c.getContext('2d'), book, out.length + 1, total);
      out.push(await Files.canvasBlob(c, 0.88)); c.width = c.height = 0;
    };
    for (let i = 0; i < toc.front; i++) fields[i] = [];
    await add(frontPage(book));
    for (const [i, rows] of toc.sheets.entries()) await add(contentsPage(rows, fields[1 + i]));
    await add(coverPage(book, [1, 2], false, fields[toc.front - 2]));
    await add(coverPage(book, [3, 4], true, fields[toc.front - 1]));
    for (const [i, p] of pages.entries()) { progress?.(`กำลังจัดหน้า ${toc.front + i + 1}/${total}`); await add(await evidencePage(p)); }
    return out;
  }

  // รวมภาพ JPEG เป็น PDF ขนาด A4
  async function pdf(jpegs, marks = [], fields = []) {
    const enc = new TextEncoder(), parts = [], at = [];
    let size = 0;
    const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length; };
    const obj = (n, d) => { at[n] = size; put(`${n} 0 obj\n${d}\nendobj\n`); };
    put('%PDF-1.4\n%\u00e2\u00e3\n');
    const o0 = 3 + jpegs.length * 3;          // สารบัญและช่องกรอกอยู่ท้ายไฟล์
    const f0 = o0 + (marks.length ? marks.length + 1 : 0);
    const boxes = fields.flatMap((list, page) => list.map(f => ({ ...f, page })));
    const refs = list => list.map(([, i]) => `${f0 + 1 + i} 0 R`).join(' ');
    const hex = t => 'FEFF' + [...Array(t.length)].map((_, i) => t.charCodeAt(i).toString(16).padStart(4, '0')).join('');
    obj(1, `<</Type/Catalog/Pages 2 0 R${marks.length ? `/PageMode/UseOutlines/Outlines ${o0} 0 R` : ''}${boxes.length ? `/AcroForm<</Fields[${refs(boxes.map((b, i) => [b, i]).filter(([b]) => b.name))}]/NeedAppearances true/DA(/Helv 13 Tf 0 g)/DR<</Font<</Helv ${f0} 0 R>>>>>>` : ''}>>`);
    obj(2, `<</Type/Pages/Count ${jpegs.length}/Kids[${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
    for (const [i, blob] of jpegs.entries()) {
      const n = 3 + i * 3, data = new Uint8Array(await blob.arrayBuffer()), draw = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
      obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R${boxes.some(b => b.page === i) ? `/Annots[${refs(boxes.map((b, k) => [b, k]).filter(([b]) => b.page === i))}]` : ''}>>`);
      obj(n + 1, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
      at[n + 2] = size;
      put(`${n + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${data.length}>>stream\n`);
      put(data); put('\nendstream\nendobj\n');
    }
    if (marks.length) {
      obj(o0, `<</Type/Outlines/First ${o0 + 1} 0 R/Last ${o0 + marks.length} 0 R/Count ${marks.length}>>`);
      marks.forEach(([t, page], i) => obj(o0 + 1 + i, `<</Title<${hex(t)}>/Parent ${o0} 0 R/Dest[${3 + page * 3} 0 R/Fit]${i ? `/Prev ${o0 + i} 0 R` : ''}${i < marks.length - 1 ? `/Next ${o0 + i + 2} 0 R` : ''}>>`));
    }
    if (boxes.length) {
      const pt = v => (v / PT).toFixed(1);
      obj(f0, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>');
      const rect = b => `/Rect[${pt(b.x + 3)} ${pt(H - b.y - b.h + 3)} ${pt(b.x + b.w - 3)} ${pt(H - b.y - 3)}]`;
      boxes.forEach((b, i) => obj(f0 + 1 + i, !b.name ? `<</Type/Annot/Subtype/Link/Border[0 0 0]/Dest[${3 + b.to * 3} 0 R/Fit]${rect(b)}>>` : `<</Type/Annot/Subtype/Widget/FT/Tx/T<${hex(b.name)}>/TU<${hex(b.name)}>/F 4/Q 1/MaxLen 4/DA(/Helv 13 Tf 0 g)/P ${3 + b.page * 3} 0 R${rect(b)}>>`));
    }
    const start = size, count = at.length;
    put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  /* ---------- Excel: กรอกลงแบบ มทร.พม. ต้นฉบับของแต่ละสถานภาพ ---------- */
  async function excel(book) {
    const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', PATH = 'xl/worksheets/sheet1.xml';
    const form = book.head ? FORM_HEAD : FORM;
    const zip = await JSZip.loadAsync(form.xlsx, { base64: true });
    const doc = new DOMParser().parseFromString(await zip.file(PATH).async('string'), 'application/xml');
    const cells = new Map([...doc.getElementsByTagNameNS(NS, 'c')].map(c => [c.getAttribute('r'), c]));
    const el = (tag, t) => { const e = doc.createElementNS(NS, tag); if (t != null) e.textContent = t; return e; };
    const merges = doc.getElementsByTagNameNS(NS, 'mergeCells')[0];
    const put = (ref, v, formula) => {
      const c = cells.get(ref);
      c.replaceChildren(); c.removeAttribute('t');
      if (v == null || v === '') return;
      if (typeof v === 'number') { if (formula) c.append(el('f', formula)); c.append(el('v', v)); return; }
      c.setAttribute('t', 'inlineStr');
      const t = el('t', v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')); t.setAttribute('xml:space', 'preserve');
      const is = el('is'); is.append(t); c.append(is);
    };
    // รวมช่องแนวตั้งตลอดแถวของตัวชี้วัด เพื่อให้ข้อความหลายบรรทัดอ่านได้ครบ
    const block = (col, [a, z, , , styles], v) => {
      for (let r = a; r <= z; r++) put(col + r, '');
      put(col + a, v); cells.get(col + a).setAttribute('s', styles[col]);
      if (z > a) { const m = el('mergeCell'); m.setAttribute('ref', `${col}${a}:${col}${z}`); merges.append(m); }
    };
    const { profile: p, form: f, rows } = book, [y, r] = book.period.split('-').map(Number), on = n => (r === n ? '☑' : '☐');
    const aff = `สาขาวิชา${p.major}${p.area ? ` พื้นที่${p.area}` : ''} ${p.faculty}`;
    if (book.head) {
      put('A2', `ข้อตกลงการประเมินผลสัมฤทธิ์ของงานของ ${p.faculty || '........................................................'} มหาวิทยาลัยเทคโนโลยีราชมงคลรัตนโกสินทร์  (องค์ประกอบที่ 1 ผลสัมฤทธิ์ของงาน 80%)`);
      put('B5', `${on(1)}  รอบที่ 1 (1 ตุลาคม ${y - 1} ถึง 31 มีนาคม ${y})`); put('F5', `${on(2)}  รอบที่ 2 (1 เมษายน ${y} ถึง 30 กันยายน ${y})`);
      put('B7', p.name); put('E7', p.position); put('K7', aff);
      put('B8', f.evName); put('E8', [f.evPos, f.evAff].filter(Boolean).join(' '));
    } else {
      put('B3', `${on(1)}  รอบที่ 1 (1 ตุลาคม ${y - 1} ถึง 31 มีนาคม ${y})`); put('E3', `${on(2)}  รอบที่ 2 (1 เมษายน ${y} ถึง 30 กันยายน ${y})`);
      put('B4', p.name); put('E4', p.position); put('L4', aff);
      put('B5', f.evName); put('E5', f.evPos); put('L5', f.evAff);
    }
    const used = new Map(rows.map(x => [x.id, x])), full = new Map([...doc.getElementsByTagNameNS(NS, 'row')].map(e => [+e.getAttribute('r'), e]));
    // ช่องข้อ 2.2.1-2.2.4 ของหัวหน้าสาขา: ข้อที่เลือกจากตำแหน่งวิชาการตามลำดับ
    if (book.head) rows.filter(x => x.id[0] === '2').forEach((x, i) => used.set('S' + (i + 1), x));
    for (const [code, area] of Object.entries(form.rows)) {
      const [a, z, t, unit] = area;
      const x = used.get(code);
      if (!x) { put('B' + a, '-'); continue; }
      if (x.target) put('D' + t, unit ? `${unit} ${x.target}` : x.target);
      if (code[0] === 'S') {
        block('A', area, `${x.kpi.code} ${x.kpi.name}`);
        block('C', area, Object.entries(x.kpi.levels).map(([l, t]) => `ค่าระดับ ${l} = ${t}`).join('\n'));
      }
      if (x.topic) put('C' + a, x.topic);
      if (x.level) put('L' + a, x.level);
      if (x.base) block('E', area, x.base);
      if (x.result) block('K', area, x.result);
      const list = x.evs.map((e, i) => `${i + 1}) ${e.title}${e.date ? ` (${thaiDate(e.date)})` : ''}`);
      if (!list.length && x.have) list.push('ส่งเอกสารแยกเล่ม');
      if (x.missing) list.push(`ยังไม่มี: ${x.missing}`);
      if (list.length) block('M', area, list.join('\n'));
      // ขยายแถวเมื่อข้อความยาวกว่าที่ช่องเดิมรับได้ (12 pt)
      const lines = (s, w) => (s || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil([...l.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '')].length / w)), 0);
      const need = Math.max(code[0] === 'S' ? Math.max(lines(`${x.kpi.code} ${x.kpi.name}`, 45), lines(cells.get('C' + a).textContent, 44)) : 0, lines(x.base, 17), lines(x.result, 12), lines(list.join('\n'), 28)) * 17 / (z - a + 1);
      if (need > 22.5) for (let q = a; q <= z; q++) full.get(q).setAttribute('ht', Math.min(need, 400).toFixed(1));
    }
    merges.setAttribute('count', merges.children.length);
    const total = sum(rows);
    const day = d => (d ? thaiDate(d) : '');
    if (book.head) {
      put('L400', total / 16, 'SUM(L18:L399)/16'); put('M401', total, 'L400*80/5');
      const dots = '........................................................', sign = (who, role) => `ลายมือชื่อ ${dots} ${who ? `(${who}) ` : ''}(${role})`;
      for (const [n, d] of [[410, f.agreed], [418, f.signed]]) {
        if (f.evName) put('A' + n, sign(f.evName, 'ผู้ประเมิน'));
        if (p.name) put('F' + n, sign(p.name, 'ผู้รับการประเมิน'));
        if (d) { put('A' + (n + 1), `วันที่ ${day(d)}`); put('F' + (n + 1), `วันที่ ${day(d)}`); }
      }
      // ความเห็นยาวได้หลายบรรทัด จึงรวมช่องตลอดความกว้างตาราง
      for (const [n, label, v] of [[413, '๑)  จุดเด่น  และ/หรือ สิ่งที่ควรปรับปรุงแก้ไข', f.good], [415, '๒)  ข้อเสนอแนะเกี่ยวกับวิธีส่งเสริมและพัฒนา', f.grow]]) if (v) {
        put('A' + n, `${label}  ${v}`); put('A' + (n + 1), ''); cells.get('A' + n).setAttribute('s', form.note);
        const m = el('mergeCell'); m.setAttribute('ref', `A${n}:M${n + 1}`); merges.append(m);
        const tall = Math.max(24, Math.ceil(`${label}  ${v}`.length / 150) * 20 / 2);
        for (const q of [n, n + 1]) { full.get(q).setAttribute('ht', tall.toFixed(1)); full.get(q).setAttribute('customHeight', '1'); }
      }
      merges.setAttribute('count', merges.children.length);
    } else {
    put('L612', total / 16, 'SUM(L19:L611)/16'); put('L613', total, 'L612*80/5');
    for (const [n, d] of [[619, f.agreed], [630, f.signed]]) {
      put('B' + n, f.evName); put('K' + n, p.name); put('B' + (n + 1), day(d)); put('K' + (n + 1), day(d));
    }
    put('C623', f.good); put('C625', f.grow);
    }
    zip.file(PATH, new XMLSerializer().serializeToString(doc));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  window.Book = {
    excel, sheets, images, pdf, front: (book, pages) => contents(book, pages).front,
    async word(book, pages) {
      const bufs = [];
      for (const p of pages) bufs.push(p.img ? await p.img.blob.arrayBuffer() : null);
      return word(book, pages, bufs);
    },
  };
})();

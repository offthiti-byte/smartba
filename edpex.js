// ส่งออกข้อมูลสำหรับ EdPEx: ผลงานจริงรายชิ้น ไม่มีคะแนนประเมินตนเอง
// แก้การจับคู่ได้ที่ MAP บรรทัดละหมวด: [หมวด, คำอธิบาย, เลขตัวชี้วัด]
// เลขที่ลงท้ายด้วยจุด เช่น '1.2.' หมายถึงทุกข้อที่ขึ้นต้นด้วยเลขนั้น
(function () {
  const MAP = [
    ['7.1', 'ผลลัพธ์ด้านการเรียนรู้ของผู้เรียน บริการต่อลูกค้ากลุ่มอื่น และกระบวนการ', ['1.2.', '2.2.', '1.3.', '2.3.', '2.1.5', '2.1.6', '2.1.7', '3.1', '3.3', '4.8']],
    ['7.3', 'ผลลัพธ์ด้านบุคลากร', ['2.1.3', '2.1.9', '3.7', '3.8', '4.1', '4.9']],
    ['7.4', 'ผลลัพธ์ด้านการนำองค์กรและการกำกับดูแล (รวมสังคม)', ['1.3.', '2.3.', '1.4.', '2.4.', '3.5', '3.6', '3.10', '4.3', '4.4', '4.5']],
    ['7.5', 'ผลลัพธ์ด้านงบประมาณ การเงิน ตลาด และกลยุทธ์', ['1.2.2', '1.3.2', '2.2.2', '2.2.10', '2.3.4', '3.4', '3.9']],
    ['หมวด 4', 'การจัดการความรู้', ['4.6']],
    ['หมวด 5', 'บุคลากร', ['2.1.3', '2.1.9', '3.7', '3.8', '4.9']],
    ['หมวด 6', 'การปฏิบัติการ', ['2.1.1', '2.1.4', '2.1.8', '3.2']],
  ];
  // พื้นที่ของคณะ และสาขาวิชาในแต่ละพื้นที่: [ชื่อที่ใช้ในเอกสาร, หลักสูตรที่รับผิดชอบ]
  const AREAS = {
    'ศาลายา': [
      ['การบัญชี'], ['การตลาด'],
      ['เทคโนโลยีสารสนเทศทางธุรกิจ', 'เทคโนโลยีทางธุรกิจดิจิทัล'],
      ['การจัดการ', 'การจัดการอุตสาหกรรมและโลจิสติกส์'],
      ['การบริหารธุรกิจระหว่างประเทศ', 'หลักสูตรภาษาอังกฤษ'],
    ],
    'บพิตรพิมุข จักรวรรดิ': [
      ['การบัญชี'], ['การตลาด'],
      ['การจัดการ', 'การจัดการทั่วไป และการจัดการโลจิสติกส์'],
      ['เทคโนโลยีสารสนเทศทางธุรกิจ', 'เทคโนโลยีทางธุรกิจดิจิทัล'],
      ['ภาษาอังกฤษธุรกิจ'],
      ['บริหารธุรกิจ', 'หลักสูตรภาษาจีน'],
    ],
    'วังไกลกังวล': [
      ['การบัญชี'],
      ['การตลาด', 'การตลาดดิจิทัล'],
      ['การจัดการ', 'นวัตกรรมการจัดการ'],
      ['เทคโนโลยีสารสนเทศทางธุรกิจ', 'เทคโนโลยีทางธุรกิจดิจิทัล'],
    ],
  };
  const DEPTS = [...new Set(Object.values(AREAS).flat().map(([n]) => n))];
  const inArea = (area, major) => !!AREAS[area]?.some(([n]) => n === major);
  const NONE = 'ยังไม่จัดหมวด';
  const hit = (code, list) => list.some(x => (x.endsWith('.') ? code.startsWith(x) : code === x));
  const groups = kpis => { const g = MAP.filter(([, , list]) => kpis.some(c => hit(c, list))).map(([id]) => id); return g.length ? g : [NONE]; };
  // ชื่อที่ตัดช่องว่างและเครื่องหมายออก ใช้จับผลงานเดียวกันที่หลายท่านส่งมา
  const squash = s => String(s || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
  const dupKey = e => squash(e.ref) || squash(e.title);
  const fiscal = p => p.split('-')[0];

  // evs = หลักฐานที่ไม่อยู่ในถังขยะ, year = ปีงบประมาณ หรือ '' คือทุกปี
  function rows(evs, year) {
    return evs.map(e => ({ e, periods: e.periods.filter(p => !year || fiscal(p) === year).sort() }))
      .filter(x => x.periods.length && x.e.kpis.length);
  }

  async function workbook({ evs, year, profile, kpiName }) {
    const list = rows(evs, year);
    const head = ['ปีงบประมาณ', 'รอบ', 'ชื่อ-นามสกุล', 'ตำแหน่ง', 'พื้นที่', 'สาขาวิชา', 'ชื่อกิจกรรมหรือผลงาน', 'วันที่', 'ตัวชี้วัด', 'ชื่อตัวชี้วัด', 'หมวด EdPEx', 'จำนวนเงิน (บาท)', 'ผู้ร่วมผลงาน', 'เลขอ้างอิง', 'ผลที่เกิดขึ้น', 'ลิงก์', 'กุญแจตรวจซ้ำ'];
    const data = list.map(({ e, periods }) => [
      [...new Set(periods.map(fiscal))].join(', '), periods.map(p => `${p.split('-')[1]}/${fiscal(p)}`).join(', '),
      profile.name, profile.position, profile.area || '', profile.major, e.title, e.date || '', e.kpis.join(', '), e.kpis.map(kpiName).join(' / '),
      groups(e.kpis).join(', '), e.amount === '' || e.amount == null ? '' : Number(e.amount), e.team || '', e.ref || '', e.impact || '', e.link || '', dupKey(e)]);
    const sum = [['หมวด EdPEx', 'คำอธิบาย', 'จำนวนผลงาน (ชิ้น)', 'จำนวนเงินรวม (บาท)'],
      ...[...MAP, [NONE, 'ตัวชี้วัดที่ยังไม่ได้จับคู่']].map(([id, text]) => {
        const of = list.filter(x => groups(x.e.kpis).includes(id));
        return [id, text, of.length, of.reduce((n, x) => n + (Number(x.e.amount) || 0), 0)];
      })];
    const how = [['การจับคู่ตัวชี้วัดกับหมวด EdPEx (เบื้องต้น ยังไม่ได้ตรวจกับเล่มเกณฑ์โดยงานประกันคุณภาพ)'],
      ...MAP.map(([id, text, codes]) => [id, text, codes.join(', ')]),
      [''], ['วิธีรวมของคณะ'],
      ['1) คัดลอกแถวข้อมูลในแผ่น "ผลงาน" ของทุกท่านมาต่อกันในตารางเดียว'],
      ['2) จัดเรียงตามคอลัมน์ "กุญแจตรวจซ้ำ" แถวที่กุญแจตรงกันมักเป็นผลงานเดียวกัน ให้นับครั้งเดียว และตรวจด้วยตาอีกครั้ง'],
      ['ผู้ดูแลใช้หน้า "รวมข้อมูล EdPEx" (admin.html) แทนการคัดลอกเองได้'],
      ['3) อย่าบวกแผ่น "สรุป" ของแต่ละท่านเข้าด้วยกัน เพราะผลงานร่วมจะถูกนับซ้ำ'],
      ['ผลงานหนึ่งชิ้นอยู่ได้หลายหมวด ยอดรวมทุกหมวดจึงอาจมากกว่าจำนวนผลงาน']];
    return pack([['ผลงาน', [head, ...data], [12, 8, 26, 18, 20, 16, 46, 12, 14, 50, 18, 16, 30, 20, 46, 30, 30]],
      ['สรุป', sum, [16, 64, 20, 20]], ['การจับคู่และวิธีรวม', how, [16, 64, 60]]]);
  }

  // สร้าง .xlsx ขั้นต่ำ: ข้อความเป็น inlineStr จึงไม่ถูกตีความเป็นสูตร
  async function pack(sheets) {
    const x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const col = i => String.fromCharCode(65 + i);
    const NS = 'http://schemas.openxmlformats.org', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const zip = new JSZip();
    zip.file('[Content_Types].xml', `${XML}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
    zip.file('_rels/.rels', `${XML}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    zip.file('xl/workbook.xml', `${XML}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${sheets.map(([n], i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    zip.file('xl/styles.xml', `${XML}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><sz val="11"/><name val="Tahoma"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    sheets.forEach(([, data, widths], i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, `${XML}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data.map((r, n) => `<row r="${n + 1}">${r.map((v, c) => {
      const at = `r="${col(c)}${n + 1}" s="${n ? 2 : 1}"`;
      return typeof v === 'number' && Number.isFinite(v) ? `<c ${at}><v>${v}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${x(v ?? '')}</t></is></c>`;
    }).join('')}</row>`).join('')}</sheetData></worksheet>`));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  window.Edpex = { rows, workbook, pack, groups, squash, MAP, NONE, AREAS, DEPTS, inArea };
})();

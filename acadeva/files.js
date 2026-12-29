// แปลงรูปและ PDF: ย่อรูปก่อนเก็บ และเปลี่ยนแต่ละหน้าของ PDF เป็นภาพสำหรับพิมพ์
(function () {
  const canvasBlob = (c, q = 0.85) => new Promise((ok, no) =>
    c.toBlob(b => b ? ok(b) : no(new Error('แปลงภาพไม่สำเร็จ')), 'image/jpeg', q));

  function toCanvas(src, w, h, max) {
    const s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  async function loadImage(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();      // หมุนภาพตาม EXIF ให้เอง
      return img;
    } catch {
      throw new Error('เปิดรูปนี้ไม่ได้ กรุณาบันทึกเป็น JPG หรือ PNG แล้วลองใหม่');
    } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }

  async function openPdf(blob) {
    try {
      return await pdfjsLib.getDocument({
        data: await blob.arrayBuffer(), isEvalSupported: false, useSystemFonts: true,
      }).promise;
    } catch (e) {
      throw new Error(e?.name === 'PasswordException'
        ? 'PDF นี้ใส่รหัสผ่านไว้ กรุณาบันทึกเป็นไฟล์ที่ไม่มีรหัสก่อน' : 'เปิด PDF นี้ไม่ได้ ไฟล์อาจเสียหาย');
    }
  }

  async function pdfPage(pdf, n, max) {
    const page = await pdf.getPage(n);
    const v = page.getViewport({ scale: 1 });
    const view = page.getViewport({ scale: max / Math.max(v.width, v.height) });
    const c = document.createElement('canvas');
    c.width = Math.round(view.width); c.height = Math.round(view.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: view, background: '#fff' }).promise;
    page.cleanup();
    return c;
  }

  // "1-3,5" -> [1,2,3,5]; เว้นว่าง = ทุกหน้า
  function pageList(text, total) {
    const out = new Set();
    for (const p of (text || '').split(/[,\s]+/)) {
      const m = p.match(/^(\d+)(?:[-–](\d+))?$/);
      if (m) for (let i = +m[1]; i <= Math.min(+(m[2] || m[1]), total); i++) if (i > 0) out.add(i);
    }
    return out.size ? [...out].sort((a, b) => a - b) : Array.from({ length: total }, (_, i) => i + 1);
  }

  // ตัดช่องว่างและวรรณยุกต์ออกก่อนเทียบ เพราะ PDF ภาษาไทยมักเก็บตัวอักษรไม่ครบหรือสลับที่
  const plain = t => t.normalize('NFKC').toLowerCase().replace(/[\s.\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\uf700-\uf71f]/g, '').replace(/\u0e33/g, '\u0e32');

  const MAX_FILE = 30 * 1024 * 1024;

  window.Files = {
    canvasBlob, pageList,
    // รับไฟล์จากผู้ใช้ -> {blob, type, pages, thumb}
    async prepare(file) {
      const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (pdf) {
        if (file.size > MAX_FILE) throw new Error('PDF ใหญ่เกิน 30 MB กรุณาแยกเฉพาะหน้าที่ใช้');
        const doc = await openPdf(file);
        const thumb = (await pdfPage(doc, 1, 200)).toDataURL('image/jpeg', 0.6);
        const pages = doc.numPages;
        doc.destroy();
        return { blob: new Blob([await file.arrayBuffer()], { type: 'application/pdf' }), type: 'pdf', pages, thumb };
      }
      if (file.type && !file.type.startsWith('image/'))
        throw new Error('ใช้ได้เฉพาะรูปภาพและ PDF ไฟล์ Word ให้บันทึกเป็น PDF ก่อน');
      const img = await loadImage(file);
      const full = toCanvas(img, img.naturalWidth, img.naturalHeight, 2200);
      return { blob: await canvasBlob(full), type: 'image', pages: 1, thumb: toCanvas(full, full.width, full.height, 200).toDataURL('image/jpeg', 0.6) };
    },
    // หน้าที่มีชื่อนี้ในตัวอักษรของ PDF -> [เลขหน้า]; ไฟล์สแกนไม่มีตัวอักษรจึงได้รายการว่าง
    async findText(blob, name) {
      const doc = await openPdf(blob), out = [], want = plain(name);
      try {
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n), { items } = await page.getTextContent();
          if (plain(items.map(i => i.str).join('')).includes(want)) out.push(n);
          page.cleanup();
        }
      } finally { doc.destroy(); }
      return out;
    },
    // ภาพของทุกหน้าที่จะพิมพ์ -> [{blob, w, h}]
    async pageImages(meta, blob, { max = 1900, limit = Infinity } = {}) {
      if (meta.type !== 'pdf') {
        const img = await loadImage(blob);
        const c = toCanvas(img, img.naturalWidth, img.naturalHeight, max);
        return [{ blob: await canvasBlob(c), w: c.width, h: c.height }];
      }
      const doc = await openPdf(blob), out = [];
      try {
        for (const n of pageList(meta.range, doc.numPages).slice(0, limit)) {
          const c = await pdfPage(doc, n, max);
          out.push({ blob: await canvasBlob(c), w: c.width, h: c.height });
          c.width = c.height = 0;   // คืนหน่วยความจำบนมือถือ
        }
      } finally { doc.destroy(); }
      return out;
    },
  };
})();

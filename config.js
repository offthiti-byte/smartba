// ใส่ Google OAuth Client ID ของเว็บนี้เพื่อเปิดระบบเข้าด้วย Google (วิธีทำอยู่ใน README.md)
// ค่านี้ไม่ใช่ความลับ ถ้าค่านี้หรือ STAFF_API ยังว่าง แอปจะยังไม่เปิดให้ใช้ (ยกเว้นเว้น ALLOWED_DOMAIN ว่างด้วย)
window.GOOGLE_CLIENT_ID = '';

// รับเฉพาะอีเมลของโดเมนนี้ เว้นว่าง = ใช้บัญชี Google ใดก็ได้
window.ALLOWED_DOMAIN = 'rmutr.ac.th';

// ที่อยู่หลังบ้าน (Apps Script ลงท้ายด้วย /exec) ที่ตรวจว่าอีเมลอยู่ในทะเบียนอาจารย์
// จึงกันนักศึกษาที่ใช้โดเมนเดียวกันได้
window.STAFF_API = '';

// ปิดความสามารถ AI ทั้งหมด (โค้ดยังอยู่ใน ai.js) เปลี่ยนเป็น true เพื่อเปิดกลับ
window.AI_ENABLED = false;

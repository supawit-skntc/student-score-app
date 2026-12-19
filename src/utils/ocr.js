// ย่อขนาดรูปก่อนแปลงเป็น base64 ส่งไปสแกน — รูปจากกล้องมือถือมักมีขนาดไฟล์ใหญ่
// มาก (หลาย MB) พอแปลงเป็น base64 แล้วส่งผ่านเน็ตมือถือที่อาจช้ากว่า WiFi คอม
// พิวเตอร์ที่ใช้ทดสอบตอนแรก ทำให้ค้างหรือหลุดกลางทางจนดูเหมือนใช้งานไม่ได้
//
// 2200px กับ quality 0.9 เป็นจุดกึ่งกลางระหว่างเร็ว (ไฟล์เล็กกว่าต้นฉบับมาก) กับ
// คมพอให้ AI อ่านตัวเลข/ตัวอักษรเล็กๆ บนบัตรได้แม่นยำ — ถ้าบัตรไม่เต็มเฟรมตอนถ่าย
// (มีพื้นหลังเยอะ) ตัวอักษรบนบัตรจะยิ่งเหลือความละเอียดน้อยลงไปอีก ควรถ่ายให้บัตร
// เต็มเฟรมและแสงสว่างพอเสมอ จะช่วยความแม่นยำได้มากกว่าการปรับค่าพวกนี้อย่างเดียว
export async function resizeImageForOcr(file, maxDimension = 2200, quality = 0.9) {
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = dataUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    // ย่อไม่สำเร็จไม่ว่าเหตุผลใดก็ตาม ส่งไฟล์ต้นฉบับไปแทน (พฤติกรรมเดิมก่อนแก้)
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
}

// สาขาวิชาของ ปวช. กับ ปวส. เป็นคนละชุดกัน (ชื่อสาขาระดับสูงกว่าเปลี่ยนไปตาม
// ระบบทวิภาคี/สายเทคนิค) จึงแยกลิสต์กันไว้ตามระดับ ไม่รวมโชว์เป็นชุดเดียวยาวๆ
// เพราะจะทำให้หน้าฟอร์มดูรกเกินจำเป็น (ดู MAJORS_BY_LEVEL ด้านล่าง — ฟอร์มเลือก
// แสดงเฉพาะสาขาของระดับที่เลือกไว้ ณ ขณะนั้นเท่านั้น)
const MAJORS_PVC = [
  "เทคโนโลยีธุรกิจดิจิทัล", "เทคโนโลยีสารสนเทศ", "ช่างเทคนิคคอมพิวเตอร์",
  "ช่างยนต์", "ช่างกลโรงงาน", "ช่างเชื่อมโลหะ", "ไฟฟ้ากำลัง", "อิเล็กทรอนิกส์",
  "ช่างก่อสร้าง", "สถาปัตยกรรม", "เมคคาทรอนิกส์และหุ่นยนต์",
  "การบัญชี", "การตลาด", "การจัดการสำนักงานดิจิทัล",
];

const MAJORS_PVS = [
  "เทคนิคเครื่องกล", "เทคนิคการผลิต", "เทคนิคโลหะ", "ไฟฟ้า", "เทคโนโลยีอิเล็กทรอนิกส์",
  "ช่างก่อสร้าง", "เทคนิคสถาปัตยกรรม", "เมคคาทรอนิกส์และหุ่นยนต์",
  "เทคโนโลยีคอมพิวเตอร์", "การบัญชี", "การตลาด", "เทคโนโลยีธุรกิจดิจิทัล",
  "การจัดการธุรกิจค้าปลีก", "การจัดการสำนักงานดิจิทัล", "เทคโนโลยีสารสนเทศ",
];

export const MAJORS_BY_LEVEL = {
  "ปวช.": MAJORS_PVC,
  "ปวส.": MAJORS_PVS,
};

// รวมทุกสาขาจากทั้งสองระดับไว้ชุดเดียว (ตัดชื่อซ้ำออก) — ใช้เฉพาะตอนจับคู่ข้อความ
// ที่ AI อ่านได้จากบัตรนักศึกษาเท่านั้น (parseOcrCardData ด้านล่าง) เพราะตอนสแกน
// ยังไม่รู้ล่วงหน้าว่าบัตรใบนั้นเป็นของ ปวช. หรือ ปวส. กว่าจะรู้ระดับก็ต้องอ่านจาก
// ข้อความในบัตรพร้อมๆ กันนั่นแหละ — ห้ามใช้ตัวแปรนี้ไปแสดงเป็นตัวเลือกในฟอร์มเด็ดขาด
// (ใช้ MAJORS_BY_LEVEL[level] แทนเสมอ ไม่งั้นจะกลับไปดูรกเหมือนก่อนแยกลิสต์)
const ALL_MAJORS = [...new Set([...MAJORS_PVC, ...MAJORS_PVS])];


// ==========================================================================
// แยกข้อมูลบัตรนักเรียนจากคำตอบของ AI OCR
//
// หลักการ: "ไม่เชื่อการจัดช่องของ AI" — ให้ AI แค่ถอดข้อความบนบัตร (ดู prompt ใน Service_OCR.gs)
// แล้วโค้ดตรงนี้หาข้อมูลจากป้ายกำกับที่พิมพ์อยู่บนบัตรเอง ("ชื่อ-สกุล", "เลขประจำตัว", "สาขาวิชา",
// "ระดับ") ผลจึงคงที่ทุกครั้ง ไม่ขึ้นกับว่ารอบนั้น AI จะตอบรูปแบบไหน
//
// ปัญหาเดิมที่แก้ (ทดสอบจริงก่อนใช้งาน 12/2569):
//   1. ชื่อหาย — prompt เดิมสั่งให้ AI ตอบชื่อว่างเมื่อไม่แน่ใจ และตัวทำความสะอาดลบคำว่า "ชื่อ"/"สกุล"
//      ทุกตำแหน่งในชื่อ (นามสกุลอย่าง "ศรีสกุล" กลายเป็น "ศรี") — ตอนนี้ลบเฉพาะป้ายกำกับต้นบรรทัด
//   2. ได้ชื่อผู้อำนวยการมาแทน — ชื่อที่อยู่ในวงเล็บหรือบรรทัดก่อนคำว่า "ผู้อำนวยการ" ถูกตัดทิ้งเสมอ
//   3. ข้อมูลทั้งบัตรไปกองอยู่ในช่องชื่อ — ตอนนี้ตัดชื่อที่ป้ายกำกับถัดไป/ตัวเลข/ขึ้นบรรทัดใหม่
//   4. บัตรออนไลน์ได้สาขา/คำนำหน้ามั่ว — ตัดสินประเภทบัตรจากข้อความบนบัตรเอง ไม่ใช่จาก AI
//      และบัตรออนไลน์จะไม่กรอกคำนำหน้า/สาขา/ระดับเลย (บัตรแบบนี้ไม่มีข้อมูลเหล่านี้)
// รองรับคำตอบทั้งแบบใหม่ (ข้อความล้วน) และแบบเก่า (JSON ที่มีช่อง rawNameLine ฯลฯ) เพื่อให้
// หน้าเว็บที่ deploy ก่อนกับ Apps Script ที่ยังไม่ได้อัปเดตทำงานร่วมกันได้
// ==========================================================================

const squash = (s) => String(s == null ? '' : s).replace(/\s+/g, '');
const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const toArabicDigits = (s) => String(s).replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)));

// ป้ายกำกับบนบัตร (เผื่อ OCR อ่านสระ/วรรณยุกต์เพี้ยน เช่น "ซื่อ-สกุล", "ชือ - สกุล")
const NAME_LABEL = /(?:ชื่อ|ชือ|ซื่อ|ซือ|ชื้อ|ชี่อ)\s*[-–—]?\s*(?:นาม\s*)?ส\s*กุ?\s*ล\s*:?/;
const ID_LABEL = /เลข\s*ประจ(?:ำ|ํา|า)\s*ตัว(?!\s*ประชาชน)/;
const MAJOR_LABEL = /สาขา\s*(?:วิชา|งาน)?\s*:?/;
const LEVEL_LABEL = /ระดับ\s*(?:ชั้น)?\s*:?/;
// ทุกอย่างที่ถือว่า "จบช่องชื่อแล้ว" ถ้าเจอ
const NAME_STOP = /เลข\s*ประจ|สาขา|ระดับ|ผู้อำนวยการ|บัตรประจ|วิทยาลัย|[0-9(\n]/;
// บรรทัดหัวบัตร/หน้าจอที่ไม่ใช่ชื่อคน
const HEADER_WORDS = /บัตรประจ|วิทยาลัย|ออนไลน์|สมุทรสาคร|Technical|College|ผู้อำนวยการ/i;
const TITLES = [
  // (?![ั-ฺ็-๎]) = ห้ามตามด้วยสระบน/ล่างหรือวรรณยุกต์ กันชื่อจริงที่ขึ้นต้นด้วย "นาย"/"นาง" แต่สะกดต่อ
  // เป็นคำอื่น (เช่น "นายิกา") ถูกตัดเป็นคำนำหน้าผิดๆ
  { re: /^(?:นางสาว|น\.\s*ส\.?|นาง\s+สาว)(?![\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\s*/, title: 'นางสาว' },
  { re: /^นาย(?![\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\s*/, title: 'นาย' },
  { re: /^นาง(?![\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\s*/, title: 'นาง' },
];
// ชื่อที่พิมพ์บนบัตรทุกใบแต่ไม่ใช่นักเรียน — สำรองไว้กรณี OCR ไม่ได้ถอดวงเล็บ/คำว่า "ผู้อำนวยการ" มาด้วย
// (ถ้าเปลี่ยนผู้อำนวยการ ให้เพิ่มชื่อใหม่ที่นี่ ชื่อเก่าเก็บไว้ด้วยเพราะบัตรรุ่นเก่ายังใช้อยู่)
const NON_STUDENT_NAMES = ['พุทธพร ปราโมทย์'];

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// เทียบชื่อสองชื่อแบบยอมให้ OCR อ่านผิดได้เล็กน้อย (ไม่สนช่องว่าง/คำนำหน้า)
function similarName(a, b) {
  const x = squash(stripTitle(a).name);
  const y = squash(stripTitle(b).name);
  if (!x || !y) return false;
  if (Math.min(x.length, y.length) >= 6 && (x.includes(y) || y.includes(x))) return true;
  return levenshtein(x, y) <= Math.max(2, Math.floor(Math.min(x.length, y.length) * 0.2));
}

function stripTitle(raw) {
  const text = String(raw || '').trim();
  for (const t of TITLES) {
    if (t.re.test(text)) return { title: t.title, name: text.replace(t.re, '').replace(/\./g, '').trim() };
  }
  return { title: '', name: text.replace(/\./g, '').trim() };
}

// ดึงข้อความทั้งหมดออกจากคำตอบของ AI ไม่ว่าจะมาเป็นข้อความล้วน markdown หรือ JSON
function readAiResponse(resultText) {
  const raw = toArabicDigits(String(resultText || ''));
  let obj = null;
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try { obj = JSON.parse(jsonMatch[0]); } catch { obj = null; }
  }
  const structured = obj && typeof obj === 'object' ? {
    cardType: String(obj.cardType || ''),
    studentId: String(obj.studentId || ''),
    name: String(obj.rawNameLine || obj.studentName || obj.name || ''),
    major: String(obj.rawMajorLine || obj.major || obj.fieldOfStudy || ''),
    level: String(obj.level || ''),
  } : null;

  let text;
  if (obj && typeof obj === 'object') {
    const free = [obj.natural_text, obj.rawText, obj.text, obj.fullText].filter((v) => typeof v === 'string');
    // คำตอบแบบเก่า (JSON แยกช่อง) ไม่มีข้อความเต็ม — รวมทุกช่องเป็นข้อความเดียวไว้ค้นหาป้ายกำกับ
    // (เผื่อ AI ยัดข้อมูลทั้งบัตรไว้ในช่องชื่อช่องเดียว)
    text = free.length ? free.join('\n') : Object.values(obj).filter((v) => typeof v === 'string').join('\n');
  } else {
    text = raw;
  }
  // ล้างเครื่องหมาย markdown ที่ไม่ใช่ส่วนหนึ่งของบัตร (ตาราง/ตัวหนา/หัวข้อ)
  text = toArabicDigits(text)
    .replace(/\r/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/[*#`|_>]+/g, ' ')
    .replace(/[ \t\u00a0]+/g, ' ');
  const structuredOnly = Boolean(obj && typeof obj === 'object') && !(
    [obj.natural_text, obj.rawText, obj.text, obj.fullText].some((v) => typeof v === 'string')
  );
  return { text, structured, structuredOnly };
}

// ชื่อที่ "ห้ามใช้" — อยู่ในวงเล็บ หรืออยู่บรรทัดเดียวกับ/บรรทัดก่อนคำว่า "ผู้อำนวยการ"
function nonStudentNames(text) {
  const names = [...NON_STUDENT_NAMES];
  for (const m of text.matchAll(/\(([^)]*)\)/g)) names.push(m[1]);
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    const at = line.search(/ผู้อำนวยการ|ผอ\./);
    if (at === -1) return;
    // บรรทัดเดียวกัน: เอาเฉพาะชื่อที่อยู่ติดหน้าคำว่า "ผู้อำนวยการ" (ไม่เอาทั้งบรรทัด เผื่อ OCR ถอดทั้งบัตรมาบรรทัดเดียว)
    const segments = line.slice(0, at).split(/[0-9()]|ระดับ|สาขา|ปว[ชส]\.?/);
    names.push(segments[segments.length - 1]);
    // บรรทัดก่อนหน้า: เฉพาะเมื่อเป็นบรรทัดชื่อล้วน (ไม่มีป้ายกำกับ/ตัวเลข)
    const prev = i > 0 ? lines[i - 1] : '';
    if (prev && !/[0-9]|ชื่อ|สกุล|เลข|สาขา|ระดับ/.test(prev)) names.push(prev.replace(/[()]/g, ''));
  });
  return names.map((n) => n.trim()).filter((n) => squash(n).length >= 4);
}

function cleanName(raw) {
  let s = String(raw || '');
  // ลบเฉพาะป้ายกำกับ "ชื่อ-สกุล" ที่อยู่หน้าชื่อ — ห้ามลบคำว่า "สกุล" กลางชื่อ (นามสกุลมีคำนี้ได้)
  s = s.replace(new RegExp('^\\s*' + NAME_LABEL.source), '');
  s = s.replace(/\([^)]*\)?/g, ' ');
  const stop = s.search(NAME_STOP);
  if (stop !== -1) s = s.slice(0, stop);
  // เก็บเฉพาะตัวอักษรไทย จุด (น.ส.) และช่องว่าง
  s = s.replace(/[^\u0E00-\u0E7F.\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

function isPlausibleName(name, forbidden) {
  const plain = squash(stripTitle(name).name);
  if (plain.length < 3) return false;
  if (HEADER_WORDS.test(name)) return false;
  // ไม่ใช่ชื่อคน: ระดับชั้น ชื่อสาขา หรือคำบอกประเภทบัตร
  if (/^ปว[ชส]\.?$/.test(plain) || ALL_MAJORS.some((m) => squash(m) === plain)) return false;
  return !forbidden.some((f) => similarName(name, f));
}

function findStudentId(text, structuredId) {
  // 1) เลขที่ตามหลังป้าย "เลขประจำตัว" (ไม่ใช่ "เลขประจำตัวประชาชน")
  const labelled = text.match(new RegExp(ID_LABEL.source + '[^0-9\\n]{0,15}([0-9OoIl|][0-9OoIl| \\t-]{8,20})'));
  if (labelled) {
    const digits = labelled[1].replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/\D/g, '');
    if (digits.length === 11) return digits;
  }
  // 2) เลข 11 หลักที่ไม่ติดกับตัวเลขอื่น (ไม่หยิบ 11 หลักแรกของเลขบัตรประชาชน 13 หลัก)
  //    ถ้าเจอมากกว่า 1 ค่าที่ไม่ซ้ำกัน ถือว่ากำกวม ปล่อยว่างให้ครูกรอกเอง ดีกว่าเดาผิดคน
  const found = new Set();
  for (const m of text.matchAll(/(?:^|[^0-9])([0-9]{11})(?![0-9])/g)) found.add(m[1]);
  if (found.size === 1) return [...found][0];
  if (found.size > 1) return '';
  // 3) ช่อง studentId จากคำตอบแบบ JSON รุ่นเก่า
  const digits = String(structuredId || '').replace(/\D/g, '');
  return /^\d{11}$/.test(digits) ? digits : '';
}

function findLevel(text, structuredLevel) {
  const pick = (s) => {
    const hasPvs = /ปว\s*ส/.test(s);
    const hasPvc = /ปว\s*ช/.test(s);
    if (hasPvs && !hasPvc) return 'ปวส.';
    if (hasPvc && !hasPvs) return 'ปวช.';
    return '';
  };
  const m = text.match(new RegExp(LEVEL_LABEL.source + '([^\\n]{0,20})'));
  return (m && pick(m[1])) || pick(text) || pick(structuredLevel || '');
}

// จับคู่ชื่อสาขาที่อ่านได้กับรายชื่อสาขาจริง — ชื่อยาวก่อนเสมอ (กัน "เทคนิคสถาปัตยกรรม" ของ ปวส.
// ถูกจับเป็น "สถาปัตยกรรม" ของ ปวช.) และยอมให้ OCR สะกดผิดเล็กน้อย เพราะชื่อสาขามีชุดตายตัว
function matchMajor(rawMajor, level) {
  const target = squash(rawMajor);
  if (!target) return '';
  const pool = (level && MAJORS_BY_LEVEL[level]) || ALL_MAJORS;
  const byLength = [...pool].sort((a, b) => squash(b).length - squash(a).length);
  const exact = byLength.find((m) => target.includes(squash(m)));
  if (exact) return exact;
  let best = '';
  let bestScore = Infinity;
  for (const m of pool) {
    const cand = squash(m);
    // เทียบกับส่วนต้นของข้อความเท่าความยาวชื่อสาขา (หลังป้าย "สาขาวิชา" อาจมีข้อความอื่นต่อท้าย)
    const dist = levenshtein(target.slice(0, cand.length), cand);
    if (dist < bestScore) { bestScore = dist; best = m; }
  }
  return best && bestScore <= Math.max(1, Math.floor(squash(best).length * 0.2)) ? best : '';
}

function textAfterLabel(text, label) {
  const m = text.match(new RegExp(label.source + '([^\\n]*)'));
  return m ? m[1] : '';
}

// ชื่อบนบัตรออนไลน์: บรรทัดภาษาไทยล้วนที่ไม่ใช่หัวบัตร — เลือกบรรทัดที่อยู่ก่อนเลขประจำตัวที่ใกล้ที่สุด
function findOnlineName(text, studentId, forbidden) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const idIndex = studentId ? lines.findIndex((l) => l.replace(/\s/g, '').includes(studentId)) : -1;
  const candidates = lines
    .map((line, i) => ({ line, i, clean: cleanName(line) }))
    .filter((c) => c.clean && !/[0-9]/.test(c.line) && isPlausibleName(c.clean, forbidden));
  if (!candidates.length) return '';
  if (idIndex !== -1) {
    const before = candidates.filter((c) => c.i < idIndex);
    if (before.length) return before[before.length - 1].clean;
  }
  return candidates[candidates.length - 1].clean;
}

export function parseOcrResponse(resultText) {
  const { text, structured, structuredOnly } = readAiResponse(resultText);
  const s = structured || {};
  const forbidden = nonStudentNames(text + '\n' + (s.name || ''));

  // ประเภทบัตรตัดสินจากข้อความบนบัตร: บัตรแข็งมีป้าย "ชื่อ-สกุล"/"สาขาวิชา" ส่วนบัตรออนไลน์มีคำว่า
  // "ออนไลน์" หรือที่อยู่เว็บ RMS — ใช้ cardType ที่ AI บอกเฉพาะตอนข้อความไม่มีเบาะแสเลย (คำตอบแบบเก่า)
  const hasCardLabels = NAME_LABEL.test(text) || MAJOR_LABEL.test(text) || LEVEL_LABEL.test(text);
  const looksOnline = /ออนไลน์|rms\./i.test(text);
  const isOnline = looksOnline || (!hasCardLabels && /online/i.test(s.cardType || ''));

  const studentId = findStudentId(text, s.studentId);

  let nameLine = '';
  if (!isOnline) {
    const fromLabel = cleanName(textAfterLabel(text, NAME_LABEL));
    if (isPlausibleName(fromLabel, forbidden)) nameLine = fromLabel;
  } else if (!structuredOnly) {
    nameLine = findOnlineName(text, studentId, forbidden);
  }
  if (!nameLine) {
    const fromStructured = cleanName(s.name);
    if (isPlausibleName(fromStructured, forbidden)) nameLine = fromStructured;
  }
  if (!nameLine && !isOnline && !hasCardLabels && !structuredOnly) {
    // ข้อความไม่มีป้ายกำกับ แต่ก็ไม่ใช่บัตรออนไลน์ชัดเจน — ลองหาแบบบรรทัดชื่อล้วน
    nameLine = findOnlineName(text, studentId, forbidden);
  }

  const { title, name } = stripTitle(nameLine);

  let level = '';
  let fieldOfStudy = '';
  if (!isOnline) {
    level = findLevel(text, s.level);
    const majorText = textAfterLabel(text, MAJOR_LABEL) || s.major;
    fieldOfStudy = matchMajor(majorText, level);
    // รู้สาขาแต่ไม่รู้ระดับ และสาขานี้มีในระดับเดียว — เติมระดับให้ได้อย่างปลอดภัย
    if (fieldOfStudy && !level) {
      const inPvc = MAJORS_PVC.includes(fieldOfStudy);
      const inPvs = MAJORS_PVS.includes(fieldOfStudy);
      if (inPvc !== inPvs) level = inPvc ? 'ปวช.' : 'ปวส.';
    }
  }

  return {
    studentId,
    // บัตรออนไลน์ไม่มีคำนำหน้าพิมพ์อยู่ ถ้ามีแปลว่า AI เติมเอง จึงไม่กรอกให้
    nameTitle: isOnline ? '' : title,
    studentName: name,
    fieldOfStudy,
    level,
    cardType: isOnline ? 'online' : 'physical',
  };
}

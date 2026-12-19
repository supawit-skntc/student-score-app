// ทดสอบตัวแยกข้อมูลบัตรนักเรียน (parseOcrResponse ใน ocr.js) — รัน: npm run test:ocr
// ⚠️ ใช้ชื่อ/เลขประจำตัวที่แต่งขึ้นเท่านั้น ห้ามใส่ข้อมูลนักเรียนจริง (repo นี้เป็น public)
import { parseOcrResponse } from './ocr.js';

let pass = 0;
let fail = 0;
function t(name, actual, expected) {
  const keys = Object.keys(expected);
  const ok = keys.every((k) => actual[k] === expected[k]);
  if (ok) pass++; else fail++;
  const got = keys.map((k) => `${k}=${JSON.stringify(actual[k])}`).join(' ');
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : `\n       ได้: ${got}\n       ควรได้: ${JSON.stringify(expected)}`));
}

const physicalCard = (name, id = '66219100777', major = 'เทคโนโลยีธุรกิจดิจิทัล', level = 'ปวช.') => [
  'วิทยาลัยเทคนิคสมุทรสาคร',
  'Samutsakhon Technical College',
  'บัตรประจำตัวนักศึกษา',
  `ชื่อ-สกุล ${name}`,
  `เลขประจำตัว ${id}`,
  'เลขประจำตัวประชาชน 1100000000001',
  `สาขาวิชา ${major}`,
  `ระดับ ${level}`,
  '(นายพุทธพร ปราโมทย์)',
  'ผู้อำนวยการ',
].join('\n');

// ---------- บัตรแข็ง: คำตอบแบบใหม่ (ข้อความที่ถอดจากบัตร) ----------
t('บัตรแข็ง: อ่านครบทุกช่อง', parseOcrResponse(physicalCard('นายเสฏฐวุฒิ ทดลองดี')), {
  studentId: '66219100777', nameTitle: 'นาย', studentName: 'เสฏฐวุฒิ ทดลองดี',
  fieldOfStudy: 'เทคโนโลยีธุรกิจดิจิทัล', level: 'ปวช.', cardType: 'physical',
});
t('บัตรแข็ง: นางสาว + ช่องว่างสองช่องระหว่างชื่อกับนามสกุล', parseOcrResponse(physicalCard('นางสาวฐิติมา  ใจงาม')), {
  nameTitle: 'นางสาว', studentName: 'ฐิติมา ใจงาม',
});
t('นามสกุลที่มีคำว่า "สกุล" ต้องไม่ถูกตัด (บั๊กเดิม)', parseOcrResponse(physicalCard('นายสมชาย ศรีสกุล')), {
  nameTitle: 'นาย', studentName: 'สมชาย ศรีสกุล',
});
t('ชื่อจริงขึ้นต้นด้วย "นาย..." ไม่ถูกตัดเป็นคำนำหน้า', parseOcrResponse(physicalCard('นางสาวนายิกา ทองดี')), {
  nameTitle: 'นางสาว', studentName: 'นายิกา ทองดี',
});
t('ไม่หยิบเลขประจำตัวประชาชน 13 หลัก', parseOcrResponse(physicalCard('นายก้อง ทดสอบ')), { studentId: '66219100777' });
t('เลขประจำตัวมีช่องว่างคั่น + "ประจํา" สะกดแบบนิคหิต', parseOcrResponse(
  physicalCard('นายก้อง ทดสอบ').replace('เลขประจำตัว 66219100777', 'เลขประจําตัว 662 1910 0777'),
), { studentId: '66219100777' });
t('เลขไทย ๐-๙ แปลงเป็นเลขอารบิก', parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '๖๖๒๑๙๑๐๐๗๗๗')), { studentId: '66219100777' });
t('ป้าย "ชื่อ-สกุล" อ่านเพี้ยนเป็น "ซื่อ - สกุล"', parseOcrResponse(physicalCard('นายก้อง ทดสอบ').replace('ชื่อ-สกุล', 'ซื่อ - สกุล')), {
  nameTitle: 'นาย', studentName: 'ก้อง ทดสอบ',
});

// ---------- ปัญหาข้อ 2: ชื่อผู้อำนวยการ ----------
t('ไม่หยิบชื่อผู้อำนวยการ แม้ช่องชื่อนักเรียนอ่านไม่ออก', parseOcrResponse(
  physicalCard('').replace('ชื่อ-สกุล ', 'ชื่อ-สกุล'),
), { studentName: '', nameTitle: '' });
t('ไม่หยิบชื่อผู้อำนวยการ ที่ถอดมาโดยไม่มีวงเล็บและคำว่า ผู้อำนวยการ', parseOcrResponse(
  'บัตรประจำตัวนักศึกษา\nเลขประจำตัว 66219100777\nสาขาวิชา การบัญชี\nระดับ ปวช.\nนายพุทธพร ปราโมทย์',
), { studentName: '', studentId: '66219100777', fieldOfStudy: 'การบัญชี' });
t('JSON แบบเก่า: rawNameLine เป็นชื่อผู้อำนวยการ → ทิ้ง', parseOcrResponse(JSON.stringify({
  cardType: 'physical', studentId: '66219100777', rawNameLine: 'นายพุทธพร ปราโมทย์', rawMajorLine: 'การบัญชี', level: 'ปวช.',
})), { studentName: '', studentId: '66219100777', fieldOfStudy: 'การบัญชี', level: 'ปวช.' });
t('JSON แบบเก่า: ชื่อผู้อำนวยการต่อท้ายในวงเล็บ → ตัดออก', parseOcrResponse(JSON.stringify({
  cardType: 'physical', studentId: '66219100777', rawNameLine: 'นายก้อง ทดสอบ(นายพุทธพร ปราโมทย์)', rawMajorLine: 'การบัญชี', level: 'ปวช.',
})), { nameTitle: 'นาย', studentName: 'ก้อง ทดสอบ' });

// ---------- ปัญหาข้อ 3: ข้อมูลทั้งบัตรไปกองในช่องชื่อ ----------
t('JSON แบบเก่า: ทุกอย่างอยู่ใน rawNameLine ช่องเดียว → แยกครบ', parseOcrResponse(JSON.stringify({
  cardType: 'physical', studentId: '', rawMajorLine: '', level: '',
  rawNameLine: 'ชื่อ-สกุล นายก้อง ทดสอบ เลขประจำตัว 66219100777 เลขประจำตัวประชาชน 1100000000001 สาขาวิชา ช่างยนต์ ระดับ ปวช.',
})), { studentId: '66219100777', nameTitle: 'นาย', studentName: 'ก้อง ทดสอบ', fieldOfStudy: 'ช่างยนต์', level: 'ปวช.' });
t('ข้อความทั้งบัตรอยู่บรรทัดเดียว', parseOcrResponse(physicalCard('นายก้อง ทดสอบ').replace(/\n/g, ' ')), {
  studentId: '66219100777', nameTitle: 'นาย', studentName: 'ก้อง ทดสอบ', fieldOfStudy: 'เทคโนโลยีธุรกิจดิจิทัล', level: 'ปวช.',
});
t('AI ตอบเป็นตาราง markdown', parseOcrResponse(
  '| ชื่อ-สกุล | นายก้อง ทดสอบ |\n| เลขประจำตัว | 66219100777 |\n| สาขาวิชา | ช่างยนต์ |\n| ระดับ | ปวช. |',
), { studentId: '66219100777', nameTitle: 'นาย', studentName: 'ก้อง ทดสอบ', fieldOfStudy: 'ช่างยนต์', level: 'ปวช.' });
t('AI ตอบเป็น JSON {"natural_text": ...}', parseOcrResponse(JSON.stringify({ natural_text: physicalCard('นายก้อง ทดสอบ') })), {
  studentId: '66219100777', nameTitle: 'นาย', studentName: 'ก้อง ทดสอบ',
});

// ---------- ปัญหาข้อ 4: บัตรออนไลน์ ----------
const onlineCard = (name, id = '68219100888') => [
  '22:35', 'บัตรประจำตัวออนไลน์', 'วิทยาลัยเทคนิคสมุทรสาคร', name, id, 'rms.skntc.ac.th',
].join('\n');
t('บัตรออนไลน์: ได้ชื่อและรหัส ไม่กรอกคำนำหน้า/สาขา/ระดับ', parseOcrResponse(onlineCard('ธนพร ทดลองใช้')), {
  cardType: 'online', studentId: '68219100888', nameTitle: '', studentName: 'ธนพร ทดลองใช้', fieldOfStudy: '', level: '',
});
t('บัตรออนไลน์: AI เติมคำนำหน้าเอง → ไม่ใช้คำนำหน้า', parseOcrResponse(onlineCard('นางสาวธนพร ทดลองใช้')), {
  cardType: 'online', nameTitle: '', studentName: 'ธนพร ทดลองใช้',
});
t('บัตรออนไลน์: AI เดาสาขา/ระดับมา → ทิ้ง', parseOcrResponse(onlineCard('ธนพร ทดลองใช้') + '\nสาขาวิชา การตลาด\nระดับ ปวส.'), {
  cardType: 'online', fieldOfStudy: '', level: '',
});
t('JSON แบบเก่า: AI บอก cardType=online', parseOcrResponse(JSON.stringify({
  cardType: 'online', studentId: '68219100888', rawNameLine: 'นางสาวธนพร ทดลองใช้', rawMajorLine: 'การตลาด', level: 'ปวส.',
})), { cardType: 'online', nameTitle: '', studentName: 'ธนพร ทดลองใช้', fieldOfStudy: '', level: '' });

// ---------- สาขาวิชา/ระดับ ----------
t('ปวส. "เทคนิคสถาปัตยกรรม" ไม่ถูกจับเป็น "สถาปัตยกรรม" ของ ปวช. (บั๊กเดิม)',
  parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '66219100777', 'เทคนิคสถาปัตยกรรม', 'ปวส.')), { fieldOfStudy: 'เทคนิคสถาปัตยกรรม', level: 'ปวส.' });
t('ปวส. "เทคโนโลยีอิเล็กทรอนิกส์" ไม่ถูกจับเป็น "อิเล็กทรอนิกส์" (บั๊กเดิม)',
  parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '66219100777', 'เทคโนโลยีอิเล็กทรอนิกส์', 'ปวส.')), { fieldOfStudy: 'เทคโนโลยีอิเล็กทรอนิกส์' });
t('ชื่อสาขาสะกดผิดเล็กน้อย ("ดิจิตัล") ยังจับคู่ได้',
  parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '66219100777', 'เทคโนโลยีธุรกิจดิจิตัล')), { fieldOfStudy: 'เทคโนโลยีธุรกิจดิจิทัล' });
t('ชื่อสาขามีช่องว่างแทรก', parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '66219100777', 'เทคโนโลยี ธุรกิจ ดิจิทัล')), {
  fieldOfStudy: 'เทคโนโลยีธุรกิจดิจิทัล',
});
t('อ่านระดับไม่ได้ แต่สาขามีเฉพาะ ปวส. → เติมระดับให้',
  parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '66219100777', 'เทคนิคเครื่องกล', '')), { fieldOfStudy: 'เทคนิคเครื่องกล', level: 'ปวส.' });
t('ข้อความสาขาไม่ใกล้ชื่อสาขาไหนเลย → ว่าง', parseOcrResponse(physicalCard('นายก้อง ทดสอบ', '66219100777', 'อะไรก็ไม่รู้')), {
  fieldOfStudy: '',
});

// ---------- รหัสกำกวม / อ่านไม่ได้ ----------
t('เจอเลข 11 หลักสองค่าโดยไม่มีป้ายกำกับ → ไม่เดา', parseOcrResponse('นายก้อง ทดสอบ\n66219100777\n66219100778'), { studentId: '' });
t('คำตอบว่าง → ทุกช่องว่าง', parseOcrResponse(''), { studentId: '', studentName: '', nameTitle: '', fieldOfStudy: '', level: '' });
t('คำตอบเป็นข้อความขยะ → ไม่มีอะไรถูกกรอก', parseOcrResponse('ขออภัย ไม่สามารถอ่านภาพได้'), { studentId: '', fieldOfStudy: '', level: '' });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

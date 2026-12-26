// รัน: node src/utils/initials.test.mjs (ใช้ชื่อสมมติเท่านั้น — repo นี้เป็น public)
import assert from 'node:assert/strict';
import { nameInitial } from './initials.js';

const cases = [
  ['นางสาวชมพู ทดลองดี', 'ช'], ['นางสาว ชมพู ทดลองดี', 'ช'], ['นางพิมพ์ ทดลองดี', 'พ'],
  ['นายธนา ทดลองดี', 'ธ'], ['น.ส.แก้วตา ทดลองดี', 'ก'], ['ว่าที่ร้อยตรีหญิง กานดา ทดลองดี', 'ก'],
  ['ว่าที่ ร.ต. สมชาย ทดลองดี', 'ส'], ['นางสาวนายิกา ทดลองดี', 'น'], ['นายิกา ทดลองดี', 'น'],
  ['ชมพู ทดลองดี', 'ช'], ['admin', 'A'], ['', '?'],
];
cases.forEach(([name, expected]) => assert.equal(nameInitial(name), expected, name));
assert.equal(nameInitial('', 'ผ'), 'ผ');
console.log(`${cases.length + 1} passed`);

#!/usr/bin/env node
// scripts/load-test.mjs — จำลองผู้ใช้หลายคนใช้งานพร้อมกัน แล้ววัดเวลาตอบกลับ/อัตรา error ของ Apps Script
//
// ⚠️ ใช้กับ "สำเนาระบบสำหรับทดสอบ" เท่านั้น (ดู scripts/LOAD-TEST.md) — สคริปต์นี้สร้างบัญชีทดสอบและ
// บันทึกรายการปลอมลงชีต จะปฏิเสธไม่ยอมรันถ้า URL ตรงกับ Web App ตัวจริงใน src/services/api.js หรือ
// rpa-bot/sheets_queue.py
//
// ตัวอย่าง (PowerShell):
//   $env:LOADTEST_GAS_URL   = "https://script.google.com/macros/s/<สำเนา>/exec"
//   $env:LOADTEST_ADMIN_USER = "<บัญชีผู้ดูแลในสำเนา>"
//   $env:LOADTEST_ADMIN_PASS = "<รหัสผ่าน>"
//   $env:LOADTEST_USER_PASS  = "<รหัสผ่านของบัญชีทดสอบ อย่างน้อย 8 ตัว>"
//   node scripts/load-test.mjs --users 30 --scenario all
//
// ตัวเลือก:
//   --users N          จำนวนผู้ใช้จำลอง (ค่าเริ่มต้น 30)
//   --scenario S       login | read | write | soak | all (ค่าเริ่มต้น all = login, read, write)
//   --rounds N         จำนวนรอบของ read burst (ค่าเริ่มต้น 3)
//   --soak-seconds N   ระยะเวลาของ soak (ทุกคนเปิดหน้าค้างและโพลทุก 45 วิ, ค่าเริ่มต้น 180)
//   --client-retry     ลองใหม่แบบเดียวกับ src/services/api.js (3 ครั้ง) — ไม่ใส่ = วัดผลดิบไม่ลองใหม่
//   --no-pdf           ไม่เรียก generateRecordPdf หลังบันทึก
//   --cleanup          ลบ (soft delete) รายการที่สคริปต์นี้สร้างเมื่อจบ
//   --out FILE         บันทึกผลเป็น JSON
//   --allow-local      ยอมให้ URL เป็น http://localhost (ใช้ทดสอบสคริปต์กับเซิร์ฟเวอร์จำลองเท่านั้น)

import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- อ่านตัวเลือก ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && argv[i + 1] !== undefined ? argv[i + 1] : def;
};
const URL_ = opt('url', process.env.LOADTEST_GAS_URL || '');
const USERS = parseInt(opt('users', '30'), 10);
const SCENARIO = opt('scenario', 'all');
const ROUNDS = parseInt(opt('rounds', '3'), 10);
const SOAK_SECONDS = parseInt(opt('soak-seconds', '180'), 10);
const CLIENT_RETRY = flag('client-retry');
const DO_PDF = !flag('no-pdf');
const CLEANUP = flag('cleanup');
const OUT = opt('out', '');
const ADMIN_USER = process.env.LOADTEST_ADMIN_USER || '';
const ADMIN_PASS = process.env.LOADTEST_ADMIN_PASS || '';
const USER_PASS = process.env.LOADTEST_USER_PASS || '';
const USER_PREFIX = 'loadtest-';
const REQUEST_TIMEOUT_MS = 60000; // เท่ากับฝั่งเว็บ

function die(msg) { console.error('หยุด: ' + msg); process.exit(2); }

// ---------- ด่านกันยิงระบบจริง ----------
function productionDeploymentIds() {
  const ids = new Set();
  for (const f of ['src/services/api.js', 'rpa-bot/sheets_queue.py']) {
    try {
      const text = readFileSync(path.join(ROOT, f), 'utf8');
      for (const m of text.matchAll(/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)/g)) ids.add(m[1]);
    } catch { /* ไม่มีไฟล์ก็ข้าม */ }
  }
  return ids;
}

if (!URL_) die('ไม่ได้ระบุ URL ของสำเนาระบบ (--url หรือ LOADTEST_GAS_URL)');
const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(URL_);
if (isLocal && !flag('allow-local')) die('URL เป็น localhost ต้องใส่ --allow-local');
if (!isLocal && !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(URL_)) {
  die('URL ต้องอยู่ในรูป https://script.google.com/macros/s/<ID>/exec');
}
const prodIds = productionDeploymentIds();
if (prodIds.size === 0) die('อ่าน URL ระบบจริงจาก src/services/api.js ไม่ได้ จึงตรวจไม่ได้ว่ากำลังยิงระบบจริงหรือไม่');
for (const id of prodIds) {
  if (URL_.includes(id)) die('URL นี้คือ Web App ตัวจริง — ห้ามทดสอบโหลดกับระบบจริง ใช้สำเนาตาม scripts/LOAD-TEST.md');
}
if (!ADMIN_USER || !ADMIN_PASS) die('ต้องตั้ง LOADTEST_ADMIN_USER และ LOADTEST_ADMIN_PASS (บัญชีผู้ดูแลในสำเนา)');
if (USER_PASS.length < 8) die('ต้องตั้ง LOADTEST_USER_PASS อย่างน้อย 8 ตัวอักษร (ใช้ซ้ำทุกครั้งที่รัน)');
if (!(USERS >= 1 && USERS <= 200)) die('--users ต้องอยู่ระหว่าง 1-200');

// ---------- เก็บสถิติ ----------
const stats = new Map(); // key = phase/action
function record(key, ms, outcome) {
  if (!stats.has(key)) stats.set(key, { latencies: [], ok: 0, errors: new Map() });
  const s = stats.get(key);
  s.latencies.push(ms);
  if (outcome === 'ok') s.ok++;
  else s.errors.set(outcome, (s.errors.get(outcome) || 0) + 1);
}
const pct = (arr, p) => {
  if (!arr.length) return 0;
  const a = [...arr].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.ceil((p / 100) * a.length) - 1)];
};

// ---------- เรียก API ----------
// จัดกลุ่มข้อความ error ให้อ่านง่าย (ตัดรายละเอียดเฉพาะรายการ เช่น id ออก)
function classify(message) {
  const m = String(message || '');
  if (/กำลังบันทึกรายการของผู้อื่น/.test(m)) return 'LOCK_TIMEOUT (ล็อกตอนบันทึกเต็มคิว)';
  if (/ถี่เกินไป/.test(m)) return 'RATE_LIMIT (เกิน 120 ครั้ง/นาที/บัญชี)';
  if (/เซสชัน/.test(m)) return 'SESSION (เซสชันหมดอายุ/ถูกยกเลิก)';
  if (/too many|simultaneous|Service invoked/i.test(m)) return 'GAS_CONCURRENCY: ' + m.slice(0, 80);
  return m.slice(0, 100);
}

async function rawCall(body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) return { status: 'error', message: `HTTP ${res.status}`, _transport: true, _raw: text.slice(0, 300) };
    try { return JSON.parse(text); } catch {
      // Google ตอบหน้า HTML แทน JSON — มักเกิดตอนเกินเพดานรันพร้อมกัน
      const hint = /too many|simultaneous/i.test(text) ? ' (too many simultaneous invocations)' : '';
      return { status: 'error', message: 'ตอบกลับเป็น HTML ไม่ใช่ JSON' + hint, _transport: true, _raw: text.slice(0, 300) };
    }
  } catch (e) {
    return { status: 'error', message: e.name === 'AbortError' ? `TIMEOUT >${REQUEST_TIMEOUT_MS / 1000}s` : 'NETWORK: ' + e.message, _transport: true };
  } finally {
    clearTimeout(timer);
  }
}

const RETRYABLE = new Set(['login', 'getRecords', 'getMyRecords', 'getOffenses', 'getProbationStatus', 'addRecord', 'generateRecordPdf']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(phase, body) {
  const attempts = CLIENT_RETRY && RETRYABLE.has(body.action) ? 3 : 1;
  const t0 = performance.now();
  let result;
  for (let i = 1; i <= attempts; i++) {
    result = await rawCall(body);
    if (!result._transport || i === attempts) break;
    await sleep(1200 * i); // เหมือน RETRY_DELAY_MS * attempt ใน api.js
  }
  const ms = performance.now() - t0;
  const ok = result.status === 'success' || (body.action === 'generateRecordPdf' && result.status === 'pending');
  record(`${phase} · ${body.action}`, ms, ok ? 'ok' : classify(result.message));
  return { result, ms, ok };
}

// ---------- เตรียมบัญชีทดสอบ ----------
const users = Array.from({ length: USERS }, (_, i) => ({ username: `${USER_PREFIX}${String(i + 1).padStart(3, '0')}`, token: null }));
let adminToken = null;
const createdRecordIds = [];

async function setup() {
  console.log(`เตรียมระบบ: ล็อกอินผู้ดูแล + ตรวจ/สร้างบัญชีทดสอบ ${USERS} บัญชี (${USER_PREFIX}001…) ทีละบัญชี`);
  const admin = await rawCall({ action: 'login', username: ADMIN_USER, password: ADMIN_PASS });
  if (admin.status !== 'success') die('ล็อกอินผู้ดูแลไม่สำเร็จ: ' + admin.message);
  adminToken = admin.token;
  const list = await rawCall({ action: 'getUsers', token: adminToken });
  if (list.status !== 'success') die('อ่านรายชื่อผู้ใช้ไม่สำเร็จ: ' + list.message);
  const existing = new Set((list.data || []).map((u) => u.username));
  const major = (list.majorNames || [])[0];
  if (!major) die('สำเนาไม่มีรายการสาขา (majorNames) ให้กำหนดกับบัญชีทดสอบ');
  for (const u of users) {
    if (existing.has(u.username)) continue;
    const r = await rawCall({
      action: 'createUser', token: adminToken,
      data: { username: u.username, password: USER_PASS, fullName: `ผู้ใช้ทดสอบโหลด ${u.username.slice(-3)}`, role: 'ครูผู้สอน', email: '', majors: [major] },
    });
    if (r.status !== 'success') die(`สร้างบัญชี ${u.username} ไม่สำเร็จ: ${r.message}`);
  }
}

// ---------- สถานการณ์ทดสอบ ----------
async function phaseLogin() {
  console.log(`\n[login] ${USERS} คนล็อกอินพร้อมกัน`);
  await Promise.all(users.map(async (u) => {
    const { result } = await call('login', { action: 'login', username: u.username, password: USER_PASS });
    if (result.status === 'success') u.token = result.token;
  }));
}

async function ensureLoggedIn() {
  // ล็อกอินทีละคนเฉพาะคนที่ยังไม่มี token (ไม่นับเป็นสถิติ) — กันเฟสอื่นล้มเพราะเฟส login ล้ม
  for (const u of users) {
    if (u.token) continue;
    const r = await rawCall({ action: 'login', username: u.username, password: USER_PASS });
    if (r.status === 'success') u.token = r.token;
  }
  const missing = users.filter((u) => !u.token).length;
  if (missing) console.warn(`  ⚠ ล็อกอินไม่ได้ ${missing} บัญชี — ข้ามบัญชีเหล่านั้นในเฟสถัดไป`);
  return users.filter((u) => u.token);
}

// ทุกคนเปิดแผงควบคุมพร้อมกัน (getRecords + getOffenses + getProbationStatus แบบที่หน้าเว็บโหลด)
async function phaseRead() {
  const active = await ensureLoggedIn();
  for (let r = 1; r <= ROUNDS; r++) {
    console.log(`\n[read] รอบ ${r}/${ROUNDS}: ${active.length} คนเปิดหน้าแผงควบคุมพร้อมกัน`);
    await Promise.all(active.map((u) => Promise.all([
      call('read', { action: 'getRecords', token: u.token }),
      call('read', { action: 'getOffenses', token: u.token }),
      call('read', { action: 'getProbationStatus', token: u.token }),
    ])));
    if (r < ROUNDS) await sleep(5000);
  }
}

// ทุกคนกดบันทึกพร้อมกัน แล้วขอ PDF ต่อทันทีแบบ DeductionForm.jsx
async function phaseWrite() {
  const active = await ensureLoggedIn();
  console.log(`\n[write] ${active.length} คนกดบันทึกพร้อมกัน${DO_PDF ? ' แล้วขอ PDF ต่อทันที' : ''}`);
  const today = new Date().toISOString().slice(0, 10);
  await Promise.all(active.map(async (u, i) => {
    const data = {
      date: today, studentId: `9999${String(Date.now() % 100000).padStart(5, '0')}${String(i).padStart(3, '0')}`.slice(0, 20),
      nameTitle: 'นาย', studentName: `ทดสอบโหลด ${u.username}`, fieldOfStudy: 'ทดสอบโหลด', level: 'ปวช.', year: '1', room: '1',
      offense: 'หนีเรียน', otherOffense: '', points: '10', teacherName: u.username, clientRequestId: randomUUID(),
    };
    const { result } = await call('write', { action: 'addRecord', token: u.token, data });
    if (result.status === 'success' && result.id) {
      createdRecordIds.push(result.id);
      if (DO_PDF) await call('write', { action: 'generateRecordPdf', token: u.token, id: result.id });
    }
  }));
}

// ทุกคนเปิดหน้าค้างไว้ โพล getRecords ทุก 45 วิ (เริ่มไม่พร้อมกัน) — ภาระ "ปกติ" ของการเปิดหน้าทิ้งไว้
async function phaseSoak() {
  const active = await ensureLoggedIn();
  console.log(`\n[soak] ${active.length} คนเปิดหน้าค้างไว้ ${SOAK_SECONDS} วินาที (โพลทุก 45 วิ)`);
  const end = Date.now() + SOAK_SECONDS * 1000;
  await Promise.all(active.map(async (u) => {
    await sleep(Math.random() * 45000);
    while (Date.now() < end) {
      await call('soak', { action: 'getRecords', token: u.token });
      await sleep(45000);
    }
  }));
}

async function cleanup() {
  if (!CLEANUP || !createdRecordIds.length) return;
  console.log(`\nลบ (soft delete) รายการทดสอบ ${createdRecordIds.length} รายการ ทีละรายการ`);
  const relog = await rawCall({ action: 'login', username: ADMIN_USER, password: ADMIN_PASS });
  const token = relog.status === 'success' ? relog.token : adminToken;
  let failed = 0;
  for (const id of createdRecordIds) {
    const r = await rawCall({ action: 'deleteRecord', token, id });
    if (r.status !== 'success') failed++;
  }
  if (failed) console.warn(`  ⚠ ลบไม่สำเร็จ ${failed} รายการ`);
}

// ---------- รายงาน ----------
function report() {
  const rows = [];
  for (const [key, s] of stats) {
    const n = s.latencies.length;
    rows.push({
      'เฟส · action': key, 'จำนวน': n, 'สำเร็จ': s.ok, 'error': n - s.ok,
      'p50 (วิ)': (pct(s.latencies, 50) / 1000).toFixed(2), 'p95 (วิ)': (pct(s.latencies, 95) / 1000).toFixed(2),
      'สูงสุด (วิ)': (Math.max(...s.latencies) / 1000).toFixed(2),
    });
  }
  console.log('\n===== ผลการทดสอบ =====');
  console.log(`ผู้ใช้จำลอง ${USERS} คน · ลองใหม่แบบฝั่งเว็บ: ${CLIENT_RETRY ? 'เปิด' : 'ปิด (วัดผลดิบ)'}`);
  console.table(rows);
  const errorLines = [];
  for (const [key, s] of stats) for (const [msg, c] of s.errors) errorLines.push(`  ${key}: ${c} × ${msg}`);
  if (errorLines.length) console.log('รายละเอียด error:\n' + errorLines.join('\n'));
  else console.log('ไม่มี error');
  if (OUT) {
    const json = {
      at: new Date().toISOString(), users: USERS, scenario: SCENARIO, clientRetry: CLIENT_RETRY,
      results: [...stats].map(([key, s]) => ({ key, count: s.latencies.length, ok: s.ok, errors: Object.fromEntries(s.errors), latenciesMs: s.latencies.map(Math.round) })),
      createdRecords: createdRecordIds.length, cleanedUp: CLEANUP,
    };
    writeFileSync(OUT, JSON.stringify(json, null, 2));
    console.log('บันทึกผลไว้ที่ ' + OUT);
  }
}

// ---------- main ----------
const phases = { login: phaseLogin, read: phaseRead, write: phaseWrite, soak: phaseSoak };
const plan = SCENARIO === 'all' ? ['login', 'read', 'write'] : SCENARIO.split(',');
for (const p of plan) if (!phases[p]) die('ไม่รู้จัก scenario: ' + p);

console.log(`ยิงไปที่: ${URL_.replace(/(macros\/s\/.{6}).*(.{6}\/exec)/, '$1…$2')}`);
await setup();
for (const p of plan) await phases[p]();
await cleanup();
report();
const anyError = [...stats.values()].some((s) => s.ok < s.latencies.length);
process.exit(anyError ? 1 : 0);

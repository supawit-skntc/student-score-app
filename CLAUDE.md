# CLAUDE.md — คำแนะนำสำหรับ Claude Code

ไฟล์นี้ใช้ร่วมกันทุกเครื่อง (โน้ตบุ๊ก / คอมพิวเตอร์) ผ่าน git
ภาพรวมระบบและวิธีรันอยู่ใน `README.md` และ `rpa-bot/README.md` — อ่านก่อนเริ่มงาน

## ผู้ใช้และวิธีทำงาน
- ผู้ใช้เป็นผู้ดูแลระบบ IT ของวิทยาลัย สื่อสารภาษาไทย ชอบคำตอบตรงและระมัดระวัง
- โปรเจคนี้เป็นงานวิทยานิพนธ์ ป.โท และใช้งานจริงในวิทยาลัย — อย่าแก้ข้อมูลจริงโดยไม่ถาม
- **commit / push เฉพาะเมื่อผู้ใช้สั่งเท่านั้น** การอนุญาตครั้งหนึ่งไม่ครอบคลุมงานอื่นที่ตามมา
- repo นี้เป็น **public** บน GitHub — ห้าม commit รหัสผ่าน, token, `.env`, ข้อมูลนักเรียน หรือข้อมูลส่วนตัว

## ทำงานสองเครื่อง
- เริ่มงานทุกครั้ง: `git pull` (และ `npm ci` ถ้า `package-lock.json` เปลี่ยน)
- จบงาน: ถามผู้ใช้ว่าจะ commit + push ไหม เพื่อให้อีกเครื่องเห็น
- สิ่งที่ไม่ไปกับ git: `node_modules`, `dist`, ไฟล์ build ของบอท (`rpa-bot/dist`), รหัสผ่านบอท (keyring จาก `setup_credentials`), ตารางรันอัตโนมัติ (`%APPDATA%\RMS-Bot\schedule.json`)

## Backend (Google Apps Script) — `gas-backend-COMPLETE-v3/`
- ไม่มีระบบ deploy อัตโนมัติ: ผู้ใช้ต้อง copy ไฟล์ `.gs` ไปวางใน Apps Script Editor เอง
  แล้ว Deploy → Manage deployments → (ดินสอ) → New version เพื่อให้ URL เดิมใช้ได้ต่อ
- หลังแก้ `.gs` ทุกครั้ง: ตรวจ syntax `node -e "new Function(require('fs').readFileSync('ไฟล์.gs','utf8'))"`,
  รัน `npm run test:backend`, แล้ว**บอกผู้ใช้ให้ชัดว่าไฟล์ไหนต้องวาง** และมีฟังก์ชันตั้งค่าที่ต้องรันครั้งเดียวไหม
- "commit แล้ว" ไม่ได้แปลว่า "ใช้งานจริงแล้ว" — ระบุสถานะ deploy ให้ชัดเสมอ
- URL ของ Web App ต้องตรงกันสองที่: `GAS_API_URL` ใน `src/services/api.js` และ
  `DEFAULT_GAS_API_URL` ใน `rpa-bot/sheets_queue.py` (ตัว .exe อ่าน `config.json` ข้างโปรแกรมก่อน)
- ห้ามเพิ่ม action ที่เขียนข้อมูลลง `RETRYABLE_ACTIONS` ใน `api.js` ถ้าฝั่ง server ยังไม่กันการทำซ้ำ (idempotent)
- Frontend (Netlify, auto-deploy จาก `main`) กับ backend (Apps Script) deploy แยกกัน

## บอท RPA — `rpa-bot/`
- **ห้ามรันจริงบนเครื่องพัฒนา**: ใช้ `--self-test` หรือ `--dry-run` เท่านั้น (รันจริง = ทำคิวจริงบน RMS)
- อย่าเปิดสวิตช์ "รันอัตโนมัติตามเวลา" พร้อมกันสองเครื่อง — คิวจะถูกทำซ้ำ
- build .exe ด้วย `rpa-bot/build_exe.py` (PyInstaller, Chromium อยู่ใน `browsers/`)
- เทสต์: `python rpa-bot/tests/<ไฟล์>.py`

## จุดที่ต้องแก้มือให้ตรงกัน
- เพิ่ม/เปลี่ยนชื่อประเภทความผิด → แก้ `rpa-bot/offense_mapping.py` ด้วย (ฝั่งเว็บ/GAS ดึงจาก `getOffenses` อัตโนมัติ)
- เพิ่มบทบาทผู้ใช้ → แก้รายการ `ALL_ROLES` ใน `src/utils/permissions.js` ด้วย (สิทธิ์จริงอยู่ที่ `Utils.gs`)

## สิทธิ์การมองเห็น
- ครูผู้สอนเห็นรายการของตัวเอง + นักเรียนในสาขาที่รับผิดชอบ (คอลัมน์ G `Majors` ในชีต Users)
  แก้ไขได้เฉพาะของตัวเอง; ระดับผู้ดูแล/เห็นทุกรายการ เห็นทั้งหมด — บังคับที่ backend (`isRecordVisibleTo_`)

## เรื่องที่วิเคราะห์ไว้แล้ว
- ล็อกอินช้า 5–15 วินาที: เกิดจาก GAS ~2 วินาที/คำขอ + ตัวจับเวลา SweetAlert 1.5 วินาทีใน `Login.jsx`
  + `getRecords` ซ้ำใน Dashboard — ไม่ใช่ระบบ "1 ผู้ใช้ 1 อุปกรณ์" ผู้ใช้ยังไม่ให้แก้

## โปรเจคอื่นที่ต้องแยกขาด
- `D:\สิ่งประดิษฐ์ 2569` (งานประกวด) และ `D:\KMUTNB\attendance-app` เป็นคนละระบบ ห้ามคัดลอกค่า/แก้ข้ามกัน
- สำเนาเก่าใน `D:\KMUTNB\Thesis\...` และ `D:\KMUTNB\student-score-app-project` ไม่ใช่ตัวหลัก
  (ตัวหลักคือ repo นี้) — คู่มืออยู่ที่ `D:\KMUTNB\student-score-app-project\manual-draft\`

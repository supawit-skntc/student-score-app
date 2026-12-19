// ==========================================
// ไฟล์ Service_OCR.gs : สแกนบัตรนักเรียนด้วย AI (Typhoon OCR)
//
// เดิมหน้าเว็บ (DeductionForm.jsx) เรียก api.opentyphoon.ai ตรงจาก browser พร้อม
// แนบ API key ไปด้วย (VITE_TYPHOON_API_KEY) — ปัญหาคือ Vite ฝังค่าตัวแปรที่ขึ้น
// ต้นด้วย VITE_ ทุกตัวลงใน JavaScript ที่ส่งให้ผู้ใช้จริง คีย์จึงเปิดดูได้ทันทีผ่าน
// view-source/Network tab ของทุกคนที่เข้าเว็บ (ยืนยันแล้วว่าหลุดจริงในไฟล์ build)
//
// ย้าย call มาไว้ที่นี่แทน คีย์จึงอยู่ฝั่งเซิร์ฟเวอร์เท่านั้น ไม่ถูกส่งให้ client เลย
//
// ตั้งค่าก่อนใช้งาน (ทำครั้งเดียว):
//   Apps Script Editor -> ไอคอนเฟือง "Project Settings" -> Script Properties
//   -> Add script property -> ชื่อ TYPHOON_API_KEY ค่า = คีย์จริงจาก opentyphoon.ai
// ==========================================

function scanStudentCard(token, base64Image) {
  requireSession(token);

  if (!base64Image) {
    return { status: "error", message: "ไม่พบข้อมูลรูปภาพที่ส่งมา" };
  }

  const apiKey = PropertiesService.getScriptProperties().getProperty('TYPHOON_API_KEY');
  if (!apiKey) {
    return { status: "error", message: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า TYPHOON_API_KEY (Script Properties)" };
  }

  const payload = {
    model: "typhoon-ocr",
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            // 🔤 ให้ AI ทำแค่ "ถอดข้อความบนบัตร" ซึ่งเป็นงานที่โมเดล OCR ถนัดที่สุด แล้วให้หน้าเว็บแยกช่องเอง
            // จากป้ายกำกับบนบัตร (parseOcrResponse ใน src/utils/ocr.js) — เดิมสั่งให้ AI แยกช่องเป็น JSON
            // พร้อมกฎหลายข้อ ผลไม่คงที่: ชื่อหาย ได้ชื่อผู้อำนวยการ ข้อมูลทั้งบัตรกองในช่องชื่อ บัตรออนไลน์
            // ได้สาขา/คำนำหน้าที่เดาเอง (ทดสอบจริง 12/2569) หน้าเว็บยังอ่านคำตอบแบบ JSON เดิมได้ด้วย
            text: `ถอดข้อความภาษาไทยและตัวเลขทั้งหมดที่เห็นบนบัตรในภาพนี้ ทีละบรรทัดตามลำดับจากบนลงล่าง

ข้อกำหนด:
- คัดลอกตัวอักษรตามที่เห็นจริงทุกตัว รวมทั้งป้ายกำกับ เช่น "ชื่อ-สกุล" "เลขประจำตัว" "เลขประจำตัวประชาชน" "สาขาวิชา" "ระดับ"
- ห้ามแก้คำสะกด ห้ามเดา ห้ามเติมคำที่ไม่มีในภาพ (เช่น คำนำหน้าชื่อที่ไม่ได้พิมพ์อยู่) ถ้าตัวอักษรไหนอ่านไม่ออกให้ข้ามไป
- ระวังพยัญชนะที่คล้ายกัน เช่น ฎ/ฏ ฐ/ร ฑ/ท ฬ/พ ซ/ช ศ/ส และสระ/วรรณยุกต์บนล่าง ให้ดูให้ชัดก่อนเขียน
- ถ้าเป็นภาพหน้าจอมือถือ ไม่ต้องถอดเวลา แบตเตอรี่ และแถบที่อยู่เว็บ แต่ให้ถอดชื่อและตัวเลขใต้บาร์โค้ด
- ตอบเป็นข้อความธรรมดาเท่านั้น ไม่ใช้ตาราง ไม่ใช้ JSON ไม่มีคำอธิบาย`,
          },
          { type: "image_url", image_url: { url: base64Image } },
        ],
      },
    ],
    max_tokens: 800, // ข้อความทั้งบัตรยาวกว่า JSON 5 ช่องเดิม
    temperature: 0,  // ให้ผลเหมือนเดิมทุกครั้งเท่าที่โมเดลทำได้
  };

  try {
    const response = UrlFetchApp.fetch("https://api.opentyphoon.ai/v1/chat/completions", {
      method: "post",
      contentType: "application/json",
      headers: { "Authorization": "Bearer " + apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });

    const code = response.getResponseCode();
    if (code < 200 || code >= 300) {
      // 🐢 429 = ถูก rate limit ฝั่ง Typhoon (ใช้งานถี่เกินโควตาแผนที่สมัครไว้ชั่วคราว)
      // ต่างจาก error อื่นๆ ตรงที่ "ลองใหม่อีกครู่" มักจะหายเอง ไม่ใช่ปัญหาที่ต้อง
      // แก้โค้ด/ตั้งค่าใหม่ — แยกข้อความให้ชัดเจนกว่าเดิม กันสับสนว่าเป็นบั๊ก
      if (code === 429) {
        return { status: "error", message: "AI กำลังถูกใช้งานหนักเกินไปในขณะนี้ กรุณารอสักครู่แล้วลองสแกนใหม่อีกครั้ง" };
      }
      return { status: "error", message: "เรียก AI ไม่สำเร็จ (HTTP " + code + ")" };
    }

    const data = JSON.parse(response.getContentText());
    const resultText = data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "";

    return { status: "success", raw: resultText };
  } catch (e) {
    return { status: "error", message: "เรียก AI ไม่สำเร็จ: " + e.message };
  }
}

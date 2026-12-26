import React from 'react';

// สาเหตุที่บอทส่งรายการเข้า RMS ไม่ได้ + ปุ่มยืนยันหลังเจ้าหน้าที่จัดการเอง (onConfirm เป็น null ถ้าไม่ใช่ผู้ดูแลระบบ)
export default function RmsReviewNote({ note, onConfirm }) {
  return (
    <div className="mt-1.5 mx-auto max-w-[280px] text-left text-[11.5px] text-ink-soft">
      <p className="whitespace-normal break-words">{note || 'ไม่มีรายละเอียด'}</p>
      {onConfirm && (
        <button
          type="button"
          onClick={onConfirm}
          className="mt-1 min-h-9 rounded-[10px] border border-line bg-white px-2.5 font-semibold text-brand-700 hover:bg-brand-50"
        >
          จัดการใน RMS แล้ว
        </button>
      )}
    </div>
  );
}

"""ทดสอบว่าบอทไม่บันทึกคะแนนที่ไม่ตรงกับหมวดใน RMS และไม่ถือว่ารายการที่ถูกแก้แล้วเข้า RMS เรียบร้อย
(หน้า RMS จำลอง ไม่ต่อระบบจริง) — รัน: python rpa-bot/tests/test_bot_points_and_edited.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from unittest.mock import MagicMock
import rms_bot

ok = fail = 0
def t(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1
    else: fail += 1
    print(("ok   " if cond else "FAIL ") + name + (("  " + str(extra)) if extra else ""))

OPTIONS = [("11", "5 - กระทำความผิดอื่นๆ"), ("12", "10 - หนีเรียน"), ("13", "10 - ร่วมอยู่ในกลุ่มเล่นการพนัน"), ("14", "20 - เล่นการพนัน")]
class Options:
    def __init__(self, items): self.items = items
    def count(self): return len(self.items)
    def nth(self, i):
        opt = MagicMock(); opt.inner_text.return_value = self.items[i][1]; opt.get_attribute.return_value = self.items[i][0]
        return opt

rms_bot.search_student = lambda *a: True
def run(offense, points, ref=False, items=OPTIONS, **extra):
    page = MagicMock()
    page.locator.side_effect = lambda sel: Options(items) if "option" in sel else MagicMock()
    rms_bot.already_has_ref = lambda *a: ref
    record = {"id": "u1", "studentId": "1", "offense": offense, "date": "2026-12-01", "points": points, **extra}
    return rms_bot.process_one_record(page, record, dry_run=True), page

r, _ = run("อื่นๆ: ทดสอบ", "5"); t("อื่นๆ 5 -> fills form", r["status"] == "dry_run" and r["incor_id"] == "11", r)
for pts in ("10", "15", "20"):
    r, page = run("อื่นๆ: ทดสอบ", pts)
    t(f"อื่นๆ {pts} -> needs_review, form untouched", r["status"] == "needs_review" and not page.fill.called, r)
r, _ = run("หนีเรียน", "10"); t("matching fixed points -> fills form", r["status"] == "dry_run", r)
r, _ = run("เล่นการพนัน", "20"); t("exact option (20) wins over the 10-point one", r.get("incor_id") == "14", r)
r, _ = run("หนีเรียน", ""); t("old backend without points still works", r["status"] == "dry_run", r)
r, _ = run("อื่นๆ: ทดสอบ", "5", items=[("11", "กระทำความผิดอื่นๆ")]); t("unreadable RMS points on unconfirmed offense -> needs_review", r["status"] == "needs_review", r)
r, _ = run("หนีเรียน", "10", ref=True); t("REF found, not edited -> synced", r["status"] == "synced", r)
r, page = run("หนีเรียน", "10", ref=True, edited=True)
t("REF found, edited -> needs_review with in-RMS marker", r["status"] == "needs_review" and r["message"].startswith(rms_bot.IN_RMS_NOTE) and not page.fill.called, r)
print(f"\n{ok} passed, {fail} failed")
sys.exit(1 if fail else 0)

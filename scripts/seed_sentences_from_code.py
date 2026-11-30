# seed_sentences_from_code.py — ย้ายประโยค "เรียงประโยค" ที่ AI ร่างไว้ใน apps/web/src/data/sentences.ts เข้าตาราง sentences + sentence_words
#   สถานะ = 'pending' (รอตรวจ) เสมอ — กฎ CG-01: ของที่ AI ร่างต้องผ่านทีมก่อนถึงผู้เรียน · ทีมตรวจ/แก้/จัดหมวด/อนุมัติที่หลังบ้าน (คลังคำศัพท์ › ประโยค)
#   หมวด = เดาเบื้องต้นจากหมวดของคำเนื้อหาในประโยค (ไม่นับคำไวยากรณ์) → ทีมแก้ได้ตอนตรวจ
#   รันซ้ำได้: ข้ามประโยคที่มี tokens เดียวกันอยู่แล้ว · ไม่แตะประโยคที่ทีมตรวจแล้ว
# ใช้: python -X utf8 scripts/seed_sentences_from_code.py            (ลองดูอย่างเดียว ไม่บันทึก)
#      python -X utf8 scripts/seed_sentences_from_code.py --apply    (บันทึกลงฐานข้อมูล)
import io, json, os, re, sys
from collections import Counter
import psycopg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "apps", "web", "src", "data", "sentences.ts")
FUNCTION_WORDS = set("我 你 他 她 它 我们 你们 他们 是 的 吗 很 也 都 一 个 有 这 那 了 不 在 和 好".split())


def db_url():
    for line in open(os.path.join(ROOT, "apps", "api", ".env"), encoding="utf-8"):
        if line.startswith("SUPABASE_DB_URL="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("ไม่พบ SUPABASE_DB_URL")


def parse():
    src = io.open(SRC, encoding="utf-8").read()
    pat = re.compile(r'\{ id: (\d+), tokens: \[([^\]]*)\], pinyin: "([^"]*)", meaning_th: "([^"]*)", focus_th: "([^"]*)"(?:, kc: "([^"]*)")? \}')
    out = []
    for sid, toks, py, th, focus, kc in pat.findall(src):
        out.append(dict(src_id=int(sid), tokens=[t.strip().strip('"') for t in toks.split(",")], pinyin=py, meaning_th=th, focus_th=focus, kc=kc or None))
    return out


def main():
    apply = "--apply" in sys.argv
    sents = parse()
    print(f"อ่านจาก sentences.ts ได้ {len(sents)} ประโยค")
    with psycopg.connect(db_url(), connect_timeout=15) as conn, conn.cursor() as cur:
        cur.execute("select hanzi, id, category from public.words where hsk_level = 1")
        words = {h: (i, c) for h, i, c in cur.fetchall()}
        cur.execute("select code, id from public.skills")
        skills = dict(cur.fetchall())
        cur.execute("select tokens from public.sentences")
        existing = {json.dumps(r[0], ensure_ascii=False) for r in cur.fetchall()}
        added = 0
        for s in sents:
            key = json.dumps(s["tokens"], ensure_ascii=False)
            missing = [t for t in s["tokens"] if t not in words]
            if missing:
                print(f"  ข้าม #{s['src_id']} — คำนอกคลัง: {missing}"); continue
            if key in existing:
                print(f"  มีแล้ว #{s['src_id']} {' '.join(s['tokens'])}"); continue
            content = [words[t][1] for t in s["tokens"] if t not in FUNCTION_WORDS and words[t][1]]
            cnt = Counter(content)
            best = max(cnt.values()) if cnt else 0
            cat = next((c for c in reversed(content) if cnt[c] == best), None) or 1
            cur.execute(
                """insert into public.sentences (category, tokens, pinyin, meaning_th, focus_th, skill_id, source_attribution, status)
                   values (%s, %s, %s, %s, %s, %s, %s, 'pending') returning id""",
                (cat, json.dumps(s["tokens"], ensure_ascii=False), s["pinyin"], s["meaning_th"], s["focus_th"], skills.get(s["kc"]) if s["kc"] else None,
                 "AI ร่าง (sentences.ts) · รอทีมตรวจ"),
            )
            new_id = cur.fetchone()[0]
            for pos, t in enumerate(s["tokens"], start=1):
                cur.execute("insert into public.sentence_words (sentence_id, word_id, position) values (%s, %s, %s)", (new_id, words[t][0], pos))
            added += 1
            print(f"  + #{s['src_id']} → id {new_id} · หมวด {cat} (เดา) · {' '.join(s['tokens'])} · {s['meaning_th']}{' · ' + s['kc'] if s['kc'] else ''}")
        if apply:
            conn.commit(); print(f"บันทึกแล้ว {added} ประโยค (สถานะ รอตรวจ)")
        else:
            conn.rollback(); print(f"ลองดูเฉย ๆ ({added} ประโยค) — ใส่ --apply เพื่อบันทึก")


if __name__ == "__main__":
    main()

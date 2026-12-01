"use client";

// ค้นหาคำ — ตามร่างหน้าบ้านของตะวัน (จอ Search · Search-Empty · สมุดกฎ FE-21)
// ค้นได้ทุกคำใน 5 หมวด ทั้งที่เรียนแล้วและยังไม่เรียน · พิมพ์คำไทย พินอิน (ไม่ต้องใส่วรรณยุกต์) หรือตัวจีน
// ไม่พบคำ → บอกคำที่ค้นกับวิธีค้นแบบอื่น ไม่มีปุ่มหลัก พิมพ์ต่อในช่องค้นหาได้เลย

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase, type Word } from "@/lib/supabase";
import { loadCards } from "@/lib/fsrs";
import { Pinyin } from "@/components/Pinyin";

/** พินอินแบบไม่มีวรรณยุกต์ ไม่มีช่องว่าง ตัวเล็ก — "nǐ hǎo" → "nihao" · ü พิมพ์ได้ทั้ง u และ v */
function plain(p: string): string {
  return p
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "");
}

export default function SearchPage() {
  const [words, setWords] = useState<Word[]>([]);
  const [learned, setLearned] = useState<Set<number>>(new Set());
  const [q, setQ] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      setLearned(new Set(Object.keys(loadCards()).map(Number)));
      const { data, error } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
        .eq("hsk_level", 1)
        .order("id");
      if (error) setFailed(true);
      else setWords(data as Word[]);
    })();
  }, []);

  const term = q.trim();
  const hits = useMemo(() => {
    if (!term) return [];
    const t = term.toLowerCase();
    const tp = plain(term);
    const tv = tp.replace(/v/g, "u");
    return words
      .filter((w) => {
        if (w.hanzi.includes(term)) return true;
        if (w.meaning_th && w.meaning_th.toLowerCase().includes(t)) return true;
        const p = plain(w.pinyin);
        return /^[a-z]+$/.test(tp) && (p.includes(tp) || p.includes(tv));
      })
      .slice(0, 40);
  }, [words, term]);

  return (
    <>
      <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper pb-2 pl-2 pr-5 pt-3">
        <Link href="/cards" aria-label="ย้อนกลับ" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <div role="search" className="flex min-h-12 flex-1 items-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-card px-3.5">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A6252" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="ค้นหาคำ"
            placeholder="ไทย พินอิน หรือตัวจีน"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" aria-label="ล้างคำค้น" onClick={() => setQ("")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-sand">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-5 pb-6 pt-3" aria-live="polite">
        {failed ? (
          <div className="rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">โหลดคลังคำไม่สำเร็จ ลองเช็กอินเทอร์เน็ตแล้วเปิดหน้านี้ใหม่</div>
        ) : !term ? (
          <div className="rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">
            ค้นได้ทุกคำใน 5 หมวด
            <br />
            <span className="text-sm text-ink-3">พิมพ์คำไทย เช่น พี่ · พินอินไม่ต้องใส่วรรณยุกต์ เช่น jiejie · หรือตัวจีน</span>
          </div>
        ) : hits.length === 0 ? (
          <div className="flex flex-col gap-1 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">ไม่พบคำว่า “{term}”</span>
            <span className="text-sm leading-[21px] text-ink-3">ลองพิมพ์คำไทยสั้นลง พิมพ์พินอินไม่ต้องใส่วรรณยุกต์ หรือพิมพ์ตัวจีน · คลังนี้มีเฉพาะคำของ HSK 1</span>
          </div>
        ) : (
          <>
            <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">เจอ {hits.length} คำ</div>
            <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
              {hits.map((w) => (
                <Link key={w.id} href={`/cards/word?id=${w.id}`} className="flex min-h-[64px] items-center gap-3.5 border-t border-dashed border-line px-4 py-2.5 first:border-t-0">
                  <span lang="zh" className="min-w-[56px] font-[family-name:var(--font-sc)] text-[24px] font-medium leading-8">
                    {w.hanzi}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-semibold leading-[22px]">{w.meaning_th}</span>
                    <span className="text-[13px] leading-[19px] text-ink-3">
                      <Pinyin text={w.pinyin} className="font-medium" /> · หมวด {w.category} · {learned.has(w.id) ? "เรียนแล้ว" : "ยังไม่เรียน"}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

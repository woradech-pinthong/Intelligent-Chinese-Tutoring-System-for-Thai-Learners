"use client";

// รายการคำในหมวด — ตามร่างหน้าบ้านของตะวัน (จอ Cards-List · Cards-List-Off · 1 ธ.ค. 2569)
// แสดงเฉพาะคำที่เรียนแล้ว (คำที่ยังไม่เรียนบอกเป็นจำนวนท้ายรายการ) · สวิตช์พินอินมุมขวาบน (กติกาจัดจอข้อ 6: ปิดพินอินได้ในรายการคำ)
// แท็บ: ทั้งหมด · ใกล้ลืม (ถึงกำหนดทวนแล้ว) — แท็บ "ยังไม่แม่น" ของร่างรอข้อมูลความแม่นรายคำ

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { CATEGORIES } from "@/data/categories";
import { loadCards } from "@/lib/fsrs";
import { Center, ErrorState } from "@/components/Feedback";
import { Pinyin } from "@/components/Pinyin";
import { BOOKS } from "@/components/BookCover";
import { TopBar } from "@/components/Screen";

function ListInner({ cat }: { cat: number }) {
  const [words, setWords] = useState<Word[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cards, setCards] = useState<Record<number, { due: Date }>>({});
  const [pinyinOn, setPinyinOn] = useState(true);
  const [tab, setTab] = useState<"all" | "due">("all");

  useEffect(() => {
    (async () => {
      setCards(loadCards());
      const { data, error } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
        .eq("hsk_level", 1)
        .eq("category", cat)
        .order("id");
      if (error) setError(error.message);
      else setWords(data as Word[]);
      setLoading(false);
    })();
  }, [cat]);

  const meta = CATEGORIES.find((c) => c.id === cat);
  const learned = useMemo(() => words.filter((w) => cards[w.id]), [words, cards]);
  const [now] = useState(() => Date.now());
  const due = useMemo(() => learned.filter((w) => new Date(cards[w.id].due).getTime() <= now), [learned, cards, now]);
  const shown = tab === "all" ? learned : due;

  if (!meta) return <Center>ไม่พบหมวดนี้</Center>;
  if (loading) return <Center>กำลังเปิดรายการคำ...</Center>;
  if (error) return <ErrorState detail={error} />;

  return (
    <>
      <TopBar
        title={`หมวด ${cat}`}
        backHref="/cards"
        right={
          <button type="button" role="switch" aria-checked={pinyinOn} aria-label="แสดงพินอิน" onClick={() => setPinyinOn((v) => !v)} className="-ml-10 flex min-h-11 items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-2">
            พินอิน
            <span className={`flex h-6 w-10 items-center rounded-full p-0.5 ${pinyinOn ? "justify-end bg-bamboo" : "justify-start bg-line-strong"}`}>
              <span className="block h-5 w-5 rounded-full bg-card" />
            </span>
          </button>
        }
      />
      <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-2">
        <div className="flex items-center gap-3.5">
          <span lang="zh" aria-hidden="true" className={`flex h-[52px] w-10 shrink-0 items-center justify-center rounded-[4px_10px_10px_4px] font-[family-name:var(--font-sc)] text-[22px] font-bold shadow-[inset_5px_0_0_rgba(62,42,30,.10)] ${BOOKS[cat].cover}`}>
            {BOOKS[cat].hanzi}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h1 className="font-[family-name:var(--font-display)] text-xl font-medium leading-7">{meta.name}</h1>
            <span className="block h-2 overflow-hidden rounded bg-sand">
              <span className="block h-2 rounded bg-honey" style={{ width: `${words.length ? (learned.length / words.length) * 100 : 0}%` }} />
            </span>
            <span className="text-[13px] leading-[18px] text-ink-3">
              เรียนแล้ว {learned.length} จาก {words.length} คำ
            </span>
          </div>
        </div>

        <div role="tablist" className="flex gap-2">
          {(
            [
              { id: "all", label: "ทั้งหมด" },
              { id: "due", label: `ใกล้ลืม${due.length ? ` ${due.length}` : ""}` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-11 rounded-full px-4 text-sm ${tab === t.id ? "bg-bamboo font-semibold text-on-bamboo" : "border-[1.5px] border-line bg-card text-ink-2"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">
            {tab === "due" ? "ตอนนี้ไม่มีคำที่ถึงกำหนดทวน" : "ยังไม่มีคำในหมวดนี้ เรียนคำแรกแล้วคำจะมาอยู่ที่นี่"}
          </div>
        ) : (
          <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {shown.map((w) => (
              <div key={w.id} className="flex min-h-[64px] items-center gap-3 border-t border-dashed border-line pl-4 pr-2.5 first:border-t-0">
                <Link href={`/cards/word?id=${w.id}`} className="flex min-w-0 flex-1 items-center gap-3.5 py-2.5">
                  <span lang="zh" className="min-w-[56px] font-[family-name:var(--font-sc)] text-[24px] font-medium leading-8">
                    {w.hanzi}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-semibold leading-[22px]">{w.meaning_th}</span>
                    {pinyinOn && <Pinyin text={w.pinyin} className="text-sm font-medium" />}
                  </span>
                </Link>
                {w.audio_path && (
                  <button
                    type="button"
                    aria-label={`ฟังเสียง ${w.meaning_th}`}
                    onClick={() => new Audio(audioUrl(w.audio_path!)).play().catch(() => {})}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-paper text-bamboo"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 9.5h3l5-4v13l-5-4H4z" />
                      <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {words.length - learned.length > 0 && (
          <Link href={`/learn/category?cat=${cat}`} className="px-1.5 text-sm text-ink-3 underline decoration-line-strong underline-offset-4">
            ยังไม่ได้เรียนอีก {words.length - learned.length} คำ · ไปที่เล่มนี้
          </Link>
        )}
      </div>
    </>
  );
}

export default function CardsListPage() {
  return (
    <Suspense fallback={<Center>กำลังเปิดรายการคำ...</Center>}>
      <FromQuery />
    </Suspense>
  );
}
function FromQuery() {
  const sp = useSearchParams();
  const cat = Number(sp.get("cat")) || 1;
  return <ListInner key={cat} cat={cat} />;
}

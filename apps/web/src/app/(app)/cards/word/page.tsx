"use client";

// รายละเอียดคำ — ตามร่างหน้าบ้านของตะวัน (จอ Word-Detail · 1 ธ.ค. 2569)
// เสียง → พินอินสี → ตัวจีน → ความหมาย → หมวด · ประโยคตัวอย่าง (เฉพาะประโยคที่ทีมอนุมัติ — CG-01) · กำหนดทวนครั้งถัดไป
// ยังไม่ได้ทำ: การ์ดอักษรภาพ (แยกส่วนประกอบตัวอักษร — ยังไม่มีข้อมูล) · ลิงก์แจ้งปัญหา · สถิติตอบถูกรายคำ

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { catName } from "@/data/categories";
import { loadCards } from "@/lib/fsrs";
import { playAtUserRate } from "@/lib/daily";
import { Center } from "@/components/Feedback";
import { Pinyin } from "@/components/Pinyin";
import { TopBar } from "@/components/Screen";

type Sentence = { id: number; category: number | null; tokens: string[]; pinyin: string; meaning_th: string; audio_path: string | null };

const Speaker = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </svg>
);

function WordInner({ id }: { id: number }) {
  const [word, setWord] = useState<Word | null>(null);
  const [example, setExample] = useState<Sentence | null>(null);
  const [nextReview, setNextReview] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    (async () => {
      const card = loadCards()[id];
      if (card) {
        const days = Math.ceil((new Date(card.due).getTime() - Date.now()) / 86400000);
        setNextReview(days <= 0 ? "ถึงกำหนดแล้ว" : days === 1 ? "พรุ่งนี้" : `อีก ${days} วัน`);
      }
      const [w, s] = await Promise.all([
        supabase.from("words").select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category").eq("id", id).maybeSingle(),
        supabase.from("sentences").select("id, category, tokens, pinyin, meaning_th, audio_path").eq("status", "approved"),
      ]);
      if (w.error || !w.data) {
        setState("missing");
        return;
      }
      const wd = w.data as Word;
      setWord(wd);
      const hits = (!s.error && s.data ? (s.data as Sentence[]) : []).filter((x) => Array.isArray(x.tokens) && x.tokens.includes(wd.hanzi));
      setExample(hits.find((x) => x.category === wd.category) ?? hits[0] ?? null);
      setState("ok");
    })();
  }, [id]);

  if (state === "loading") return <Center>กำลังเปิดคำนี้...</Center>;
  if (state === "missing" || !word) return <Center>ไม่พบคำนี้</Center>;
  const back = word.category ? `/cards/list?cat=${word.category}` : "/cards";

  return (
    <>
      <TopBar backHref={back} />
      <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-1">
        <div className="flex flex-col items-center gap-1.5 rounded-3xl border-[1.5px] border-line bg-card px-5 pb-[22px] pt-5 text-center shadow-[0_4px_0_#E6D7BF]">
          {word.audio_path && (
            <button
              type="button"
              onClick={() => playAtUserRate(audioUrl(word.audio_path!))}
              aria-label="ฟังเสียงคำนี้"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_#1F4136] active:translate-y-1 active:shadow-none"
            >
              <Speaker />
            </button>
          )}
          <Pinyin text={word.pinyin} className="mt-2 text-[26px] font-medium leading-[34px]" />
          <span lang="zh" className="font-[family-name:var(--font-sc)] text-[80px] font-medium leading-[92px]">
            {word.hanzi}
          </span>
          <span className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-8">{word.meaning_th}</span>
          {word.category && (
            <span className="mt-1 rounded-full bg-sand px-3 py-1 text-[13px] font-semibold leading-5 text-ink-2">
              หมวด {word.category} · {catName(word.category)}
            </span>
          )}
        </div>

        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">ประโยคตัวอย่าง</div>
          {example ? (
            <div className="flex flex-col gap-1 rounded-[20px] border-[1.5px] border-line bg-card px-3.5 py-3">
              <div className="flex items-center justify-between gap-2.5">
                <div lang="zh" className="font-[family-name:var(--font-sc)] text-[26px] leading-9">
                  {example.tokens.map((t, i) =>
                    t === word.hanzi ? (
                      <span key={i} className="font-bold underline decoration-honey decoration-[3px] underline-offset-[6px]">
                        {t}
                      </span>
                    ) : (
                      <span key={i}>{t}</span>
                    ),
                  )}
                </div>
                {example.audio_path && (
                  <button
                    type="button"
                    aria-label="ฟังประโยค"
                    onClick={() => playAtUserRate(audioUrl(example.audio_path!))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-paper text-bamboo"
                  >
                    <Speaker size={20} />
                  </button>
                )}
              </div>
              <Pinyin text={example.pinyin} className="text-sm font-medium leading-[21px]" />
              <div className="text-[15px] leading-[23px]">{example.meaning_th}</div>
            </div>
          ) : (
            <div className="rounded-[18px] bg-sand-soft px-4 py-3.5 text-sm leading-[21px] text-ink-3">คำนี้ยังไม่มีในคลังประโยค</div>
          )}
        </section>

        <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
          <div className="flex min-h-[58px] items-center gap-3 px-4 text-[15px]">
            <span className="flex-1">ทวนครั้งถัดไป</span>
            <b className="font-[family-name:var(--font-display)] font-medium">{nextReview ?? "ยังไม่ได้เรียนคำนี้"}</b>
          </div>
        </div>
      </div>
    </>
  );
}

export default function WordDetailPage() {
  return (
    <Suspense fallback={<Center>กำลังเปิดคำนี้...</Center>}>
      <FromQuery />
    </Suspense>
  );
}
function FromQuery() {
  const sp = useSearchParams();
  const id = Number(sp.get("id")) || 0;
  return <WordInner key={id} id={id} />;
}

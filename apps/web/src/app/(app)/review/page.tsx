"use client";

// ทวนคำ — ตามร่างหน้าบ้านของตะวัน (จอ Review · Review-Back · Review-Quiet · 1 ธ.ค. 2569)
// ด้านโจทย์: เห็นแต่ตัวจีน ให้นึกความหมายกับเสียงในใจก่อน → กด "ดูคำตอบ" → บอกเองว่า จำได้ / จำไม่ได้ (2 ปุ่ม)
//   จำได้    = นัดทวนรอบถัดไปตามจังหวะของ FSRS (Rating.Good)
//   จำไม่ได้ = นัดใหม่เร็วขึ้น (Rating.Again) และวนกลับมาท้ายรอบนี้อีกครั้ง
// คิวมีเฉพาะคำที่ถึงกำหนดทวน (คำใหม่ไปอยู่ขั้น "เรียนคำใหม่" — แผนวันนี้: ทวน → คำใหม่ → ซ่อม · สมุดกฎ FE-05)
// ?quiet=1 = ไม่มีหูฟัง: ทวนแบบอ่านอย่างเดียว ไม่เล่นเสียง (จอ Review-Quiet)
// ยังไม่ได้ทำ: ข้อฝึกหูแทรกระหว่างทวน (จอ Review-Ear)

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { buildQueue, review, Rating } from "@/lib/fsrs";
import { bestScore, QUIZ_PASS } from "@/lib/quiz";
import { CATEGORIES } from "@/data/categories";
import { playAtUserRate } from "@/lib/daily";
import { Pinyin } from "@/components/Pinyin";
import { Center, ErrorState } from "@/components/Feedback";
import { Mascot } from "@/components/Mascot";
import { FootBar } from "@/components/Screen";

function ReviewInner({ quiet, max }: { quiet: boolean; max: number | null }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [queue, setQueue] = useState<Word[]>([]);
  const [total, setTotal] = useState(0); // จำนวนคำของรอบนี้ (ไม่นับคำที่วนกลับมา)
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(false);
  const [again, setAgain] = useState<Set<number>>(new Set()); // คำที่วนกลับมาแล้ว 1 ครั้ง (ไม่วนซ้ำ)
  const [forgot, setForgot] = useState(0);
  const [nextCat, setNextCat] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level")
        .eq("hsk_level", 1)
        .order("id");
      if (error) setError(error.message);
      else {
        const ws = data as Word[];
        const byId = new Map(ws.map((w) => [w.id, w]));
        // ?max= : วันกลับมาหลังหายไป ทวนไม่เกินจำนวนนี้ ที่เหลือยกไปวันถัดไป (FE-08)
        const all = buildQueue(ws.map((w) => w.id)).due.map((id) => byId.get(id)).filter((w): w is Word => !!w);
        const due = max ? all.slice(0, max) : all;
        setQueue(due);
        setTotal(due.length);
        // เล่มที่กำลังอ่าน = หมวดแรกที่ยังไม่ผ่านควิซ — ใช้บอกว่า "ต่อไป: คำใหม่" ไปที่ไหน
        setNextCat(CATEGORIES.find((c) => (bestScore(c.id) ?? 0) < QUIZ_PASS)?.id ?? null);
      }
      setLoading(false);
    })();
  }, [max]);

  const card = queue[idx] as Word | undefined;

  const play = useCallback(() => {
    if (!quiet && card?.audio_path) playAtUserRate(audioUrl(card.audio_path));
  }, [card, quiet]);

  // เสียงอ่านมาพร้อมคำตอบ — ด้านโจทย์เงียบ ให้ผู้เรียนนึกเสียงเองก่อน
  useEffect(() => {
    if (shown) play();
  }, [shown, play]);

  function rate(remembered: boolean) {
    if (!card) return;
    review(card.id, remembered ? Rating.Good : Rating.Again);
    if (!remembered) {
      setForgot((n) => n + 1);
      if (!again.has(card.id)) {
        setAgain((s) => new Set(s).add(card.id));
        setQueue((q) => [...q, card]);
      }
    }
    setShown(false);
    setIdx((i) => i + 1);
  }

  if (loading) return <Center>กำลังเตรียมคำที่ต้องทวน...</Center>;
  if (error) return <ErrorState detail={error} />;

  const nextHref = nextCat ? `/learn/word?cat=${nextCat}` : "/";

  // ---------- ไม่มีคำค้างทวน / ทวนครบแล้ว ----------
  if (!card) {
    const nothing = total === 0;
    return (
      <>
        <Top title={quiet ? "ทวนคำ · ไม่มีเสียง" : "ทวนคำ"} />
        <div className="flex flex-1 flex-col items-center gap-3 px-5 pt-10 text-center">
          <Mascot className="h-[120px] w-[120px]" mood={nothing ? "greet" : "celebrate"} />
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">{nothing ? "วันนี้ไม่มีคำค้างทวน" : "ทวนครบแล้ว"}</h1>
          <p className="max-w-xs text-[15px] leading-[23px] text-ink-3">
            {nothing ? "ระบบจะนัดคำกลับมาให้ทวนเองตอนที่กำลังจะลืม" : `ทวนไป ${total} คำ${forgot ? ` · จำไม่ได้ ${forgot} ครั้ง เดี๋ยวคำพวกนี้กลับมาเร็วขึ้น` : " จำได้ทุกคำ"}`}
          </p>
        </div>
        <FootBar>
          <Link href={nextHref} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            {nextCat ? "ต่อไป: คำใหม่" : "กลับหน้าวันนี้"}
          </Link>
          {nextCat && (
            <Link href="/" className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
              กลับหน้าวันนี้
            </Link>
          )}
        </FootBar>
      </>
    );
  }

  const pos = Math.min(idx + 1, queue.length);
  return (
    <>
      <Top title={quiet ? "ทวนคำ · ไม่มีเสียง" : "ทวนคำ"} sub={quiet ? undefined : "ขั้นทวนของแผนวันนี้"} count={`${pos} / ${queue.length}`} />
      <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-full bg-sand">
        <span className="block h-2.5 rounded-full bg-honey transition-all duration-300" style={{ width: `${(idx / queue.length) * 100}%` }} />
      </span>

      <div className="flex flex-1 flex-col gap-4 px-5 pb-5 pt-3">
        {quiet && (
          <div className="flex items-start gap-2.5 rounded-[18px] bg-sand-soft px-4 py-3.5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6B5444" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
              <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
              <path d="M4 14h3v5H4zM17 14h3v5h-3z" />
              <path d="M3 3l18 18" />
            </svg>
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-semibold leading-[22px]">ไม่มีหูฟัง: ทวนแบบอ่านอย่างเดียว</span>
              <span className="text-sm leading-[21px] text-ink-3">เสียงอ่านจะไม่เล่น วันที่มีหูฟังค่อยกลับมาฟัง</span>
            </span>
          </div>
        )}
        <div className="flex min-h-[300px] flex-1 flex-col items-center justify-center gap-2.5 rounded-3xl border-[1.5px] border-line bg-card px-4 py-6 text-center shadow-[0_4px_0_#E6D7BF]">
          <span lang="zh" className="font-[family-name:var(--font-sc)] text-[72px] font-medium leading-[84px]">
            {card.hanzi}
          </span>
          {shown ? (
            <>
              <Pinyin text={card.pinyin} className="text-[22px] font-medium" />
              <span className="font-[family-name:var(--font-display)] text-[22px] font-medium">{card.meaning_th || "—"}</span>
              {!quiet && card.audio_path && (
                <button
                  type="button"
                  onClick={play}
                  aria-label="ฟังเสียงอีกครั้ง"
                  className="mt-2 flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-paper text-bamboo"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
                    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
                  </svg>
                </button>
              )}
            </>
          ) : (
            <span className="text-sm leading-[21px] text-ink-3">
              นึกความหมายกับเสียงอ่านในใจก่อน
              <br />
              แล้วค่อยกดดูคำตอบ
            </span>
          )}
        </div>
      </div>

      <FootBar>
        {shown ? (
          <>
            <span className="text-center font-[family-name:var(--font-display)] text-[17px] font-medium">นึกออกไหม</span>
            <div className="flex gap-3">
              <button type="button" onClick={() => rate(false)} className="btn-second flex min-h-16 flex-1 flex-col items-center justify-center rounded-2xl text-[15px] leading-[21px]">
                จำไม่ได้
                <span className="font-[family-name:var(--font-thai)] text-[13px] font-normal text-ink-3">เดี๋ยวเอามาทวนอีก</span>
              </button>
              <button type="button" onClick={() => rate(true)} className="btn-main flex min-h-16 flex-1 flex-col items-center justify-center rounded-2xl text-[15px] leading-[21px]">
                จำได้
                <span className="font-[family-name:var(--font-thai)] text-[13px] font-normal opacity-90">ทวนอีกทีอีกหลายวัน</span>
              </button>
            </div>
            {idx >= queue.length - 1 && nextCat && <span className="text-center text-[13px] text-ink-3">ต่อไป: คำใหม่</span>}
          </>
        ) : (
          <button type="button" onClick={() => setShown(true)} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            ดูคำตอบ
          </button>
        )}
      </FootBar>
    </>
  );
}

function Top({ title, sub, count }: { title: string; sub?: string; count?: string }) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper pb-2 pl-2 pr-5 pt-3">
      <Link href="/" aria-label="ปิด" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">{title}</div>
        {sub && <div className="text-[13px] leading-[18px] text-ink-3">{sub}</div>}
      </div>
      {count && <div className="whitespace-nowrap font-[family-name:var(--font-display)] text-[15px] font-medium">{count}</div>}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<Center>กำลังเตรียมคำที่ต้องทวน...</Center>}>
      <ReviewFromQuery />
    </Suspense>
  );
}

function ReviewFromQuery() {
  const sp = useSearchParams();
  return <ReviewInner quiet={sp.get("quiet") === "1"} max={Number(sp.get("max")) || null} />;
}

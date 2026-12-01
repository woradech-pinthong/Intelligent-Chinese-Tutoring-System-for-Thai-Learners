"use client";

// บัตรคำ — ตามร่างหน้าบ้านของตะวัน (จอ Cards · Cards-Empty · 1 ธ.ค. 2569)
// แท็บที่ 3: คำที่สะสมแล้ว แยกตามหมวด + ช่องค้นหาคำ (สมุดกฎ FE-21)
// ยังไม่ได้ทำ: "สูตรที่ได้แล้ว" (การ์ดสูตรไวยากรณ์ — รอเนื้อหาการ์ดสูตร)

import Link from "next/link";
import { useJourney } from "@/lib/journey";
import { BOOKS } from "@/components/BookCover";
import { Mascot } from "@/components/Mascot";
import { ChevronIcon } from "@/components/Screen";

export default function CardsPage() {
  const j = useJourney();
  return (
    <div className="flex flex-col gap-5 px-5 pb-6 pt-2">
      <h1 className="font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">บัตรคำ</h1>
      <div className="flex flex-col gap-2 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-3 text-[15px] leading-[22px]">
          <span>เรียนแล้ว</span>
          <span className="font-[family-name:var(--font-display)] font-medium">{j.totalWords ? `${j.learnedWords} จาก ${j.totalWords} คำ` : "…"}</span>
        </div>
        <span className="block h-2.5 overflow-hidden rounded-full bg-sand">
          <span className="block h-2.5 rounded-full bg-honey" style={{ width: `${j.levelPct}%` }} />
        </span>
      </div>

      <Link href="/cards/search" className="flex min-h-[52px] items-center gap-2.5 rounded-2xl border-[1.5px] border-line-strong bg-card px-4 text-[15px] text-ink-3">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        ค้นหาคำ ไทย พินอิน หรือตัวจีน
      </Link>

      {!j.loading && j.learnedWords === 0 && (
        <div className="flex items-end gap-2">
          <Mascot className="h-[72px] w-[72px] shrink-0" shadow />
          <div className="mb-2 flex-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">
            ยังไม่มีคำที่เรียนแล้ว แตะหมวดด้านล่างเพื่อดูคำทั้งหมดล่วงหน้าได้
          </div>
        </div>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between px-1.5 text-[13px] leading-5 text-ink-3">
          <span className="font-semibold">คำแยกตามหมวด</span>
          <span>แตะหมวดเพื่อดูทุกคำ</span>
        </div>
        <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
          {j.islands.map((b) => (
            <Link key={b.cat.id} href={`/cards/list?cat=${b.cat.id}`} className="flex min-h-[76px] items-center gap-3.5 border-t border-dashed border-line px-4 py-3 first:border-t-0">
              <span
                lang="zh"
                aria-hidden="true"
                className={`flex h-10 w-[30px] shrink-0 items-center justify-center rounded-[3px_8px_8px_3px] font-[family-name:var(--font-sc)] text-[17px] font-bold shadow-[inset_4px_0_0_rgba(62,42,30,.10)] ${BOOKS[b.cat.id].cover}`}
              >
                {BOOKS[b.cat.id].hanzi}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[15px] font-semibold leading-[22px]">
                  หมวด {b.cat.id} · {b.cat.name}
                </span>
                {b.passed && <span className="self-start rounded-full bg-bamboo-soft px-2.5 py-0.5 text-[13px] font-semibold leading-[18px] text-bamboo">ผ่านหมวดแล้ว</span>}
                <span className="flex items-center gap-2.5">
                  <span className="block h-2 flex-1 overflow-hidden rounded bg-sand">
                    <span className="block h-2 rounded bg-honey" style={{ width: `${b.total ? (b.learned / b.total) * 100 : 0}%` }} />
                  </span>
                  <span className="shrink-0 text-[13px] text-ink-3">
                    {b.total ? `${b.learned} / ${b.total} คำ` : "…"}
                  </span>
                </span>
              </span>
              <ChevronIcon />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

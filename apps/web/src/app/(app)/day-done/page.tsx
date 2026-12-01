"use client";

// 🎉 วันนี้ครบแล้ว — ตามร่างหน้าบ้านของตะวัน (จอ Day-Done): เสี่ยวซิงฉลอง + สิ่งที่ทำวันนี้ + สัปดาห์นี้ + พรุ่งนี้มีอะไรรอ
// ตัวเลขทุกช่องนับจากข้อมูลจริงในเครื่อง (คำใหม่ · คำที่ทวน · ข้อฝึกหู · รอบฝึก/เกมของวันนี้) — ช่องที่เป็น 0 ไม่แสดง
// ยังไม่มี: "ใช้เวลา … นาที" (ยังไม่ได้จับเวลารวมของวัน — ไม่ใส่ตัวเลขเดา)

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { FootBar } from "@/components/Screen";
import { LoadingScreen } from "@/components/SystemState";
import { WORDS_PER_DAY, learnedTodayCount } from "@/lib/daily";
import { loadRounds } from "@/lib/progress";
import { dayKey, earDoneToday, loadFoundation } from "@/lib/foundation";
import { dueByTomorrow, reviewedTodayCount } from "@/lib/visit";

const DAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
type Sum = { fresh: number; reviewed: number; ear: number; sets: number; week: boolean[]; todayIdx: number; tomorrow: number };

const Tick = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export default function DayDone() {
  const [s, setS] = useState<Sum | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      const now = Date.now();
      const d = new Date(now);
      const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
      const todayIdx = (d.getDay() + 6) % 7;
      const rounds = loadRounds();
      const found = loadFoundation();
      const fresh = learnedTodayCount();
      const reviewed = reviewedTodayCount(now);
      const ear = earDoneToday(found, now);
      const week = Array(7).fill(false) as boolean[];
      for (const r of rounds) if (r.ts >= monday) week[(new Date(r.ts).getDay() + 6) % 7] = true;
      for (const day of found.days) {
        const [y, m, dd] = day.day.split("-").map(Number);
        const ts = new Date(y, m - 1, dd).getTime();
        if (ts >= monday) week[(new Date(ts).getDay() + 6) % 7] = true;
      }
      if (fresh + reviewed + ear > 0) week[todayIdx] = true;
      setS({ fresh, reviewed, ear, sets: rounds.filter((r) => dayKey(r.ts) === dayKey(now)).length, week, todayIdx, tomorrow: dueByTomorrow(now) });
    });
  }, []);

  if (!s) return <LoadingScreen />;

  const tiles = [
    { label: "คำใหม่", value: `${s.fresh} คำ`, show: true },
    { label: "ทวน", value: `${s.reviewed} คำ`, show: true },
    { label: "ฝึกหูคู่เสียง", value: `${s.ear} ข้อ`, show: s.ear > 0 },
    { label: "ฝึกและเกม", value: `${s.sets} ชุด`, show: s.sets > 0 },
  ].filter((t) => t.show);
  const nothing = s.fresh + s.reviewed + s.ear + s.sets === 0;

  return (
    <>
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-8">
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="flex h-[150px] w-[150px] items-center justify-center rounded-full bg-sand-soft">
            <Mascot className="h-[112px] w-[112px]" mood={nothing ? "encourage" : "celebrate"} sparkle={!nothing} />
          </div>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[28px] font-medium leading-[38px]">{nothing ? "วันนี้ยังไม่ได้เริ่ม" : "วันนี้ครบแล้ว"}</h1>
          <div className="mt-1.5 rounded-[20px] border-[1.5px] border-line bg-card px-4 py-2.5 text-[15px] leading-[22px]">
            {nothing ? "เริ่มจากแผนวันนี้ได้เลย ใช้เวลาไม่นาน" : "เก่งมาก พรุ่งนี้มาทวนกันต่อนะ"}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map((t) => (
            <div key={t.label} className="flex flex-col gap-0.5 rounded-[18px] border-[1.5px] border-line bg-card px-4 py-3">
              <span className="text-[13px] leading-[18px] text-ink-3">{t.label}</span>
              <span className="font-[family-name:var(--font-display)] text-xl font-medium leading-7">{t.value}</span>
            </div>
          ))}
        </div>

        <section aria-label="สัปดาห์นี้" className="flex flex-col gap-3 rounded-[22px] border-[1.5px] border-line bg-card p-[18px]">
          <div className="flex items-baseline justify-between">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">สัปดาห์นี้</h2>
            <span className="text-[13px] text-ink-3">เรียนไป {s.week.filter(Boolean).length} วัน</span>
          </div>
          <div className="flex justify-between" role="img" aria-label={`สัปดาห์นี้เรียนแล้ว ${s.week.filter(Boolean).length} วัน`}>
            {DAYS.map((d, i) => (
              <div key={d} className={`flex flex-col items-center gap-1.5 text-[13px] ${i === s.todayIdx ? "font-semibold text-bamboo" : "text-ink-3"}`}>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    s.week[i] ? "bg-bamboo text-on-bamboo" : "bg-sand"
                  } ${i === s.todayIdx ? "outline outline-2 outline-offset-2 outline-bamboo" : ""}`}
                >
                  {s.week[i] && <Tick />}
                </span>
                {d}
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center gap-2.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2E5E4E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
            <rect x="4" y="5" width="16" height="15" rx="3" />
            <path d="M8 3v4M16 3v4M4 10h16" />
          </svg>
          <span>{s.tomorrow > 0 ? `พรุ่งนี้มีคำรอทวน ${s.tomorrow} คำ` : `พรุ่งนี้มีคำใหม่อีก ${WORDS_PER_DAY} คำรออยู่`}</span>
        </div>
      </div>
      <FootBar>
        <Link href="/" className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
          กลับหน้าวันนี้
        </Link>
        <Link href="/games" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
          เล่นเกมต่อ
        </Link>
      </FootBar>
    </>
  );
}

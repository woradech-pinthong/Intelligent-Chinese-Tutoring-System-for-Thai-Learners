"use client";

// 🏁 ผ่านควิซครบ 5 หมวด — ตามร่างหน้าบ้านของตะวัน (จอ All-Done): สรุปสั้น ๆ + ขั้นต่อไปคือข้อสอบหลังเรียน
// ตัวเลขนับจากข้อมูลจริง: หมวดที่ผ่านควิซ · คำที่เรียนแล้ว · จำนวนวันที่มีการเรียน/ฝึก (จากรอบฝึกและวันฝึกหูที่จดไว้)
// เปิดหน้านี้ตอนยังผ่านไม่ครบ = บอกตรง ๆ ว่ายังเหลือกี่หมวด ไม่ฉลองก่อน

import { useEffect, useState } from "react";
import Link from "next/link";
import { useJourney } from "@/lib/journey";
import { Mascot } from "@/components/Mascot";
import { BOOKS } from "@/components/BookCover";
import { ArrowRightIcon, FootBar } from "@/components/Screen";
import { LoadingScreen } from "@/components/SystemState";
import { Tile } from "@/components/GameBits";
import { loadPretest } from "@/data/mockData";
import { learnedTodayCount } from "@/lib/daily";
import { loadRounds } from "@/lib/progress";
import { dayKey, loadFoundation } from "@/lib/foundation";
import { PRE_MINUTES, PRE_TOTAL, loadPosttest, posttestGate } from "@/lib/pretest";

export default function AllDone() {
  const j = useJourney();
  const [extra, setExtra] = useState<{ days: number; postDone: boolean; hasPre: boolean; open: boolean } | null>(null);
  const passed = j.islands.filter((i) => i.passed).length;

  useEffect(() => {
    if (j.loading) return;
    queueMicrotask(() => {
      const now = Date.now();
      const days = new Set<string>(loadRounds().map((r) => dayKey(r.ts)));
      for (const d of loadFoundation().days) days.add(d.day);
      if (learnedTodayCount() > 0) days.add(dayKey(now));
      const pre = loadPretest();
      setExtra({ days: days.size, postDone: loadPosttest() !== null, hasPre: pre !== null, open: posttestGate(pre, passed, now).open });
    });
  }, [j.loading, passed]);

  if (j.loading || !extra) return <LoadingScreen />;
  const all = passed >= j.islands.length && j.islands.length > 0;

  return (
    <>
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-8">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex h-[150px] w-[150px] items-center justify-center rounded-full bg-sand-soft">
            <Mascot className="h-[112px] w-[112px]" mood={all ? "celebrate" : "encourage"} sparkle={all} />
          </div>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">
            {all ? "ผ่านครบทั้ง 5 หมวดแล้ว" : `ผ่านแล้ว ${passed} จาก ${j.islands.length} หมวด`}
          </h1>
          {!all && <span className="text-[15px] leading-[23px] text-ink-3">เหลืออีก {j.islands.length - passed} หมวด ทำต่อจากแผนวันนี้ได้เลย</span>}
        </div>
        <div className="flex justify-center gap-2">
          {j.islands.map((b) => (
            <span key={b.cat.id} className="relative">
              <span lang="zh" aria-hidden="true" className={`flex h-[46px] w-[34px] items-center justify-center rounded-[3px_8px_8px_3px] font-[family-name:var(--font-sc)] text-lg font-bold ${BOOKS[b.cat.id]?.cover ?? ""} ${b.passed ? "" : "opacity-45"}`}>
                {BOOKS[b.cat.id]?.hanzi}
              </span>
              {b.passed && (
                <span className="absolute -bottom-1.5 -right-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-paper bg-bamboo text-on-bamboo">
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              )}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <Tile label="หมวด" value={`${passed} / ${j.islands.length}`} />
          <Tile label="คำที่เรียนแล้ว" value={String(j.learnedWords)} />
          <Tile label="วันที่เรียน" value={String(extra.days)} />
        </div>
        <div className="flex flex-col gap-1.5 rounded-[22px] border-2 border-bamboo bg-card p-[18px] shadow-[0_4px_0_var(--color-bamboo-line)]">
          <span className="self-start rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">
            {extra.postDone ? "ทำแล้ว" : extra.open ? "เปิดให้ทำแล้ว" : "ยังไม่เปิด"}
          </span>
          <div className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">{extra.postDone ? "ข้อสอบหลังเรียน: ดูผลเทียบกับวันแรก" : "ขั้นต่อไป: ข้อสอบหลังเรียน"}</div>
          <span className="text-[15px] leading-[22px] text-ink-3">
            {PRE_TOTAL} ข้อ · ประมาณ {PRE_MINUTES} นาที · เทียบกับวันแรก
          </span>
          {!extra.postDone && <span className="text-[15px] leading-[22px] text-ink-3">ทำได้ครั้งเดียว · ต้องมีหูฟัง</span>}
        </div>
      </div>
      <FootBar>
        <Link href={extra.hasPre ? "/posttest" : "/pretest"} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
          {extra.postDone ? "ดูผลหลังเรียน" : "ไปที่ข้อสอบหลังเรียน"}
          <ArrowRightIcon />
        </Link>
        <Link href="/" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
          {extra.postDone ? "กลับหน้าวันนี้" : "ไว้ทีหลัง"}
        </Link>
      </FootBar>
    </>
  );
}

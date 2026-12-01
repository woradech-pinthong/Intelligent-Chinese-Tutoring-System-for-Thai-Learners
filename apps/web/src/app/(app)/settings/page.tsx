"use client";

// ตั้งค่า — ตามร่างหน้าบ้านของตะวัน (จอ Settings · 1 ธ.ค. 2569)
// เสียง: เล่นเสียงเองเมื่อเปิดคำใหม่ · ความเร็วเสียงเริ่มต้น (ควิซและข้อสอบใช้ความเร็วปกติเสมอ — QZ-03)
// การแสดงผล: แสดงพินอิน (ปิดแล้วพินอินในจุดที่ซ่อนได้จะเบลอ แตะดูทีละคำได้)
// ค่าทั้งหมดจำในเครื่องนี้ · ยังไม่ได้ทำ: ขนาดตัวอักษรจีน · การ์ด "มีคำรอทวน" · การเตือนบนมือถือ

import { useEffect, useState } from "react";
import Link from "next/link";
import { audioRate, toggleAudioRate, autoPlayOn, setAutoPlay } from "@/lib/daily";
import { usePinyinHidden } from "@/lib/pinyin-pref";
import { Pinyin } from "@/components/Pinyin";
import { ChevronIcon, TopBar } from "@/components/Screen";

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="flex h-11 w-[52px] shrink-0 items-center">
      <span className={`flex h-7 w-12 items-center rounded-full p-0.5 ${on ? "justify-end bg-bamboo" : "justify-start bg-line-strong"}`}>
        <span className="block h-6 w-6 rounded-full bg-card" />
      </span>
    </button>
  );
}

export default function SettingsPage() {
  const [auto, setAuto] = useState(true);
  const [slow, setSlow] = useState(false);
  const [pinyinHidden, setPinyinHidden] = usePinyinHidden();

  useEffect(() => {
    queueMicrotask(() => {
      setAuto(autoPlayOn());
      setSlow(audioRate() === 0.75);
    });
  }, []);

  return (
    <>
      <TopBar title="ตั้งค่า" backHref="/profile" />
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-2">
        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">เสียง</div>
          <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            <div className="flex min-h-[62px] items-center gap-3 px-4">
              <span className="flex-1 text-[15px] leading-[22px]">เล่นเสียงเองเมื่อเปิดคำใหม่</span>
              <Switch
                on={auto}
                label="เล่นเสียงเองเมื่อเปิดคำใหม่"
                onChange={(v) => {
                  setAutoPlay(v);
                  setAuto(v);
                }}
              />
            </div>
            <div className="flex min-h-[62px] items-center gap-3 border-t border-dashed border-line px-4">
              <span className="flex-1 text-[15px] leading-[22px]">ความเร็วเสียงเริ่มต้น</span>
              <div role="group" aria-label="ความเร็วเสียงเริ่มต้น" className="flex rounded-xl bg-sand p-[3px]">
                {[
                  { label: "ช้า", on: slow },
                  { label: "ปกติ", on: !slow },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    aria-pressed={s.on}
                    onClick={() => {
                      if (!s.on) setSlow(toggleAudioRate() === 0.75);
                    }}
                    className={`flex min-h-11 min-w-14 items-center justify-center rounded-[9px] px-2 text-sm ${s.on ? "bg-card font-semibold text-ink shadow-[0_1px_0_#E6D7BF]" : "text-ink-2"}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="px-1.5 text-sm leading-[21px] text-ink-3">ควิซและข้อสอบใช้ความเร็วปกติเสมอ</div>
        </section>

        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">การแสดงผล</div>
          <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            <div className="flex min-h-[62px] items-center justify-center gap-3 px-4 py-3">
              <span lang="zh" className="font-[family-name:var(--font-sc)] text-[32px] font-medium leading-10">
                谢谢
              </span>
              <Pinyin text="xiè xie" className="text-lg font-medium" hideable />
            </div>
            <div className="flex min-h-[62px] items-center gap-3 border-t border-dashed border-line px-4">
              <span className="flex-1 text-[15px] leading-[22px]">แสดงพินอิน</span>
              <Switch on={!pinyinHidden} label="แสดงพินอิน" onChange={(v) => setPinyinHidden(!v)} />
            </div>
          </div>
          <div className="px-1.5 text-sm leading-[21px] text-ink-3">ปิดแล้ว พินอินในข้อฝึกอ่านจะซ่อน แตะดูทีละคำได้ · หน้าเรียนคำใหม่กับเฉลยยังแสดงพินอินเสมอ</div>
        </section>

        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">ข้อมูลในเครื่องนี้</div>
          <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            <Link href="/progress/detail" className="flex min-h-[62px] items-center gap-3 px-4">
              <span className="flex flex-1 flex-col">
                <span className="text-[15px] leading-[22px]">บันทึกการฝึกแบบละเอียด</span>
                <span className="text-[13px] leading-[19px] text-ink-3">รอบฝึกล่าสุดและคำตอบรายข้อที่จดไว้</span>
              </span>
              <ChevronIcon />
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

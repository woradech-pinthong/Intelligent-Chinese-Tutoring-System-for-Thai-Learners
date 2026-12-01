"use client";

// เส้นทาง — ตามร่างหน้าบ้านของตะวัน (จอ Journey · 1 ธ.ค. 2569)
// เส้นเดียวจากบนลงล่าง: ข้อสอบก่อนเรียน → ปูพื้นฐานเสียง → หมวด 1–5 → ข้อสอบหลังเรียน → ข้อสอบ HSK
// จุดที่ทำแล้วเป็นวงกลมติ๊กเขียว · จุดที่กำลังอยู่มีป้าย "ต่อที่นี่" · ข้ามไปหมวดอื่นได้ (PA-02)
// ยังไม่ได้ทำ: ข้อสอบหลังเรียน (รอชุดข้อสอบก่อน/หลังเรียนตัวจริง — แสดงเงื่อนไขการเปิดตาม FE-15 ไว้ก่อน)

import { useEffect, useState } from "react";
import Link from "next/link";
import { useJourney } from "@/lib/journey";
import { loadPretest } from "@/data/mockData";
import { QUIZ_TOTAL } from "@/lib/quiz";
import { POST_AFTER_DAYS, loadPosttest } from "@/lib/pretest";
import { BOOKS } from "@/components/BookCover";
import { foundationGate, groupPct, loadFoundation, started, type FoundationState } from "@/lib/foundation";

type Stop = { key: string; href?: string; mini?: number; title: string; note: string; state: "done" | "now" | "todo" };

const Doc = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="3.5" width="14" height="17" rx="2" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </svg>
);

export default function JourneyPage() {
  const j = useJourney();
  const [pretestDone, setPretestDone] = useState<boolean | null>(null);
  const [found, setFound] = useState<FoundationState | null>(null);
  const [postDone, setPostDone] = useState(false);
  const [preTs, setPreTs] = useState<number | null>(null);
  const [nowTs, setNowTs] = useState(0);
  useEffect(() => {
    queueMicrotask(() => {
      setPretestDone(loadPretest() !== null);
      setFound(loadFoundation());
      setPostDone(loadPosttest() !== null);
      setPreTs(loadPretest()?.ts ?? null);
      setNowTs(Date.now());
    });
  }, []);

  // ปูพื้นฐานเสียง: ต้องทำก่อนเมื่อผลฟังต่ำกว่า 40% (FE-02) — ระหว่างนั้นหมวด 1–5 ยังล็อก
  const gate = found ? foundationGate(found, j.learnedWords > 0) : "none";
  const locked = gate === "required";
  const foundNote = !found
    ? "พินอิน วรรณยุกต์ ฝึกหูแยกเสียง"
    : found.passedAt
      ? "ผ่านแล้ว · กลับไปฝึกได้ทุกเมื่อ"
      : found.days.length
        ? `ฝึกหูมา ${found.days.length} วัน · วรรณยุกต์ ${groupPct(found, "tone") ?? 0}% · ม้วนลิ้น ${groupPct(found, "retro") ?? 0}% · เกณฑ์ 80%`
        : locked
          ? "ต้องทำก่อน · ทำครบ 4 ด่านแล้วจะเปิดหมวด 1"
          : gate === "recommended"
            ? `แนะนำให้ทำก่อน ข้ามได้${started(found) ? " · อ่านค้างไว้" : ""}`
            : "พินอิน วรรณยุกต์ ฝึกหูแยกเสียง · ไม่บังคับ ฝึกได้ทุกเมื่อ";

  const passed = j.islands.filter((i) => i.passed).length;
  // ข้อสอบหลังเรียน (FE-15): เปิดเมื่อผ่านควิซครบ 5 หมวด หรือครบ 10 วันนับจากข้อสอบก่อนเรียน
  const postOpen = preTs !== null && (passed >= 5 || nowTs - preTs >= POST_AFTER_DAYS * 86_400_000);
  const stops: Stop[] = [
    {
      key: "pre",
      href: "/pretest",
      title: "ข้อสอบก่อนเรียน",
      note: pretestDone ? "ทำแล้ว · ดูผลของคุณ" : "ยังไม่ได้ทำ · ใช้จัดแผนให้ตรงกับคุณ",
      state: pretestDone ? "done" : "now",
    },
    { key: "found", href: "/foundation", mini: 0, title: "ปูพื้นฐานเสียง", note: foundNote, state: found?.passedAt ? "done" : locked ? "now" : "todo" },
    ...j.islands.map((b): Stop => {
      const now = pretestDone !== false && !locked && b.status === "current";
      if (locked)
        return { key: `c${b.cat.id}`, mini: b.cat.id, title: `หมวด ${b.cat.id} · ${b.cat.name}`, note: "ยังล็อก · เปิดเมื่อผ่านปูพื้นฐานเสียง", state: "todo" };
      return {
        key: `c${b.cat.id}`,
        href: `/learn/category?cat=${b.cat.id}`,
        mini: b.cat.id,
        title: `หมวด ${b.cat.id} · ${b.cat.name}`,
        note: b.passed
          ? `ผ่านควิซ ${b.quizBest} / ${QUIZ_TOTAL}`
          : b.learned > 0
            ? `${now ? "กำลังเรียน" : "อ่านค้างไว้"} · เรียนแล้ว ${b.learned} จาก ${b.total} คำ · ควิซเปิดแล้ว`
            : `${b.total ? `${b.total} คำ` : "กำลังโหลด"} · เรียนได้เลย · ควิซเปิดหลังเรียนคำแรก`,
        state: b.passed ? "done" : now ? "now" : "todo",
      };
    }),
    postDone
      ? { key: "post", href: "/posttest", title: "ข้อสอบหลังเรียน", note: "ทำแล้ว · ดูผลเทียบกับวันแรก", state: "done" }
      : postOpen
        ? { key: "post", href: "/posttest", title: "ข้อสอบหลังเรียน", note: "เปิดให้ทำแล้ว · ทำได้ครั้งเดียว · ชุดเดียวกับข้อสอบก่อนเรียน", state: passed >= j.islands.length ? "now" : "todo" }
        : { key: "post", href: pretestDone ? "/posttest" : undefined, title: "ข้อสอบหลังเรียน", note: "ยังล็อก · เปิดเมื่อผ่านควิซครบ 5 หมวด หรือครบ 10 วันนับจากข้อสอบก่อนเรียน", state: "todo" },
    { key: "hsk", href: "/mock-test", title: "ข้อสอบ HSK 1", note: "เลือกทำได้ ไม่บังคับ", state: "todo" },
  ];

  return (
    <div className="flex flex-col gap-5 px-5 pb-6 pt-2">
      <h1 className="font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">เส้นทางของคุณ</h1>
      <div className="flex flex-col gap-2 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-3 text-[15px] leading-[22px]">
          <span>ผ่านควิซแล้ว</span>
          <span className="font-[family-name:var(--font-display)] font-medium">
            {passed} จาก {j.islands.length} หมวด
          </span>
        </div>
        <span className="block h-2.5 overflow-hidden rounded-full bg-sand">
          <span className="block h-2.5 rounded-full bg-honey" style={{ width: `${(passed / (j.islands.length || 1)) * 100}%` }} />
        </span>
        <span className="text-sm leading-[21px] text-ink-3">เรียงตามลำดับที่แนะนำ · ข้ามไปหมวดอื่นได้</span>
      </div>

      <ol className="flex flex-col">
        {stops.map((s, i) => {
          const last = i === stops.length - 1;
          const inner = (
            <>
              {s.mini !== undefined ? (
                <span
                  lang="zh"
                  aria-hidden="true"
                  className={`flex h-10 w-[30px] shrink-0 items-center justify-center rounded-[3px_8px_8px_3px] font-[family-name:var(--font-sc)] text-[17px] font-bold shadow-[inset_4px_0_0_rgba(62,42,30,.10)] ${BOOKS[s.mini].cover}`}
                >
                  {BOOKS[s.mini].hanzi}
                </span>
              ) : (
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sand text-bamboo">
                  <Doc />
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-semibold leading-6">{s.title}</span>
                <span className="text-[13px] leading-[19px] text-ink-3">{s.note}</span>
              </span>
              {s.state === "now" && <span className="whitespace-nowrap rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">ต่อที่นี่</span>}
            </>
          );
          const box = `flex min-h-[68px] flex-1 items-center gap-3.5 rounded-[18px] border-[1.5px] px-3.5 py-2.5 ${s.state === "now" ? "border-bamboo bg-bamboo-soft/40" : "border-line bg-card"}`;
          return (
            <li key={s.key} className="flex gap-3">
              <div className="flex w-8 shrink-0 flex-col items-center">
                <span
                  className={`mt-[18px] flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-medium ${
                    s.state === "todo" ? "bg-sand text-ink-2" : "bg-bamboo text-on-bamboo"
                  }`}
                >
                  {s.state === "done" ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="ทำแล้ว">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                {!last && <span aria-hidden="true" className={`w-0.5 flex-1 ${s.state === "done" ? "bg-bamboo" : "bg-line"}`} />}
              </div>
              <div className="flex flex-1 pb-3">
                {s.href ? (
                  <Link href={s.href} className={box}>
                    {inner}
                  </Link>
                ) : (
                  <div className={box}>{inner}</div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

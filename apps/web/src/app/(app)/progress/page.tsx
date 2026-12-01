"use client";

// ผลของฉัน — ตามร่างหน้าบ้านของตะวัน (จอ Progress · Progress-Empty · 1 ธ.ค. 2569)
// ภาพรวม (คำที่เรียนแล้ว · เรียนสัปดาห์นี้ · อีกกี่วันเรียนครบ) → คะแนนรายทักษะ → คะแนนรายหมวด (ควิซครั้งที่ดีที่สุด เต็ม 50 — QZ-08)
// ทุกตัวเลขมาจากการทำจริงในเครื่อง · ทักษะที่ยังไม่เคยฝึกไม่แสดงเป็น 0% (ห้ามเดา)
// คะแนนรายทักษะ = % ตอบถูกสะสมจากการฝึก ยังไม่ใช่ค่าจากแบบจำลองผู้เรียน (รอ BKT)
// ยังไม่ได้ทำ: คำที่ยังไม่แม่น · สูตรที่ยังพลาดบ่อย (รอข้อมูลรายคำ/การ์ดสูตร) · หน้าสถิติเดิมของทีมย้ายไป /progress/detail

import { useEffect, useState } from "react";
import Link from "next/link";
import { useJourney } from "@/lib/journey";
import { bySkill, loadRounds, type Round } from "@/lib/progress";
import { QUIZ_TOTAL } from "@/lib/quiz";
import { WORDS_PER_DAY, learnedTodayCount } from "@/lib/daily";
import { loadPretest } from "@/data/mockData";
import { BOOKS } from "@/components/BookCover";
import { Mascot } from "@/components/Mascot";
import { TopBar } from "@/components/Screen";

const DAY = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const SKILLS = [
  { mode: "listen", label: "ฟัง" },
  { mode: "read", label: "อ่าน" },
  { mode: "order", label: "เรียงประโยค" },
] as const;

export default function ProgressPage() {
  const j = useJourney();
  const [rounds, setRounds] = useState<Round[]>([]);
  const [todayCount, setTodayCount] = useState(0);
  const [pretest, setPretest] = useState(false);
  const [week, setWeek] = useState<boolean[]>(Array(7).fill(false));

  useEffect(() => {
    queueMicrotask(() => {
      const rs = loadRounds();
      const today = learnedTodayCount();
      const now = new Date();
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
      const w = Array(7).fill(false) as boolean[];
      for (const r of rs) if (r.ts >= monday) w[(new Date(r.ts).getDay() + 6) % 7] = true;
      if (today > 0) w[(now.getDay() + 6) % 7] = true;
      setRounds(rs);
      setTodayCount(today);
      setPretest(loadPretest() !== null);
      setWeek(w);
    });
  }, []);

  const stats = bySkill(rounds, SKILLS.map((s) => s.mode));
  const tried = stats.filter((s) => s.pct !== null);
  const quizDone = j.islands.filter((i) => i.quizBest !== null);
  const quizSum = quizDone.reduce((s, i) => s + (i.quizBest ?? 0), 0);
  const remaining = j.islands.filter((i) => !i.passed).reduce((s, i) => s + (i.total - i.learned), 0);
  const empty = !j.loading && j.learnedWords === 0 && tried.length === 0 && quizDone.length === 0 && todayCount === 0;
  const strong = tried.filter((s) => (s.pct ?? 0) >= 70).map((s) => SKILLS.find((k) => k.mode === s.mode)!.label);
  const weak = tried.filter((s) => (s.pct ?? 0) < 70).map((s) => SKILLS.find((k) => k.mode === s.mode)!.label);

  return (
    <>
      <TopBar title="ผลของฉัน" backHref="/profile" />
      {empty ? (
        <div className="flex flex-1 flex-col items-center gap-3 px-5 pt-10 text-center">
          <Mascot className="h-[120px] w-[120px]" />
          <div className="mt-2 font-[family-name:var(--font-display)] text-[24px] font-medium leading-9">ยังไม่มีผลให้ดู</div>
          <div className="max-w-xs text-[15px] leading-[23px] text-ink-3">เรียนคำแรกหรือทำควิซท้ายหมวดครั้งแรกแล้ว ผลจะขึ้นที่นี่</div>
          {pretest && (
            <Link href="/pretest" className="mt-3 flex w-full flex-col rounded-[22px] border-[1.5px] border-line bg-card px-4 py-3.5 text-left">
              <span className="text-[15px] font-semibold leading-[22px]">ที่มีแล้ว: เส้นสตาร์ทของคุณ</span>
              <span className="text-sm leading-[21px] text-ink-3">จากข้อสอบก่อนเรียน</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-2">
          <Section label="ภาพรวม">
            <Group>
              <Stat label="คำที่เรียนแล้ว" value={j.totalWords ? `${j.learnedWords} / ${j.totalWords}` : "…"}>
                <Bar pct={j.levelPct} />
              </Stat>
              <Stat label="เรียนสัปดาห์นี้" value={`${week.filter(Boolean).length} วัน`}>
                <div className="flex justify-between gap-1.5" role="img" aria-label={`สัปดาห์นี้เรียนแล้ว ${week.filter(Boolean).length} วัน`}>
                  {DAY.map((d, i) => (
                    <div key={d} className="flex flex-1 flex-col items-center gap-1 text-[13px] text-ink-3">
                      <span className={`block h-2.5 w-full rounded-full ${week[i] ? "bg-honey" : "bg-sand"}`} />
                      {d}
                    </div>
                  ))}
                </div>
              </Stat>
              <Stat label="อีกกี่วันเรียนครบ" value={j.totalWords ? `${Math.ceil(remaining / WORDS_PER_DAY)} วัน` : "…"}>
                <span className="text-sm leading-[21px] text-ink-3">
                  เหลือ {remaining} คำ วันละ {WORDS_PER_DAY} คำ
                </span>
              </Stat>
            </Group>
          </Section>

          <Section label="คะแนนรายทักษะ">
            {tried.length === 0 ? (
              <div className="rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">ยังไม่ได้ฝึก ฝึกสัก 1 ชุดแล้วคะแนนรายทักษะจะขึ้นที่นี่</div>
            ) : (
              <>
                <Group>
                  {stats.map((s, i) => (
                    <Stat key={s.mode} label={SKILLS[i].label} value={s.pct === null ? "ยังไม่ได้ฝึก" : `${s.pct}%`} muted={s.pct === null}>
                      <Bar pct={s.pct ?? 0} />
                    </Stat>
                  ))}
                </Group>
                <div className="grid grid-cols-2 gap-2.5">
                  <Tile label="จุดแข็ง" value={strong.length ? strong.join(" · ") : "ยังไม่มี"} />
                  <Tile label="ควรฝึกเพิ่ม" value={weak.length ? weak.join(" · ") : "ไม่มี"} />
                </div>
                <span className="px-1.5 text-[13px] text-ink-3">คิดจากข้อที่ตอบถูกตอนฝึก</span>
              </>
            )}
          </Section>

          <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between px-1.5">
              <span className="text-[13px] font-semibold leading-5 text-ink-3">คะแนนรายหมวด</span>
              <span className="font-[family-name:var(--font-display)] text-[15px] font-medium">
                {quizSum} / {j.islands.length * QUIZ_TOTAL}
              </span>
            </div>
            <Group>
              {j.islands.map((b) => (
                <Link key={b.cat.id} href={`/learn/category?cat=${b.cat.id}`} className="flex min-h-[58px] items-center gap-3.5 border-t border-dashed border-line px-4 py-2.5 first:border-t-0">
                  <span lang="zh" aria-hidden="true" className={`flex h-10 w-[30px] shrink-0 items-center justify-center rounded-[3px_8px_8px_3px] font-[family-name:var(--font-sc)] text-[17px] font-bold shadow-[inset_4px_0_0_rgba(62,42,30,.10)] ${BOOKS[b.cat.id].cover}`}>
                    {BOOKS[b.cat.id].hanzi}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] leading-[22px]">
                    หมวด {b.cat.id} · {b.cat.name}
                  </span>
                  {b.quizBest !== null ? (
                    <span className="shrink-0 font-[family-name:var(--font-display)] text-[15px] font-medium">
                      {b.quizBest} / {QUIZ_TOTAL}
                    </span>
                  ) : (
                    <span className="shrink-0 text-sm text-ink-3">ยังไม่ทำควิซ</span>
                  )}
                </Link>
              ))}
            </Group>
          </section>

          <Link href="/cards" className="flex min-h-11 items-center px-1.5 text-[15px] font-semibold text-bamboo">
            ดูคำทั้งหมดแยกตามหมวด ›
          </Link>
        </div>
      )}
    </>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">{label}</div>
      {children}
    </section>
  );
}
function Group({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">{children}</div>;
}
function Stat({ label, value, muted, children }: { label: string; value: string; muted?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-dashed border-line px-4 py-3.5 first:border-t-0">
      <div className="flex items-baseline justify-between gap-3 text-[15px] leading-[22px]">
        <span>{label}</span>
        <span className={muted ? "text-sm text-ink-3" : "font-[family-name:var(--font-display)] font-medium"}>{value}</span>
      </div>
      {children}
    </div>
  );
}
function Bar({ pct }: { pct: number }) {
  return (
    <span className="block h-2.5 overflow-hidden rounded-full bg-sand">
      <span className="block h-2.5 rounded-full bg-honey" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  );
}
function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[18px] border-[1.5px] border-line bg-card p-3.5">
      <span className="text-sm text-ink-3">{label}</span>
      <span className="font-[family-name:var(--font-display)] text-[17px] font-medium leading-6">{value}</span>
    </div>
  );
}

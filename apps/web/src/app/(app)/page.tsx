"use client";

// 🏠 หน้าวันนี้ — ตามร่างหน้าบ้านผู้เรียนของตะวัน (จอ Home · Home-Day1 · Home-Done · 1 ธ.ค. 2569)
// โครง (ทุกสถานะวางของที่เดิม — กติกาจัดจอข้อ 8): เสี่ยวซิงทักทาย → แผนวันนี้ → อ่านต่อ → ชั้นหนังสือ → สรุป 3 ช่อง → เกม
// แผนวันนี้ = ทวน → คำใหม่ 10 คำ → ซ่อมจุดที่พลาด (สมุดกฎ FE-05) · ปุ่มหลักสีเขียวมีปุ่มเดียวต่อจอ (กติกาจัดจอข้อ 1)
// ทุกตัวเลขมาจากข้อมูลจริงในเครื่องผู้เรียน + คลังคำ — ไม่มีค่าสมมติ
// ที่ยังไม่ได้ทำในรอบนี้ (รอระบบข้อมูล): ที่คั่นหนังสือย้ายเองได้ (FE-23–28) · ปุ่ม "มีแค่ 10 นาที / ไม่มีหูฟัง" · สถานะกลับมาหลังหายไป

import { useEffect, useState } from "react";
import Link from "next/link";
import { useJourney, type Island } from "@/lib/journey";
import { Mascot } from "@/components/Mascot";
import { BookCover } from "@/components/BookCover";
import { loadPretest } from "@/data/mockData";
import { WORDS_PER_DAY, learnedTodayCount } from "@/lib/daily";
import { loadRounds, type Round } from "@/lib/progress";
import { EarGoals } from "@/components/EarGoal";
import { COMEBACK_REVIEW_MAX, reviewedTodayCount, touchVisit } from "@/lib/visit";
import { EAR_MINI, EAR_SET, earDoneToday, foundationGate, loadFoundation, nextStage, type FoundationState } from "@/lib/foundation";

type Step = { title: React.ReactNode; note?: string; href: string; done: boolean };

const ArrowRight = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const Chevron = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A6252" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    <path d="M9 5l7 7-7 7" />
  </svg>
);
const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export default function Home() {
  const j = useJourney();
  const [pretestDone, setPretestDone] = useState<boolean | null>(null);
  const [todayCount, setTodayCount] = useState(0);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [found, setFound] = useState<FoundationState | null>(null);
  const [nowTs, setNowTs] = useState(0);
  const [away, setAway] = useState(0); // จำนวนวันที่หายไป (≥3 = จอกลับมาหลังหายไป · FE-08)
  const [reviewedToday, setReviewedToday] = useState(0);

  useEffect(() => {
    queueMicrotask(() => {
      setPretestDone(loadPretest() !== null);
      setTodayCount(learnedTodayCount());
      setRounds(loadRounds());
      setFound(loadFoundation());
      setNowTs(Date.now());
      setAway(touchVisit(Date.now()));
      setReviewedToday(reviewedTodayCount(Date.now()));
    });
  }, []);

  // ยังไม่ได้ทำข้อสอบก่อนเรียน = ยังไม่มีแผน (สมุดกฎ PL-08 · FE-13) → จอวันแรก
  if (pretestDone === false) return <DayOne />;

  const cur = j.current; // เล่มที่กำลังอ่าน = หมวดแรกที่ยังไม่ผ่านควิซ
  const ready = !j.loading && j.due !== null && pretestDone !== null && found !== null;

  // ผลฟังของข้อสอบก่อนเรียนต่ำกว่า 40% → ช่วงปูพื้นฐานเสียง หมวด 1–5 ยังล็อก (สมุดกฎ FE-02 · ร่าง Home-Foundation)
  if (ready && found && foundationGate(found, j.learnedWords > 0) === "required") return <FoundationHome j={j} found={found} nowTs={nowTs} />;

  const comeback = away > 0 && j.learnedWords > 0;
  const steps = ready ? buildSteps(j, cur, todayCount, rounds, found, nowTs, comeback, reviewedToday) : [];
  const carry = comeback && (j.due ?? 0) > COMEBACK_REVIEW_MAX && reviewedToday < COMEBACK_REVIEW_MAX ? (j.due ?? 0) - COMEBACK_REVIEW_MAX : 0;
  const next = steps.find((s) => !s.done) ?? null;
  const allDone = ready && steps.length > 0 && !next;
  const remaining = j.islands.filter((i) => !i.passed).reduce((s, i) => s + (i.total - i.learned), 0);
  const daysLeft = Math.ceil(remaining / WORDS_PER_DAY);

  return (
    <div className="flex flex-col gap-6 px-5 pb-6 pt-2">
      {/* เสี่ยวซิงทักทาย */}
      <div className="flex items-end gap-2">
        <Mascot className="h-[84px] w-[84px] shrink-0" mood={allDone ? "celebrate" : "greet"} shadow sparkle={!allDone} />
        <div className="mb-2.5 flex flex-1 flex-col gap-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3.5">
          <h1 className="font-[family-name:var(--font-display)] text-[23px] font-medium leading-8">
            {allDone ? "วันนี้ครบแล้ว" : comeback ? "กลับมาแล้ว ดีใจที่เจอกันอีก" : j.learnedWords === 0 ? "พร้อมเริ่มแล้ว" : "สวัสดี กลับมาแล้วนะ"}
          </h1>
          <span className="text-sm leading-[21px] text-ink-3">
            {!ready
              ? "กำลังจัดแผนวันนี้ให้"
              : allDone
                ? "เก่งมาก พรุ่งนี้ค่อยมาต่อ"
                : comeback
                  ? `หายไป ${away} วัน ต่อจากเดิมได้เลย`
                  : `เสี่ยวซิงจัดแผนให้แล้ว วันนี้มี ${steps.length} ขั้น${steps[0] && !steps[0].done && j.due ? " ทวนก่อนแล้วค่อยไปคำใหม่" : ""}`}
          </span>
        </div>
      </div>

      {/* แผนวันนี้ */}
      <section aria-label="แผนวันนี้" className="flex flex-col gap-1.5 rounded-[22px] border-[1.5px] border-line bg-card p-5">
        <div className="flex min-h-11 items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">แผนวันนี้</h2>
          {allDone && <span className="rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">ครบแล้ว</span>}
        </div>
        {!ready ? (
          <div className="h-[168px] animate-pulse rounded-2xl bg-sand-soft" aria-hidden="true" />
        ) : (
          <>
            <ol>
              {steps.map((s, i) => {
                const now = s === next;
                return (
                  <li key={i} className={`flex min-h-14 items-center gap-3 ${i > 0 ? "border-t border-dashed border-line" : ""}`}>
                    <span
                      className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-medium ${
                        s.done || now ? "bg-bamboo text-on-bamboo" : "bg-sand text-ink-2"
                      }`}
                    >
                      {s.done ? <Check /> : i + 1}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-base font-semibold leading-6">{s.title}</span>
                      {s.note && <span className="text-[13px] leading-[19px] text-ink-3">{s.note}</span>}
                    </span>
                    {now && (
                      <span className="whitespace-nowrap rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">
                        {i === 0 || !steps.slice(0, i).some((p) => p.done) ? "เริ่มที่นี่" : "ทำต่อ"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            {carry > 0 && (
              <div className="mt-1 flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3 text-[15px] leading-[22px]">
                <span className="font-semibold">ไม่ต้องรีบทวนให้หมดวันนี้</span>
                <span className="text-ink-3">อีก {carry} คำ ยกไปพรุ่งนี้</span>
              </div>
            )}
            {next ? (
              <Link href={next.href} className="btn-main mt-2.5 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
                {steps.some((s) => s.done) ? "ทำต่อ" : "เริ่มวันนี้"}
                <ArrowRight />
              </Link>
            ) : null}
            {next && next.href.startsWith("/review") ? (
              <div className="mt-1 flex justify-center">
                <Link href={`${next.href}${next.href.includes("?") ? "&" : "?"}quiet=1`} className="flex min-h-11 items-center gap-1.5 text-sm text-ink-2">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
                    <path d="M4 14h3v5H4zM17 14h3v5h-3z" />
                    <path d="M3 3l18 18" />
                  </svg>
                  ไม่มีหูฟัง
                </Link>
              </div>
            ) : null}
            {next ? null : (
              <>
                <p className="mt-1 flex items-center gap-2 rounded-2xl bg-sand-soft px-4 py-3 text-sm text-ink-2">
                  พรุ่งนี้มีคำใหม่อีก {WORDS_PER_DAY} คำรออยู่
                </p>
                <Link href="/day-done" className="flex min-h-11 items-center justify-center text-sm font-semibold text-bamboo">
                  ดูสรุปวันนี้ ›
                </Link>
              </>
            )}
          </>
        )}
      </section>

      {/* อ่านต่อ — เล่มที่กำลังอ่าน */}
      {cur && (
        <section aria-label="อ่านต่อ">
          <div className="mb-1.5 flex min-h-11 items-center justify-between">
            <h2 className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">อ่านต่อ</h2>
            <Link href="/journey" className="flex min-h-11 items-center text-sm font-semibold text-bamboo">
              ดูเส้นทาง ›
            </Link>
          </div>
          <Link
            href={`/learn/category?cat=${cur.cat.id}`}
            aria-label={`อ่านต่อ หมวด ${cur.cat.id} ${cur.cat.name}`}
            className="flex items-center gap-4 rounded-[22px] border-[1.5px] border-line bg-card p-4"
          >
            <BookCover book={cur.cat.id} size="md" reading />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="font-[family-name:var(--font-display)] text-[17px] font-medium leading-6">{cur.cat.name}</span>
              <span className="text-[13px] leading-[18px] text-ink-3">{bookNote(cur, todayCount)}</span>
              <span className="block h-2 overflow-hidden rounded bg-sand">
                <span className="block h-2 rounded bg-honey" style={{ width: `${cur.total ? (cur.learned / cur.total) * 100 : 0}%` }} />
              </span>
              <span className="text-[13px] leading-[18px] text-ink-3">
                เรียนแล้ว {cur.learned} จาก {cur.total} คำ
              </span>
            </span>
            <Chevron />
          </Link>
        </section>
      )}

      {/* ชั้นหนังสือ */}
      <section aria-label="ชั้นหนังสือ">
        <div className="mb-1.5 flex min-h-11 items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">ชั้นหนังสือ</h2>
          <span className="text-[13px] text-ink-3">เลื่อนดูได้ ›</span>
        </div>
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1.5 pt-1 [scrollbar-width:none]">
          <Link href="/foundation" aria-label="ปูพื้นฐานเสียง" className="flex shrink-0 flex-col items-center gap-2">
            <BookCover book={0} />
            <span className="text-[13px] leading-[18px] text-ink-3">ฝึกเสียง</span>
          </Link>
          {j.islands.map((b) => {
            const reading = b.status === "current";
            return (
              <Link
                key={b.cat.id}
                href={`/learn/category?cat=${b.cat.id}`}
                aria-label={`หมวด ${b.cat.id} ${b.passed ? "ผ่านแล้ว" : reading ? "กำลังอ่าน" : `${b.total} คำ`}`}
                className="flex shrink-0 flex-col items-center gap-2"
              >
                <BookCover book={b.cat.id} reading={reading} outlined={reading} passed={b.passed} />
                <span className={`text-[13px] leading-[18px] ${reading ? "font-semibold text-bamboo" : "text-ink-3"}`}>
                  {b.passed ? "ผ่านแล้ว" : reading ? "กำลังอ่าน" : b.total ? `${b.total} คำ` : "…"}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* สรุป 3 ช่อง → ผลของฉัน */}
      <Link href="/progress" aria-label="ดูผลของฉัน" className="grid grid-cols-3 overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
        <SumCell value={j.totalWords ? String(j.learnedWords) : "…"} small={j.totalWords ? ` / ${j.totalWords}` : ""} label="คำที่เรียนแล้ว" />
        <SumCell value={`${daysThisWeek(rounds, todayCount)} วัน`} label="เรียนสัปดาห์นี้" divider />
        <SumCell value={j.totalWords ? `${daysLeft} วัน` : "…"} label="อีกกี่วันเรียนครบ" divider />
      </Link>

      {allDone && <div className="-mb-3.5 px-1.5 text-[13px] font-semibold text-ink-3">อยากทำต่อ ไม่บังคับ</div>}

      {/* เกม / ฝึกเพิ่ม */}
      <RowLink
        href="/games"
        title="เกม"
        note="เล่นจากคำที่เรียนแล้ว"
        icon={
          <>
            <rect x="3" y="7" width="18" height="11" rx="4" />
            <path d="M8 10.5v4M6 12.5h4" />
            <circle cx="15.5" cy="11.5" r="0.6" />
            <circle cx="17.5" cy="13.5" r="0.6" />
          </>
        }
      />
      <RowLink
        href="/practice"
        title="ฝึกทำข้อ"
        note="ฟัง อ่าน เรียงคำ ตรวจทันที"
        icon={<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />}
      />
      <RowLink
        href="/mock-test"
        title="ข้อสอบ HSK"
        note="จับเวลา ให้คะแนนตามเกณฑ์จริง"
        icon={
          <>
            <rect x="5" y="3.5" width="14" height="17" rx="2" />
            <path d="M9 8h6M9 12h6M9 16h3" />
          </>
        }
      />
    </div>
  );
}

// ---------- แผนวันนี้ 3 ขั้น (สมุดกฎ FE-05) ----------
function buildSteps(
  j: ReturnType<typeof useJourney>,
  cur: Island | null,
  todayCount: number,
  rounds: Round[],
  found: FoundationState | null,
  nowTs: number,
  comeback: boolean,
  reviewedToday: number,
): Step[] {
  const steps: Step[] = [];
  const due = j.due ?? 0;

  // ขั้น 1 ทวน — มีเมื่อเคยเรียนคำมาแล้ว
  if (j.learnedWords > 0) {
    // กลับมาหลังหายไป: วันนี้ทวนไม่เกิน 30 คำ ที่เหลือยกไปวันถัดไป (FE-08)
    const capped = comeback && due > COMEBACK_REVIEW_MAX;
    const cappedDone = comeback && reviewedToday >= COMEBACK_REVIEW_MAX;
    steps.push({
      title: cappedDone ? "ทวนคำ" : due > 0 ? `ทวนคำ ${capped ? COMEBACK_REVIEW_MAX : due} คำ` : "ทวนคำ",
      note: cappedDone ? `วันนี้ทวนแล้ว ${reviewedToday} คำ ที่เหลือยกไปพรุ่งนี้` : capped ? `จากที่ค้าง ${due} คำ` : due > 0 ? "ทวนตอนที่กำลังจะลืม จำได้นานที่สุด" : "วันนี้ไม่มีคำค้างทวน",
      href: capped ? `/review?max=${COMEBACK_REVIEW_MAX}` : "/review",
      done: due === 0 || cappedDone,
    });
  }

  // ฝึกหูแทรกวันละ 5 ข้อ — คนที่ไปเรียนหมวด 1 ก่อนทั้งที่หูยังไม่ถึงเกณฑ์ (สมุดกฎ PA-08 · ร่าง Foundation-Stuck)
  if (found?.released && !found.passedAt) {
    steps.push({
      title: `ฝึกหูแยกคู่เสียง ${EAR_MINI} ข้อ`,
      note: "ประมาณ 1 นาที · ทำทุกวันจนถึงเกณฑ์",
      href: `/foundation/ear?n=${EAR_MINI}`,
      done: earDoneToday(found, nowTs) >= EAR_MINI,
    });
  }

  // ขั้น 2 คำใหม่ 10 คำจากเล่มที่กำลังอ่าน · เรียนครบเล่มแล้ว = ควิซท้ายหมวด
  if (cur) {
    const left = cur.total - cur.learned;
    if (left > 0) {
      const n = Math.min(WORDS_PER_DAY, left + Math.min(todayCount, WORDS_PER_DAY));
      const from = cur.learned - Math.min(todayCount, cur.learned) + 1;
      steps.push({
        title: `คำใหม่ ${n} คำ`,
        note: `หมวด ${cur.cat.id} · คำที่ ${from} ถึง ${Math.min(from + n - 1, cur.total)}`,
        href: `/learn/word?cat=${cur.cat.id}`,
        done: todayCount >= n,
      });
    } else {
      steps.push({
        title: `ควิซท้ายหมวด ${cur.cat.id}`,
        note: "เรียนครบทั้งหมวดแล้ว ผ่าน 7 จาก 10 ข้อ",
        href: `/quiz?cat=${cur.cat.id}`,
        done: false,
      });
    }
  }

  // ขั้น 3 ซ่อมจุดที่พลาด — ระบบเลือกแบบฝึกจากทักษะที่แม่นน้อยสุด (ยังไม่มีข้อมูล = เกมจับคู่)
  if (j.learnedWords > 0 || todayCount > 0) {
    const practicedToday = rounds.some((r) => sameDay(r.ts, Date.now()));
    steps.push({
      title: "ซ่อมจุดที่พลาด",
      note: j.weakest ? `เล่นเกมสั้น ๆ · ตอนนี้${j.weakest.label}แม่น ${j.weakest.pct}%` : "เล่นเกมสั้น ๆ ระบบเลือกให้ เลือกเองได้",
      href: "/games?plan=1",
      done: practicedToday,
    });
  }
  return steps;
}

function bookNote(cur: Island, todayCount: number): string {
  const left = cur.total - cur.learned;
  if (left <= 0) return "เรียนครบแล้ว ทำควิซท้ายหมวดได้";
  if (todayCount >= WORDS_PER_DAY) return `เหลืออีก ${left} คำ`;
  const from = cur.learned - Math.min(todayCount, cur.learned) + 1;
  return `วันนี้ คำที่ ${from} ถึง ${Math.min(from + WORDS_PER_DAY - 1, cur.total)}`;
}

function sameDay(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

/** จำนวนวันที่มีการเรียน/ฝึกในสัปดาห์นี้ (จันทร์–อาทิตย์) — นับจากรอบฝึกที่บันทึกไว้ + คำใหม่ของวันนี้ */
function daysThisWeek(rounds: Round[], todayCount: number): number {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
  const days = new Set(rounds.filter((r) => r.ts >= monday).map((r) => new Date(r.ts).toDateString()));
  if (todayCount > 0) days.add(now.toDateString());
  return days.size;
}

function SumCell({ value, small, label, divider }: { value: string; small?: string; label: string; divider?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-0.5 px-1 py-4 text-center ${divider ? "border-l border-dashed border-line" : ""}`}>
      <span className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-[30px]">
        {value}
        {small && <small className="text-[13px] font-normal text-ink-3">{small}</small>}
      </span>
      <span className="text-[13px] leading-[18px] text-ink-3">{label}</span>
    </div>
  );
}

function RowLink({ href, title, note, icon }: { href: string; title: string; note: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3.5 rounded-[22px] border-[1.5px] border-line bg-card p-4">
      <span aria-hidden="true" className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-sand text-bamboo">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {icon}
        </svg>
      </span>
      <span className="flex flex-1 flex-col">
        <span className="text-base font-semibold">{title}</span>
        <span className="text-sm leading-[21px] text-ink-3">{note}</span>
      </span>
      <Chevron />
    </Link>
  );
}

// ---------- หน้าวันนี้ช่วงปูพื้นฐานเสียง (ร่าง Home-Foundation) ----------
function FoundationHome({ j, found, nowTs }: { j: ReturnType<typeof useJourney>; found: FoundationState; nowTs: number }) {
  const lesson = nextStage(found);
  const earDone = earDoneToday(found, nowTs) >= EAR_SET;
  const day = found.days.length + (earDoneToday(found, nowTs) > 0 ? 0 : 1);
  const steps: Step[] = [
    ...(lesson ? [{ title: `บทเรียนด่าน ${lesson.id} · ${lesson.title}`, note: "ไม่มีสอบ อ่านจบได้ในวันแรก", href: `/foundation/lesson?stage=${lesson.id}`, done: false }] : []),
    { title: `ฝึกหูแยกคู่เสียง ${EAR_SET} ข้อ`, note: "5 นาที", href: "/foundation/ear", done: earDone },
  ];
  const next = steps.find((s) => !s.done) ?? null;
  const first = j.islands[0];
  return (
    <div className="flex flex-col gap-6 px-5 pb-6 pt-2">
      <div className="flex items-end gap-2">
        <Mascot className="h-[84px] w-[84px] shrink-0" mood={next ? "greet" : "celebrate"} shadow />
        <div className="mb-2.5 flex flex-1 flex-col gap-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3.5">
          <h1 className="font-[family-name:var(--font-display)] text-[23px] font-medium leading-8">ปูพื้นฐานเสียง วันที่ {day}</h1>
          <span className="text-sm leading-[21px] text-ink-3">{next ? "ช่วงนี้วันละประมาณ 10 นาทีก็พอ" : "วันนี้ครบแล้ว พรุ่งนี้มาฝึกหูต่อ"}</span>
        </div>
      </div>

      <section aria-label="แผนวันนี้" className="flex flex-col gap-1.5 rounded-[22px] border-[1.5px] border-line bg-card p-5">
        <div className="flex min-h-11 items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">แผนวันนี้</h2>
          <span className="rounded-full bg-sand px-3 py-1 text-[13px] font-semibold leading-5 text-ink-2">{next ? "ประมาณ 10 นาที" : "ครบแล้ว"}</span>
        </div>
        <ol>
          {steps.map((s, i) => (
            <li key={i} className={`flex min-h-14 items-center gap-3 ${i > 0 ? "border-t border-dashed border-line" : ""}`}>
              <span
                className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-medium ${
                  s.done || s === next ? "bg-bamboo text-on-bamboo" : "bg-sand text-ink-2"
                }`}
              >
                {s.done ? <Check /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-semibold leading-6">{s.title}</span>
                <span className="text-[13px] leading-[19px] text-ink-3">{s.note}</span>
              </span>
              {s === next && <span className="whitespace-nowrap rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">เริ่มที่นี่</span>}
            </li>
          ))}
          <li className="border-t border-dashed border-line">
            <Link href="/games/speed" className="flex min-h-14 items-center gap-3">
              <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-sand font-[family-name:var(--font-display)] text-sm font-medium text-ink-2">{steps.length + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-semibold leading-6">เกมแยกเสียงเร็ว</span>
                <span className="text-[13px] leading-[19px] text-ink-3">2 นาที · ไม่บังคับ</span>
              </span>
              <Chevron />
            </Link>
          </li>
        </ol>
        {next && (
          <Link href={next.href} className="btn-main mt-2.5 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
            เริ่มวันนี้
            <ArrowRight />
          </Link>
        )}
      </section>

      <section aria-label="ความคืบหน้าของหู">
        <div className="mb-1.5 flex min-h-11 items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">หูของคุณตอนนี้</h2>
          <Link href="/journey" className="flex min-h-11 items-center text-sm font-semibold text-bamboo">
            ดูเส้นทาง ›
          </Link>
        </div>
        <Link href="/foundation" className="flex items-stretch gap-4 rounded-[22px] border-[1.5px] border-line bg-card p-4">
          <BookCover book={0} size="md" reading className="self-center" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <EarGoals state={found} short />
            <span className="text-[13px] leading-[18px] text-ink-3">ถึง 80% ทั้ง 2 กลุ่ม จะเปิดหมวด 1</span>
          </span>
        </Link>
      </section>

      <section aria-label="ชั้นหนังสือ">
        <div className="mb-1.5 flex min-h-11 items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">ชั้นหนังสือ</h2>
          <span className="text-[13px] text-ink-3">ผ่านแล้วจะเปิดหมวด 1</span>
        </div>
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1.5 pt-1 [scrollbar-width:none]">
          <Link href="/foundation" aria-label={`ปูพื้นฐานเสียง วันที่ ${day}`} className="flex shrink-0 flex-col items-center gap-2">
            <BookCover book={0} reading outlined />
            <span className="text-[13px] font-semibold leading-[18px] text-bamboo">วันที่ {day}</span>
          </Link>
          {j.islands.map((b) => (
            <span key={b.cat.id} aria-label={`หมวด ${b.cat.id} ล็อก`} className="flex shrink-0 flex-col items-center gap-2">
              <BookCover book={b.cat.id} className="opacity-45" />
              <span className="text-[13px] leading-[18px] text-ink-3">ล็อก</span>
            </span>
          ))}
        </div>
      </section>

      {first && (
        <section aria-label="เล่มถัดไป" className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">เล่มถัดไป</div>
          <div className="flex items-center gap-3.5 rounded-[22px] border-[1.5px] border-line bg-card p-4">
            <BookCover book={first.cat.id} className="opacity-45" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-semibold leading-6">
                หมวด {first.cat.id} · {first.cat.name}
              </span>
              <span className="text-[13px] text-ink-3">เปิดเมื่อผ่านปูพื้นฐานเสียง{first.total ? ` · ${first.total} คำ` : ""}</span>
            </span>
          </div>
          <Link href={`/learn/category?cat=${first.cat.id}`} className="flex min-h-11 items-center self-start px-1 text-sm font-semibold text-bamboo underline underline-offset-4">
            อยากข้ามไปเรียนหมวด {first.cat.id} ก่อน
          </Link>
        </section>
      )}
    </div>
  );
}

// ---------- จอวันแรก: ยังไม่ได้ทำข้อสอบก่อนเรียน (ร่าง Home-Day1) ----------
function DayOne() {
  const locked: { title: string; note?: string; icon: React.ReactNode }[] = [
    {
      title: "ปูพื้นฐานเสียง",
      icon: (
        <>
          <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
          <path d="M4 14h3v5H4zM17 14h3v5h-3z" />
        </>
      ),
    },
    {
      title: "เรียนคำใหม่วันละ 10 คำ",
      note: "5 หมวด รวม 300 คำ",
      icon: (
        <>
          <rect x="8" y="3.5" width="12" height="16" rx="2" />
          <path d="M5 7v11.5A2 2 0 0 0 7 20.5h9" />
        </>
      ),
    },
    {
      title: "ทวนคำและเกม",
      note: "เปิดหลังเรียนคำแรก",
      icon: (
        <>
          <rect x="3" y="7" width="18" height="11" rx="4" />
          <path d="M8 10.5v4M6 12.5h4" />
        </>
      ),
    },
  ];
  return (
    <div className="flex flex-col gap-6 px-5 pb-6 pt-2">
      <div className="flex items-end gap-2">
        <Mascot className="h-[84px] w-[84px] shrink-0" shadow sparkle />
        <div className="mb-2.5 flex flex-1 flex-col gap-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3.5">
          <h1 className="font-[family-name:var(--font-display)] text-[23px] font-medium leading-8">ยินดีต้อนรับ</h1>
          <span className="text-sm leading-[21px] text-ink-3">อีกขั้นเดียวก็เริ่มเรียนได้</span>
        </div>
      </div>

      <section aria-label="ทำข้อสอบก่อนเรียน" className="flex flex-col gap-1.5 rounded-[22px] border-[1.5px] border-line bg-card p-5">
        <h2 className="flex min-h-11 items-center font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">ทำข้อสอบก่อนเรียน</h2>
        <span className="text-sm leading-[21px] text-ink-3">ใช้จัดแผนให้ตรงกับคุณ ไม่มีผ่านหรือตก</span>
        <Link href="/pretest" className="btn-main mt-2.5 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
          เริ่มทำ
          <ArrowRight />
        </Link>
      </section>

      <section aria-label="หลังทำเสร็จ" className="flex flex-col gap-2">
        <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">หลังทำเสร็จ</div>
        <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
          {locked.map((l, i) => (
            <div key={l.title} className={`flex min-h-16 items-center gap-3.5 px-4 py-2.5 ${i > 0 ? "border-t border-dashed border-line" : ""}`}>
              <span aria-hidden="true" className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-sand text-ink-3">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {l.icon}
                </svg>
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-base font-semibold leading-6">{l.title}</span>
                {l.note && <span className="text-[13px] leading-[19px] text-ink-3">{l.note}</span>}
              </span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7A6252" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label="ยังล็อกอยู่" role="img">
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
            </div>
          ))}
        </div>
        <div className="px-1 text-[13px] text-ink-3">ปลดล็อกหลังทำข้อสอบก่อนเรียน</div>
      </section>
    </div>
  );
}

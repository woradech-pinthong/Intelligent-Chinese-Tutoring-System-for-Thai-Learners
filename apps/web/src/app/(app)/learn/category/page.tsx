"use client";

// หน้าหมวด = หน้าปกเล่ม + สารบัญ — ตามร่างหน้าบ้านของตะวัน (จอ Category-New · Category · Category-2 · Category-3 · 1 ธ.ค. 2569)
// ทุกเล่มใช้โครงเดียวกัน (กติกาจัดจอข้อ 8): ปก + ชื่อ + ความคืบหน้า → แถบ "วันนี้" → สารบัญ 3 บรรทัด → ปุ่มหลักปุ่มเดียวล่างจอ
// สิ่งที่ยังเปิดไม่ได้ต้องบอกเหตุผล (กติกาจัดจอข้อ 7) — ไม่มีปุ่มที่กดแล้วเงียบ
//
// กติกาที่ใช้ตอนนี้:
//   · ฝึกและควิซท้ายหมวด เปิดหลังเรียนคำแรกของหมวด (สมุดกฎ FE-04 · บอลเคาะ 1 ธ.ค. ตามร่างตะวัน — แทน QZ-12 เดิม)
//   · เล่มที่กำลังอ่าน = หมวดแรกที่ยังไม่ผ่านควิซ · ยังไม่มีระบบที่คั่นหนังสือ (FE-23–28) จึงยังเรียนเล่มอื่นได้ตรง ๆ โดยไม่ต้องย้ายที่คั่น

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useJourney } from "@/lib/journey";
import { CATEGORIES } from "@/data/categories";
import { QUIZ_PASS, QUIZ_TOTAL } from "@/lib/quiz";
import { WORDS_PER_DAY, learnedTodayCount } from "@/lib/daily";
import { Center } from "@/components/Feedback";
import { BookCover } from "@/components/BookCover";
import { ArrowRightIcon, ChevronIcon, FootBar, LockIcon, TopBar } from "@/components/Screen";
import { foundationGate, loadFoundation } from "@/lib/foundation";
import { loadPretest } from "@/data/mockData";
import { supabase } from "@/lib/supabase";

const ICON = {
  words: (
    <>
      <rect x="8" y="3.5" width="12" height="16" rx="2" />
      <path d="M5 7v11.5A2 2 0 0 0 7 20.5h9" />
    </>
  ),
  practice: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  quiz: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.8" />
    </>
  ),
};

function CategoryInner({ cat }: { cat: number | null }) {
  const j = useJourney();
  const [todayCount, setTodayCount] = useState(0);
  const [foundLocked, setFoundLocked] = useState(false);
  const [sentenceCount, setSentenceCount] = useState(0); // ประโยคที่ทีมอนุมัติของหมวดนี้ (มี = ฝึกเรียงประโยคแยกได้)
  const [skippable, setSkippable] = useState(false); // ส่วนอ่านของข้อสอบก่อนเรียนถูกหมด → ข้ามได้ ควิซเปิดทันที (FE-03)

  useEffect(() => {
    queueMicrotask(() => {
      setTodayCount(learnedTodayCount());
      setFoundLocked(foundationGate(loadFoundation(), false) === "required");
      setSkippable(cat !== null && (loadPretest()?.skipCats ?? []).includes(cat));
    });
  }, [cat]);

  useEffect(() => {
    if (!cat) return;
    let alive = true;
    (async () => {
      const { count } = await supabase.from("sentences").select("id", { count: "exact", head: true }).eq("status", "approved").eq("category", cat);
      if (alive) setSentenceCount(count ?? 0);
    })();
    return () => {
      alive = false;
    };
  }, [cat]);

  const meta = CATEGORIES.find((c) => c.id === cat);
  if (!cat || !meta) {
    return (
      <Center>
        ไม่พบหมวดนี้ —{" "}
        <Link href="/" className="ml-1 font-semibold text-bamboo underline">
          กลับหน้าวันนี้
        </Link>
      </Center>
    );
  }
  if (j.loading) return <Center>กำลังเปิดเล่ม...</Center>;

  // ผลฟังของข้อสอบก่อนเรียนต่ำกว่า 40% และยังไม่ผ่านปูพื้นฐานเสียง → เล่มนี้ยังล็อก บอกเหตุผล + ทางไปต่อ (FE-02 · กติกาจัดจอข้อ 7)
  if (foundLocked && j.learnedWords === 0) {
    return (
      <>
        <TopBar title={`หมวด ${cat}`} backHref="/" />
        <div className="flex flex-1 flex-col items-center gap-4 px-6 pt-10 text-center">
          <BookCover book={cat} size="lg" className="opacity-45" />
          <h1 className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-8">เล่มนี้ยังล็อก</h1>
          <p className="text-[15px] leading-[23px] text-ink-2">เปิดเมื่อผ่านปูพื้นฐานเสียง ฝึกหูให้แยกคู่เสียงได้ 80% ทั้ง 2 กลุ่มก่อน</p>
        </div>
        <FootBar>
          <Link href="/foundation" className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
            ไปปูพื้นฐานเสียง
            <ArrowRightIcon />
          </Link>
        </FootBar>
      </>
    );
  }

  const book = j.islands.find((i) => i.cat.id === cat)!;
  const cur = j.current; // เล่มที่กำลังอ่าน
  const isCurrent = cur?.cat.id === cat;
  const left = book.total - book.learned;
  const started = book.learned > 0;
  const due = j.due ?? 0;
  const sets = Math.max(1, Math.ceil(book.total / WORDS_PER_DAY));
  const setNo = Math.min(sets, Math.floor(book.learned / WORDS_PER_DAY) + 1);
  const todayDone = todayCount >= WORDS_PER_DAY;
  const nextWord = book.learned + 1;

  // ---- บรรทัดสถานะใต้ปก + แถบ "วันนี้" ----
  const state = book.passed ? "ผ่านแล้ว" : isCurrent ? (started ? "เล่มที่กำลังอ่าน" : "เล่มใหม่ · ยังไม่เริ่ม") : started ? "อ่านค้างไว้" : "ยังไม่เริ่ม";
  const progressLine = book.passed
    ? `ผ่านควิซ ${book.quizBest} / ${QUIZ_TOTAL} · เรียนแล้ว ${book.learned} จาก ${book.total} คำ`
    : `ชุดที่ ${setNo} จาก ${sets} · เรียนแล้ว ${book.learned} จาก ${book.total} คำ`;

  let today: { title: string; note: string };
  if (book.total === 0) today = { title: "หมวดนี้กำลังเติมคำศัพท์", note: "ลองเปิดเล่มอื่นก่อนนะ" };
  else if (book.passed)
    today = cur
      ? { title: "ผ่านหมวดนี้แล้ว", note: `เล่มที่อ่านอยู่ตอนนี้คือหมวด ${cur.cat.id}${left > 0 ? ` · เล่มนี้ยังเหลืออีก ${left} คำ อ่านเพิ่มได้` : ""}` }
      : { title: "ผ่านหมวดนี้แล้ว", note: "ผ่านครบทุกหมวดแล้ว กลับมาฝึกได้เสมอ" };
  else if (!isCurrent && cur)
    today = { title: `เล่มที่อ่านอยู่คือหมวด ${cur.cat.id}`, note: "คำใหม่ในแผนวันนี้มาจากเล่มนั้น · เล่มนี้เปิดอ่านได้เหมือนกัน" };
  else if (left === 0) today = { title: "เรียนครบทั้งเล่มแล้ว", note: `ทำควิซท้ายหมวด ผ่าน ${QUIZ_PASS} จาก ${QUIZ_TOTAL} ข้อ` };
  else if (todayDone) today = { title: "วันนี้เรียนคำใหม่ครบแล้ว", note: "คำชุดต่อไปมาพรุ่งนี้ วันนี้ฝึกต่อได้" };
  else {
    const n = Math.min(WORDS_PER_DAY - todayCount, left);
    today = { title: `วันนี้ คำใหม่ ${n} คำ`, note: `คำที่ ${nextWord} ถึง ${nextWord + n - 1}` };
  }

  // ---- สารบัญ ----
  const practiceOpen = started;
  const quizOpen = started || skippable;
  const quizLockNote = "เปิดหลังเรียนคำแรก";

  // ---- ปุ่มหลัก (ปุ่มเดียว) ----
  let main: { label: string; href: string };
  if (book.total === 0) main = { label: "กลับหน้าวันนี้", href: "/" };
  else if (book.passed) main = cur ? { label: `ไปเล่มที่อ่านอยู่ · หมวด ${cur.cat.id}`, href: `/learn/category?cat=${cur.cat.id}` } : { label: "ฝึกหมวดนี้", href: `/practice/set?cat=${cat}` };
  else if (isCurrent && started && due > 0) main = { label: "ทำแผนวันนี้ · เริ่มที่ทวนคำ", href: "/review" };
  else if (left === 0) main = quizOpen ? { label: "ทำควิซท้ายหมวด", href: `/quiz?cat=${cat}` } : { label: "ฝึกหมวดนี้", href: `/practice/set?cat=${cat}` };
  else if (isCurrent && todayDone) main = { label: "ฝึกหมวดนี้", href: `/practice/set?cat=${cat}` };
  else main = { label: started ? `เรียนต่อ · คำที่ ${nextWord}` : "เริ่มเล่มนี้ · คำที่ 1", href: `/learn/word?cat=${cat}` };

  const wordsRowIsNow = !book.passed && left > 0 && (isCurrent || main.href.startsWith("/learn/word"));

  return (
    <>
      <TopBar title={`หมวด ${cat}`} backHref="/" />
      <div className="flex flex-1 flex-col gap-5 px-5 pb-4 pt-2">
        {/* ปก + ชื่อเล่ม */}
        <div className="flex items-center gap-[18px]">
          <BookCover book={cat} size="lg" reading={isCurrent && !book.passed} passed={book.passed} />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[13px] leading-[18px] text-ink-3">{state}</span>
            <h1 className="font-[family-name:var(--font-display)] text-[23px] font-medium leading-8">{meta.name}</h1>
            <span className="text-[13px] leading-[18px] text-ink-3">
              {book.total} คำ · ควิซท้ายหมวด {QUIZ_TOTAL} ข้อ
            </span>
            <span
              role="progressbar"
              aria-label={`เรียนแล้ว ${book.learned} จาก ${book.total} คำ`}
              aria-valuemin={0}
              aria-valuemax={book.total}
              aria-valuenow={book.learned}
              className="mt-1 block h-2 overflow-hidden rounded bg-sand"
            >
              <span className="block h-2 rounded bg-honey" style={{ width: `${book.total ? (book.learned / book.total) * 100 : 0}%` }} />
            </span>
            <span className="text-[13px] leading-[18px] text-ink-3">{progressLine}</span>
          </div>
        </div>

        {/* แถบ "วันนี้" */}
        <div className="flex items-center gap-3 rounded-[18px] bg-sand-soft py-3 pl-2.5 pr-4">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="#D9A441" stroke="#3E2A1E" strokeWidth="1.2" strokeLinejoin="round" aria-hidden="true" className="shrink-0 p-2">
            <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" />
          </svg>
          <div className="flex min-w-0 flex-col">
            <span className="text-base font-semibold leading-6">{today.title}</span>
            <span className="text-[13px] leading-[18px] text-ink-3">{today.note}</span>
          </div>
        </div>

        {/* สารบัญ */}
        {book.total > 0 && (
          <section aria-label="สารบัญ" className="flex flex-col rounded-[22px] border-[1.5px] border-line bg-card px-4 py-2">
            <h2 className="pb-1 pt-2 font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">สารบัญ</h2>
            <div className="flex flex-col divide-y divide-dashed divide-line">
            <Row
              href={`/learn/word?cat=${cat}`}
              icon={ICON.words}
              title={book.passed && left > 0 ? `คำที่ยังไม่ได้เรียน ${left} คำ` : left === 0 ? "คำศัพท์ทั้งเล่ม" : "เรียนคำใหม่"}
              note={
                book.passed && left > 0
                  ? "อ่านเพิ่มได้ ไม่อยู่ในแผนวันนี้"
                  : left === 0
                    ? `เรียนครบ ${book.total} คำแล้ว เปิดดูซ้ำได้`
                    : `${book.learned} / ${book.total} คำ${isCurrent && started ? " · กำลังอ่าน" : ""}`
              }
              now={wordsRowIsNow}
              tag={wordsRowIsNow ? (!started ? "เริ่มที่นี่" : isCurrent ? (todayDone ? "พรุ่งนี้มีคำใหม่" : "ในแผนวันนี้") : "อ่านต่อ") : undefined}
            />
            <Row
              href={practiceOpen ? `/practice/set?cat=${cat}` : undefined}
              icon={ICON.practice}
              title="ฝึก"
              note={practiceOpen ? "ชุดรวม 10 ข้อ · ฟัง อ่าน เรียงประโยค" : "เปิดหลังเรียนคำแรก"}
            />
            {/* ฝึกทีละทักษะ — เพิ่มจากร่างตะวัน (บอล 2 ธ.ค.: หน้าหมวดควรเลือกทักษะที่จะฝึกได้ · ตรงกรอบอาจารย์ เนื้อหา × ทักษะ) */}
            {practiceOpen && (
              <div className="flex flex-wrap items-center gap-2 pb-3 pl-[58px] pr-1" aria-label="ฝึกทีละทักษะ">
                <span className="w-full text-[13px] text-ink-3">หรือฝึกทีละทักษะ</span>
                {(
                  [
                    ["listen", "ฟัง"],
                    ["read", "อ่าน"],
                    ...(sentenceCount > 0 ? [["order", "เรียงประโยค"]] : []),
                  ] as [string, string][]
                ).map(([k, label]) => (
                  <Link
                    key={k}
                    href={`/practice/set?cat=${cat}&skill=${k}`}
                    className="flex min-h-9 items-center rounded-full border-[1.5px] border-line bg-card px-3.5 text-sm font-semibold text-bamboo"
                  >
                    {label}
                  </Link>
                ))}
                {/* แบบฝึกแยกทุกแบบของหมวดนี้ (เมนูเดิม: แยกเสียง · จริง/เท็จ · อ่านประโยค · เติมคำ · พูดตาม ฯลฯ) — บอล 2 ธ.ค.: ของเดิมมีเยอะกว่านี้ หายไปไหน */}
                <Link href={`/practice?cat=${cat}`} className="flex min-h-9 w-full items-center gap-1 text-sm font-semibold text-bamboo">
                  แบบฝึกทุกแบบของหมวดนี้ ›
                </Link>
              </div>
            )}
            <Row
              href={quizOpen ? `/quiz?cat=${cat}` : undefined}
              icon={ICON.quiz}
              title="ควิซท้ายหมวด"
              note={
                !quizOpen
                  ? quizLockNote
                  : book.quizBest !== null
                    ? `${book.passed ? "ผ่าน" : "ทำได้"} ${book.quizBest} / ${QUIZ_TOTAL}${book.passed ? "" : ` · ผ่านที่ ${QUIZ_PASS} ข้อ`}`
                    : skippable && !started
                      ? "ข้ามได้ · ทำควิซได้เลย"
                      : `${QUIZ_TOTAL} ข้อ · เปิดแล้ว`
              }
            />
            </div>
          </section>
        )}
      </div>
      <FootBar>
        <Link href={main.href} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
          {main.label}
          <ArrowRightIcon />
        </Link>
      </FootBar>
    </>
  );
}

function Row({
  href,
  icon,
  title,
  note,
  now = false,
  tag,
}: {
  /** ไม่ส่ง = ยังล็อก (แสดงกุญแจ + เหตุผลใน note) */
  href?: string;
  icon: React.ReactNode;
  title: string;
  note: string;
  now?: boolean;
  tag?: string;
}) {
  const locked = !href;
  const body = (
    <>
      <span
        aria-hidden="true"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${
          now ? "bg-bamboo text-on-bamboo" : locked ? "bg-sand-soft text-ink-3" : "bg-sand text-ink-2"
        }`}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {icon}
        </svg>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`text-base font-semibold leading-6 ${locked ? "text-ink-3" : ""}`}>{title}</span>
        <span className="text-[13px] leading-[18px] text-ink-3">{note}</span>
      </span>
      {tag ? (
        <span className="whitespace-nowrap rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">{tag}</span>
      ) : locked ? (
        <LockIcon />
      ) : (
        <ChevronIcon />
      )}
    </>
  );
  const cls = "flex min-h-[68px] items-center gap-3.5";
  return locked ? <div className={cls}>{body}</div> : <Link href={href} className={cls}>{body}</Link>;
}

// อ่าน ?cat= ผ่าน useSearchParams — key ตาม query ให้เปลี่ยนหมวดแล้ว state รีเซ็ตเสมอ
export default function CategoryPage() {
  return (
    <Suspense fallback={<Center>กำลังเปิดเล่ม...</Center>}>
      <CategoryFromQuery />
    </Suspense>
  );
}

function CategoryFromQuery() {
  const sp = useSearchParams();
  const cat = Number(sp.get("cat")) || null;
  return <CategoryInner key={sp.toString()} cat={cat} />;
}

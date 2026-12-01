"use client";

// 👂 ด่าน 4 ฝึกหูแยกคู่เสียง — ตามร่างหน้าบ้านของตะวัน: Foundation-Ear · Foundation-DayDone · Foundation-Pass
// ฟังคำ 1 คำ เลือกพินอินที่ได้ยินจาก 2 ตัวเลือก · เฉลยทันที · ฟังซ้ำได้ ปรับช้าได้ (ฝึก ไม่ใช่สอบ)
// 1 ชุด 20 ข้อ (กลุ่มละ 10) · ?n=5 = ชุดแทรกรายวัน 5 ข้อ · เกณฑ์ผ่าน 80% ทั้ง 2 กลุ่ม คิดจาก 10 ข้อล่าสุดของกลุ่ม
// กติกาเดิมที่ยังใช้: ก่อนตอบไม่โชว์ตัวจีนกับคำแปลของคำที่เปิด (PR-02) · บันทึกรายข้อเข้า outbox (generator ear_game)

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { Mascot } from "@/components/Mascot";
import { EarGoals } from "@/components/EarGoal";
import { ArrowRightIcon } from "@/components/Screen";
import { audioRate, toggleAudioRate, playAtUserRate } from "@/lib/daily";
import { logAttempt } from "@/lib/attempts-outbox";
import { classifyPair } from "@/lib/thai-l1-rules";
import { toneOf } from "@/lib/pinyin-tone";
import {
  EAR_MINI,
  EAR_SET,
  GROUP_CHIP,
  buildEarSet,
  earHint,
  finishEarSet,
  firstDayPct,
  foundationGate,
  isStuck,
  loadFoundation,
  recordEar,
  type EarItem,
  type FoundationState,
} from "@/lib/foundation";

const TONE_TEXT = ["", "text-tone1", "text-tone2", "text-tone3", "text-tone4", "text-tone5"];
const now = () => Date.now(); // อยู่นอก component — lint react-hooks/purity
const gloss = (th: string) => th.split(/[,/(]/)[0].trim();

const Py = ({ text, className = "" }: { text: string; className?: string }) => (
  <span className={`font-pinyin ${TONE_TEXT[toneOf(text)]} ${className}`}>{text}</span>
);

export default function EarPage() {
  return (
    <Suspense>
      <EarKeyed />
    </Suspense>
  );
}

function EarKeyed() {
  const sp = useSearchParams();
  return <Ear key={sp.toString()} size={sp.get("n") === String(EAR_MINI) ? EAR_MINI : EAR_SET} />;
}

function Ear({ size }: { size: number }) {
  const [items, setItems] = useState<EarItem[] | null>(null);
  const [error, setError] = useState(false);
  const [state, setState] = useState<FoundationState | null>(null);
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [done, setDone] = useState<{ ms: number; newlyPassed: boolean; wasRequired: boolean } | null>(null);
  const [round, setRound] = useState(0);
  const startRef = useRef(0);
  const qStartRef = useRef(0);
  const beforeRef = useRef<{ passed: boolean; required: boolean }>({ passed: false, required: false });
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
        .eq("hsk_level", 1)
        .order("id");
      if (!alive) return;
      if (error || !data) return setError(true);
      const s = loadFoundation();
      const set = buildEarSet(data as Word[], size, s);
      beforeRef.current = { passed: !!s.passedAt, required: foundationGate(s, false) === "required" };
      startRef.current = now();
      qStartRef.current = now();
      setState(s);
      setSlow(audioRate() === 0.75);
      setItems(set);
      setQi(0);
      setPicked(null);
      setDone(null);
      if (set[0]?.word.audio_path) playAtUserRate(audioUrl(set[0].word.audio_path)); // เบราว์เซอร์อาจไม่ยอมเล่นเอง → มีปุ่มฟังอีกครั้ง
    })();
    return () => {
      alive = false;
    };
  }, [size, round]);

  useEffect(() => {
    if (picked !== null) nextRef.current?.focus({ preventScroll: true });
  }, [picked]);

  if (error)
    return (
      <Shell>
        <p className="mt-10 px-6 text-center text-ink-2">โหลดชุดฝึกหูไม่ได้ ลองเปิดใหม่อีกครั้ง</p>
      </Shell>
    );
  if (!items || !state) return <div className="flex-1" aria-busy="true" />;
  if (!items.length)
    return (
      <Shell>
        <p className="mt-10 px-6 text-center text-ink-2">ยังไม่มีคำที่มีไฟล์เสียงให้ฝึก</p>
      </Shell>
    );

  if (done) return <Result state={state} size={items.length} done={done} again={() => setRound((r) => r + 1)} />;

  const q = items[qi];
  const play = () => q.word.audio_path && playAtUserRate(audioUrl(q.word.audio_path));

  function choose(p: string) {
    if (picked !== null) return;
    const ok = p === q.answer;
    setPicked(p);
    setState(recordEar(q.group, ok, now()));
    logAttempt({
      generator: "ear_game",
      variant: `foundation_${q.group}`,
      event_type: "graded",
      word_id: q.word.id,
      skill_code: classifyPair(q.answer, q.other, "listen").kc ?? "SKILL-LISTEN",
      answer: { picked: p },
      is_correct: ok,
      time_spent_ms: now() - qStartRef.current,
      context: "practice",
    });
  }

  function next() {
    if (qi + 1 >= items!.length) {
      const ms = now() - startRef.current;
      const s = finishEarSet(ms, now());
      setState(s);
      setDone({ ms, newlyPassed: !!s.passedAt && !beforeRef.current.passed, wasRequired: beforeRef.current.required });
      return;
    }
    const n = items![qi + 1];
    setQi(qi + 1);
    setPicked(null);
    qStartRef.current = now();
    if (n.word.audio_path) playAtUserRate(audioUrl(n.word.audio_path));
  }

  const right = picked === q.answer;
  return (
    <>
      <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-2 pb-2 pt-3">
        <Link href="/foundation" aria-label="ออกจากการฝึก" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-sand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">ด่าน 4 · ฝึกหูแยกคู่เสียง</div>
          <div className="text-[13px] leading-[18px] text-ink-3">ฝึก ไม่ใช่สอบ</div>
        </div>
        <div className="whitespace-nowrap pr-3 font-[family-name:var(--font-display)] text-[15px] font-medium">
          ข้อ {qi + 1} / {items.length}
        </div>
      </div>
      <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-[5px] bg-sand">
        <span className="block h-2.5 rounded-[5px] bg-honey transition-[width]" style={{ width: `${((qi + (picked ? 1 : 0)) / items.length) * 100}%` }} />
      </span>

      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-6 pt-4">
        <div className="flex flex-col gap-2.5 rounded-[22px] border-[1.5px] border-line bg-card p-[18px]">
          <EarGoals state={state} />
          <span className="text-[13px] text-ink-3">ขีด = เกณฑ์ 80%</span>
        </div>
        <span className="self-start rounded-full bg-sand px-3 py-1 text-[13px] font-semibold leading-5 text-ink-2">{GROUP_CHIP[q.group]}</span>
        <h1 className="font-[family-name:var(--font-display)] text-[21px] font-medium leading-[30px]">ฟังแล้วเลือกเสียงที่ได้ยิน</h1>
        <div className="flex items-center gap-3.5 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-3">
          <button
            type="button"
            onClick={play}
            aria-label="ฟังอีกครั้ง"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_var(--color-bamboo-dark)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-bamboo-dark)]"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" />
              <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
            </svg>
          </button>
          <span className="flex-1 text-ink-3">ฟังอีกครั้ง</span>
          <div role="group" aria-label="ความเร็วเสียง" className="flex rounded-xl bg-sand p-[3px]">
            {[true, false].map((isSlow) => (
              <button
                key={String(isSlow)}
                type="button"
                aria-pressed={slow === isSlow}
                onClick={() => {
                  if (slow !== isSlow) setSlow(toggleAudioRate() === 0.75);
                }}
                className={`flex min-h-11 min-w-12 items-center justify-center rounded-[9px] text-sm ${
                  slow === isSlow ? "bg-card font-semibold text-ink shadow-[0_1px_0_var(--color-line)]" : "text-ink-2"
                }`}
              >
                {isSlow ? "ช้า" : "ปกติ"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {q.choices.map((c) => {
            const isAns = picked !== null && c === q.answer;
            const isWrong = picked === c && c !== q.answer;
            return (
              <button
                key={c}
                type="button"
                disabled={picked !== null}
                onClick={() => choose(c)}
                className={`flex min-h-[84px] flex-col items-center justify-center gap-0.5 rounded-[18px] text-[13px] font-semibold ${
                  isAns
                    ? "border-2 border-bamboo bg-bamboo-soft text-bamboo shadow-[0_3px_0_var(--color-bamboo-line)]"
                    : isWrong
                      ? "border-2 border-dashed border-line-strong bg-card text-ink-2"
                      : "border-[1.5px] border-line bg-card shadow-[0_3px_0_var(--color-line)] active:translate-y-0.5"
                }`}
              >
                <Py text={c} className="text-[28px] leading-9" />
                {isAns && <span>✓ ที่ได้ยิน</span>}
                {isWrong && <span>✗ ที่คุณเลือก</span>}
              </button>
            );
          })}
        </div>
      </div>

      {picked !== null && (
        <section aria-label="เฉลยข้อนี้" className="sticky bottom-0 z-20 flex flex-col gap-2.5 rounded-t-[26px] border-t-[1.5px] border-line bg-sand-soft px-5 pb-[max(env(safe-area-inset-bottom),26px)] pt-[18px]">
          <div className="flex items-center gap-2.5">
            <Mascot className="h-11 w-11 shrink-0" mood={right ? "celebrate" : "encourage"} />
            <span className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">
              {right ? "ถูกแล้ว " : "ที่ได้ยินคือ "}
              <Py text={q.answer} />{" "}
              <span lang="zh" className="font-[family-name:var(--font-sc)]">
                {q.word.hanzi}
              </span>{" "}
              ({gloss(q.word.meaning_th)})
            </span>
          </div>
          <span className="text-sm leading-[22px] text-ink-2">
            <Py text={q.answer} /> {earHint(q.group, q.answer)}
            {!right && (
              <>
                {" · "}
                <Py text={q.other} /> {earHint(q.group, q.other)}
              </>
            )}
          </span>
          <button ref={nextRef} type="button" onClick={next} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            {qi + 1 >= items.length ? "ดูผลวันนี้" : "ข้อถัดไป"}
          </button>
        </section>
      )}
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      {children}
      <Link href="/foundation" className="btn-second mx-5 mt-6 flex min-h-[52px] items-center justify-center rounded-2xl">
        กลับ
      </Link>
    </div>
  );
}

// ---------- จบชุด: ผ่านแล้ว (Foundation-Pass) / ยังไม่ถึงเกณฑ์ (Foundation-DayDone) ----------
function Result({
  state,
  size,
  done,
  again,
}: {
  state: FoundationState;
  size: number;
  done: { ms: number; newlyPassed: boolean; wasRequired: boolean };
  again: () => void;
}) {
  const minutes = Math.max(1, Math.round(done.ms / 60000));
  const passed = !!state.passedAt;
  const first = Math.min(...(["tone", "retro"] as const).map((g) => firstDayPct(state, g) ?? 100));
  const stuck = isStuck(state);
  return (
    <>
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-8">
        <div className="flex h-[150px] w-[150px] items-center justify-center self-center rounded-full bg-sand-soft">
          <Mascot className="h-[112px] w-[112px]" mood={passed ? "celebrate" : "encourage"} sparkle={done.newlyPassed} />
        </div>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">
            {done.newlyPassed ? "ผ่านปูพื้นฐานเสียงแล้ว" : passed ? "ฝึกหูครบชุดแล้ว" : "ฝึกหูวันนี้ครบแล้ว"}
          </h1>
          <span className="text-[15px] leading-[23px] text-ink-3">
            {done.newlyPassed ? "หูของคุณแยกคู่เสียงที่คนไทยมักสับสนได้แล้ว" : `${size} ข้อ · ใช้เวลา ${minutes} นาที`}
          </span>
        </div>
        <div className="flex flex-col gap-2.5 rounded-[22px] border-[1.5px] border-line bg-card p-[18px]">
          {!passed && <div className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">ยังไม่ถึงเกณฑ์ พรุ่งนี้มาต่อ</div>}
          {passed && !done.newlyPassed && <div className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">หูของคุณตอนนี้</div>}
          <EarGoals state={state} mark={passed ? "tick" : "text"} />
          <span className="text-[13px] text-ink-3">
            {done.newlyPassed
              ? `เริ่มที่ ${first}% · ฝึกมา ${state.days.length} วัน`
              : passed
                ? "ขีด = เกณฑ์ 80%"
                : done.wasRequired
                  ? "ถึง 80% ทั้ง 2 กลุ่ม จะเปิดหมวด 1"
                  : "ถึง 80% ทั้ง 2 กลุ่ม = ผ่านปูพื้นฐานเสียง"}
          </span>
        </div>
        {done.newlyPassed && done.wasRequired && (
          <div className="flex items-center gap-3 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="flex h-[46px] w-[34px] shrink-0 items-center justify-center rounded-[3px_8px_8px_3px] bg-book-1 shadow-[inset_4px_0_0_rgba(62,42,30,.10)]">
              <span lang="zh" className="font-[family-name:var(--font-sc)] text-lg font-bold">
                你
              </span>
            </span>
            <span className="font-semibold">เปิดหมวด 1 ให้แล้ว</span>
          </div>
        )}
      </div>
      <div className="sticky bottom-0 z-20 flex flex-col gap-3 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
        {done.newlyPassed ? (
          <>
            <Link href="/learn/category?cat=1" className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
              เริ่มหมวด 1
              <ArrowRightIcon />
            </Link>
            <Link href="/" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
              กลับหน้าวันนี้
            </Link>
          </>
        ) : (
          <>
            <Link href={stuck ? "/foundation" : "/"} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
              {stuck ? "ดูทางไปต่อ" : "กลับหน้าวันนี้"}
              <ArrowRightIcon />
            </Link>
            {passed ? (
              <button type="button" onClick={again} className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
                ฝึกหูอีกชุด
              </button>
            ) : (
              <Link href="/games/speed" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
                เล่นเกมแยกเสียงเร็ว · 2 นาที
              </Link>
            )}
          </>
        )}
      </div>
    </>
  );
}

"use client";

// ⚡ เกมแยกเสียงเร็ว — ตามร่างหน้าบ้านของตะวัน (จอ Game-Speed · Game-Done) · สมุดกฎ FE-17 / FE-18
// ได้ยินคำ 1 คำ แตะว่าเป็นเสียง 2 หรือเสียง 3 ให้ทัน · รอบละ 2 นาที ข้อละ 3 วินาที · ไม่มีดาว
// สถิติ = จำนวนข้อถูกมากที่สุดในหนึ่งรอบ · กดจบเกมก่อนครบเวลา = ไม่คิดสถิติ (คำตอบรายข้อยังถูกบันทึก)
// เสียงมาจากไฟล์เสียงของคลังคำ (คำพยางค์เดียวเสียง 2 หรือ 3) — ชุดเดียวกับฝึกหูด่าน 4 (lib/foundation)

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { Mascot } from "@/components/Mascot";
import { LoadError, LoadingScreen } from "@/components/SystemState";
import { Combo, GameFoot, GameTop, Tile } from "@/components/GameBits";
import { TopBar } from "@/components/Screen";
import { shuffle } from "@/lib/random";
import { logAttempt } from "@/lib/attempts-outbox";
import { saveRound } from "@/lib/progress";
import { toneOf } from "@/lib/pinyin-tone";
import { earCandidates, type EarItem } from "@/lib/foundation";
import { SPEED_ITEM_MS, SPEED_MS, clock, loadGameStats, saveSpeedResult } from "@/lib/games";

const now = () => Date.now(); // อยู่นอก component — lint react-hooks/purity
const TONE_TEXT = ["", "text-tone1", "text-tone2", "text-tone3", "text-tone4", "text-tone5"];
const CONTOUR = ["", "", "M8 30L56 8", "M8 14Q24 46 56 10"];
const TONE_NOTE = ["", "", "เสียง 2 · ขึ้น", "เสียง 3 · ลงแล้วขึ้น"];

type Hist = { py: string; ok: boolean };
type Done = { complete: boolean; prevBest?: number; prevLast?: number; isNew: boolean };

export default function SpeedPage() {
  return (
    <Suspense>
      <SpeedKeyed />
    </Suspense>
  );
}

function SpeedKeyed() {
  const sp = useSearchParams();
  return <Speed plan={sp.get("plan") === "1"} />;
}

function Speed({ plan }: { plan: boolean }) {
  const [pool, setPool] = useState<EarItem[] | null>(null);
  const [error, setError] = useState(false);
  const [phase, setPhase] = useState<"ready" | "play" | "done">("ready");
  const [item, setItem] = useState<EarItem | null>(null);
  const [tick, setTick] = useState(0); // เวลาปัจจุบัน (ms) อัปเดตทุก 100 ms ระหว่างเล่น
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [hist, setHist] = useState<Hist[]>([]);
  const [best, setBest] = useState<number | undefined>(undefined);
  const [done, setDone] = useState<Done | null>(null);
  const [flash, setFlash] = useState(0); // เปลี่ยนค่า = โชว์ +1
  const endRef = useRef(0);
  const itemEndRef = useRef(0);
  const itemStartRef = useRef(0);
  const queueRef = useRef<EarItem[]>([]);
  const askedRef = useRef(0);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [itemEnd, setItemEnd] = useState(0);
  const [end, setEnd] = useState(0);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => setBest(loadGameStats().speedBest));
    (async () => {
      const { data, error } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
        .eq("hsk_level", 1)
        .order("id");
      if (!alive) return;
      if (error || !data) return setError(true);
      setPool(earCandidates(data as Word[]).tone);
    })();
    return () => {
      alive = false;
      audioRef.current?.pause();
    };
  }, []);

  function play(it: EarItem) {
    audioRef.current?.pause();
    if (!it.word.audio_path) return;
    const a = new Audio(audioUrl(it.word.audio_path));
    audioRef.current = a;
    a.play().catch(() => {});
  }

  function nextItem() {
    if (!pool) return;
    if (!queueRef.current.length) queueRef.current = shuffle(pool);
    const it = queueRef.current.pop() as EarItem;
    askedRef.current += 1;
    itemStartRef.current = now();
    itemEndRef.current = now() + SPEED_ITEM_MS;
    setItemEnd(itemEndRef.current);
    setItem(it);
    play(it);
  }

  function start() {
    if (!pool?.length) return;
    queueRef.current = shuffle(pool);
    askedRef.current = 0;
    scoreRef.current = 0;
    comboRef.current = 0;
    endRef.current = now() + SPEED_MS;
    setEnd(endRef.current);
    setTick(now());
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setHist([]);
    setDone(null);
    setPhase("play");
    nextItem();
  }

  function finish(complete: boolean) {
    audioRef.current?.pause();
    const asked = askedRef.current - 1; // ข้อสุดท้ายที่ยังค้างอยู่ตอนจบไม่นับ
    if (asked > 0) saveRound({ ts: now(), mode: "ear", total: Math.max(asked, scoreRef.current), correct: scoreRef.current });
    const r = complete ? saveSpeedResult(scoreRef.current) : { isNew: false, prevBest: best, prevLast: undefined };
    if (complete) setBest(Math.max(scoreRef.current, best ?? 0));
    setDone({ complete, ...r });
    setPhase("done");
  }

  function miss(py: string) {
    comboRef.current = 0;
    setCombo(0);
    setHist((h) => [...h, { py, ok: false }].slice(-5));
  }

  function pick(choice: string) {
    if (phase !== "play" || !item) return;
    const ok = choice === item.answer;
    logAttempt({
      generator: "ear_game",
      variant: "speed_tone",
      event_type: "graded",
      word_id: item.word.id,
      skill_code: toneOf(item.answer) === 2 ? "TL-TONE-T2AS3" : "TL-TONE-T3AS2",
      answer: { picked: choice },
      is_correct: ok,
      time_spent_ms: now() - itemStartRef.current,
      context: "practice",
    });
    if (ok) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      setFlash((f) => f + 1);
      comboRef.current += 1;
      setCombo(comboRef.current);
      setMaxCombo((m) => Math.max(m, comboRef.current));
      setHist((h) => [...h, { py: item.answer, ok: true }].slice(-5));
    } else miss(item.answer);
    nextItem();
  }

  // นาฬิกาของรอบ + เวลาของข้อ
  useEffect(() => {
    if (phase !== "play") return;
    const t = window.setInterval(() => {
      const n = now();
      setTick(n);
      if (n >= endRef.current) return finish(true);
      if (n >= itemEndRef.current && item) {
        miss(item.answer); // หมดเวลาของข้อ = ไม่ได้ตอบ ไปข้อถัดไป
        nextItem();
      }
    }, 100);
    return () => window.clearInterval(t);
  }); // ไม่มี deps: ใช้ค่าล่าสุดของ item/best ทุกรอบ

  const exitHref = plan ? "/games?plan=1" : "/games";

  if (error) return <LoadError />;
  if (pool && !pool.length)
    return (
      <>
        <TopBar title="แยกเสียงเร็ว" backHref={exitHref} />
        <p className="mt-10 px-6 text-center text-ink-2">ยังไม่มีคำที่มีไฟล์เสียงให้เล่น</p>
      </>
    );
  if (!pool) return <LoadingScreen />;

  if (phase === "done" && done) {
    return (
      <>
        <TopBar title="แยกเสียงเร็ว" backHref={exitHref} close backLabel="ปิด" />
        <div className="flex flex-1 flex-col gap-[18px] px-5 pb-6">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-sand-soft">
              <Mascot className="h-[88px] w-[88px]" mood={done.isNew ? "celebrate" : "encourage"} sparkle={done.isNew} />
            </div>
            <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">ตอบถูก {score} ข้อ</h1>
            <span className="text-[15px] leading-[23px] text-ink-3">
              {done.complete ? (done.isNew ? "สถิติใหม่ของคุณ" : "ครบ 2 นาที") : "จบก่อนครบ 2 นาที รอบนี้ไม่คิดสถิติ"}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <Tile label={done.complete && done.isNew ? "สถิติใหม่" : "ดีที่สุด"} value={best !== undefined ? `${best} ข้อ` : "ยังไม่มี"} strong={done.complete && done.isNew} />
            <Tile label="ครั้งก่อน" value={done.prevLast !== undefined ? `${done.prevLast} ข้อ` : "–"} />
            <Tile label="ติดกันสูงสุด" value={`${maxCombo} ข้อ`} />
          </div>
          <span className="px-1.5 text-[13px] text-ink-3">ตอบผิดไม่เสียอะไร · คำตอบทุกข้อถูกจดไว้ดูความคืบหน้าของหู</span>
        </div>
        <div className="sticky bottom-0 z-20 flex flex-col gap-3 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
          {plan ? (
            <Link href="/day-done" className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
              จบวันนี้
            </Link>
          ) : (
            <button type="button" onClick={start} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
              เล่นอีกครั้ง
            </button>
          )}
          {plan && (
            <button type="button" onClick={start} className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
              เล่นอีกครั้ง
            </button>
          )}
          <Link href="/games" className="-mt-1.5 flex min-h-10 items-center justify-center text-[15px] font-semibold text-bamboo">
            เลือกเกมอื่น
          </Link>
        </div>
      </>
    );
  }

  const left = phase === "play" ? Math.max(0, end - tick) : SPEED_MS;
  const itemLeft = phase === "play" ? Math.max(0, Math.min(1, (itemEnd - tick) / SPEED_ITEM_MS)) : 1;
  const C = 2 * Math.PI * 18;
  const toBest = best !== undefined ? best - score : null;

  return (
    <>
      <GameTop
        title="แยกเสียงเร็ว"
        exitHref={exitHref}
        sub={
          <>
            รอบนี้: เสียง <b className="text-tone2">2</b> กับ <b className="text-tone3">3</b>
          </>
        }
        right={
          <span role="img" aria-label={`เหลือเวลา ${Math.ceil(left / 1000)} วินาที`} className="relative flex h-12 w-12 items-center justify-center">
            <svg width="48" height="48" viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden="true">
              <circle cx="24" cy="24" r="18" fill="none" stroke="#F3E7D3" strokeWidth="5" />
              <circle cx="24" cy="24" r="18" fill="none" stroke="#2E5E4E" strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left / SPEED_MS)} />
            </svg>
            <span className="font-[family-name:var(--font-display)] text-[13px] font-medium">{clock(left)}</span>
          </span>
        }
      />
      <div className="flex flex-1 flex-col gap-4 px-5 pb-4 pt-2">
        <div className="flex items-center justify-between gap-3">
          <div className="relative flex flex-col">
            <span className="text-[13px] leading-[18px] text-ink-3">ตอบถูก</span>
            <b className="font-[family-name:var(--font-display)] text-[40px] font-medium leading-[46px]">{score}</b>
            {flash > 0 && phase === "play" && (
              <span key={flash} aria-hidden="true" className="absolute -right-8 top-5 animate-[fadeUp_.7s_ease-out_forwards] font-[family-name:var(--font-display)] text-lg font-medium text-bamboo">
                +1
              </span>
            )}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Combo n={combo} />
            <span className="text-[13px] leading-[18px] text-ink-3">
              {best === undefined ? "รอบแรกของคุณ" : toBest !== null && toBest > 0 ? `ดีที่สุด ${best} ข้อ · อีก ${toBest} ข้อ` : `ดีที่สุด ${best} ข้อ · แซงแล้ว`}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-5">
          <button
            type="button"
            onClick={() => (phase === "ready" ? start() : item && play(item))}
            aria-label={phase === "ready" ? "แตะเพื่อเริ่มเกม" : "กำลังเล่นเสียง แตะเพื่อฟังอีกครั้ง"}
            className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_5px_0_var(--color-bamboo-dark)] active:translate-y-0.5 active:shadow-[0_3px_0_var(--color-bamboo-dark)]"
          >
            {phase === "ready" ? (
              <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            ) : (
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" />
                <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
              </svg>
            )}
          </button>
          <div className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">{phase === "ready" ? "แตะปุ่มเพื่อเริ่ม 2 นาที" : "ได้ยินเสียงไหน แตะเลย"}</div>
          <div role="img" aria-label="เวลาของข้อนี้ 3 วินาที" className="h-2 w-full overflow-hidden rounded bg-sand">
            <span className="block h-2 rounded bg-honey" style={{ width: `${itemLeft * 100}%` }} />
          </div>
          <div aria-label="5 ข้อล่าสุด" className="flex min-h-[30px] flex-wrap justify-center gap-1.5">
            {hist.map((h, i) => (
              <span key={i} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] leading-[18px] ${h.ok ? "bg-bamboo-soft" : "border border-dashed border-line-strong text-ink-2"}`}>
                <span className={`font-pinyin ${h.ok ? TONE_TEXT[toneOf(h.py)] : ""}`}>{h.py}</span>
                <span className="font-semibold">{h.ok ? "✓" : "✗"}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {[2, 3].map((tone) => {
            const py = item ? item.choices[tone - 2] : tone === 2 ? "má" : "mǎ";
            return (
              <button
                key={tone}
                type="button"
                disabled={phase !== "play"}
                onClick={() => pick(py)}
                className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-[22px] border-[1.5px] border-line bg-card shadow-[0_4px_0_var(--color-line)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-line)] disabled:opacity-60"
              >
                <span className={`font-pinyin text-[40px] font-semibold leading-[50px] ${TONE_TEXT[tone]}`}>{py}</span>
                <svg width="56" height="30" viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={TONE_TEXT[tone]}>
                  <path d={CONTOUR[tone]} />
                </svg>
                <span className="text-[13px] text-ink-3">{TONE_NOTE[tone]}</span>
              </button>
            );
          })}
        </div>
        <span className="text-center text-sm text-ink-3">ตอบผิดไม่เสียอะไร</span>
      </div>
      <GameFoot note="ข้อละ 3 วินาที" onEnd={() => (phase === "play" ? finish(false) : router.push(exitHref))} />
    </>
  );
}

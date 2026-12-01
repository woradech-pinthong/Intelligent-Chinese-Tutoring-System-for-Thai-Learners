"use client";

// 🎴 เกมจับคู่เสียงกับความหมาย — ตามร่างหน้าบ้านของตะวัน (จอ Game-Match · Game-Done) · สมุดกฎ FE-16 / FE-18
// 4 คู่: ซ้ายเป็นการ์ดเสียง (แตะแล้วเล่นเสียง) ขวาเป็นความหมาย · จับคู่ได้แล้วตัวจีนกับพินอินโผล่ให้ดู
// ดาว: ไม่พลาด 3 · พลาด 1–2 ครั้ง 2 · พลาด 3 ครั้งขึ้นไป 1 · สถิติ = เวลาที่จับครบเร็วที่สุด · กดจบเกมก่อนครบ = ไม่คิดดาวและสถิติ
// กติกาเนื้อหาเดิม: หยิบเฉพาะคำที่เรียนแล้ว (PA-14) ที่มีไฟล์เสียง · ?cat= จำกัดหมวด · ?plan=1 = มาจากขั้นที่ 3 ของแผนวันนี้
// ยังไม่ทำ: เอาคำตอบในเกมไปขยับกำหนดทวนของคำ (ร่างเขียนว่า "นับเข้าการทวน") — ตอนนี้จดรายข้อไว้เฉย ๆ ไม่แตะกำหนดทวน

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { Pinyin } from "@/components/Pinyin";
import { Mascot } from "@/components/Mascot";
import { Combo, GameFoot, GameTop, Stars, Tile } from "@/components/GameBits";
import { ChevronIcon, TopBar } from "@/components/Screen";
import { loadCards } from "@/lib/fsrs";
import { shuffle } from "@/lib/random";
import { saveRound } from "@/lib/progress";
import { playAtUserRate } from "@/lib/daily";
import { logAttempt } from "@/lib/attempts-outbox";
import { MATCH_PAIRS, clock, saveMatchResult } from "@/lib/games";

const now = () => Date.now(); // อยู่นอก component — lint react-hooks/purity
const gloss = (th: string) => th.split(/[,/(]/)[0].trim();

type Done = { complete: boolean; ms: number; stars: number; isNew: boolean; prevLastMs?: number; prevBestMs?: number };

const Check = () => (
  <span className="absolute -right-1.5 -top-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-paper bg-bamboo text-on-bamboo">
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

function MatchInner({ cat, plan }: { cat: number | null; plan: boolean }) {
  const [words, setWords] = useState<Word[] | null>(null);
  const [error, setError] = useState(false);
  const [round, setRound] = useState(0);
  const [sel, setSel] = useState<number | null>(null); // การ์ดเสียงที่เลือกอยู่ (word id)
  const [matched, setMatched] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null); // ความหมายที่เพิ่งจับผิด (กระพริบ)
  const [mistakes, setMistakes] = useState(0);
  const [missed, setMissed] = useState<number[]>([]);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const [learnedIds] = useState(() => new Set(Object.keys(loadCards()).map(Number)));
  const comboRef = useRef(0);
  const pickAtRef = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      let q = supabase.from("words").select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category").eq("hsk_level", 1);
      if (cat) q = q.eq("category", cat);
      const { data, error } = await q.order("id");
      if (!alive) return;
      if (error || !data) setError(true);
      else setWords(data as Word[]);
    })();
    return () => {
      alive = false;
    };
  }, [cat]);

  // กระดาน: 4 คำที่เรียนแล้ว มีไฟล์เสียง ความหมายสั้นไม่ซ้ำกัน · 2 คอลัมน์สลับลำดับคนละแบบ
  const board = useMemo(() => {
    if (!words) return null;
    const chosen: Word[] = [];
    const used = new Set<string>();
    for (const w of shuffle(words.filter((x) => learnedIds.has(x.id) && x.audio_path && x.meaning_th?.trim()))) {
      const g = gloss(w.meaning_th);
      if (used.has(g)) continue;
      used.add(g);
      chosen.push(w);
      if (chosen.length >= MATCH_PAIRS) break;
    }
    if (chosen.length < MATCH_PAIRS) return null;
    return { sounds: shuffle(chosen), meanings: shuffle(chosen) };
  }, [words, learnedIds, round]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (startAt === null || done) return;
    const t = window.setInterval(() => setTick(now()), 500);
    return () => window.clearInterval(t);
  }, [startAt, done]);

  function restart() {
    setRound((r) => r + 1);
    setSel(null);
    setMatched([]);
    setWrong(null);
    setMistakes(0);
    setMissed([]);
    setCombo(0);
    setMaxCombo(0);
    comboRef.current = 0;
    setStartAt(null);
    setDone(null);
  }

  function tapSound(w: Word) {
    if (done || matched.includes(w.id)) return;
    if (startAt === null) {
      setStartAt(now());
      setTick(now());
    }
    if (w.audio_path) playAtUserRate(audioUrl(w.audio_path));
    pickAtRef.current = now();
    setSel(w.id);
  }

  function tapMeaning(w: Word) {
    if (!board || done || matched.includes(w.id) || sel === null) return;
    const ok = sel === w.id;
    logAttempt({
      generator: "match",
      variant: "sound_meaning",
      event_type: "graded",
      word_id: sel,
      skill_code: "SKILL-LISTEN",
      answer: { picked_id: w.id },
      is_correct: ok,
      time_spent_ms: now() - pickAtRef.current,
      context: "practice",
    });
    if (!ok) {
      setMistakes((m) => m + 1);
      setMissed((m) => (m.includes(sel) ? m : [...m, sel]));
      comboRef.current = 0;
      setCombo(0);
      setWrong(w.id);
      window.setTimeout(() => setWrong(null), 500);
      return;
    }
    const next = [...matched, w.id];
    comboRef.current += 1;
    setCombo(comboRef.current);
    setMaxCombo((m) => Math.max(m, comboRef.current));
    setMatched(next);
    setSel(null);
    if (next.length === MATCH_PAIRS) {
      const ms = now() - (startAt ?? now());
      saveRound({ ts: now(), mode: "match", total: MATCH_PAIRS + mistakes, correct: MATCH_PAIRS });
      setDone({ complete: true, ms, ...saveMatchResult(ms, mistakes) });
    }
  }

  function endEarly() {
    if (matched.length + mistakes > 0) saveRound({ ts: now(), mode: "match", total: matched.length + mistakes, correct: matched.length });
    setDone({ complete: false, ms: startAt ? now() - startAt : 0, stars: 0, isNew: false });
  }

  const exitHref = plan ? "/games?plan=1" : cat ? `/learn/category?cat=${cat}` : "/games";
  const title = "จับคู่เสียงกับความหมาย";

  if (error)
    return (
      <>
        <TopBar title={title} backHref={exitHref} />
        <p className="mt-10 px-6 text-center text-ink-2">โหลดเกมไม่ได้ ลองเปิดใหม่อีกครั้ง</p>
      </>
    );
  if (!words) return <div className="flex-1" aria-busy="true" />;

  if (!board)
    return (
      <>
        <TopBar title={title} backHref={exitHref} />
        <div className="flex flex-1 flex-col items-center gap-4 px-6 pt-8 text-center">
          <Mascot className="h-24 w-24" mood="encourage" />
          <h1 className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-8">เกมนี้เปิดหลังเรียนครบ 4 คำ</h1>
          <p className="text-[15px] leading-[23px] text-ink-2">เกมเล่นจากคำที่เรียนแล้ว{cat ? "ในหมวดนี้" : ""} เรียนคำใหม่อีกนิดแล้วกลับมาเล่นได้เลย</p>
        </div>
        <div className="sticky bottom-0 z-20 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
          <Link href={cat ? `/learn/word?cat=${cat}` : "/"} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            {cat ? "ไปเรียนคำใหม่" : "กลับหน้าวันนี้"}
          </Link>
        </div>
      </>
    );

  if (done) {
    const missedWords = board.sounds.filter((w) => missed.includes(w.id));
    return (
      <>
        <TopBar title={title} backHref={exitHref} close backLabel="ปิด" />
        <div className="flex flex-1 flex-col gap-[18px] px-5 pb-6">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-sand-soft">
              <Mascot className="h-[88px] w-[88px]" mood={done.complete ? "celebrate" : "encourage"} sparkle={done.stars === 3} />
            </div>
            <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">
              {done.complete ? `จับคู่ครบ ${MATCH_PAIRS} คู่` : `จับคู่ได้ ${matched.length} จาก ${MATCH_PAIRS} คู่`}
            </h1>
            {done.complete && <Stars n={done.stars} />}
            <span className="text-[15px] leading-[23px] text-ink-3">
              {!done.complete
                ? "จบก่อนครบ รอบนี้ไม่คิดดาวและสถิติ"
                : mistakes === 0
                  ? "ไม่พลาดเลย ได้ 3 ดาว"
                  : `พลาด ${mistakes} ครั้ง · ไม่พลาดเลยได้ 3 ดาว`}
            </span>
          </div>
          {done.complete && (
            <div className="grid grid-cols-3 gap-2.5">
              <Tile label={done.isNew ? "สถิติใหม่" : "รอบนี้"} value={clock(done.ms)} strong={done.isNew} />
              <Tile label={done.isNew ? "ครั้งก่อน" : "เร็วที่สุด"} value={done.isNew ? (done.prevLastMs !== undefined ? clock(done.prevLastMs) : "–") : clock(done.prevBestMs ?? done.ms)} />
              <Tile label="ติดกันสูงสุด" value={`${maxCombo} คู่`} />
            </div>
          )}
          {missedWords.length > 0 && (
            <section className="flex flex-col gap-2">
              <div className="px-1 text-[13px] font-semibold text-ink-3">คู่ที่พลาด</div>
              <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
                {missedWords.map((w, i) => (
                  <Link key={w.id} href={`/cards/word?id=${w.id}`} className={`flex min-h-16 items-center gap-3.5 px-4 py-2.5 ${i > 0 ? "border-t border-line" : ""}`}>
                    <span lang="zh" className="font-[family-name:var(--font-sc)] text-[22px] font-bold">
                      {w.hanzi}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold">{gloss(w.meaning_th)}</span>
                      <Pinyin text={w.pinyin.toLowerCase()} className="text-[13px] leading-[18px]" />
                    </span>
                    <span className="whitespace-nowrap text-[13px] text-ink-3">ดูคำนี้</span>
                    <ChevronIcon />
                  </Link>
                ))}
              </div>
            </section>
          )}
          <span className="px-1.5 text-[13px] text-ink-3">ไม่นับคะแนนควิซ · คำตอบในเกมถูกจดไว้ดูความคืบหน้า</span>
        </div>
        <div className="sticky bottom-0 z-20 flex flex-col gap-3 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
          {plan ? (
            <>
              <Link href="/" className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
                จบวันนี้
              </Link>
              <button type="button" onClick={restart} className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
                เล่นอีกครั้ง{done.complete && done.stars < 3 ? " · ลุ้น 3 ดาว" : ""}
              </button>
            </>
          ) : (
            <button type="button" onClick={restart} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
              เล่นอีกครั้ง{done.complete && done.stars < 3 ? " · ลุ้น 3 ดาว" : ""}
            </button>
          )}
          <Link href="/games" className="-mt-1.5 flex min-h-10 items-center justify-center text-[15px] font-semibold text-bamboo">
            เลือกเกมอื่น
          </Link>
        </div>
      </>
    );
  }

  const card = "relative flex min-h-[86px] flex-col items-center justify-center gap-0.5 rounded-[18px] px-2 text-center";
  return (
    <>
      <GameTop
        title={title}
        exitHref={exitHref}
        sub={plan ? "ขั้นที่ 3 จาก 3 · ซ่อมจุดที่พลาด" : "เล่นจากคำที่เรียนแล้ว"}
        right={<span className="rounded-full bg-sand px-3 py-1 font-[family-name:var(--font-display)] text-[15px] font-medium">{clock(startAt === null ? 0 : tick - startAt)}</span>}
      />
      <div className="flex flex-1 flex-col gap-4 px-5 pb-4 pt-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="font-[family-name:var(--font-display)] text-[17px] font-medium leading-6">
              จับคู่แล้ว {matched.length} / {MATCH_PAIRS}
            </span>
            <span aria-hidden="true" className="flex gap-1.5">
              {Array.from({ length: MATCH_PAIRS }, (_, i) => (
                <i key={i} className={`block h-2 w-7 rounded ${i < matched.length ? "bg-honey" : "bg-sand"}`} />
              ))}
            </span>
          </div>
          <Combo n={combo} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-3">
            {board.sounds.map((w, i) => {
              const got = matched.includes(w.id);
              const on = sel === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={got}
                  onClick={() => tapSound(w)}
                  aria-label={got ? `${w.hanzi} จับคู่แล้ว` : on ? `เสียงที่ ${i + 1} กำลังเลือกอยู่ แตะเพื่อฟังอีกครั้ง` : `เสียงที่ ${i + 1}`}
                  className={`${card} ${
                    got
                      ? "border-2 border-bamboo bg-bamboo-soft"
                      : on
                        ? "border-2 border-bamboo bg-card shadow-[0_3px_0_var(--color-bamboo-line)]"
                        : "border-[1.5px] border-line bg-card shadow-[0_3px_0_var(--color-line)] active:translate-y-0.5"
                  }`}
                >
                  {got ? (
                    <>
                      <Check />
                      <span lang="zh" className="font-[family-name:var(--font-sc)] text-[22px] font-bold leading-7">
                        {w.hanzi}
                      </span>
                      <Pinyin text={w.pinyin.toLowerCase()} className="text-[13px] leading-[18px]" />
                    </>
                  ) : (
                    <>
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#2E5E4E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="#2E5E4E" />
                        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
                      </svg>
                      {on && <span className="text-[13px] leading-[18px] text-bamboo">เลือกอยู่</span>}
                    </>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex flex-col gap-3">
            {board.meanings.map((w) => {
              const got = matched.includes(w.id);
              const bad = wrong === w.id;
              const g = gloss(w.meaning_th);
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={got}
                  onClick={() => tapMeaning(w)}
                  className={`${card} font-semibold ${g.length > 12 ? "text-sm leading-5" : "text-base"} ${
                    got
                      ? "border-2 border-bamboo bg-bamboo-soft text-bamboo"
                      : bad
                        ? "border-2 border-dashed border-line-strong bg-card text-ink-2"
                        : "border-[1.5px] border-line bg-card shadow-[0_3px_0_var(--color-line)] active:translate-y-0.5"
                  }`}
                >
                  {got && <Check />}
                  {g}
                  {bad && <span className="text-[12px] font-normal leading-4">ยังไม่ใช่ ลองใหม่</span>}
                </button>
              );
            })}
          </div>
        </div>
        <span className="text-center text-sm leading-[21px] text-ink-3">
          แตะการ์ดเสียง แล้วแตะความหมายที่ตรงกัน
          <br />
          จับคู่ได้แล้วตัวจีนกับพินอินจะโผล่ให้ดู
        </span>
      </div>
      <GameFoot note="ไม่นับคะแนนควิซ" onEnd={endEarly} />
    </>
  );
}

function MatchKeyed() {
  const sp = useSearchParams();
  return <MatchInner key={sp.toString()} cat={Number(sp.get("cat")) || null} plan={sp.get("plan") === "1"} />;
}

export default function MatchPage() {
  return (
    <Suspense>
      <MatchKeyed />
    </Suspense>
  );
}

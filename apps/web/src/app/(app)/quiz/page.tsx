"use client";

// ควิซท้ายหมวด — ตามร่างหน้าบ้านของตะวัน (จอ Main-Ready · Main · Exam-Read · Exam-Order · Quiz-Exit · Result · Result-Fail · Quiz-Review · 1 ธ.ค. 2569)
// "โหมดสอบ": ระหว่างทำยังไม่บอกถูกผิด ดูเฉลยตอนจบควิซ
// กฎที่หน้านี้ยึด (กฎการทำงานระบบ-BUSINESS-RULES.md):
//   QZ-01 10 ข้อ: ฟัง 4 + อ่าน 4 + เรียงประโยค 2 · QZ-02 ผ่าน ≥7/10
//   QZ-03 ข้อฟัง: เสียงเล่น 2 รอบ หยุดไม่ได้ ไม่โชว์ข้อความของสิ่งที่ให้ฟัง ครบ 2 รอบแล้วไปข้อถัดไปเอง
//   QZ-04 เฉลยรวมท้ายควิซ + บอกจุดที่พลาด · QZ-05 ไม่ผ่าน → ฝึกข้อที่พลาด + ทำใหม่ได้ทันที (สุ่มข้อชุดใหม่)
//   QZ-07 ตรวจด้วยกฎเทียบเฉลย 100% · QZ-09 ทำซ้ำไม่จำกัด นับครั้งที่ดีที่สุด · FE-04 เปิดหลังเรียนคำแรกของหมวด
//   PR-06 ข้ออ่านไม่มีเสียง · CG-01 ข้อเรียงประโยคใช้เฉพาะประโยคที่ทีมอนุมัติแล้ว (ของหมวดนี้ก่อน)
// ของที่ย้อนไม่ได้มีด่านกันพลาด: ออกกลางควิซต้องยืนยัน ทางปลอดภัย (ทำต่อ) เป็นปุ่มหลัก (กติกาจัดจอข้อ 4)
// ต่างจากร่าง 1 จุด: ข้ออ่านยังแสดงพินอินใต้ตัวจีน (กระดาษ HSK 1 จริงมีพินอินกำกับ — กติกาเดิมของทีม)

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { CATEGORIES } from "@/data/categories";
import { Pinyin } from "@/components/Pinyin";
import { Center, ErrorState } from "@/components/Feedback";
import { Mascot } from "@/components/Mascot";
import { FootBar } from "@/components/Screen";
import { shuffle } from "@/lib/random";
import { bestScore, quizUnlocked, saveAttempt, QUIZ_PASS, QUIZ_TOTAL, type QuizItemLog } from "@/lib/quiz";

type Sentence = { id: number; category: number | null; tokens: string[]; pinyin: string; meaning_th: string; focus_th: string | null };
type Choice = { id: number; label: string };
type ListenQ = { kind: "listen"; word: Word; choices: Choice[] };
type ReadQ = { kind: "read"; word: Word; choices: Choice[] };
type WriteQ = { kind: "write"; s: Sentence; tiles: { key: number; text: string }[] };
type Q = ListenQ | ReadQ | WriteQ;
type Kind = Q["kind"];

// คำตอบที่ผู้เรียนให้: ข้อเลือกตอบ = id คำที่เลือก · เรียงประโยค = ลำดับคำที่วาง
type Answer = { pickedId?: number; tokens?: string[] };

const ROUNDS = 2; // QZ-03
const KEYS = ["ก", "ข", "ค", "ง"];
const CHIP: Record<Kind, string> = { listen: "ฟัง", read: "อ่าน", write: "เรียงประโยค" };
const ASK: Record<Kind, string> = { listen: "ฟังแล้วเลือกความหมาย", read: "คำนี้แปลว่าอะไร", write: "เรียงคำให้เป็นประโยค" };

const Speaker = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </svg>
);

function gradeOf(question: Q, a: Answer | undefined): boolean {
  if (!a) return false;
  if (question.kind === "write") return (a.tokens ?? []).join("") === question.s.tokens.join("");
  return a.pickedId === question.word.id;
}

function QuizInner({ cat }: { cat: number | null }) {
  const [words, setWords] = useState<Word[]>([]);
  const [sentences, setSentences] = useState<Sentence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<"run" | "done">("run");
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [qi, setQi] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [placed, setPlaced] = useState<number[]>([]);
  const [round, setRound] = useState(0); // ข้อฟัง: 0 = ยังไม่เริ่ม · 1..2 = กำลังเล่นรอบที่ · 3 = เล่นครบแล้ว
  const [audioFail, setAudioFail] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  const [locked, setLocked] = useState(false); // FE-04: ควิซเปิดหลังเรียนคำแรกของหมวดนี้
  const [nextUnpassed, setNextUnpassed] = useState<number | null>(null);
  const savedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const meta = CATEGORIES.find((c) => c.id === cat);

  useEffect(() => {
    if (!cat) {
      queueMicrotask(() => setLoading(false));
      return;
    }
    (async () => {
      setBest(bestScore(cat));
      const [w, s] = await Promise.all([
        supabase
          .from("words")
          .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
          .eq("hsk_level", 1)
          .eq("category", cat)
          .order("id"),
        supabase.from("sentences").select("id, category, tokens, pinyin, meaning_th, focus_th").eq("status", "approved"),
      ]);
      if (w.error) setError(w.error.message);
      else {
        const ws = w.data as Word[];
        const ss = !s.error && s.data ? (s.data as Sentence[]).filter((x) => Array.isArray(x.tokens) && x.tokens.length > 1) : [];
        setWords(ws);
        setSentences(ss);
        setLocked(!quizUnlocked(ws.map((x) => x.id), cat ?? undefined));
        setQuestions(buildQuizSet(ws, ss, cat));
      }
      setLoading(false);
    })();
  }, [cat]);

  const stopAudio = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
    }
  }, []);
  useEffect(() => stopAudio, [stopAudio]); // ออกจากหน้า = เสียงหยุดด้วย

  const q = questions?.[qi];

  // ข้อฟัง: เริ่มเมื่อผู้เรียนแตะ แล้วเล่น 2 รอบต่อกันเอง หยุดไม่ได้ (QZ-03)
  function startAudio() {
    if (!q || q.kind !== "listen" || !q.word.audio_path) return;
    stopAudio();
    setAudioFail(false);
    const url = audioUrl(q.word.audio_path);
    const playRound = (n: number) => {
      const a = new Audio(url);
      audioRef.current = a;
      a.onended = () => {
        if (n < ROUNDS) timerRef.current = window.setTimeout(() => playRound(n + 1), 900);
        else setRound(ROUNDS + 1);
      };
      a.onerror = () => {
        setAudioFail(true);
        setRound(0);
      };
      a.play()
        .then(() => setRound(n))
        .catch(() => {
          setAudioFail(true);
          setRound(0);
        });
    };
    playRound(1);
  }

  function resetItemState() {
    setPicked(null);
    setPlaced([]);
    setRound(0);
    setAudioFail(false);
  }

  function finish(finalAnswers: Answer[]) {
    if (!questions) return;
    if (!savedRef.current && cat) {
      const items: QuizItemLog[] = questions.map((question, i) => ({
        skill: question.kind === "write" ? "write" : question.kind,
        ref: question.kind === "write" ? question.s.id : question.word.id,
        correct: gradeOf(question, finalAnswers[i]),
      }));
      const score = items.filter((it) => it.correct).length;
      saveAttempt({ ts: Date.now(), cat, total: questions.length, score, items });
      setBest((b) => (b === null ? score : Math.max(b, score)));
      setNextUnpassed(CATEGORIES.find((c) => c.id !== cat && (bestScore(c.id) ?? 0) < QUIZ_PASS)?.id ?? null);
      savedRef.current = true;
    }
    setStage("done");
  }

  function submit(a: Answer) {
    if (!questions) return;
    stopAudio();
    const nextAnswers = [...answers, a];
    setAnswers(nextAnswers);
    if (qi + 1 >= questions.length) finish(nextAnswers);
    else {
      setQi((i) => i + 1);
      resetItemState();
    }
  }

  // ข้อฟัง: เลือกแล้ว + เสียงครบ 2 รอบ → ไปข้อถัดไปเอง
  useEffect(() => {
    if (stage !== "run" || !q || q.kind !== "listen" || round !== ROUNDS + 1 || picked === null) return;
    const t = window.setTimeout(() => submit({ pickedId: picked }), 500);
    return () => window.clearTimeout(t);
  }, [round, picked, stage, q]); // eslint-disable-line react-hooks/exhaustive-deps

  function restart() {
    if (!cat) return;
    stopAudio();
    setQuestions(buildQuizSet(words, sentences, cat));
    setQi(0);
    setAnswers([]);
    resetItemState();
    setShowAll(false);
    savedRef.current = false;
    setStage("run");
  }

  // ---------- สถานะพื้นฐาน ----------
  if (loading) return <Center>กำลังเตรียมควิซ...</Center>;
  if (error) return <ErrorState detail={error} />;
  if (!cat || !meta)
    return (
      <Center>
        ไม่พบหมวดนี้ —{" "}
        <Link href="/" className="ml-1 font-semibold text-bamboo underline">
          กลับหน้าวันนี้
        </Link>
      </Center>
    );
  const exitHref = `/learn/category?cat=${cat}`;

  // ---------- ยังล็อก (FE-04) หรือจัดชุดไม่ได้ — บอกเหตุผลตรง ๆ (กติกาจัดจอข้อ 7) ----------
  if (locked || !questions) {
    return (
      <>
        <Top title={`ควิซหมวด ${cat}`} sub={meta.name} onClose={null} closeHref={exitHref} />
        <div className="flex flex-1 flex-col items-center gap-3 px-5 pt-10 text-center">
          <Mascot className="h-[120px] w-[120px]" mood="encourage" />
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[24px] font-medium leading-9">{locked ? "ควิซหมวดนี้ยังไม่เปิด" : "ยังจัดควิซของหมวดนี้ไม่ได้"}</h1>
          <p className="max-w-xs text-[15px] leading-[23px] text-ink-3">
            {locked ? "ควิซจะเปิดหลังเรียนคำแรกของหมวดนี้ เรียนสักชุดก่อนแล้วค่อยมาวัดผลนะ" : "หมวดนี้ยังมีคำ เสียง หรือประโยคไม่พอ ระหว่างนี้ฝึกในหมวดไปก่อนได้"}
          </p>
        </div>
        <FootBar>
          <Link href={locked ? `/learn/word?cat=${cat}` : `/practice/set?cat=${cat}`} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            {locked ? "เรียนคำแรกของหมวดนี้" : "ฝึกหมวดนี้"}
          </Link>
          <Link href={exitHref} className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
            กลับหน้าหมวด
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- ผลควิซ + เฉลย (QZ-04) ----------
  if (stage === "done") {
    const results = questions.map((question, i) => ({ n: i + 1, question, a: answers[i], ok: gradeOf(question, answers[i]) }));
    const score = results.filter((r) => r.ok).length;
    const pass = score >= QUIZ_PASS;
    const missed = results.filter((r) => !r.ok);
    const rightOnes = results.filter((r) => r.ok);
    const byKind = (["listen", "read", "write"] as Kind[]).map((k) => {
      const of = results.filter((r) => r.question.kind === k);
      return { k, total: of.length, ok: of.filter((r) => r.ok).length };
    });
    const worst = byKind.filter((b) => b.total > 0).sort((a, b) => b.total - b.ok - (a.total - a.ok))[0];
    return (
      <>
        <Top center title={`ผลควิซหมวด ${cat}`} onClose={null} closeHref={exitHref} closeLabel="ปิดหน้าผล" />
        <div className="flex flex-1 flex-col gap-4 px-5 pb-5">
          <div className="flex flex-col items-center gap-1 text-center">
            <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-sand-soft">
              <Mascot className="h-[96px] w-[96px]" mood={pass ? "celebrate" : "encourage"} />
            </div>
            <h1 className="mt-1 font-[family-name:var(--font-display)] font-medium">
              <span className="text-[44px] leading-[52px]">{score}</span>
              <span className="text-[22px]"> / {questions.length}</span>
            </h1>
            <span className="text-sm text-ink-3">{meta.name}</span>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <span className={`rounded-full px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] ${pass ? "bg-bamboo-soft text-bamboo" : "bg-sand text-ink-2"}`}>
              {pass ? "ผ่าน" : `ยังไม่ผ่าน ขาดอีก ${QUIZ_PASS - score} ข้อ`}
            </span>
            {pass && <span className="text-sm text-ink-3">ผ่านเมื่อได้ {QUIZ_PASS} ข้อขึ้นไป</span>}
          </div>
          <div className={`flex flex-col gap-0.5 rounded-[18px] px-4 py-3.5 text-[15px] leading-[22px] ${pass ? "bg-bamboo-soft" : "bg-sand-soft"}`}>
            <span className="font-semibold">{pass ? (nextUnpassed ? `เล่มที่อ่านต่อคือหมวด ${nextUnpassed}` : "ผ่านครบทุกหมวดแล้ว") : "ไม่เป็นไร ลองอีกรอบได้ทันที"}</span>
            <span className="text-sm leading-[21px] text-ink-3">
              {pass ? (nextUnpassed ? `คำที่ยังไม่ได้เรียนในหมวด ${cat} อ่านเพิ่มได้ทีหลัง` : "กลับมาฝึกหรือทำควิซซ้ำได้เสมอ") : "ทำใหม่ได้ไม่จำกัดครั้ง ระบบนับครั้งที่ดีที่สุด"}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">คะแนนรายทักษะ</div>
            <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
              {byKind
                .filter((b) => b.total > 0)
                .map((b) => (
                  <div key={b.k} className="flex flex-col gap-2 border-t border-dashed border-line px-4 py-3.5 first:border-t-0">
                    <span className="flex items-baseline justify-between gap-3 text-[15px] leading-[22px]">
                      <span>
                        {CHIP[b.k]}
                        {!pass && worst && worst.k === b.k && worst.ok < worst.total && <span className="text-sm text-ink-3"> · เสียคะแนนมากสุด</span>}
                      </span>
                      <b className="font-[family-name:var(--font-display)] font-medium">
                        {b.ok} / {b.total}
                      </b>
                    </span>
                    <span className="block h-2.5 overflow-hidden rounded-full bg-sand">
                      <span className="block h-2.5 rounded-full bg-honey" style={{ width: `${(b.ok / b.total) * 100}%` }} />
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {missed.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">ข้อที่พลาด {missed.length} ข้อ</div>
              {missed.map((r) => (
                <ReviewCard key={r.n} {...r} />
              ))}
            </div>
          )}

          {rightOnes.length > 0 && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className="flex min-h-[58px] items-center justify-between rounded-[22px] border-[1.5px] border-line bg-card px-4 text-left text-[15px]"
              >
                <span>ข้อที่ตอบถูก {rightOnes.length} ข้อ</span>
                <span className="text-sm text-ink-3">{showAll ? "ซ่อน" : "ดูทั้งหมด"}</span>
              </button>
              {showAll && (
                <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
                  {rightOnes.map((r) => (
                    <RightRow key={r.n} n={r.n} question={r.question} />
                  ))}
                </div>
              )}
            </div>
          )}
          {best !== null && <span className="px-1.5 text-[13px] text-ink-3">ครั้งที่ดีที่สุดของหมวดนี้ {Math.max(best, score)} / {QUIZ_TOTAL}</span>}
        </div>
        <FootBar>
          {pass ? (
            <>
              <Link href={nextUnpassed ? `/learn/category?cat=${nextUnpassed}` : "/"} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
                {nextUnpassed ? `เรียนหมวด ${nextUnpassed} ต่อ` : "กลับหน้าวันนี้"}
              </Link>
              <Link href={exitHref} className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
                กลับหน้าหมวด {cat}
              </Link>
            </>
          ) : (
            <>
              <Link href={`/practice/set?cat=${cat}`} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
                ฝึกก่อนแล้วค่อยกลับมา{worst ? ` · เน้น${CHIP[worst.k]}` : ""}
              </Link>
              <button type="button" onClick={restart} className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
                ทำควิซใหม่
              </button>
            </>
          )}
        </FootBar>
      </>
    );
  }

  // ---------- ทำควิซ ----------
  if (!q) return <Center>กำลังเตรียมควิซ...</Center>;
  const playing = round >= 1 && round <= ROUNDS;
  const listenStarted = round >= 1;

  return (
    <div className="relative flex min-h-screen flex-col">
      <Top title={`ควิซหมวด ${cat}`} sub={meta.name} count={`ข้อ ${qi + 1} / ${questions.length}`} onClose={() => setExitOpen(true)} closeLabel="ออกจากควิซ" />
      <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-full bg-sand">
        <span className="block h-2.5 rounded-full bg-honey transition-all duration-300" style={{ width: `${(qi / questions.length) * 100}%` }} />
      </span>

      <div className="flex flex-1 flex-col gap-4 px-5 pb-5 pt-4">
        <span className="self-start rounded-full bg-sand px-3 py-1 text-[13px] font-semibold leading-5 text-ink-2">{CHIP[q.kind]}</span>
        <h1 className="font-[family-name:var(--font-display)] text-[21px] font-medium leading-[30px]">{ASK[q.kind]}</h1>

        {q.kind === "listen" &&
          (round === 0 ? (
            <button type="button" onClick={startAudio} aria-label="แตะเพื่อเริ่มฟัง" className="flex flex-col items-center gap-2.5 rounded-[22px] bg-sand-soft px-4 py-5 text-center">
              <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_#1F4136]">
                <Speaker />
              </span>
              <span className="font-[family-name:var(--font-display)] text-[17px] font-medium">{audioFail ? "เสียงไม่ขึ้น แตะเพื่อลองอีกครั้ง" : "แตะเพื่อเริ่มฟัง"}</span>
              <span className="text-sm leading-[21px] text-ink-3">
                เสียงเล่น 2 รอบ หยุดไม่ได้
                <br />
                เริ่มเมื่อคุณพร้อม ใส่หูฟังก่อนก็ได้
              </span>
            </button>
          ) : (
            <div className="flex flex-col items-center gap-2.5 rounded-[22px] bg-sand-soft px-4 py-5 text-center" aria-live="polite">
              <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_#1F4136]">
                <Speaker />
              </span>
              <span className="font-[family-name:var(--font-display)] text-[17px] font-medium">{playing ? `กำลังเล่น รอบที่ ${round} จาก ${ROUNDS}` : "เล่นครบ 2 รอบแล้ว"}</span>
              <span className="flex gap-1.5" aria-hidden="true">
                {[1, 2].map((n) => (
                  <i key={n} className={`block h-1.5 w-7 rounded-full ${round >= n ? "bg-honey" : "bg-line"}`} />
                ))}
              </span>
              <span className="text-sm leading-[21px] text-ink-3">
                {playing ? (
                  <>
                    เสียงเล่น 2 รอบ หยุดไม่ได้
                    <br />
                    ครบ 2 รอบแล้วไปข้อถัดไปเอง
                  </>
                ) : picked === null ? (
                  "เลือกคำตอบได้เลย"
                ) : (
                  "กำลังไปข้อถัดไป"
                )}
              </span>
            </div>
          ))}

        {q.kind === "read" && (
          <div className="flex flex-col items-center justify-center gap-1 rounded-3xl border-[1.5px] border-line bg-card px-4 py-6 text-center shadow-[0_4px_0_#E6D7BF]">
            <span lang="zh" className="font-[family-name:var(--font-sc)] text-[64px] font-medium leading-[76px]">
              {q.word.hanzi}
            </span>
            <Pinyin text={q.word.pinyin} className="text-xl font-medium" />
            <span className="mt-1 text-sm text-ink-3">ข้ออ่านไม่มีเสียง</span>
          </div>
        )}

        {q.kind !== "write" && (
          <div className="grid grid-cols-2 gap-2.5">
            {q.choices.map((c, i) => {
              const off = q.kind === "listen" && !listenStarted;
              const sel = picked === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={off}
                  aria-pressed={sel}
                  onClick={() => setPicked(c.id)}
                  className={`relative flex min-h-[72px] flex-col items-center justify-center gap-0.5 rounded-[18px] p-2.5 text-center font-[family-name:var(--font-display)] font-medium ${c.label.length > 14 ? "pt-7 text-[15px] leading-[21px]" : "text-lg"} ${
                    sel ? "border-2 border-bamboo bg-bamboo-soft shadow-[0_3px_0_#B9D3C6]" : off ? "border-[1.5px] border-line bg-card opacity-50" : "border-[1.5px] border-line bg-card shadow-[0_3px_0_#E6D7BF]"
                  }`}
                >
                  <span className="absolute left-2.5 top-2 font-[family-name:var(--font-thai)] text-[13px] font-semibold text-ink-3">{KEYS[i]}</span>
                  {c.label}
                </button>
              );
            })}
          </div>
        )}

        {q.kind === "write" && (
          <>
            <span className="text-sm leading-[21px] text-ink-3">ความหมาย: {q.s.meaning_th}</span>
            <div className="flex flex-col gap-2">
              <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">ประโยคของคุณ</div>
              <div className="flex min-h-14 flex-wrap gap-2 rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-card p-2.5">
                {placed.map((k) => (
                  <button
                    key={k}
                    type="button"
                    lang="zh"
                    aria-label={`${q.tiles.find((t) => t.key === k)!.text} แตะเพื่อเอาออก`}
                    onClick={() => setPlaced((p) => p.filter((x) => x !== k))}
                    className="flex min-h-12 min-w-14 items-center justify-center rounded-[14px] border-[1.5px] border-bamboo-line bg-bamboo-soft px-3 font-[family-name:var(--font-sc)] text-[22px]"
                  >
                    {q.tiles.find((t) => t.key === k)!.text}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">แตะคำเพื่อวางลงในประโยค</div>
              <div className="flex flex-wrap gap-2">
                {q.tiles.map((t) => {
                  const used = placed.includes(t.key);
                  return (
                    <button
                      key={t.key}
                      type="button"
                      lang="zh"
                      disabled={used}
                      aria-label={used ? `${t.text} วางแล้ว` : t.text}
                      onClick={() => setPlaced((p) => [...p, t.key])}
                      className={`flex min-h-12 min-w-14 items-center justify-center rounded-[14px] border-[1.5px] border-line bg-card px-3 font-[family-name:var(--font-sc)] text-[22px] ${used ? "opacity-35" : "shadow-[0_3px_0_#E6D7BF]"}`}
                    >
                      {t.text}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* แถบล่างของแต่ละแบบข้อ */}
      {q.kind === "listen" ? (
        <div className="sticky bottom-0 z-10 flex flex-col items-center gap-1 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3.5 text-center">
          <div className="text-sm leading-[21px] text-ink-3">{listenStarted ? "ระหว่างทำยังไม่บอกถูกผิด · ดูเฉลยตอนจบควิซ" : "ตัวเลือกกดได้หลังเสียงเริ่มเล่น"}</div>
          {listenStarted && !playing && (
            <button type="button" onClick={startAudio} className="flex min-h-11 items-center text-sm font-semibold text-bamboo">
              เสียงมีปัญหา ฟังใหม่อีก 2 รอบ
            </button>
          )}
        </div>
      ) : q.kind === "read" ? (
        <FootBar>
          <button type="button" disabled={picked === null} onClick={() => submit({ pickedId: picked! })} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            {qi + 1 >= questions.length ? "ส่งควิซ" : "ข้อถัดไป"}
          </button>
        </FootBar>
      ) : (
        <div className="sticky bottom-0 z-10 flex gap-2.5 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
          <button type="button" disabled={placed.length === 0} onClick={() => setPlaced([])} className="btn-second flex min-h-14 flex-1 basis-0 items-center justify-center rounded-2xl text-base">
            ล้าง
          </button>
          <button
            type="button"
            disabled={placed.length !== q.tiles.length}
            onClick={() => submit({ tokens: placed.map((k) => q.tiles.find((t) => t.key === k)!.text) })}
            className="btn-main flex min-h-14 flex-[2] basis-0 items-center justify-center rounded-2xl text-base"
          >
            {qi + 1 >= questions.length ? "ส่งควิซ" : "ข้อถัดไป"}
          </button>
        </div>
      )}

      {/* ยืนยันออกจากควิซ — ทางปลอดภัยเป็นปุ่มหลัก */}
      {exitOpen && (
        <>
          <div className="fixed inset-0 z-30 bg-[rgba(62,42,30,.45)]" onClick={() => setExitOpen(false)} aria-hidden="true" />
          <section role="dialog" aria-modal="true" aria-label="ออกจากควิซตอนนี้ไหม" className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 flex-col gap-2.5 rounded-t-[26px] bg-card px-5 pb-7 pt-3">
            <span aria-hidden="true" className="mb-1.5 h-[5px] w-10 self-center rounded-full bg-line" />
            <span className="font-[family-name:var(--font-display)] text-[19px] font-medium">ออกจากควิซตอนนี้ไหม</span>
            <span className="text-[15px] leading-[22px] text-ink-2">
              ทำไปแล้ว {qi} จาก {questions.length} ข้อ · ถ้าออก รอบนี้จะไม่นับ
            </span>
            <button type="button" onClick={() => setExitOpen(false)} className="btn-main mt-1 flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
              ทำต่อ
            </button>
            <Link href={exitHref} className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
              ออกจากควิซ
            </Link>
          </section>
        </>
      )}
    </div>
  );
}

// ---------- แถบบน ----------
function Top({
  title,
  sub,
  count,
  center = false,
  onClose,
  closeHref,
  closeLabel = "ปิด",
}: {
  title: string;
  sub?: string;
  count?: string;
  center?: boolean;
  /** กากบาทเปิดแผ่นยืนยัน (ตอนกำลังทำข้อ) · null = ใช้ closeHref ออกได้เลย */
  onClose: (() => void) | null;
  closeHref?: string;
  closeLabel?: string;
}) {
  const icon = (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
  const cls = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sand";
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper pb-2 pl-2 pr-5 pt-3">
      {onClose ? (
        <button type="button" onClick={onClose} aria-label={closeLabel} className={cls}>
          {icon}
        </button>
      ) : (
        <Link href={closeHref ?? "/"} aria-label={closeLabel} className={cls}>
          {icon}
        </Link>
      )}
      <div className={`flex min-w-0 flex-1 flex-col ${center ? "items-center pr-11" : ""}`}>
        <div className={`font-[family-name:var(--font-display)] font-medium ${center ? "text-[17px] leading-[26px]" : "text-base leading-[22px]"}`}>{title}</div>
        {sub && <div className="text-[13px] leading-[18px] text-ink-3">{sub}</div>}
      </div>
      {count && <div className="whitespace-nowrap font-[family-name:var(--font-display)] text-[15px] font-medium">{count}</div>}
    </div>
  );
}

// ---------- เฉลยข้อที่พลาด: บอกว่าคุณเลือกอะไร ที่ถูกคืออะไร และพลาดเพราะอะไร (เท่าที่รู้จากคำตอบ) ----------
function ReviewCard({ n, question, a }: { n: number; question: Q; a: Answer | undefined }) {
  const head = (
    <div className="flex items-baseline justify-between gap-3 text-[15px] leading-[22px]">
      <span className="font-semibold">
        ข้อ {n} · {CHIP[question.kind]}
      </span>
      <span className="rounded-full bg-sand px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-ink-2">พลาด</span>
    </div>
  );
  if (question.kind === "write") {
    return (
      <div className="flex flex-col gap-2 rounded-[22px] border-[1.5px] border-line bg-card p-4">
        {head}
        <span className="text-sm leading-[21px] text-ink-3">ความหมาย: {question.s.meaning_th}</span>
        {a?.tokens && a.tokens.length > 0 && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="shrink-0 text-sm text-ink-3">คุณเรียง</span>
            <span lang="zh" className="text-right font-[family-name:var(--font-sc)] text-xl">
              {a.tokens.join(" ")}
            </span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3">
          <span className="shrink-0 text-sm text-ink-3">ที่ถูก</span>
          <span lang="zh" className="text-right font-[family-name:var(--font-sc)] text-xl">
            {question.s.tokens.join(" ")}
          </span>
        </div>
        <Pinyin text={question.s.pinyin} className="text-right text-sm font-medium" />
        {question.s.focus_th && (
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3 text-[15px] leading-[22px]">
            <span className="font-semibold">จุดที่ข้อนี้วัด</span>
            <span className="text-sm leading-[21px] text-ink-3">{question.s.focus_th}</span>
          </div>
        )}
      </div>
    );
  }
  const pickedChoice = question.choices.find((c) => c.id === a?.pickedId);
  return (
    <div className="flex flex-col gap-2 rounded-[22px] border-[1.5px] border-line bg-card p-4">
      {head}
      <div className="flex flex-wrap items-baseline gap-x-2 text-[15px] leading-6">
        <span lang="zh" className="font-[family-name:var(--font-sc)] text-[22px] font-medium">
          {question.word.hanzi}
        </span>
        <Pinyin text={question.word.pinyin} className="text-sm font-medium" />
        <span>แปลว่า {question.word.meaning_th}</span>
      </div>
      <span className="text-sm leading-[21px] text-ink-3">{pickedChoice ? `✗ คุณเลือก ${pickedChoice.label}` : "ไม่ได้เลือกคำตอบ"}</span>
    </div>
  );
}

function RightRow({ n, question }: { n: number; question: Q }) {
  const hanzi = question.kind === "write" ? question.s.tokens.join("") : question.word.hanzi;
  const pinyin = question.kind === "write" ? question.s.pinyin : question.word.pinyin;
  const meaning = question.kind === "write" ? question.s.meaning_th : question.word.meaning_th;
  const audio = question.kind === "listen" ? question.word.audio_path : null;
  return (
    <div className="flex min-h-[58px] items-center gap-3.5 border-t border-dashed border-line px-4 py-2.5 first:border-t-0">
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-bamboo font-[family-name:var(--font-display)] text-sm font-medium text-on-bamboo">{n}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[13px] leading-[18px] text-ink-3">{CHIP[question.kind]}</span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span lang="zh" className="font-[family-name:var(--font-sc)] text-xl">
            {hanzi}
          </span>
          <Pinyin text={pinyin} className="text-sm font-medium" />
        </span>
        <span className="text-[15px] leading-[22px]">{meaning}</span>
      </span>
      {audio && (
        <button
          type="button"
          aria-label="ฟังเสียง"
          onClick={() => new Audio(audioUrl(audio)).play().catch(() => {})}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-paper text-bamboo"
        >
          <Speaker size={20} />
        </button>
      )}
    </div>
  );
}

// ---------- จัดชุดข้อสอบ (QZ-01: ฟัง 4 + อ่าน 4 + เรียงประโยค 2 · เรียงพาร์ตแบบข้อสอบจริง) ----------
function buildQuizSet(words: Word[], sentences: Sentence[], cat: number): Q[] | null {
  const withMeaning = words.filter((w) => w.meaning_th && w.meaning_th.trim());
  const withAudio = withMeaning.filter((w) => w.audio_path);
  // ประโยคของหมวดนี้ก่อน ไม่พอค่อยใช้ประโยคที่อนุมัติแล้วของหมวดอื่น
  const own = sentences.filter((s) => s.category === cat);
  const pool = own.length >= 2 ? own : [...own, ...shuffle(sentences.filter((s) => s.category !== cat))];
  if (withMeaning.length < 8 || withAudio.length < 4 || pool.length < 2) return null;

  const listenTargets = shuffle(withAudio).slice(0, 4);
  const used = new Set(listenTargets.map((w) => w.id));
  let readPool = withMeaning.filter((w) => !used.has(w.id));
  if (readPool.length < 4) readPool = withMeaning; // หมวดเล็กมาก — ยอมให้คำซ้ำพาร์ตได้
  const readTargets = shuffle(readPool).slice(0, 4);

  const sound = (w: Word) => w.pinyin.toLowerCase().replace(/\s+/g, " ").trim();
  const mcq = (word: Word, listen: boolean): Choice[] => {
    const usedLabels = new Set([word.meaning_th]);
    const distractors: Word[] = [];
    for (const w of shuffle(withMeaning)) {
      if (distractors.length >= 3) break;
      if (w.id === word.id || usedLabels.has(w.meaning_th)) continue; // กันตัวเลือกซ้ำความหมาย
      if (listen && sound(w) === sound(word)) continue; // กันคำพ้องเสียง
      usedLabels.add(w.meaning_th);
      distractors.push(w);
    }
    if (distractors.length < 3) return []; // กันเคสสุดขั้ว — คำในหมวดซ้ำความหมายกันเกือบหมด
    return shuffle([word, ...distractors].map((w) => ({ id: w.id, label: w.meaning_th })));
  };

  const listenQs: Q[] = [];
  for (const w of listenTargets) {
    const choices = mcq(w, true);
    if (choices.length) listenQs.push({ kind: "listen", word: w, choices });
  }
  const readQs: Q[] = [];
  for (const w of readTargets) {
    const choices = mcq(w, false);
    if (choices.length) readQs.push({ kind: "read", word: w, choices });
  }
  if (listenQs.length < 4 || readQs.length < 4) return null;

  const writeQs: Q[] = (own.length >= 2 ? shuffle(own) : pool).slice(0, 2).map((s) => {
    const t = s.tokens.map((text, key) => ({ key, text }));
    let tiles = shuffle(t);
    // แผ่นคำห้ามเรียงตรงเฉลยพอดี (โหมดสอบ = แจกเฉลยฟรี)
    for (let i = 0; i < 20 && t.length > 1 && tiles.map((x) => x.text).join("") === s.tokens.join(""); i++) tiles = shuffle(t);
    return { kind: "write", s, tiles };
  });

  return [...listenQs, ...readQs, ...writeQs];
}

// ---------- อ่าน ?cat= ผ่าน useSearchParams — key ตาม query ให้รีเซ็ตเสมอ ----------
export default function Quiz() {
  return (
    <Suspense fallback={<Center>กำลังเตรียมควิซ...</Center>}>
      <QuizFromQuery />
    </Suspense>
  );
}

function QuizFromQuery() {
  const sp = useSearchParams();
  const cat = Number(sp.get("cat")) || null;
  return <QuizInner key={sp.toString()} cat={cat} />;
}

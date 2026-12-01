"use client";

// (ข้อสอบหลังเรียนใช้ไฟล์นี้ด้วย — จอ Posttest-Intro / -Sound / -Exam / -Exit / -Result · เปิดตาม FE-15 · ทำได้ครั้งเดียว · ผลเป็น "แนวโน้ม" ไม่ใช่ผลสอบ)
// 📝 ข้อสอบก่อนเรียน → แผนของคุณ — ตามร่างหน้าบ้านของตะวัน:
//    Onboard-Level · Pretest-Intro · Pretest-Sound · Pretest-Exam · Pretest-Exit · Pretest-Restart · Pretest-Result (3 แบบ) · Day1-Done
// กติกา (สมุดกฎ FE-01/02/03/10/22 + บอลเคาะ 1 ธ.ค.): 20 ข้อ ฟัง 10 อ่าน 10 · ไม่มีจบก่อนกำหนด · "ไม่รู้" = ไม่ได้คะแนน
//    ไม่บอกถูกผิดระหว่างทำ ไม่มีเฉลยรายข้อ · ออกกลางทางกลับมาทำต่อได้ในวันเดียวกัน ข้ามวันเริ่มใหม่
//    ผลฟัง <40% เริ่มที่ปูพื้นฐานเสียง · 40–59% แนะนำ ข้ามได้ · 60% ขึ้นไปเริ่มหมวด 1 · หมวดที่ส่วนอ่านถูกหมด = ข้ามได้
// ชุดข้อมาจาก lib/pretest.ts (ชุดชั่วคราวคัดจากคลังคำ — ดูคำเตือนในไฟล์นั้น)
// ต่างจากร่าง: ข้ออ่านแสดงพินอินใต้ตัวจีน (กติกาเดิมของทีม: กระดาษ HSK 1 จริงมีพินอิน — เหมือนควิซท้ายหมวด)

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { CATEGORIES } from "@/data/categories";
import { loadPretest, type PretestResult } from "@/data/mockData";
import { Mascot } from "@/components/Mascot";
import { LoadError, LoadingScreen } from "@/components/SystemState";
import { Pinyin } from "@/components/Pinyin";
import { BOOKS } from "@/components/BookCover";
import { GroupLabel } from "@/components/EarGoal";
import { ArrowRightIcon, FootBar, TopBar } from "@/components/Screen";
import { toneOf } from "@/lib/pinyin-tone";
import { WORDS_PER_DAY } from "@/lib/daily";
import { dayKey, releaseToCategory } from "@/lib/foundation";
import { bestScore, QUIZ_PASS } from "@/lib/quiz";
import {
  LEVELS,
  PRE_MINUTES,
  PRE_TOTAL,
  buildPretestSet,
  clearRun,
  gradePretestRun,
  loadPosttest,
  posttestGate,
  POST_AFTER_DAYS,
  type TestKind,
  isToday,
  loadLevel,
  loadRun,
  saveLevel,
  saveRun,
  type LevelId,
  type PreItem,
  type PreRun,
} from "@/lib/pretest";

const now = () => Date.now(); // อยู่นอก component — lint react-hooks/purity
const TONE_TEXT = ["", "text-tone1", "text-tone2", "text-tone3", "text-tone4", "text-tone5"];
const KEYS = ["ก", "ข", "ค", "ง"];
type Stage = "level" | "intro" | "restart" | "sound" | "exam" | "plan" | "day1" | "needpre" | "locked" | "compare";

const Speaker = ({ size = 26 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);
const Halo = ({ mood = "greet" as "greet" | "encourage" | "celebrate", big = false }) => (
  <div className={`flex items-center justify-center self-center rounded-full bg-sand-soft ${big ? "h-[150px] w-[150px]" : "h-[120px] w-[120px]"}`}>
    <Mascot className={big ? "h-[112px] w-[112px]" : "h-[88px] w-[88px]"} mood={mood} />
  </div>
);
const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
    {rows.map(([k, v], i) => (
      <div key={k} className={`flex min-h-[52px] items-center gap-3 px-4 py-2.5 text-[15px] leading-[22px] ${i > 0 ? "border-t border-line" : ""}`}>
        <span className="w-24 shrink-0 text-ink-3">{k}</span>
        <span className="flex-1 text-right font-semibold">{v}</span>
      </div>
    ))}
  </div>
);

/** ข้อสอบก่อนเรียน (kind="pre" · /pretest) และข้อสอบหลังเรียน (kind="post" · /posttest) ใช้จอชุดเดียวกัน ชุดข้อเดียวกัน (FE-01) */
export function PrePostTest({ kind }: { kind: TestKind }) {
  return (
    <Suspense>
      <Keyed kind={kind} />
    </Suspense>
  );
}

function Keyed({ kind }: { kind: TestKind }) {
  const sp = useSearchParams();
  return <Test key={sp.toString()} kind={kind} wantDay1={sp.get("done") === "1"} />;
}

function Test({ kind, wantDay1 }: { kind: TestKind; wantDay1: boolean }) {
  const router = useRouter();
  const post = kind === "post";
  const name = post ? "ข้อสอบหลังเรียน" : "ข้อสอบก่อนเรียน";
  const home = post ? "/journey" : "/";
  const [pre, setPre] = useState<PretestResult | null>(null); // ผลก่อนเรียน (ใช้เทียบในข้อสอบหลังเรียน)
  const [gate, setGate] = useState<{ open: boolean; daysLeft: number; passed: number }>({ open: false, daysLeft: 0, passed: 0 });
  const [stage, setStage] = useState<Stage | null>(null);
  const [words, setWords] = useState<Word[] | null>(null);
  const [error, setError] = useState(false);
  const [items, setItems] = useState<PreItem[]>([]);
  const [run, setRun] = useState<PreRun | null>(null);
  const [stale, setStale] = useState<PreRun | null>(null); // ทำค้างข้ามวัน
  const [result, setResult] = useState<PretestResult | null>(null);
  const [level, setLevel] = useState<LevelId | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [heard, setHeard] = useState(false); // ลองเสียงแล้ว
  const [audio, setAudio] = useState<"idle" | 1 | 2 | "done">("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const playIdRef = useRef(0);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      if (post) {
        const p0 = loadPretest();
        const done = loadPosttest();
        const r0 = loadRun("post");
        const passed = [1, 2, 3, 4, 5].filter((c) => (bestScore(c) ?? 0) >= QUIZ_PASS).length;
        const g = posttestGate(p0, passed, now());
        setPre(p0);
        setGate({ ...g, passed });
        setResult(done);
        if (!p0) setStage("needpre");
        else if (done) setStage("compare");
        else if (!g.open) setStage("locked");
        else if (r0 && r0.answers.length > 0) {
          setRun(r0); // ข้อสอบหลังเรียนกลับมาทำต่อได้ ไม่จำกัดว่าต้องวันเดียวกัน
          setStage("sound");
        } else setStage("intro");
        return;
      }
      const prev = loadPretest();
      const r = loadRun("pre");
      const lv = loadLevel();
      setLevel(lv);
      setResult(prev);
      if (prev) setStage(wantDay1 ? "day1" : "plan");
      else if (r && r.answers.length > 0 && !isToday(r, now())) {
        setStale(r);
        setStage("restart");
      } else if (r && isToday(r, now())) {
        setRun(r);
        setStage("sound");
      } else setStage(lv ? "intro" : "level");
    });
    (async () => {
      const { data, error } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
        .eq("hsk_level", 1)
        .order("id");
      if (!alive) return;
      if (error || !data) return setError(true);
      setWords(data as Word[]);
      setItems(buildPretestSet(data as Word[]));
    })();
    return () => {
      alive = false;
      audioRef.current?.pause();
      window.clearTimeout(timerRef.current);
    };
  }, [wantDay1, post]);

  function stopAudio() {
    playIdRef.current += 1; // เสียงที่ถูกสั่งหยุดห้ามมาเปลี่ยนสถานะของข้อถัดไป
    audioRef.current?.pause();
    audioRef.current = null;
    window.clearTimeout(timerRef.current);
  }

  /** เล่นเสียงข้อฟัง 2 รอบต่อกัน หยุดไม่ได้ */
  function playTwice(w: Word) {
    if (!w.audio_path || audio !== "idle") return;
    const url = audioUrl(w.audio_path);
    const id = ++playIdRef.current;
    const live = () => playIdRef.current === id;
    const playRound = (n: 1 | 2) => {
      const a = new Audio(url);
      audioRef.current = a;
      setAudio(n);
      a.onended = () => {
        if (!live()) return;
        if (n === 1) timerRef.current = window.setTimeout(() => live() && playRound(2), 700);
        else setAudio("done");
      };
      a.onerror = () => live() && setAudio("done");
      a.play().catch(() => live() && setAudio("done"));
    };
    playRound(1);
  }

  function begin() {
    const r = run ?? { day: dayKey(now()), startedAt: now(), answers: [] };
    saveRun(kind, r);
    setRun(r);
    setAudio("idle");
    setStage("exam");
  }

  function answer(choice: string | null) {
    if (!run) return;
    stopAudio();
    const next = { ...run, answers: [...run.answers, choice] };
    if (next.answers.length >= items.length) {
      setResult(gradePretestRun(items, next.answers, next.startedAt, now(), kind));
      setRun(null);
      setStage(post ? "compare" : "plan");
      window.scrollTo(0, 0);
      return;
    }
    saveRun(kind, next);
    setRun(next);
    setAudio("idle");
  }

  if (error) return <LoadError />;
  if (!stage || !words) return <LoadingScreen />;

  // ---------- ข้อสอบหลังเรียน: ยังไม่มีผลก่อนเรียน / ยังไม่เปิด ----------
  if (stage === "needpre" || stage === "locked") {
    const need = stage === "needpre";
    return (
      <>
        <TopBar title="ข้อสอบหลังเรียน" backHref="/journey" />
        <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-4">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <Halo mood="encourage" />
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">{need ? "ต้องทำข้อสอบก่อนเรียนก่อน" : "ข้อสอบหลังเรียนยังไม่เปิด"}</h1>
            <span className="text-[15px] leading-[23px] text-ink-3">{need ? "ข้อสอบหลังเรียนใช้เทียบกับผลวันแรกของคุณ" : "เปิดเมื่อถึงอย่างใดอย่างหนึ่งก่อน"}</span>
          </div>
          {!need && (
            <Facts
              rows={[
                ["ผ่านควิซ", `${gate.passed} จาก 5 หมวด`],
                [`ครบ ${POST_AFTER_DAYS} วัน`, gate.daysLeft > 0 ? `อีก ${gate.daysLeft} วัน` : "ครบแล้ว"],
              ]}
            />
          )}
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">{need ? "ทำครั้งเดียว ประมาณ 12 นาที" : "ระหว่างนี้เรียนตามแผนวันนี้ต่อได้เลย"}</span>
            <span className="text-ink-3">{need ? "ใช้จัดแผนเรียนให้ตรงกับคุณ" : `เปิดเมื่อผ่านควิซครบ 5 หมวด หรือครบ ${POST_AFTER_DAYS} วันนับจากข้อสอบก่อนเรียน`}</span>
          </div>
        </div>
        <FootBar>
          <Link href={need ? "/pretest" : "/"} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
            {need ? "ไปทำข้อสอบก่อนเรียน" : "กลับหน้าวันนี้"}
            <ArrowRightIcon />
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- ข้อสอบหลังเรียน: หน้าเริ่ม ----------
  if (post && stage === "intro") {
    return (
      <>
        <TopBar title="ข้อสอบหลังเรียน" backHref="/journey" />
        <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-1">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <Halo mood="greet" />
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">ข้อสอบหลังเรียน</h1>
            <span className="text-[15px] leading-[23px] text-ink-3">เทียบกับผลวันแรกของคุณ</span>
          </div>
          <span className="self-center rounded-full bg-bamboo-soft px-3 py-1 text-[13px] font-semibold leading-5 text-bamboo">เปิดให้ทำแล้ว · ทำได้ครั้งเดียว</span>
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">ใช้เวลาประมาณ {PRE_MINUTES} นาที ต้องมีหูฟัง</span>
            <span className="text-ink-3">ข้อไหนยังไม่ได้เรียน กด “ไม่รู้” ได้ ไม่เป็นไร</span>
          </div>
          <Facts
            rows={[
              ["ข้อสอบ", `ชุดเดียวกับก่อนเรียน · ${items.length} ข้อ`],
              ["เวลา", `ประมาณ ${PRE_MINUTES} นาที`],
              ["ผล", "ไม่มีผ่านหรือตก บอกพัฒนาการ"],
              ["ทำได้", "ครั้งเดียว"],
            ]}
          />
        </div>
        <FootBar>
          <button type="button" onClick={() => setStage("sound")} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            เริ่มทำ
          </button>
          <Link href="/" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
            ไว้ทีหลัง
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- ข้อสอบหลังเรียน: จากวันแรก ถึงวันนี้ ----------
  if (stage === "compare" && pre && result) {
    const diff = result.correct - pre.correct;
    const parts = [
      { k: "ฟัง", a: pre.skills.listening, b: result.skills.listening },
      { k: "อ่าน", a: pre.skills.reading, b: result.skills.reading },
    ];
    const top = [...parts].sort((x, y) => y.b - y.a - (x.b - x.a))[0];
    const sameSet = pre.total === result.total && pre.v === 2;
    return (
      <>
        <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-8">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <Halo mood={diff > 0 ? "celebrate" : "encourage"} big />
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">จากวันแรก ถึงวันนี้</h1>
            <span className="text-[15px] leading-[23px] text-ink-3">{sameSet ? `ข้อสอบชุดเดียวกับวันแรก ${result.total} ข้อ` : "ผลวันแรกมาจากข้อสอบคนละชุด เทียบได้คร่าว ๆ"}</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              ["วันแรก", pre.correct, pre.total, false],
              ["วันนี้", result.correct, result.total, true],
            ].map(([k, got, total, on]) => (
              <div key={String(k)} className={`flex flex-col items-center gap-0.5 rounded-[18px] px-2 py-3.5 ${on ? "bg-bamboo-soft" : "border-[1.5px] border-line bg-card"}`}>
                <span className="text-[13px] text-ink-3">{k}</span>
                <b className={`font-[family-name:var(--font-display)] text-[26px] font-medium leading-9 ${on ? "text-bamboo" : ""}`}>
                  {got} <span className="text-sm font-normal text-ink-3">จาก {total}</span>
                </b>
              </div>
            ))}
          </div>
          <span className="self-center rounded-full bg-bamboo-soft px-3 py-1 text-[13px] font-semibold leading-5 text-bamboo">
            {diff > 0 ? `ทำได้มากขึ้น ${diff} ข้อ` : diff === 0 ? "ทำได้เท่ากับวันแรก" : `วันนี้ทำได้น้อยกว่าวันแรก ${-diff} ข้อ`}
          </span>
          <section className="flex flex-col gap-2">
            <div className="px-1 text-[13px] font-semibold text-ink-3">
              รายทักษะ <span className="font-normal">· แถบบน วันแรก · แถบล่าง วันนี้</span>
            </div>
            <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
              {parts.map((x, i) => (
                <div key={x.k} className={`flex flex-col gap-1.5 px-4 py-3.5 ${i > 0 ? "border-t border-line" : ""}`}>
                  <span className="flex items-baseline justify-between text-[15px] leading-[22px]">
                    <span>{x.k}</span>
                    <b className="font-[family-name:var(--font-display)] font-medium">
                      {x.a}% → {x.b}%
                    </b>
                  </span>
                  <span className="block h-2 overflow-hidden rounded bg-sand">
                    <span className="block h-2 rounded bg-line-strong" style={{ width: `${x.a}%` }} />
                  </span>
                  <span className="block h-2.5 overflow-hidden rounded-[5px] bg-sand">
                    <span className="block h-2.5 rounded-[5px] bg-honey" style={{ width: `${x.b}%` }} />
                  </span>
                </div>
              ))}
            </div>
            {top.b - top.a > 0 && (
              <div className="rounded-[18px] bg-bamboo-soft px-4 py-3 text-[15px] font-semibold leading-[22px]">
                ขึ้นมากที่สุด: {top.k} เพิ่ม {top.b - top.a}%
              </div>
            )}
          </section>
          {pre.cats && result.cats && (
            <section className="flex flex-col gap-2">
              <div className="px-1 text-[13px] font-semibold text-ink-3">
                รายหมวด <span className="font-normal">· จำนวนข้อที่ถูก</span>
              </div>
              <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
                {CATEGORIES.map((c, i) => (
                  <div key={c.id} className={`flex min-h-[56px] items-center gap-3 px-4 py-2.5 text-[15px] leading-[22px] ${i > 0 ? "border-t border-line" : ""}`}>
                    <span aria-hidden="true" lang="zh" className={`flex h-[38px] w-7 shrink-0 items-center justify-center rounded-[3px_7px_7px_3px] font-[family-name:var(--font-sc)] text-[15px] font-bold ${BOOKS[c.id]?.cover ?? ""}`}>
                      {BOOKS[c.id]?.hanzi}
                    </span>
                    <span className="min-w-0 flex-1">
                      หมวด {c.id} · {c.name}
                    </span>
                    <b className="whitespace-nowrap font-[family-name:var(--font-display)] font-medium">
                      {pre.cats![c.id]?.[0] ?? 0} → {result.cats![c.id]?.[0] ?? 0}
                      <span className="text-[13px] font-normal text-ink-3"> / {result.cats![c.id]?.[1] ?? 0}</span>
                    </b>
                  </div>
                ))}
              </div>
            </section>
          )}
          <span className="px-1.5 text-[13px] leading-[19px] text-ink-3">ไม่มีเฉลยรายข้อ · ข้อสอบชุดนี้ทำซ้ำไม่ได้ · ผลนี้บอกแนวโน้มของคุณ ไม่ใช่ผลสอบ HSK</span>
        </div>
        <FootBar>
          <div className="flex gap-3">
            <Link href="/progress" className="btn-second flex min-h-[52px] flex-1 basis-0 items-center justify-center rounded-2xl text-base">
              ดูผลของฉัน
            </Link>
            <Link href="/" className="btn-second flex min-h-[52px] flex-1 basis-0 items-center justify-center rounded-2xl text-base">
              กลับหน้าวันนี้
            </Link>
          </div>
        </FootBar>
      </>
    );
  }

  // ---------- คำถามแรกเข้า (ข้อเดียว) ----------
  if (stage === "level") {
    return (
      <>
        <TopBar title="ก่อนเริ่ม มีคำถามเดียว" backHref="/" />
        <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-2">
          <h1 className="font-[family-name:var(--font-display)] text-[21px] font-medium leading-[30px]">ตอนนี้ภาษาจีนของคุณอยู่ประมาณไหน</h1>
          <div role="radiogroup" aria-label="ภาษาจีนตอนนี้" className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {LEVELS.map((l, i) => {
              const on = level === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setLevel(l.id)}
                  className={`flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left text-base leading-6 ${i > 0 ? "border-t border-line" : ""} ${on ? "bg-bamboo-soft/60 font-semibold" : ""}`}
                >
                  <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-bamboo" : "border-line-strong"}`}>
                    {on && <span className="h-2.5 w-2.5 rounded-full bg-bamboo" />}
                  </span>
                  <span className="flex-1">{l.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">ต่อไปคือข้อสอบก่อนเรียน 1 ครั้ง</span>
            <span className="text-ink-3">ใช้คะแนนจัดแผนให้ตรงกับคุณ ไม่รู้ข้อไหนกด “ไม่รู้” ได้</span>
          </div>
        </div>
        <FootBar>
          <button
            type="button"
            disabled={!level}
            onClick={() => {
              if (!level) return;
              saveLevel(level);
              setStage("intro");
            }}
            className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg disabled:opacity-50"
          >
            ถัดไป
          </button>
        </FootBar>
      </>
    );
  }

  // ---------- หน้าเริ่ม / ค้างข้ามวันต้องเริ่มใหม่ ----------
  if (stage === "intro" || stage === "restart") {
    const re = stage === "restart";
    return (
      <>
        {re && <TopBar title="" backHref="/" close backLabel="ปิด" />}
        <div className={`flex flex-1 flex-col gap-5 px-5 pb-6 ${re ? "pt-1" : "pt-8"}`}>
          <div className="flex flex-col items-center gap-1.5 text-center">
            <Halo mood={re ? "encourage" : "greet"} />
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">{re ? "ข้อสอบก่อนเรียนต้องเริ่มใหม่" : "ข้อสอบก่อนเรียน"}</h1>
            <span className="text-[15px] leading-[23px] text-ink-3">
              {re ? `ครั้งก่อนทำไป ${stale?.answers.length ?? 0} จาก ${items.length} ข้อ แต่ไม่จบภายในวันนั้น` : "ทำครั้งเดียว ใช้จัดแผนเรียนของคุณ"}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">{re ? "ทำไมต้องเริ่มใหม่" : "ไม่รู้ข้อไหน กด “ไม่รู้” ข้ามได้เลย"}</span>
            <span className="text-ink-3">{re ? "ข้อสอบนี้ต้องจบในวันเดียว คำตอบที่ค้างข้ามวันไม่นับ" : "ไม่มีผ่านหรือตก"}</span>
          </div>
          <Facts
            rows={
              re
                ? [
                    ["จำนวนข้อ", `${items.length} ข้อ เริ่มตั้งแต่ข้อแรก`],
                    ["เวลา", `ไม่เกิน ${PRE_MINUTES} นาที`],
                    ["ต้องจบ", "ภายในวันนี้"],
                  ]
                : [
                    ["จำนวนข้อ", `${items.length} ข้อ`],
                    ["เวลา", `ไม่เกิน ${PRE_MINUTES} นาที`],
                    ["ทักษะ", "ฟัง · อ่าน"],
                    ["เฉลย", "ไม่มีเฉลยรายข้อ"],
                    [
                      "ทำเมื่อไหร่",
                      <>
                        วันนี้หรือวันอื่นก็ได้
                        <br />
                        เริ่มแล้วต้องจบในวันเดียว
                      </>,
                    ],
                  ]
            }
          />
        </div>
        <FootBar>
          <button
            type="button"
            onClick={() => {
              if (re) {
                clearRun(kind);
                setRun(null);
              }
              setStage("sound");
            }}
            className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg"
          >
            {re ? "เริ่มใหม่ตั้งแต่ข้อแรก" : "เริ่มทำ"}
          </button>
          <Link href="/" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
            ไว้ทีหลัง
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- ลองเสียงก่อนเริ่ม ----------
  if (stage === "sound") {
    const used = new Set(items.map((i) => i.word.id));
    const sample = words.find((w) => w.audio_path && !used.has(w.id));
    const resumeAt = run?.answers.length ?? 0;
    return (
      <>
        <TopBar title={name} backHref={home} />
        <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-2">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-medium leading-[33px]">ลองเสียงก่อนเริ่ม</h1>
          <span className="-mt-3 text-[15px] leading-[22px] text-ink-3">ข้อฟังเล่น 2 รอบ หยุดไม่ได้ ลองฟังให้ชัดก่อน</span>
          <div className="flex flex-col items-center gap-2 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-6">
            <button
              type="button"
              aria-label="ฟังเสียงตัวอย่าง"
              onClick={() => {
                if (!sample?.audio_path) return;
                stopAudio();
                const a = new Audio(audioUrl(sample.audio_path));
                audioRef.current = a;
                a.play().catch(() => {});
                setHeard(true);
              }}
              className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_5px_0_var(--color-bamboo-dark)] active:translate-y-0.5 active:shadow-[0_3px_0_var(--color-bamboo-dark)]"
            >
              <Speaker size={32} />
            </button>
            <span className="font-[family-name:var(--font-display)] text-[17px] font-medium">{heard ? "กดฟังซ้ำได้" : "กดฟังเสียงตัวอย่าง"}</span>
            <span className="text-[13px] text-ink-3">ดังเท่ากับเสียงในข้อสอบ</span>
          </div>
          <section className="flex flex-col gap-2">
            <div className="px-1 text-[13px] font-semibold text-ink-3">ไม่ได้ยิน ลองเช็ก 3 อย่างนี้</div>
            <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
              {["เปิดเสียงเครื่อง และปิดโหมดเงียบ", "ใส่หูฟังอยู่ ลองถอดแล้วเสียบใหม่", "ย้ายไปที่ที่เงียบกว่านี้"].map((t, i) => (
                <div key={t} className={`flex min-h-[52px] items-center gap-3.5 px-4 py-2.5 text-[15px] leading-[22px] ${i > 0 ? "border-t border-line" : ""}`}>
                  <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-sand font-[family-name:var(--font-display)] text-[13px] font-medium text-ink-2">{i + 1}</span>
                  <span className="flex-1">{t}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
        <FootBar>
          <button
            type="button"
            onClick={() => {
              stopAudio();
              begin();
            }}
            className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg"
          >
            {resumeAt > 0 ? `ได้ยินชัดแล้ว ทำต่อจากข้อ ${resumeAt + 1}` : "ได้ยินชัดแล้ว เริ่มทำ"}
          </button>
          <Link href={home} className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
            ตอนนี้ฟังไม่สะดวก ไว้ทีหลัง
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- ทำข้อสอบ ----------
  if (stage === "exam" && run) {
    const qi = run.answers.length;
    const q = items[qi];
    const minutesLeft = Math.max(1, Math.round(((items.length - qi) * PRE_MINUTES) / PRE_TOTAL));
    const listen = q.part === "listen";
    const canPick = !listen || audio !== "idle";
    return (
      <>
        <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-2 pb-2 pt-3">
          <button type="button" onClick={() => setExitOpen(true)} aria-label="ออกจากข้อสอบ" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-sand">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">{name}</div>
            <div className="text-[13px] leading-[18px] text-ink-3">{post ? "ชุดเดียวกับวันแรก" : `เหลือประมาณ ${minutesLeft} นาที`}</div>
          </div>
          <div className="whitespace-nowrap pr-3 font-[family-name:var(--font-display)] text-[15px] font-medium">
            ข้อ {qi + 1} / {items.length}
          </div>
        </div>
        <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-[5px] bg-sand">
          <span className="block h-2.5 rounded-[5px] bg-honey transition-[width]" style={{ width: `${(qi / items.length) * 100}%` }} />
        </span>

        <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-4">
          <span className="self-start rounded-full bg-sand px-3 py-1 text-[13px] font-semibold leading-5 text-ink-2">{listen ? "ส่วนฟัง" : "ส่วนอ่าน"}</span>
          <h1 className="font-[family-name:var(--font-display)] text-[21px] font-medium leading-[30px]">
            {q.kind === "ear" ? "ฟังแล้วเลือกเสียงที่ได้ยิน" : listen ? "ฟังแล้วเลือกความหมาย" : "คำนี้แปลว่าอะไร"}
          </h1>

          {listen ? (
            <div className="flex flex-col items-center gap-2 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-5">
              <button
                type="button"
                disabled={audio !== "idle"}
                onClick={() => playTwice(q.word)}
                aria-label={audio === "idle" ? "แตะเพื่อเริ่มฟัง" : "กำลังเล่นเสียง"}
                className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_5px_0_var(--color-bamboo-dark)] disabled:opacity-70"
              >
                <Speaker size={30} />
              </button>
              <span className="font-[family-name:var(--font-display)] text-[17px] font-medium">
                {audio === "idle" ? "แตะเพื่อเริ่มฟัง" : audio === "done" ? "เล่นครบ 2 รอบแล้ว" : `กำลังเล่น รอบที่ ${audio} จาก 2`}
              </span>
              <span className="text-[13px] text-ink-3">{audio === "idle" ? "เสียงเล่น 2 รอบ หยุดไม่ได้ · ตัวเลือกกดได้หลังเสียงเริ่มเล่น" : "เลือกคำตอบได้เลย"}</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-6">
              <span lang="zh" className="font-[family-name:var(--font-sc)] text-[60px] font-medium leading-[72px]">
                {q.word.hanzi}
              </span>
              <Pinyin text={q.word.pinyin.toLowerCase()} className="text-lg" />
            </div>
          )}

          <div className={`grid gap-3 ${q.kind === "ear" ? "grid-cols-2" : "grid-cols-1"}`}>
            {q.choices.map((c, i) =>
              q.kind === "ear" ? (
                <button
                  key={c}
                  type="button"
                  disabled={!canPick}
                  onClick={() => answer(c)}
                  className="flex min-h-[84px] items-center justify-center rounded-[18px] border-[1.5px] border-line bg-card shadow-[0_3px_0_var(--color-line)] active:translate-y-0.5 disabled:opacity-50"
                >
                  <span className={`font-pinyin text-[28px] leading-9 ${TONE_TEXT[toneOf(c)]}`}>{c}</span>
                </button>
              ) : (
                <button
                  key={c}
                  type="button"
                  disabled={!canPick}
                  onClick={() => answer(c)}
                  className="flex min-h-14 items-center gap-3 rounded-[18px] border-[1.5px] border-line bg-card px-4 py-2 text-left text-base font-semibold leading-6 shadow-[0_3px_0_var(--color-line)] active:translate-y-0.5 disabled:opacity-50"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sand text-[13px] font-semibold text-ink-2">{KEYS[i]}</span>
                  <span className="flex-1">{c}</span>
                </button>
              ),
            )}
          </div>
          <button type="button" onClick={() => answer(null)} className="flex min-h-11 items-center justify-center self-center px-4 text-[15px] font-semibold text-ink-2 underline underline-offset-4">
            ไม่รู้ ข้ามข้อนี้
          </button>
        </div>
        <div className="sticky bottom-0 z-10 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),14px)] pt-3 text-center text-sm text-ink-3">
          ไม่บอกถูกผิดระหว่างทำ{post ? " · ข้อที่ยังไม่ได้เรียน กด “ไม่รู้” ได้" : ""}
        </div>

        {exitOpen && (
          <>
            <div aria-hidden="true" className="fixed inset-0 z-30 bg-ink/40" onClick={() => setExitOpen(false)} />
            <section role="dialog" aria-label="ออกจากข้อสอบตอนนี้ไหม" className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-md flex-col gap-3 rounded-t-[26px] bg-card px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-3">
              <span className="mx-auto h-1.5 w-11 rounded-full bg-line" />
              <span className="font-[family-name:var(--font-display)] text-xl font-medium leading-7">ออกจากข้อสอบตอนนี้ไหม</span>
              <span className="text-[15px] leading-[23px]">
                ทำไปแล้ว {qi} จาก {items.length} ข้อ
              </span>
              <div className="flex flex-col gap-1 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px] text-ink-3">
                {post ? (
                  <>
                    <span>กลับมาทำต่อจากข้อ {qi + 1} ได้ ออกตอนนี้ยังไม่เสียสิทธิ์ทำครั้งเดียว</span>
                    <span>กลับมาจะได้ฟังข้อ {qi + 1} ใหม่ 2 รอบ</span>
                  </>
                ) : (
                  <>
                    <span>กลับมาทำต่อจากข้อ {qi + 1} ได้ภายในวันนี้ ถ้าข้ามวันต้องเริ่มใหม่</span>
                    <span>ยังเริ่มเรียนไม่ได้จนกว่าจะทำข้อสอบนี้จบ</span>
                  </>
                )}
              </div>
              <button type="button" onClick={() => setExitOpen(false)} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
                ทำต่อ
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  router.push(home);
                }}
                className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base"
              >
                ออกไปก่อน
              </button>
            </section>
          </>
        )}
      </>
    );
  }

  if (!result) return <LoadingScreen />;
  const listening = result.skills.listening;
  const reading = result.skills.reading;
  const mode = listening < 40 ? "must" : listening < 60 ? "should" : "ready";

  // ---------- จบวันแรก ----------
  if (stage === "day1") {
    return (
      <>
        <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-8">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <Halo mood="celebrate" big />
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">วันแรกเสร็จแล้ว</h1>
            {result.ms !== undefined && <span className="text-[15px] leading-[23px] text-ink-3">ใช้เวลาประมาณ {Math.max(1, Math.round(result.ms / 60000))} นาที</span>}
          </div>
          <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {[level ? ["ตอบคำถามแรกเข้า 1 ข้อ", ""] : null, ["ข้อสอบก่อนเรียน", `ฟัง ${listening}% · อ่าน ${reading}%`]].filter(Boolean).map((row, i) => (
              <div key={i} className={`flex min-h-[56px] items-center gap-3.5 px-4 py-2.5 text-[15px] leading-[22px] ${i > 0 ? "border-t border-line" : ""}`}>
                <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-bamboo text-on-bamboo">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
                <span className="flex-1">{(row as string[])[0]}</span>
                <span className="text-sm text-ink-3">{(row as string[])[1]}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">พรุ่งนี้: {mode === "must" ? "ปูพื้นฐานเสียง" : `หมวด 1 · คำใหม่ ${WORDS_PER_DAY} คำ`}</span>
            <span className="text-ink-3">ประมาณ 10 นาที</span>
          </div>
        </div>
        <FootBar>
          <Link
            href={mode === "must" ? "/foundation/lesson?stage=1" : "/learn/category?cat=1"}
            className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg"
          >
            {mode === "must" ? "ลองด่านแรก · 30 วินาที" : "ดูหมวด 1"}
            <ArrowRightIcon />
          </Link>
          <Link href="/" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
            กลับหน้าวันนี้
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- แผนของคุณ ----------
  const skip = result.skipCats ?? [];
  const count = (c: number) => words.filter((w) => w.category === c).length;
  const total = CATEGORIES.reduce((s, c) => s + count(c.id), 0);
  const left = CATEGORIES.filter((c) => !skip.includes(c.id)).reduce((s, c) => s + count(c.id), 0);
  const focus = result.focus
    ? (["tone", "retro"] as const).map((g) => ({ g, missed: result.focus![g][0], total: result.focus![g][1] })).filter((f) => f.missed > 0).sort((a, b) => b.missed / b.total - a.missed / a.total)
    : [];
  const lab = "px-1 text-[13px] font-semibold text-ink-3";
  const grp = "overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card";
  return (
    <div className="flex flex-1 flex-col gap-5 px-5 pb-8 pt-6">
      <div className="flex items-end gap-2">
        <Mascot className="h-[84px] w-[84px] shrink-0" mood="greet" shadow />
        <div className="mb-2.5 flex flex-1 flex-col rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3.5">
          <h1 className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-[30px]">แผนของคุณ</h1>
          <span className="text-[15px] text-ink-3">จัดจากข้อสอบก่อนเรียนของคุณ</span>
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <div className={lab}>เส้นสตาร์ท</div>
        <span className="-mt-1.5 px-1.5 text-[15px] text-ink-3">หลังเรียนจะได้เห็นว่าไปได้ไกลแค่ไหน</span>
        <div className={grp}>
          {[
            ["ฟัง", listening],
            ["อ่าน", reading],
          ].map(([k, v], i) => (
            <div key={k} className={`flex flex-col gap-2 px-4 py-3.5 ${i > 0 ? "border-t border-line" : ""}`}>
              <span className="flex items-baseline justify-between text-[15px] leading-[22px]">
                <span>{k}</span>
                <b className="font-[family-name:var(--font-display)] font-medium">{v}%</b>
              </span>
              <span className="block h-2.5 overflow-hidden rounded-[5px] bg-sand">
                <span className="block h-2.5 rounded-[5px] bg-honey" style={{ width: `${v}%` }} />
              </span>
            </div>
          ))}
        </div>
        <span className="px-1.5 text-[13px] text-ink-3">ไม่มีเฉลยรายข้อ</span>
      </section>

      {focus.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className={lab}>จุดที่ควรเน้น</div>
          <div className={grp}>
            {focus.map((f, i) => (
              <div key={f.g} className={`flex min-h-[52px] items-center gap-3 px-4 py-2.5 text-[15px] leading-[22px] ${i > 0 ? "border-t border-line" : ""}`}>
                <span className="flex-1">
                  <GroupLabel group={f.g} short />
                </span>
                <span className="text-ink-3">
                  พลาด {f.missed} / {f.total} ข้อ
                </span>
              </div>
            ))}
          </div>
          <span className="px-1.5 text-[13px] text-ink-3">ฝึกซ่อมจุดนี้ได้ที่ปูพื้นฐานเสียงและเกมแยกเสียง</span>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <div className={lab}>หมวดที่จะเรียน</div>
        <div className={grp}>
          {CATEGORIES.map((c, i) => (
            <div key={c.id} className={`flex min-h-[56px] items-center gap-3 px-4 py-2.5 text-[15px] leading-[22px] ${i > 0 ? "border-t border-line" : ""}`}>
              <span aria-hidden="true" lang="zh" className={`flex h-[38px] w-7 shrink-0 items-center justify-center rounded-[3px_7px_7px_3px] font-[family-name:var(--font-sc)] text-[15px] font-bold ${BOOKS[c.id]?.cover ?? ""}`}>
                {BOOKS[c.id]?.hanzi}
              </span>
              <span className="min-w-0 flex-1">
                หมวด {c.id} · {c.name}
              </span>
              {skip.includes(c.id) ? (
                <span className="whitespace-nowrap rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">ข้ามได้</span>
              ) : (
                <span className="whitespace-nowrap text-ink-3">ควรเรียน</span>
              )}
            </div>
          ))}
        </div>
        <span className="px-1.5 text-[13px] leading-[19px] text-ink-3">
          {skip.length ? `เหลือ ${left} คำ` : `${total} คำ`} · ประมาณ {Math.ceil(left / WORDS_PER_DAY)} วัน วันละ {WORDS_PER_DAY} คำ
          {skip.length > 0 && (
            <>
              <br />
              หมวดที่ข้ามได้ ทำควิซท้ายหมวดได้เลย
            </>
          )}
        </span>
      </section>

      <div className="flex flex-col gap-2.5 rounded-[22px] border-2 border-bamboo bg-card p-[18px] shadow-[0_4px_0_var(--color-bamboo-line)]">
        <div className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-7">
          {mode === "must" ? "เริ่มที่: ปูพื้นฐานเสียง" : mode === "should" ? "แนะนำ: ปูพื้นฐานเสียงก่อน" : "เริ่มที่: หมวด 1"}
        </div>
        <span className="text-[15px] leading-[22px] text-ink-3">
          {mode === "must"
            ? "คะแนนฟังต่ำกว่า 40% ฝึกแยกเสียงให้ได้ก่อน แล้วค่อยเริ่มหมวด 1"
            : mode === "should"
              ? "คะแนนฟัง 40–59% ฝึกแยกเสียงก่อนจะเรียนคำได้ง่ายขึ้น"
              : "คะแนนฟัง 60% ขึ้นไป เริ่มเรียนคำได้เลย"}
        </span>
        <Link href={mode === "ready" ? "/learn/category?cat=1" : "/foundation"} className="btn-main mt-1 flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
          {mode === "ready" ? "เริ่มหมวด 1" : "เริ่มปูพื้นฐานเสียง"}
        </Link>
        {mode === "should" ? (
          <Link href="/learn/category?cat=1" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
            ข้ามไปหมวด 1
          </Link>
        ) : (
          <Link href="/pretest?done=1" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
            วันนี้พอแค่นี้
          </Link>
        )}
        {/* ผลฟังต่ำกว่า 40%: ข้ามไปหมวด 1 ได้ (บอลเคาะ 2 ธ.ค. — ไม่ล็อกตาย) แต่ฝึกหูจะแทรกในแผนวันละ 5 ข้อจนถึงเกณฑ์ */}
        {mode === "must" && (
          <div className="flex flex-col items-center gap-0.5 pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                releaseToCategory();
                router.push("/learn/category?cat=1");
              }}
              className="flex min-h-11 items-center text-[15px] font-semibold text-bamboo underline underline-offset-4"
            >
              ข้ามไปเรียนหมวด 1 ก่อน
            </button>
            <span className="text-[13px] leading-[19px] text-ink-3">ข้ามได้ แต่แผนแต่ละวันจะมีฝึกหู 5 ข้อ จนกว่าจะแยกเสียงได้ถึงเกณฑ์</span>
          </div>
        )}
      </div>
    </div>
  );
}

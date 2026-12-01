"use client";

// เรียนคำใหม่ — ตามร่างหน้าบ้านของตะวัน (จอ Learn-Word · Learn-Book · Know-Check · 1 ธ.ค. 2569)
// 1 จอ = 1 คำ: ฟังเสียง → พินอินสีตามวรรณยุกต์ → ตัวจีน → ความหมาย → ประโยคตัวอย่าง (เสี่ยวซิงพูด)
// กติกา: คำใหม่ในแผนวันละ 10 คำ · ทำแผนครบแล้วเรียนเพิ่มนอกแผนได้วันละ 1 ชุด 10 คำ (สมุดกฎ FE-25)
//        "รู้คำนี้แล้ว" = ตอบถูก 1 ข้อ ข้ามคำนี้ได้ แต่คำยังเข้าคิวทวน (จอ Know-Check)
// ประโยคตัวอย่างใช้เฉพาะประโยคที่ทีมอนุมัติแล้วในฐานข้อมูล (CG-01) — คำไหนยังไม่มีประโยค ไม่แสดงส่วนนี้
// นับว่า "เรียนแล้ว" เมื่อกดไปคำถัดไป (สร้างการ์ดทวนในเครื่อง + นับเข้าเป้าวันนี้)

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { CATEGORIES } from "@/data/categories";
import { loadCards, review, Rating } from "@/lib/fsrs";
import { WORDS_PER_DAY, learnedToday, recordLearnedToday, audioRate, toggleAudioRate, playAtUserRate, autoPlayOn } from "@/lib/daily";
import { splitSyllables, toneOf } from "@/lib/pinyin-tone";
import { shuffle } from "@/lib/random";
import { Center, ErrorState } from "@/components/Feedback";
import { Pinyin } from "@/components/Pinyin";
import { Mascot } from "@/components/Mascot";
import { FootBar } from "@/components/Screen";

type Sentence = { id: number; category: number | null; tokens: string[]; pinyin: string; meaning_th: string; audio_path: string | null };

const TONE_NAME = ["", "ระดับสูง", "ขึ้น", "ลงแล้วขึ้น", "ตก", "เสียงเบา"];
const KEYS = ["ก", "ข", "ค", "ง"];

const Speaker = ({ size = 26 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </svg>
);

function LearnWordInner({ cat, extra }: { cat: number; extra: boolean }) {
  const router = useRouter();
  const [words, setWords] = useState<Word[]>([]);
  const [sentences, setSentences] = useState<Sentence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [slow, setSlow] = useState(false);
  const [check, setCheck] = useState<{ options: string[]; picked: string | null } | null>(null);
  const seenRef = useRef<Set<number>>(new Set()); // คำที่เรียนแล้ว รวมที่เพิ่งเรียนในรอบนี้ (อ่าน/เขียนในตัวจัดการเหตุการณ์เท่านั้น)
  const [seenAtStart, setSeenAtStart] = useState<Set<number> | null>(null); // สถานะตอนเข้าหน้า — ใช้จัดสำรับ
  const [todayAtStart, setTodayAtStart] = useState<Set<number> | null>(null);

  useEffect(() => {
    (async () => {
      const seen = new Set(Object.keys(loadCards()).map(Number));
      seenRef.current = new Set(seen);
      setSeenAtStart(seen);
      setTodayAtStart(new Set(learnedToday()));
      setSlow(audioRate() === 0.75);
      const [w, s] = await Promise.all([
        supabase
          .from("words")
          .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
          .eq("hsk_level", 1)
          .eq("category", cat)
          .order("id"),
        supabase.from("sentences").select("id, category, tokens, pinyin, meaning_th, audio_path").eq("status", "approved"),
      ]);
      if (w.error) setError(w.error.message);
      else setWords(w.data as Word[]);
      if (!s.error && s.data) setSentences(s.data as Sentence[]);
      setLoading(false);
    })();
  }, [cat]);

  const meta = CATEGORIES.find((c) => c.id === cat);
  const startedToday = todayAtStart?.size ?? 0;
  const planDone = startedToday >= WORDS_PER_DAY;
  const extraUsed = startedToday >= WORDS_PER_DAY * 2;
  const inPlan = !planDone;

  // สำรับของรอบนี้ — ใช้สถานะตอนเข้าหน้า สำรับต้องนิ่งตลอดรอบ
  //   ในแผน: คำที่เริ่มวันนี้ (กลับมาดูซ้ำได้) + คำใหม่เติมจนครบ 10 · นอกแผน (?extra=1): คำใหม่อีก 1 ชุด
  const { deck, startAt } = useMemo(() => {
    if (!todayAtStart || !seenAtStart || !words.length) return { deck: [] as Word[], startAt: 0 };
    const fresh = words.filter((w) => !seenAtStart.has(w.id));
    if (inPlan) {
      const today = words.filter((w) => todayAtStart.has(w.id));
      const add = fresh.slice(0, WORDS_PER_DAY - todayAtStart.size);
      return { deck: [...today, ...add], startAt: add.length ? today.length : 0 };
    }
    if (extra && !extraUsed) return { deck: fresh.slice(0, WORDS_PER_DAY * 2 - todayAtStart.size), startAt: 0 };
    return { deck: [] as Word[], startAt: 0 };
  }, [words, todayAtStart, seenAtStart, inPlan, extra, extraUsed]);

  useEffect(() => {
    queueMicrotask(() => setIdx(startAt));
  }, [startAt]);

  const word = deck[idx] as Word | undefined;
  const numInBook = word ? words.findIndex((w) => w.id === word.id) + 1 : 0;

  const play = useCallback(() => {
    if (word?.audio_path) playAtUserRate(audioUrl(word.audio_path));
  }, [word]);

  // เล่นเสียงเองเมื่อเปลี่ยนคำ (หูมาก่อนตา — PA-05)
  useEffect(() => {
    if (word && !check && autoPlayOn()) play();
  }, [word, play, check]);

  // ประโยคตัวอย่างของคำนี้ — เลือกประโยคที่มีคำนี้เป็นคำหนึ่งในประโยค (หมวดเดียวกันก่อน)
  const example = useMemo(() => {
    if (!word) return null;
    const hits = sentences.filter((s) => Array.isArray(s.tokens) && s.tokens.includes(word.hanzi));
    return hits.find((s) => s.category === cat) ?? hits[0] ?? null;
  }, [sentences, word, cat]);

  function markLearned(w: Word, rating: Rating.Good | Rating.Easy = Rating.Good) {
    if (seenRef.current.has(w.id)) return;
    review(w.id, rating);
    seenRef.current.add(w.id);
    recordLearnedToday(w.id);
  }

  const last = idx >= deck.length - 1;
  const exitHref = `/learn/category?cat=${cat}`;

  function next(rating: Rating.Good | Rating.Easy = Rating.Good) {
    if (!word) return;
    markLearned(word, rating);
    setCheck(null);
    if (last) router.push(inPlan ? "/" : exitHref);
    else setIdx((i) => i + 1);
  }

  function openCheck() {
    if (!word) return;
    const others = shuffle(words.filter((w) => w.id !== word.id && w.meaning_th && w.meaning_th !== word.meaning_th));
    const distractors: string[] = [];
    for (const o of others) {
      if (!distractors.includes(o.meaning_th)) distractors.push(o.meaning_th);
      if (distractors.length === 3) break;
    }
    setCheck({ options: shuffle([word.meaning_th, ...distractors]), picked: null });
  }

  if (!meta) return <Center>ไม่พบหมวดนี้</Center>;
  if (loading || !todayAtStart || !seenAtStart) return <Center>กำลังเปิดหน้าคำ...</Center>;
  if (error) return <ErrorState detail={error} />;

  // ---------- ไม่มีคำให้เรียนในรอบนี้ ----------
  if (!word) {
    const bookDone = words.length > 0 && words.every((w) => seenAtStart.has(w.id));
    const title = bookDone ? "เรียนครบทั้งเล่มแล้ว" : extraUsed ? "วันนี้เรียนเพิ่มครบแล้ว" : "วันนี้เรียนคำใหม่ครบ 10 คำแล้ว";
    const note = bookDone
      ? "ทำควิซท้ายหมวด หรือฝึกให้คำแน่นขึ้นได้เลย"
      : extraUsed
        ? "คำชุดต่อไปมาพรุ่งนี้ วันนี้ทวนหรือฝึกต่อได้"
        : "พักหรือฝึกต่อก็ได้ ถ้ายังไหว เรียนเพิ่มได้อีก 1 ชุด";
    return (
      <>
        <Header title={planDone ? "เรียนเพิ่ม" : "เรียนคำใหม่"} sub={`หมวด ${cat} · ${meta.name}`} exitHref={exitHref} />
        <div className="flex flex-1 flex-col items-center gap-3 px-5 pt-10 text-center">
          <Mascot className="h-[120px] w-[120px]" mood="celebrate" />
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">{title}</h1>
          <p className="max-w-xs text-[15px] leading-[23px] text-ink-3">{note}</p>
          {!bookDone && !extraUsed && (
            <p className="mt-2 rounded-[18px] bg-sand-soft px-4 py-3 text-sm leading-[21px] text-ink-2">เรียนเพิ่มวันนี้ พรุ่งนี้จะมีคำรอทวนเพิ่มขึ้น</p>
          )}
        </div>
        <FootBar>
          <Link href={bookDone ? `/quiz?cat=${cat}` : exitHref} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            {bookDone ? "ทำควิซท้ายหมวด" : "กลับไปที่เล่ม"}
          </Link>
          {!bookDone && !extraUsed && (
            <Link href={`/learn/word?cat=${cat}&extra=1`} className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
              เรียนเพิ่มอีก {WORDS_PER_DAY} คำ
            </Link>
          )}
        </FootBar>
      </>
    );
  }

  // ---------- รู้คำนี้แล้ว? ตอบ 1 ข้อ (จอ Know-Check) ----------
  if (check) {
    const answered = check.picked !== null;
    const right = check.picked === word.meaning_th;
    return (
      <>
        <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-2 pb-2 pt-3">
          <button type="button" onClick={() => setCheck(null)} aria-label="กลับไปเรียนคำนี้" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sand">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <div className="flex-1 text-center font-[family-name:var(--font-display)] text-[17px] font-medium leading-[26px]">รู้คำนี้แล้ว?</div>
          <div className="w-11 shrink-0" />
        </div>
        <div className="flex flex-1 flex-col gap-4 px-5 pb-5 pt-1">
          <span className="text-center text-sm leading-[21px] text-ink-3">ตอบถูก 1 ข้อ ข้ามคำนี้ได้เลย</span>
          <div className="flex flex-col items-center justify-center gap-1 rounded-3xl border-[1.5px] border-line bg-card px-4 py-6 text-center shadow-[0_4px_0_#E6D7BF]">
            <span lang="zh" className="font-[family-name:var(--font-sc)] text-[64px] font-medium leading-[76px]">
              {word.hanzi}
            </span>
            <span className="text-sm text-ink-3">แปลว่าอะไร</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {check.options.map((o, i) => {
              const isAns = o === word.meaning_th;
              const isPicked = o === check.picked;
              const cls = !answered
                ? "border-[1.5px] border-line bg-card shadow-[0_3px_0_#E6D7BF]"
                : isAns
                  ? "border-2 border-bamboo bg-bamboo-soft text-bamboo"
                  : isPicked
                    ? "border-2 border-dashed border-[#A08670] bg-card text-ink-2"
                    : "border-[1.5px] border-line bg-card opacity-50";
              return (
                <button
                  key={o}
                  type="button"
                  disabled={answered}
                  onClick={() => setCheck({ ...check, picked: o })}
                  className={`relative flex min-h-[72px] flex-col items-center justify-center gap-0.5 rounded-[18px] p-2.5 text-center font-[family-name:var(--font-display)] font-medium ${o.length > 14 ? "pt-7 text-[15px] leading-[21px]" : "text-lg"} ${cls}`}
                >
                  <span className="absolute left-2.5 top-2 font-[family-name:var(--font-thai)] text-[13px] font-semibold text-ink-3">{KEYS[i]}</span>
                  {o}
                  {answered && isAns && <span className="font-[family-name:var(--font-thai)] text-[13px] font-semibold">✓ ที่ถูก</span>}
                  {answered && isPicked && !isAns && <span className="font-[family-name:var(--font-thai)] text-[13px] font-semibold">✗ คุณเลือก</span>}
                </button>
              );
            })}
          </div>
        </div>
        {answered && (
          <section aria-label="ผลข้อนี้" className="sticky bottom-0 flex flex-col gap-2.5 rounded-t-[26px] border-t-[1.5px] border-line bg-sand-soft px-5 pb-7 pt-4">
            <div className="flex items-center gap-2.5">
              <Mascot className="h-10 w-10" mood={right ? "celebrate" : "encourage"} />
              <span className="font-[family-name:var(--font-display)] text-[19px] font-medium">{right ? "ถูกแล้ว ข้ามคำนี้" : "ยังไม่ใช่ เรียนคำนี้ก่อนนะ"}</span>
            </div>
            <span className="text-sm leading-[21px] text-ink-3">{right ? "คำนี้ยังจะมาในการทวน" : `${word.hanzi} แปลว่า ${word.meaning_th}`}</span>
            {right ? (
              <button type="button" onClick={() => next(Rating.Easy)} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
                {last ? (inPlan ? "จบชุด · กลับแผนวันนี้" : "จบชุดนี้ · กลับไปที่เล่ม") : "คำถัดไป"}
              </button>
            ) : (
              <button type="button" onClick={() => setCheck(null)} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
                กลับไปเรียนคำนี้
              </button>
            )}
          </section>
        )}
      </>
    );
  }

  // ---------- หน้าคำ ----------
  const syl = splitSyllables(word.pinyin);
  const tones = syl.map(toneOf);
  const toneLabel = tones.length === 1 ? `เสียง ${tones[0] === 5 ? "เบา" : tones[0]} · ${TONE_NAME[tones[0]]}` : tones.map((t) => (t === 5 ? "เสียงเบา" : `เสียง ${t}`)).join(" + ");
  const firstNum = words.findIndex((w) => w.id === deck[0].id) + 1;

  return (
    <>
      <Header title={inPlan ? "เรียนคำใหม่" : "เรียนเพิ่ม"} sub={`หมวด ${cat} · ${meta.name}`} exitHref={exitHref} count={`${idx + 1} / ${deck.length}`} />
      <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-full bg-sand">
        <span className="block h-2.5 rounded-full bg-honey transition-all duration-300" style={{ width: `${((idx + 1) / deck.length) * 100}%` }} />
      </span>
      <div className="flex items-center justify-between px-5 pt-1.5">
        {/* ย้อนดูคำก่อนหน้า — เพิ่มจากร่างตะวัน (บอล 2 ธ.ค.: เรียนคำใหม่ต้องย้อนกลับได้) · ย้อนแล้วไม่นับซ้ำ ไม่กระทบกำหนดทวน */}
        {idx > 0 ? (
          <button
            type="button"
            onClick={() => {
              setCheck(null);
              setIdx((i) => Math.max(0, i - 1));
            }}
            className="flex min-h-11 items-center gap-1 whitespace-nowrap text-sm font-semibold text-bamboo"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            คำก่อนหน้า
          </button>
        ) : (
          <span className="text-[13px] text-ink-3">{inPlan ? "ขั้นคำใหม่ของแผนวันนี้" : `ไม่อยู่ในแผน · คำที่ ${firstNum} ถึง ${firstNum + deck.length - 1}`}</span>
        )}
        <button type="button" onClick={openCheck} className="flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-bamboo">
          รู้คำนี้แล้ว ›
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-1">
        <div className="flex flex-col items-center gap-1.5 rounded-3xl border-[1.5px] border-line bg-card px-5 pb-[22px] pt-4 shadow-[0_4px_0_#E6D7BF]">
          <div className="mb-1.5 flex w-full justify-between border-b border-dashed border-line pb-2.5 text-[13px] text-ink-3">
            <span>หมวด {cat}</span>
            <span>คำที่ {numInBook}</span>
          </div>
          <button
            type="button"
            onClick={play}
            aria-label="ฟังเสียงคำนี้"
            className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_#1F4136] active:translate-y-1 active:shadow-none"
          >
            <Speaker />
          </button>
          <Pinyin text={word.pinyin} className="mt-2 text-[30px] font-medium leading-[38px]" />
          <div lang="zh" className="font-[family-name:var(--font-sc)] text-[96px] font-medium leading-[108px]">
            {word.hanzi}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-[3px] text-[13px] text-ink-2">{toneLabel}</span>
          <div className="mt-1.5 text-center font-[family-name:var(--font-display)] text-[22px] font-medium leading-8">{word.meaning_th || "—"}</div>
        </div>

        {example && (
          <section aria-label="ประโยคตัวอย่าง" className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-ink-2">ประโยคตัวอย่าง</span>
            <div className="flex items-end gap-2">
              <Mascot className="h-11 w-11 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-3.5 py-3">
                <div className="flex items-center justify-between gap-2.5">
                  <div lang="zh" className="font-[family-name:var(--font-sc)] text-[26px] leading-9">
                    {example.tokens.map((t, i) =>
                      t === word.hanzi ? (
                        <span key={i} className="font-bold underline decoration-honey decoration-[3px] underline-offset-[6px]">
                          {t}
                        </span>
                      ) : (
                        <span key={i}>{t}</span>
                      ),
                    )}
                  </div>
                  {example.audio_path && (
                    <button
                      type="button"
                      aria-label="ฟังประโยค"
                      onClick={() => playAtUserRate(audioUrl(example.audio_path!))}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-paper text-bamboo"
                    >
                      <Speaker size={20} />
                    </button>
                  )}
                </div>
                <Pinyin text={example.pinyin} className="text-sm font-medium leading-[21px]" />
                <div className="text-[15px] leading-[23px]">{example.meaning_th}</div>
              </div>
            </div>
          </section>
        )}

        <button
          type="button"
          onClick={() => setSlow(toggleAudioRate() === 0.75)}
          aria-pressed={slow}
          className="self-center rounded-full px-3 py-1.5 text-[13px] font-semibold text-ink-3 underline decoration-line-strong underline-offset-4"
        >
          {slow ? "เสียงช้าอยู่ · แตะเพื่อกลับเป็นปกติ" : "ฟังแบบช้า"}
        </button>
      </div>

      <div className="sticky bottom-0 z-20 flex gap-2.5 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
        <button type="button" onClick={play} className="btn-second flex min-h-14 flex-1 basis-0 items-center justify-center gap-1.5 rounded-2xl text-base">
          <Speaker size={20} />
          ฟังอีกครั้ง
        </button>
        <button type="button" onClick={() => next()} className="btn-main flex min-h-14 flex-[2] basis-0 items-center justify-center rounded-2xl px-2.5 text-base">
          {last ? (inPlan ? "จบชุด · กลับแผนวันนี้" : "จบชุดนี้ · กลับไปที่เล่ม") : "คำถัดไป"}
        </button>
      </div>
    </>
  );
}

function Header({ title, sub, exitHref, count }: { title: string; sub: string; exitHref: string; count?: string }) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper pb-2 pl-2 pr-5 pt-3">
      <Link href={exitHref} aria-label="ปิด" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      <div className="flex flex-1 flex-col">
        <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">{title}</div>
        <div className="text-[13px] leading-[18px] text-ink-3">{sub}</div>
      </div>
      {count && <div className="font-[family-name:var(--font-display)] text-[15px] font-medium">{count}</div>}
    </div>
  );
}

export default function LearnWordPage() {
  return (
    <Suspense fallback={<Center>กำลังเปิดหน้าคำ...</Center>}>
      <LearnWordFromQuery />
    </Suspense>
  );
}

function LearnWordFromQuery() {
  const sp = useSearchParams();
  const cat = Number(sp.get("cat")) || 1;
  return <LearnWordInner key={sp.toString()} cat={cat} extra={sp.get("extra") === "1"} />;
}

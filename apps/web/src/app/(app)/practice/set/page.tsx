"use client";

// ฝึก 1 ชุดในหมวด — ตามร่างหน้าบ้านของตะวัน (จอ Practice · Practice-Retry · Practice-Done · 1 ธ.ค. 2569)
// ชุดละ 10 ข้อ ผสม 3 แบบ: ฟัง 4 · อ่าน 3 · เรียงประโยค 3 (ประโยคในหมวดไม่พอ → เติมด้วยข้อฟัง/อ่าน)
// เฉลยทันทีในแผ่นล่างจอ + เทียบกับตัวที่เลือก · ถูกผิดไม่พึ่งสีอย่างเดียว ("✓ ที่ถูก" / "✗ คุณเลือก" — กติกาจัดจอข้อ 5)
// ข้อที่ผิดกลับมาให้ลองอีกครั้งท้ายชุด ตัวเลือกสลับลำดับใหม่ (สมุดกฎ FE-06) · ฝึกไม่นับคะแนนควิซ
// กติกาเดิมที่ยังใช้: ข้อฟังไม่โชว์ตัวจีน/พินอินก่อนตอบ (PR-02) · ข้ออ่านไม่มีเสียงก่อนตอบ (PR-06)
//   · เรียนแล้ว ≥4 คำ ใช้เฉพาะคำที่เรียนแล้ว (PA-14) · ประโยคใช้เฉพาะที่ทีมอนุมัติแล้ว (CG-01)
// คะแนนของรอบ (ข้อที่ถูกตั้งแต่ครั้งแรก) บันทึกแยกทักษะเหมือนเดิม ให้หน้าผลกับแผนวันนี้ใช้ต่อ

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { CATEGORIES } from "@/data/categories";
import { loadCards } from "@/lib/fsrs";
import { shuffle } from "@/lib/random";
import { saveRound } from "@/lib/progress";
import { logAttempt } from "@/lib/attempts-outbox";
import { audioRate, toggleAudioRate, playAtUserRate } from "@/lib/daily";
import { Center, ErrorState } from "@/components/Feedback";
import { Pinyin } from "@/components/Pinyin";
import { Mascot } from "@/components/Mascot";
import { FootBar } from "@/components/Screen";

type Sentence = { id: number; category: number | null; tokens: string[]; pinyin: string; meaning_th: string; focus_th: string | null };
type Kind = "listen" | "read" | "order";
type Item =
  | { kind: "listen" | "read"; word: Word; choices: Word[] }
  | { kind: "order"; sentence: Sentence; tiles: { key: number; text: string }[] };

const N_ITEMS = 10;
const RECIPE: Record<Kind, number> = { listen: 4, read: 3, order: 3 };
const KIND_TH: Record<Kind, string> = { listen: "ข้อฟัง", read: "ข้ออ่าน", order: "ข้อเรียงประโยค" };
const SKILL_TH: Record<Kind, string> = { listen: "ฟัง", read: "อ่าน", order: "เรียงประโยค" };
const ASK: Record<Kind, string> = { listen: "ฟังแล้วเลือกความหมาย", read: "คำนี้แปลว่าอะไร", order: "เรียงคำให้เป็นประโยค" };
const KEYS = ["ก", "ข", "ค", "ง"];
const msSince = (t: number) => Date.now() - t;

const Speaker = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </svg>
);

function mcq(kind: "listen" | "read", word: Word, pool: Word[]): Item {
  const sound = (w: Word) => w.pinyin.toLowerCase().replace(/\s+/g, " ").trim();
  const used = new Set([word.meaning_th]);
  const distractors: Word[] = [];
  for (const w of shuffle(pool)) {
    if (distractors.length >= 3) break;
    if (w.id === word.id || used.has(w.meaning_th)) continue; // กันตัวเลือกความหมายซ้ำ
    if (kind === "listen" && sound(w) === sound(word)) continue; // กันคำพ้องเสียง
    used.add(w.meaning_th);
    distractors.push(w);
  }
  return { kind, word, choices: shuffle([word, ...distractors]) };
}

function orderItem(s: Sentence): Item {
  let tiles = shuffle(s.tokens.map((text, key) => ({ key, text })));
  // กันสุ่มแล้วได้ลำดับเฉลยพอดี
  if (tiles.length > 1 && tiles.every((t, i) => t.text === s.tokens[i])) tiles = [...tiles.slice(1), tiles[0]];
  return { kind: "order", sentence: s, tiles };
}

function buildSet(words: Word[], learned: Set<number>, sentences: Sentence[], only: Kind | null): Item[] {
  const withMeaning = words.filter((w) => w.meaning_th && w.meaning_th.trim());
  const prefer = (arr: Word[]) => {
    const l = arr.filter((w) => learned.has(w.id));
    return l.length >= 4 ? l : arr;
  };
  const readPool = prefer(withMeaning);
  const listenPool = prefer(withMeaning.filter((w) => w.audio_path));
  if (readPool.length < 4) return [];
  // ฝึกทีละทักษะ (?skill=) — เลือกจากหน้าหมวด: ทั้งชุดเป็นแบบเดียว · เรียงประโยคมีเท่าที่ทีมอนุมัติไว้ของหมวดนั้น
  if (only === "order") return shuffle(sentences).slice(0, N_ITEMS).map(orderItem);
  if (only === "listen") return listenPool.length >= 4 ? shuffle(listenPool).slice(0, N_ITEMS).map((w) => mcq("listen", w, listenPool)) : [];
  if (only === "read") return shuffle(readPool).slice(0, N_ITEMS).map((w) => mcq("read", w, readPool));
  const orders = shuffle(sentences).slice(0, RECIPE.order);
  const short = RECIPE.order - orders.length; // ประโยคไม่พอ → เติมข้อฟัง/อ่าน
  const canListen = listenPool.length >= 4;
  let nListen = canListen ? RECIPE.listen + Math.ceil(short / 2) : 0;
  let nRead = N_ITEMS - orders.length - nListen;
  nListen = Math.min(nListen, listenPool.length);
  nRead = Math.min(N_ITEMS - orders.length - nListen, readPool.length);
  const listenWords = shuffle(listenPool).slice(0, nListen);
  const readWords = shuffle(readPool.filter((w) => !listenWords.includes(w))).slice(0, nRead);
  const more = nRead - readWords.length; // คำไม่พอแยกชุด → ยอมให้คำซ้ำกับข้อฟัง
  const readAll = more > 0 ? [...readWords, ...shuffle(readPool.filter((w) => !readWords.includes(w))).slice(0, more)] : readWords;
  return [
    ...listenWords.map((w) => mcq("listen", w, listenPool)),
    ...readAll.map((w) => mcq("read", w, readPool)),
    ...orders.map(orderItem),
  ];
}

type Result = { kind: Kind; ok: boolean; retryOk: boolean | null };

function PracticeSetInner({ cat, only }: { cat: number; only: Kind | null }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [phase, setPhase] = useState<"main" | "retry" | "done">("main");
  const [retryList, setRetryList] = useState<number[]>([]); // ตำแหน่งข้อ (ใน items) ที่ต้องลองอีกครั้ง
  const [pos, setPos] = useState(0); // ตำแหน่งในรอบปัจจุบัน
  const [picked, setPicked] = useState<number | null>(null); // ข้อเลือกตอบ: id คำที่เลือก
  const [placed, setPlaced] = useState<number[]>([]); // ข้อเรียงประโยค: key ของแผ่นคำที่วางแล้ว ตามลำดับ
  const [checked, setChecked] = useState(false);
  const [retryItem, setRetryItem] = useState<Item | null>(null); // ข้อของรอบลองอีกครั้ง (สลับตัวเลือกใหม่)
  const [slow, setSlow] = useState(false);
  const startRef = useRef(0);
  const savedRef = useRef(false);

  useEffect(() => {
    (async () => {
      setSlow(audioRate() === 0.75);
      const [w, s] = await Promise.all([
        supabase
          .from("words")
          .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
          .eq("hsk_level", 1)
          .eq("category", cat)
          .order("id"),
        supabase.from("sentences").select("id, category, tokens, pinyin, meaning_th, focus_th").eq("status", "approved").eq("category", cat),
      ]);
      if (w.error) setError(w.error.message);
      else {
        const ws = w.data as Word[];
        const ss = !s.error && s.data ? (s.data as Sentence[]).filter((x) => Array.isArray(x.tokens) && x.tokens.length > 1) : [];
        setItems(buildSet(ws, new Set(Object.keys(loadCards()).map(Number)), ss, only));
        startRef.current = Date.now();
      }
      setLoading(false);
    })();
  }, [cat, only]);

  const meta = CATEGORIES.find((c) => c.id === cat);
  const itemIdx = phase === "retry" ? retryList[pos] : pos;
  const base = items?.[itemIdx];
  const item = phase === "retry" ? retryItem : base;
  const roundLen = phase === "retry" ? retryList.length : (items?.length ?? 0);
  const answered = item?.kind === "order" ? checked : picked !== null;

  const play = useCallback(() => {
    if (item && item.kind === "listen" && item.word.audio_path) playAtUserRate(audioUrl(item.word.audio_path));
  }, [item]);

  // ข้อฟัง: เล่นเสียงเองเมื่อขึ้นข้อใหม่
  useEffect(() => {
    if (phase !== "done" && item?.kind === "listen" && !answered) play();
  }, [item, phase, play, answered]);

  const isRight = useMemo(() => {
    if (!item || !answered) return false;
    if (item.kind === "order") return placed.map((k) => item.tiles.find((t) => t.key === k)!.text).join("") === item.sentence.tokens.join("");
    return picked === item.word.id;
  }, [item, answered, placed, picked]);

  function record(ok: boolean, pickedId: number | null, order: string[]) {
    if (!item) return;
    if (phase === "main") {
      setResults((r) => [...r, { kind: item.kind, ok, retryOk: null }]);
      // บันทึกรายข้อ (เฉพาะครั้งแรก) ให้ระบบวินิจฉัยใช้ต่อ — รอบลองอีกครั้งไม่บันทึก กันนับข้อเดิมสองหน
      if (item.kind === "order")
        logAttempt({ generator: "order", event_type: "graded", sentence_id: item.sentence.id, skill_code: "SKILL-ORDER", answer: { order }, is_correct: ok, time_spent_ms: msSince(startRef.current), context: "practice" });
      else
        logAttempt({ generator: item.kind === "listen" ? "listen_mc4" : "read_mc4", ...(item.kind === "listen" ? { variant: "meaning" } : {}), event_type: "graded", word_id: item.word.id, skill_code: item.kind === "listen" ? "SKILL-LISTEN" : "SKILL-READ", answer: { picked_id: pickedId }, is_correct: ok, time_spent_ms: msSince(startRef.current), context: "practice" });
    } else {
      setResults((r) => r.map((x, i) => (i === itemIdx ? { ...x, retryOk: ok } : x)));
    }
  }

  function choose(id: number) {
    if (!item || item.kind === "order" || picked !== null) return;
    setPicked(id);
    record(id === item.word.id, id, []);
  }

  function checkOrder() {
    if (!item || item.kind !== "order" || checked) return;
    const order = placed.map((k) => item.tiles.find((t) => t.key === k)!.text);
    setChecked(true);
    record(order.join("") === item.sentence.tokens.join(""), null, order);
  }

  function reshuffled(it: Item): Item {
    if (it.kind === "order") return orderItem(it.sentence);
    return { ...it, choices: shuffle(it.choices) };
  }

  function resetAnswer() {
    setPicked(null);
    setPlaced([]);
    setChecked(false);
    startRef.current = Date.now();
  }

  function finish(finalResults: Result[]) {
    setPhase("done");
    if (savedRef.current) return;
    savedRef.current = true;
    const ts = Date.now();
    (["listen", "read", "order"] as Kind[]).forEach((k) => {
      const of = finalResults.filter((r) => r.kind === k);
      if (of.length) saveRound({ ts, mode: k, total: of.length, correct: of.filter((r) => r.ok).length });
    });
  }

  function next() {
    if (!items) return;
    const lastOfRound = pos + 1 >= roundLen;
    if (!lastOfRound) {
      const nextPos = pos + 1;
      if (phase === "retry") setRetryItem(reshuffled(items[retryList[nextPos]]));
      setPos(nextPos);
      resetAnswer();
      return;
    }
    if (phase === "main") {
      const missed = results.map((r, i) => (r.ok ? -1 : i)).filter((i) => i >= 0);
      if (missed.length) {
        setRetryList(missed);
        setRetryItem(reshuffled(items[missed[0]]));
        setPhase("retry");
        setPos(0);
        resetAnswer();
        return;
      }
    }
    finish(results);
  }

  if (!meta) return <Center>ไม่พบหมวดนี้</Center>;
  if (loading) return <Center>กำลังจัดชุดฝึก...</Center>;
  if (error) return <ErrorState detail={error} />;
  const exitHref = `/learn/category?cat=${cat}`;

  if (!items || items.length === 0) {
    return (
      <>
        <Top title="ฝึก" sub={`หมวด ${cat} · ${meta.name}`} exitHref={exitHref} />
        <div className="flex flex-1 flex-col items-center gap-3 px-5 pt-10 text-center">
          <Mascot className="h-[120px] w-[120px]" mood="encourage" />
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[24px] font-medium leading-9">ยังจัดชุดฝึกไม่ได้</h1>
          <p className="max-w-xs text-[15px] leading-[23px] text-ink-3">หมวดนี้ยังมีคำไม่พอ เรียนคำใหม่ก่อนแล้วค่อยกลับมาฝึกนะ</p>
        </div>
        <FootBar>
          <Link href={exitHref} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            กลับหน้าหมวด
          </Link>
        </FootBar>
      </>
    );
  }

  // ---------- สรุปท้ายชุด (จอ Practice-Done) ----------
  if (phase === "done") {
    const right = results.filter((r) => r.ok).length;
    const retried = results.filter((r) => r.retryOk !== null);
    const missedWords = items.flatMap((it, i) => (!results[i]?.ok && it.kind !== "order" ? [it.word] : []));
    return (
      <>
        <Top exitHref={exitHref} />
        <div className="flex flex-1 flex-col gap-4 px-5 pb-5">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <div className="flex h-[150px] w-[150px] items-center justify-center rounded-full bg-sand-soft">
              <Mascot className="h-[120px] w-[120px]" mood="celebrate" />
            </div>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">ฝึกครบชุดแล้ว</h1>
            <span className="text-[15px] leading-[23px] text-ink-3">
              <b className="font-[family-name:var(--font-display)] text-xl font-medium text-ink">
                {right} / {results.length}
              </b>{" "}
              ข้อถูก
            </span>
          </div>
          {retried.length > 0 && (
            <span className="-mt-2 text-center text-sm leading-[21px] text-ink-3">
              ลองข้อที่พลาดอีกครั้ง ถูก {retried.filter((r) => r.retryOk).length} จาก {retried.length} ข้อ
            </span>
          )}
          <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {(["listen", "read", "order"] as Kind[]).map((k) => {
              const of = results.filter((r) => r.kind === k);
              if (!of.length) return null;
              const ok = of.filter((r) => r.ok).length;
              return (
                <div key={k} className="flex flex-col gap-2 border-t border-dashed border-line px-4 py-3.5 first:border-t-0">
                  <span className="flex items-baseline justify-between gap-3 text-[15px] leading-[22px]">
                    <span>{SKILL_TH[k]}</span>
                    <b className="font-[family-name:var(--font-display)] font-medium">
                      {ok} / {of.length}
                    </b>
                  </span>
                  <span className="block h-2.5 overflow-hidden rounded-full bg-sand">
                    <span className="block h-2.5 rounded-full bg-honey" style={{ width: `${(ok / of.length) * 100}%` }} />
                  </span>
                </div>
              );
            })}
          </div>
          {missedWords.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">คำที่พลาดในชุดนี้</div>
              <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
                {missedWords.map((w) => (
                  <div key={w.id} className="flex min-h-[58px] items-center gap-3.5 border-t border-dashed border-line px-4 py-2.5 first:border-t-0">
                    <span lang="zh" className="font-[family-name:var(--font-sc)] text-[22px] font-medium">
                      {w.hanzi}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Pinyin text={w.pinyin} className="text-sm font-medium" />
                      <span className="text-[15px] leading-[22px]">{w.meaning_th}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <span className="px-1.5 text-[13px] text-ink-3">ฝึกไม่นับคะแนนควิซ</span>
        </div>
        <FootBar>
          <a href={`/practice/set?cat=${cat}`} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            ฝึกอีกชุด
          </a>
          <Link href={exitHref} className="btn-second flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
            กลับหน้าหมวด
          </Link>
        </FootBar>
      </>
    );
  }

  if (!item) return <Center>กำลังจัดชุดฝึก...</Center>;

  const lastOfRound = pos + 1 >= roundLen;
  const missedSoFar = results.filter((r) => !r.ok).length;
  const mainNextLabel = !lastOfRound ? "ข้อถัดไป" : missedSoFar > 0 ? `ลองข้อที่พลาดอีกครั้ง · ${missedSoFar} ข้อ` : "ดูสรุป";
  const nextLabel = phase === "main" ? mainNextLabel : lastOfRound ? "ดูสรุป" : "ข้อถัดไป";
  const pickedWord = item.kind !== "order" && picked !== null ? item.choices.find((c) => c.id === picked) : undefined;

  return (
    <>
      <Top
        title={`${phase === "retry" ? "ลองอีกครั้ง" : "ฝึก"} · ${KIND_TH[item.kind]}`}
        sub={`หมวด ${cat} · ${meta.name}`}
        exitHref={exitHref}
        count={`ข้อ ${pos + 1} / ${roundLen}`}
      />
      <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-full bg-sand">
        <span className="block h-2.5 rounded-full bg-honey transition-all duration-300" style={{ width: `${((pos + (answered ? 1 : 0)) / roundLen) * 100}%` }} />
      </span>

      <div className="flex flex-1 flex-col gap-4 px-5 pb-5 pt-4">
        {phase === "retry" && <span className="self-start rounded-full bg-sand px-3 py-1 text-[13px] font-semibold leading-5 text-ink-2">ข้อที่พลาดในชุดนี้</span>}
        <h1 className="font-[family-name:var(--font-display)] text-[21px] font-medium leading-[30px]">{ASK[item.kind]}</h1>

        {item.kind === "listen" && (
          <div className="flex items-center gap-3 rounded-[22px] bg-sand-soft px-4 py-3">
            <button
              type="button"
              onClick={play}
              aria-label="ฟังอีกครั้ง"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_#1F4136] active:translate-y-1 active:shadow-none"
            >
              <Speaker />
            </button>
            <span className="flex-1 text-sm text-ink-3">ฟังซ้ำได้</span>
            <div role="group" aria-label="ความเร็วเสียง" className="flex rounded-xl bg-sand p-[3px]">
              {[
                { label: "ช้า", on: slow },
                { label: "ปกติ", on: !slow },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  aria-pressed={s.on}
                  onClick={() => {
                    if (!s.on) setSlow(toggleAudioRate() === 0.75);
                  }}
                  className={`flex min-h-11 min-w-12 items-center justify-center rounded-[9px] px-2 text-sm ${s.on ? "bg-card font-semibold text-ink shadow-[0_1px_0_#E6D7BF]" : "text-ink-2"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {item.kind === "read" && (
          <div className="flex flex-col items-center justify-center gap-1 rounded-3xl border-[1.5px] border-line bg-card px-4 py-6 text-center shadow-[0_4px_0_#E6D7BF]">
            <span lang="zh" className="font-[family-name:var(--font-sc)] text-[64px] font-medium leading-[76px]">
              {item.word.hanzi}
            </span>
            <Pinyin text={item.word.pinyin} className="text-xl font-medium" hideable />
          </div>
        )}

        {item.kind !== "order" && (
          <div className="grid grid-cols-2 gap-2.5">
            {item.choices.map((c, i) => {
              const isAns = c.id === item.word.id;
              const isPicked = c.id === picked;
              const cls = !answered
                ? "border-[1.5px] border-line bg-card shadow-[0_3px_0_#E6D7BF]"
                : isAns
                  ? "border-2 border-bamboo bg-bamboo-soft text-bamboo"
                  : isPicked
                    ? "border-2 border-dashed border-[#A08670] bg-card text-ink-2"
                    : "border-[1.5px] border-line bg-card opacity-50";
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={answered}
                  onClick={() => choose(c.id)}
                  className={`relative flex min-h-[72px] flex-col items-center justify-center gap-0.5 rounded-[18px] p-2.5 text-center font-[family-name:var(--font-display)] font-medium ${c.meaning_th.length > 14 ? "pt-7 text-[15px] leading-[21px]" : "text-lg"} ${cls}`}
                >
                  <span className="absolute left-2.5 top-2 font-[family-name:var(--font-thai)] text-[13px] font-semibold text-ink-3">{KEYS[i]}</span>
                  {c.meaning_th}
                  {answered && isAns && <span className="font-[family-name:var(--font-thai)] text-[13px] font-semibold">✓ ที่ถูก</span>}
                  {answered && isPicked && !isAns && <span className="font-[family-name:var(--font-thai)] text-[13px] font-semibold">✗ คุณเลือก</span>}
                </button>
              );
            })}
          </div>
        )}

        {item.kind === "order" && (
          <>
            <div className="rounded-[18px] bg-sand-soft px-4 py-3 text-[15px] leading-[23px]">
              <span className="text-[13px] font-semibold text-ink-3">ความหมาย</span>
              <br />
              {item.sentence.meaning_th}
            </div>
            <div aria-label="ประโยคที่เรียง" className={`flex min-h-[64px] flex-wrap gap-2 rounded-[18px] border-[1.5px] border-dashed p-2.5 ${checked ? (isRight ? "border-bamboo bg-bamboo-soft" : "border-[#A08670] bg-card") : "border-line-strong bg-card"}`}>
              {placed.map((k) => {
                const t = item.tiles.find((x) => x.key === k)!;
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={checked}
                    onClick={() => setPlaced((p) => p.filter((x) => x !== k))}
                    lang="zh"
                    className="flex min-h-12 min-w-14 items-center justify-center rounded-[14px] border-[1.5px] border-bamboo-line bg-bamboo-soft px-3 font-[family-name:var(--font-sc)] text-[22px]"
                  >
                    {t.text}
                  </button>
                );
              })}
              {placed.length === 0 && <span className="self-center px-1 text-sm text-ink-3">แตะคำด้านล่างตามลำดับ</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {item.tiles.map((t) => {
                const used = placed.includes(t.key);
                return (
                  <button
                    key={t.key}
                    type="button"
                    disabled={used || checked}
                    onClick={() => setPlaced((p) => [...p, t.key])}
                    lang="zh"
                    className={`flex min-h-12 min-w-14 items-center justify-center rounded-[14px] border-[1.5px] border-line bg-card px-3 font-[family-name:var(--font-sc)] text-[22px] ${used ? "opacity-35" : "shadow-[0_3px_0_#E6D7BF]"}`}
                  >
                    {t.text}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* แผ่นเฉลยล่างจอ */}
      {answered ? (
        <section aria-label="เฉลยข้อนี้" className="sticky bottom-0 z-20 flex flex-col gap-2.5 rounded-t-[26px] border-t-[1.5px] border-line bg-sand-soft px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-4">
          <div className="flex items-center gap-2.5">
            <Mascot className="h-10 w-10 shrink-0" mood={isRight ? "celebrate" : "encourage"} />
            <div className="flex flex-col">
              <span className="font-[family-name:var(--font-display)] text-[19px] font-medium leading-[26px]">{isRight ? "ถูกแล้ว" : "ยังไม่ใช่"}</span>
              {!isRight && phase === "main" && <span className="text-[13px] leading-[18px] text-ink-3">ข้อนี้จะกลับมาให้ลองอีกครั้งท้ายชุด</span>}
            </div>
          </div>
          <div className="text-[15px] leading-6">
            {item.kind === "order" ? (
              <>
                <span lang="zh" className="font-[family-name:var(--font-sc)] text-[19px]">
                  {item.sentence.tokens.join("")}
                </span>{" "}
                <Pinyin text={item.sentence.pinyin} className="text-sm font-medium" />
                {item.sentence.focus_th && (
                  <>
                    <br />
                    <span className="text-ink-2">{item.sentence.focus_th}</span>
                  </>
                )}
              </>
            ) : (
              <>
                {item.kind === "listen" ? "คำที่ได้ยินคือ " : "คำนี้คือ "}
                <span lang="zh" className="font-[family-name:var(--font-sc)] text-[19px]">
                  {item.word.hanzi}
                </span>{" "}
                <Pinyin text={item.word.pinyin} className="text-sm font-medium" /> แปลว่า {item.word.meaning_th}
                {!isRight && pickedWord && (
                  <>
                    <br />
                    ที่คุณเลือก {pickedWord.meaning_th} คือ{" "}
                    <span lang="zh" className="font-[family-name:var(--font-sc)] text-[19px]">
                      {pickedWord.hanzi}
                    </span>{" "}
                    <Pinyin text={pickedWord.pinyin} className="text-sm font-medium" />
                  </>
                )}
              </>
            )}
          </div>
          <button type="button" onClick={next} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-[17px]">
            {nextLabel}
          </button>
          {phase === "main" && lastOfRound && missedSoFar > 0 && (
            <button type="button" onClick={() => finish(results)} className="flex min-h-11 items-center justify-center text-[15px] font-semibold text-bamboo">
              ข้ามไปดูสรุป
            </button>
          )}
        </section>
      ) : item.kind === "order" ? (
        <FootBar>
          <button type="button" disabled={placed.length !== item.tiles.length} onClick={checkOrder} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            ตรวจคำตอบ
          </button>
        </FootBar>
      ) : phase === "retry" ? (
        <div className="border-t-[1.5px] border-line bg-card px-5 pb-7 pt-3.5 text-center text-sm text-ink-3">ตัวเลือกสลับลำดับใหม่ · ตอบแล้วเฉลยทันที</div>
      ) : null}
    </>
  );
}

function Top({ title, sub, exitHref, count }: { title?: string; sub?: string; exitHref: string; count?: string }) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper pb-2 pl-2 pr-5 pt-3">
      <Link href={exitHref} aria-label="ปิด" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        {title && <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">{title}</div>}
        {sub && <div className="text-[13px] leading-[18px] text-ink-3">{sub}</div>}
      </div>
      {count && <div className="whitespace-nowrap font-[family-name:var(--font-display)] text-[15px] font-medium">{count}</div>}
    </div>
  );
}

export default function PracticeSetPage() {
  return (
    <Suspense fallback={<Center>กำลังจัดชุดฝึก...</Center>}>
      <PracticeSetFromQuery />
    </Suspense>
  );
}

function PracticeSetFromQuery() {
  const sp = useSearchParams();
  const cat = Number(sp.get("cat")) || 1;
  const skill = sp.get("skill");
  const only = skill === "listen" || skill === "read" || skill === "order" ? skill : null;
  return <PracticeSetInner key={sp.toString()} cat={cat} only={only} />;
}

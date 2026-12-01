"use client";

// ข้อสอบก่อนเรียน — ตามร่างหน้าบ้านของตะวัน (Onboard-Level · Pretest-* · Day1-Done) + สมุดกฎ FE-01 / FE-02 / FE-03
// 20 ข้อ: ส่วนฟัง 10 (วรรณยุกต์เสียง 2 กับ 3 = 5 ข้อ · เสียงม้วนลิ้น = 4 ข้อ · ฟังคำเลือกความหมาย = 1 ข้อ) + ส่วนอ่าน 10 (หมวดละ 2 ข้อ)
// ไม่มีจบก่อนกำหนด · "ไม่รู้" = ไม่ได้ตอบ = ไม่ได้คะแนน (บอลเคาะ 1 ธ.ค.) · ไม่บอกถูกผิดระหว่างทำ ไม่มีเฉลยรายข้อ
// ชุดข้อ "ตายตัว" (เลือกจากคลังคำตามตำแหน่งคงที่ ไม่สุ่ม) → ทุกคนได้ชุดเดียวกัน และใช้ซ้ำเป็นข้อสอบหลังเรียนได้ (FE-01)
//
// ⚠️ ชุดชั่วคราว: คัดอัตโนมัติจากคลังคำที่ทีมตรวจแล้ว (คำ พินอิน คำแปล เสียงจริง) แต่ "การเลือกข้อ" ยังไม่ผ่านทีม
//    ก่อนใช้เก็บข้อมูลทดลองจริง ทีมต้องตรวจ/แทนด้วยชุดที่ออกเอง (สมุดกฎหมวด 14: ทุกข้อต้องติดป้ายจุดที่วัด)
//    เปลี่ยนชุดได้ที่ buildPretestSet() ที่เดียว — หน้าจอไม่ต้องแก้

import type { Word } from "@/lib/supabase";
import { savePretest, type PretestResult } from "@/data/mockData";
import { earCandidates, dayKey, type EarGroup, type EarItem } from "@/lib/foundation";

export const PRE_TOTAL = 20;
export const PRE_MINUTES = 12;

export type PreItem = {
  part: "listen" | "read";
  /** ear = ฟังแล้วเลือกพินอิน (วัดหู) · meaning = เลือกความหมาย */
  kind: "ear" | "meaning";
  group?: EarGroup;
  cat?: number;
  word: Word;
  answer: string;
  choices: string[];
};

const gloss = (th: string) => th.split(/[,/(]/)[0].trim();
const at = <T,>(arr: T[], frac: number): T => arr[Math.min(arr.length - 1, Math.floor(arr.length * frac))];

function earItems(pool: EarItem[], group: EarGroup, leftFracs: number[], rightFracs: number[]): PreItem[] {
  const sorted = [...pool].sort((a, b) => a.word.id - b.word.id);
  const left = sorted.filter((i) => i.answer === i.choices[0]);
  const right = sorted.filter((i) => i.answer === i.choices[1]);
  const pickFrom = (side: EarItem[], other: EarItem[], fracs: number[]) => (side.length ? fracs.map((f) => at(side, f)) : fracs.map((f) => at(other, f)));
  const L = pickFrom(left, right, leftFracs);
  const R = pickFrom(right, left, rightFracs);
  const out: EarItem[] = [];
  for (let k = 0; k < Math.max(L.length, R.length); k++) {
    if (L[k]) out.push(L[k]);
    if (R[k]) out.push(R[k]);
  }
  return out.map((i) => ({ part: "listen", kind: "ear", group, word: i.word, answer: i.answer, choices: [...i.choices] }));
}

/** ข้อเลือกความหมาย 4 ตัวเลือก: ตัวลวงจากหมวดเดียวกัน ตำแหน่งคงที่ ความหมายไม่ซ้ำ · ลำดับตัวเลือกหมุนตาม id ของคำ */
function meaningItem(part: "listen" | "read", w: Word, same: Word[]): PreItem {
  const answer = gloss(w.meaning_th);
  const idx = same.findIndex((x) => x.id === w.id);
  const wrong: string[] = [];
  for (let step = 1; step < same.length && wrong.length < 3; step++) {
    const g = gloss(same[(idx + step * 7) % same.length].meaning_th);
    if (g && g !== answer && !wrong.includes(g)) wrong.push(g);
  }
  const choices = [...wrong];
  choices.splice(w.id % (wrong.length + 1), 0, answer);
  return { part, kind: "meaning", cat: w.category ?? undefined, word: w, answer, choices };
}

/** ชุดข้อสอบก่อนเรียน 20 ข้อ (ตายตัว) จากคลังคำ HSK 1 */
export function buildPretestSet(words: Word[]): PreItem[] {
  const all = [...words].sort((a, b) => a.id - b.id);
  const ear = earCandidates(all);
  const byCat = (c: number) => all.filter((w) => w.category === c && w.meaning_th?.trim());
  const listen: PreItem[] = [
    ...earItems(ear.tone, "tone", [0.15, 0.5, 0.85], [0.3, 0.7]),
    ...earItems(ear.retro, "retro", [0.25, 0.75], [0.25, 0.75]),
  ];
  const c1 = byCat(1).filter((w) => w.audio_path);
  if (c1.length) listen.push(meaningItem("listen", at(c1, 0.5), byCat(1)));
  const read: PreItem[] = [];
  for (const c of [1, 2, 3, 4, 5]) {
    const same = byCat(c);
    if (same.length < 4) continue;
    for (const f of [0.3, 0.7]) read.push(meaningItem("read", at(same, f), same));
  }
  return [...listen, ...read];
}

// ---------- ทำค้างไว้ (กลับมาทำต่อได้ภายในวันเดียวกัน · ข้ามวันต้องเริ่มใหม่) ----------

export type TestKind = "pre" | "post";
const RUN_KEY: Record<TestKind, string> = { pre: "xh_pretest_run_v1", post: "xh_posttest_run_v1" };
const POST_KEY = "xh_posttest_v1";
/** คำตอบรายข้อ: ตัวเลือกที่กด · null = กด "ไม่รู้" */
export type PreRun = { day: string; startedAt: number; answers: (string | null)[] };

export function loadRun(kind: TestKind): PreRun | null {
  try {
    const raw = window.localStorage.getItem(RUN_KEY[kind]);
    return raw ? (JSON.parse(raw) as PreRun) : null;
  } catch {
    return null;
  }
}

export function saveRun(kind: TestKind, r: PreRun): void {
  try {
    window.localStorage.setItem(RUN_KEY[kind], JSON.stringify(r));
  } catch {
    /* เก็บไม่ได้ — ทำต่อได้จนปิดหน้า */
  }
}

export function clearRun(kind: TestKind): void {
  try {
    window.localStorage.removeItem(RUN_KEY[kind]);
  } catch {
    /* ไม่เป็นไร */
  }
}

export const isToday = (r: PreRun, now: number) => r.day === dayKey(now);

// ---------- ตรวจ ----------

const pct = (got: number, total: number) => (total ? Math.round((got / total) * 100) : 0);

export function gradePretestRun(items: PreItem[], answers: (string | null)[], startedAt: number, now: number, kind: TestKind = "pre"): PretestResult {
  const ok = items.map((it, i) => answers[i] === it.answer);
  const count = (f: (it: PreItem) => boolean) => ({ total: items.filter(f).length, got: items.filter((it, i) => f(it) && ok[i]).length });
  const L = count((it) => it.part === "listen");
  const R = count((it) => it.part === "read");
  const focus = Object.fromEntries(
    (["tone", "retro"] as EarGroup[]).map((g) => {
      const c = count((it) => it.group === g);
      return [g, [c.total - c.got, c.total]];
    }),
  ) as Record<EarGroup, [number, number]>;
  const skipCats = [1, 2, 3, 4, 5].filter((c) => {
    const x = count((it) => it.part === "read" && it.cat === c);
    return x.total > 0 && x.got === x.total;
  });
  const cats = Object.fromEntries(
    [1, 2, 3, 4, 5].map((c) => {
      const x = count((it) => it.cat === c);
      return [c, [x.got, x.total]];
    }),
  ) as Record<number, [number, number]>;
  const listening = pct(L.got, L.total);
  const reading = pct(R.got, R.total);
  const r: PretestResult = {
    ts: now,
    // ชุดนี้วัด 2 ส่วน (ฟัง · อ่าน) — ช่อง vocab/sentence คงไว้ให้โค้ดเดิมที่อ่าน 4 ทักษะไม่พัง (ใส่ค่าเดียวกับอ่าน)
    skills: { vocab: reading, listening, reading, sentence: reading },
    correct: L.got + R.got,
    total: items.length,
    v: 2,
    focus,
    skipCats,
    cats,
    ms: now - startedAt,
  };
  if (kind === "pre") savePretest(r);
  else {
    try {
      window.localStorage.setItem(POST_KEY, JSON.stringify(r));
    } catch {
      /* เก็บไม่ได้ — ยังเห็นผลในรอบนี้ */
    }
  }
  clearRun(kind);
  return r;
}

// ---------- คำถามแรกเข้า (Onboard-Level · FE-22) — คำตอบไม่เปลี่ยนแผน (FE-10) ----------

const LEVEL_KEY = "xh_self_level";
export const LEVELS = [
  { id: "cant_read", label: "ยังอ่านตัวจีนไม่ออกเลย" },
  { id: "some_basics", label: "ทักทาย นับเลขได้บ้าง หรือเคยเรียนพินอิน" },
  { id: "studied", label: "เคยเรียนจริงจัง หรือเคยสอบ HSK" },
  { id: "unsure", label: "ไม่แน่ใจ" },
] as const;
export type LevelId = (typeof LEVELS)[number]["id"];

export function loadLevel(): LevelId | null {
  try {
    return (window.localStorage.getItem(LEVEL_KEY) as LevelId | null) ?? null;
  } catch {
    return null;
  }
}

export function saveLevel(id: LevelId): void {
  try {
    window.localStorage.setItem(LEVEL_KEY, id);
  } catch {
    /* ไม่เป็นไร */
  }
}

// ---------- ข้อสอบหลังเรียน (FE-01: ชุดเดียวกับก่อนเรียน · FE-15: เปิดเมื่อผ่านควิซครบ 5 หมวด หรือครบ 10 วันนับจากข้อสอบก่อนเรียน · ทำได้ครั้งเดียว) ----------

export const POST_AFTER_DAYS = 10;

export function loadPosttest(): PretestResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(POST_KEY);
    return raw ? (JSON.parse(raw) as PretestResult) : null;
  } catch {
    return null;
  }
}

/** ข้อสอบหลังเรียนเปิดหรือยัง · daysLeft = อีกกี่วันจะครบ 10 วัน (0 = ครบแล้ว) */
export function posttestGate(pre: PretestResult | null, passedCats: number, now: number): { open: boolean; daysLeft: number } {
  if (!pre) return { open: false, daysLeft: POST_AFTER_DAYS };
  const days = Math.floor((now - pre.ts) / 86_400_000);
  const daysLeft = Math.max(0, POST_AFTER_DAYS - days);
  return { open: passedCats >= 5 || daysLeft === 0, daysLeft };
}

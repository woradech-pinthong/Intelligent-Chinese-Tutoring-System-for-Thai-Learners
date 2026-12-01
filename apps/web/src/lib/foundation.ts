"use client";

// ปูพื้นฐานเสียง (เล่ม 0) — ตามร่างหน้าบ้านของตะวัน 8 จอ (Foundation-*) · เก็บในเครื่องผู้เรียน
// 4 ด่าน: ด่าน 1–3 เป็นบทเรียน ไม่มีสอบ · ด่าน 4 ฝึกหูแยกคู่เสียง เป็นด่านเดียวที่วัดผล
// เกณฑ์ผ่าน: แยกได้ 80% ทั้ง 2 กลุ่ม (วรรณยุกต์เสียง 2 กับ 3 · เสียงม้วนลิ้น zh ch sh) — คิดจาก 10 ข้อล่าสุดของแต่ละกลุ่ม
// ฝึกครบ 3 วันยังไม่ถึงเกณฑ์ → ไปเรียนหมวด 1 ก่อนได้ แล้วฝึกหูแทรกวันละ 5 ข้อ (สมุดกฎ PA-08)
// ใครต้องปูพื้นฐานก่อน: ผลฟังของข้อสอบก่อนเรียนต่ำกว่า 40% (FE-02) · 40–59% แนะนำ · 60% ขึ้นไปไม่บังคับ
//
// ข้อฝึกหูสร้างจากคลังคำ HSK 1 ที่มีไฟล์เสียงจริง (คำพยางค์เดียว): เปิดเสียงคำ 1 คำ ให้เลือกพินอิน 2 แบบ
//   กลุ่มวรรณยุกต์ = คำเสียง 2 หรือ 3 · ตัวเลือกคือพยางค์เดียวกันเสียง 2 กับเสียง 3
//   กลุ่มม้วนลิ้น  = คำที่ขึ้นต้น zh ch sh z c s · ตัวเลือกคือแบบม้วนลิ้นกับแบบลิ้นแบน
// ⚠️ ชุดข้อมาจากการคัดอัตโนมัติ ทีมยังไม่ได้ฟังยืนยันทีละคำ (สมุดกฎ PR-05)

import type { Word } from "@/lib/supabase";
import { loadPretest } from "@/data/mockData";
import { shuffle } from "@/lib/random";
import { markTone, toNumbered, type Tone } from "@/lib/thai-l1-rules";

export type EarGroup = "tone" | "retro";
export const EAR_GROUPS: EarGroup[] = ["tone", "retro"];
export const EAR_PASS = 80; // เกณฑ์ผ่าน (%)
export const EAR_SET = 20; // 1 ชุด
export const EAR_MINI = 5; // ฝึกแทรกรายวัน (หลังไปเรียนหมวด 1 ก่อน)
export const EAR_WINDOW = 10; // คิด % จากกี่ข้อล่าสุดของแต่ละกลุ่ม
export const STUCK_DAYS = 3;
export const TONE_PARTS = 4; // ด่าน 3 มี 4 ตอน

export const STAGES = [
  { id: 1, title: "กติกาภาษา", parts: 1, time: "30 วินาที" },
  { id: 2, title: "พินอินเทียบเสียงไทย", parts: 2, time: "1 นาที" },
  { id: 3, title: "วรรณยุกต์", parts: TONE_PARTS, time: "4 ตอน" },
] as const;

type DayLog = { day: string; tone: [number, number]; retro: [number, number]; ms?: number };

export type FoundationState = {
  /** จำนวนตอนที่อ่านจบของด่าน 1–3 */
  parts: Record<number, number>;
  /** ผลถูก/ผิดล่าสุดของแต่ละกลุ่ม (ไม่เกิน EAR_WINDOW ข้อ) */
  recent: Record<EarGroup, boolean[]>;
  /** สรุปรายวันที่ฝึกหู [ถูก, ทั้งหมด] */
  days: DayLog[];
  passedAt?: number;
  /** กด "ไปเรียนหมวด 1" หลังฝึกครบ 3 วันยังไม่ถึงเกณฑ์ */
  released?: boolean;
};

const KEY = "xh_foundation_v1";
const EMPTY: FoundationState = { parts: {}, recent: { tone: [], retro: [] }, days: [] };

export function loadFoundation(): FoundationState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const s = JSON.parse(raw) as Partial<FoundationState>;
    return {
      parts: s.parts ?? {},
      recent: { tone: s.recent?.tone ?? [], retro: s.recent?.retro ?? [] },
      days: s.days ?? [],
      passedAt: s.passedAt,
      released: s.released,
    };
  } catch {
    return EMPTY;
  }
}

function save(s: FoundationState): FoundationState {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* เก็บไม่ได้ (ปิด site data) — รอบนี้ยังใช้ได้ แค่ไม่จำข้ามวัน */
  }
  return s;
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** อ่านจบ 1 ตอนของด่าน (1–3) */
export function markPart(stage: number, part: number): FoundationState {
  const s = loadFoundation();
  if ((s.parts[stage] ?? 0) >= part) return s;
  return save({ ...s, parts: { ...s.parts, [stage]: part } });
}

/** บันทึกคำตอบข้อฝึกหู 1 ข้อ */
export function recordEar(group: EarGroup, ok: boolean, now: number): FoundationState {
  const s = loadFoundation();
  const recent = { ...s.recent, [group]: [...s.recent[group], ok].slice(-EAR_WINDOW) };
  const today = dayKey(now);
  const days = s.days.map((d) => ({ ...d }));
  let d = days.find((x) => x.day === today);
  if (!d) {
    d = { day: today, tone: [0, 0], retro: [0, 0] };
    days.push(d);
  }
  d[group] = [d[group][0] + (ok ? 1 : 0), d[group][1] + 1];
  return save({ ...s, recent, days });
}

/** จบชุดฝึกหู: บวกเวลาที่ใช้ + ตัดสินว่าผ่านหรือยัง (ผ่านแล้วผ่านเลย) */
export function finishEarSet(ms: number, now: number): FoundationState {
  const s = loadFoundation();
  const today = dayKey(now);
  const days = s.days.map((d) => (d.day === today ? { ...d, ms: (d.ms ?? 0) + ms } : d));
  const passed = EAR_GROUPS.every((g) => groupReached(s, g));
  return save({ ...s, days, passedAt: s.passedAt ?? (passed ? now : undefined) });
}

export function releaseToCategory(): FoundationState {
  return save({ ...loadFoundation(), released: true });
}

/** % ของกลุ่ม จากข้อล่าสุด (ยังไม่เคยทำ = null) */
export function groupPct(s: FoundationState, g: EarGroup): number | null {
  const r = s.recent[g];
  return r.length ? Math.round((r.filter(Boolean).length / r.length) * 100) : null;
}

export function groupReached(s: FoundationState, g: EarGroup): boolean {
  return s.recent[g].length >= EAR_WINDOW && (groupPct(s, g) ?? 0) >= EAR_PASS;
}

/** % ของกลุ่มในวันแรกที่ฝึก (ใช้เทียบ "วันแรก → วันนี้") */
export function firstDayPct(s: FoundationState, g: EarGroup): number | null {
  const d = s.days.find((x) => x[g][1] > 0);
  return d ? Math.round((d[g][0] / d[g][1]) * 100) : null;
}

export function earDays(s: FoundationState): number {
  return s.days.length;
}

export function earDoneToday(s: FoundationState, now: number): number {
  const d = s.days.find((x) => x.day === dayKey(now));
  return d ? d.tone[1] + d.retro[1] : 0;
}

export function lessonsDone(s: FoundationState): boolean {
  return STAGES.every((st) => (s.parts[st.id] ?? 0) >= st.parts);
}

/** ด่านบทเรียนถัดไปที่ยังอ่านไม่จบ (จบหมดแล้ว = null) */
export function nextStage(s: FoundationState): (typeof STAGES)[number] | null {
  return STAGES.find((st) => (s.parts[st.id] ?? 0) < st.parts) ?? null;
}

export function started(s: FoundationState): boolean {
  return Object.keys(s.parts).length > 0 || s.days.length > 0;
}

/** ฝึกครบ 3 วันแล้วยังไม่ถึงเกณฑ์ และยังไม่ได้เลือกไปเรียนหมวด 1 */
export function isStuck(s: FoundationState): boolean {
  return !s.passedAt && !s.released && s.days.length >= STUCK_DAYS;
}

export type Gate = "required" | "recommended" | "none";

/**
 * ต้องปูพื้นฐานเสียงก่อนไหม (FE-02) — ดูผลฟังของข้อสอบก่อนเรียน
 * คนที่เรียนคำไปแล้วก่อนมีกติกานี้ไม่ถูกล็อกย้อนหลัง (hasLearned)
 */
export function foundationGate(s: FoundationState, hasLearned: boolean): Gate {
  if (s.passedAt) return "none";
  const listening = loadPretest()?.skills.listening;
  if (listening === undefined) return "none";
  if (listening < 40) return s.released || hasLearned ? "recommended" : "required";
  return listening < 60 ? "recommended" : "none";
}

// ---------- ข้อฝึกหู ----------

export type EarItem = {
  group: EarGroup;
  word: Word;
  answer: string; // พินอินที่ได้ยิน (ตัวเล็ก มีวรรณยุกต์)
  other: string; // ตัวลวง
  choices: [string, string]; // ลำดับคงที่: เสียง 2 ก่อนเสียง 3 · ม้วนลิ้นก่อนลิ้นแบน
};

const FLAT: Record<string, string> = { zh: "z", ch: "c", sh: "s" };
const RETRO: Record<string, string> = { z: "zh", c: "ch", s: "sh" };
// เสียงท้ายที่ต่อกับ zh ch sh z c s ได้ครบทุกตัว — กันตัวลวงที่ไม่มีพยางค์จริง
const SAFE_FINALS = new Set(["a", "e", "i", "u", "ai", "ao", "an", "ang", "en", "eng", "ou", "uo", "ui", "uan", "un"]);

/** ข้อฝึกหูทั้งหมดที่สร้างได้จากคลังคำ แยก 2 กลุ่ม (เกมแยกเสียงเร็วใช้กองวรรณยุกต์ด้วย) */
export function earCandidates(words: Word[]): Record<EarGroup, EarItem[]> {
  const out: Record<EarGroup, EarItem[]> = { tone: [], retro: [] };
  const seen = new Set<string>();
  for (const w of words) {
    if (!w.audio_path) continue;
    const syl = toNumbered(w.pinyin);
    if (syl.length !== 1) continue;
    const s = syl[0];
    const self = markTone(s.base, s.tone);
    if (seen.has(self)) continue; // คำพ้องเสียง (是 กับ 事) เอาคำเดียว
    seen.add(self);
    if (s.tone === 2 || s.tone === 3) {
      const t2 = markTone(s.base, 2);
      const t3 = markTone(s.base, 3);
      out.tone.push({ group: "tone", word: w, answer: self, other: s.tone === 2 ? t3 : t2, choices: [t2, t3] });
    }
    const flat = FLAT[s.initial];
    const retro = RETRO[s.initial];
    if ((flat || retro) && SAFE_FINALS.has(s.final)) {
      const r = markTone((retro ?? s.initial) + s.final, s.tone as Tone);
      const f = markTone((flat ?? s.initial) + s.final, s.tone as Tone);
      out.retro.push({ group: "retro", word: w, answer: self, other: self === r ? f : r, choices: [r, f] });
    }
  }
  return out;
}

/** หยิบ n ข้อจากกอง ให้คำตอบ 2 ฝั่งพอ ๆ กัน (เสียง 2/3 · ม้วน/แบน) · กองเล็กกว่า n = วนซ้ำ */
function pick(pool: EarItem[], n: number): EarItem[] {
  if (!pool.length || n <= 0) return [];
  const left = shuffle(pool.filter((i) => i.answer === i.choices[0]));
  const right = shuffle(pool.filter((i) => i.answer === i.choices[1]));
  const out: EarItem[] = [];
  for (let k = 0; out.length < n; k++) {
    const side = k % 2 === 0 ? left : right;
    const alt = k % 2 === 0 ? right : left;
    const src = side.length ? side : alt;
    out.push(src[Math.floor(k / 2) % src.length]);
  }
  return out;
}

/** สร้างชุดฝึกหู n ข้อ — ครึ่งละกลุ่ม (ชุด 5 ข้อ: กลุ่มที่อ่อนกว่าได้ 3 ข้อ) สลับลำดับ ไม่ให้คำเดิมติดกัน */
export function buildEarSet(words: Word[], n: number, s: FoundationState): EarItem[] {
  const c = earCandidates(words);
  const weakFirst = [...EAR_GROUPS].sort((a, b) => (groupPct(s, a) ?? 0) - (groupPct(s, b) ?? 0));
  const items = [...pick(c[weakFirst[0]], Math.ceil(n / 2)), ...pick(c[weakFirst[1]], Math.floor(n / 2))];
  const set = shuffle(items);
  for (let k = 1; k < set.length; k++) {
    if (set[k].word.id !== set[k - 1].word.id) continue;
    const j = set.findIndex((x, i) => i > k && x.word.id !== set[k - 1].word.id);
    if (j > 0) [set[k], set[j]] = [set[j], set[k]];
  }
  return set;
}

// ---------- คำอธิบายเสียง (ถ้อยคำจากร่างของตะวัน) ----------

export const TONE_HINT: Record<number, string> = {
  1: "เสียงสูงราบ ลากยาวเสมอกัน",
  2: "ลากขึ้นเส้นเดียว ชัน ๆ ไม่มีจุดกด",
  3: "กดลงก่อน แล้วค่อยขึ้น",
  4: "ตกลงห้วน ๆ สั้น หนักแน่น",
};

/** คำอธิบายของพินอิน 1 ตัวเลือกในข้อฝึกหู */
export function earHint(group: EarGroup, pinyin: string): string {
  const s = toNumbered(pinyin)[0];
  if (!s) return "";
  if (group === "tone") return `เสียง ${s.tone} ${TONE_HINT[s.tone] ?? ""}`;
  if (FLAT[s.initial]) return "ม้วนปลายลิ้นขึ้นไปแตะเพดานด้านหลัง";
  return s.initial === "s" ? "ปลายลิ้นอยู่หลังฟันล่างเหมือน ส ไทย" : "ลิ้นแบน ปลายลิ้นอยู่หลังฟันล่าง";
}

export const GROUP_CHIP: Record<EarGroup, string> = { tone: "วรรณยุกต์", retro: "เสียงม้วนลิ้น" };

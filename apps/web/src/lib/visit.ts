"use client";

// วันที่เข้าใช้ + สิ่งที่ทำวันนี้ — ใช้กับจอ "กลับมาหลังหายไป" (Home-Back · สมุดกฎ FE-08) และจอ "วันนี้ครบแล้ว" (Day-Done)
// FE-08: จอกลับมาหลังหายไปขึ้นเมื่อไม่ได้เข้า 3 วันขึ้นไป · วันนั้นทวนไม่เกิน 30 คำ ที่เหลือยกไปวันถัดไป

import { loadCards } from "@/lib/fsrs";
import { learnedToday } from "@/lib/daily";
import { dayKey } from "@/lib/foundation";

export const AWAY_DAYS = 3;
export const COMEBACK_REVIEW_MAX = 30;

const KEY = "xh_visit_v1";
type Visit = { last: string; away?: { day: string; days: number } };

const DAY = 86_400_000;
const toTs = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

/**
 * บันทึกว่าวันนี้เข้าใช้ แล้วคืน "จำนวนวันที่หายไป" ของการกลับมาครั้งนี้ (0 = ไม่ได้หายไปถึง 3 วัน)
 * ค่านี้คงอยู่ทั้งวันที่กลับมา (เปิดหน้าใหม่ในวันเดียวกันยังเห็นจอกลับมา)
 */
export function touchVisit(now: number): number {
  const today = dayKey(now);
  let v: Visit | null = null;
  try {
    v = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Visit | null;
  } catch {
    v = null;
  }
  if (v?.last === today) return v.away?.day === today ? v.away.days : 0;
  const missed = v ? Math.round((toTs(today) - toTs(v.last)) / DAY) - 1 : 0;
  const next: Visit = { last: today, away: missed >= AWAY_DAYS ? { day: today, days: missed } : undefined };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ไม่เป็นไร */
  }
  return next.away?.days ?? 0;
}

/** คำที่ทวนวันนี้ (ไม่นับคำใหม่ที่เพิ่งเรียนวันนี้) */
export function reviewedTodayCount(now: number): number {
  const today = dayKey(now);
  const fresh = new Set(learnedToday());
  return Object.entries(loadCards()).filter(([id, c]) => !fresh.has(Number(id)) && c.last_review && dayKey(new Date(c.last_review).getTime()) === today).length;
}

/** คำที่จะถึงกำหนดทวนภายในสิ้นวันพรุ่งนี้ */
export function dueByTomorrow(now: number): number {
  const d = new Date(now);
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
  return Object.values(loadCards()).filter((c) => new Date(c.due).getTime() < end).length;
}

"use client";

// สถิติเกม (เก็บในเครื่องผู้เรียน) — ตามร่างหน้าบ้านของตะวัน Game-Menu / Game-Match / Game-Speed / Game-Done
// สมุดกฎ FE-16: เกมจับคู่ 4 คู่ — ไม่พลาด 3 ดาว · พลาด 1–2 ครั้ง 2 ดาว · พลาด 3 ครั้งขึ้นไป 1 ดาว · สถิติ = เวลาที่จับครบเร็วที่สุด
// สมุดกฎ FE-17: เกมแยกเสียงเร็ว — รอบละ 2 นาที ข้อละ 3 วินาที ไม่มีดาว · สถิติ = จำนวนข้อถูกมากที่สุดในหนึ่งรอบ
// สมุดกฎ FE-18: กดจบเกมก่อนครบ — ไม่คิดดาวและสถิติ (คำตอบรายข้อยังถูกบันทึก)

import { loadOutbox } from "@/lib/attempts-outbox";
import { groupPct, type FoundationState } from "@/lib/foundation";

export const SPEED_MS = 120_000;
export const SPEED_ITEM_MS = 3_000;
export const MATCH_PAIRS = 4;

export type GameStats = {
  speedBest?: number; // ข้อถูกมากที่สุดใน 1 รอบ
  speedLast?: number;
  matchBestMs?: number; // เวลาจับครบเร็วที่สุด
  matchLastMs?: number;
  matchStars?: number; // ดาวมากที่สุดที่เคยได้
};

const KEY = "xh_game_stats_v1";

export function loadGameStats(): GameStats {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as GameStats;
  } catch {
    return {};
  }
}

function save(s: GameStats) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* เก็บไม่ได้ — รอบนี้ยังเห็นผล แค่ไม่จำข้ามรอบ */
  }
}

export function starsFor(mistakes: number): number {
  return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}

/** จบเกมแยกเสียงเร็วครบเวลา → คืนสถิติก่อนหน้าไว้เทียบ */
export function saveSpeedResult(correct: number): { prevBest?: number; prevLast?: number; isNew: boolean } {
  const s = loadGameStats();
  const isNew = correct > (s.speedBest ?? 0);
  save({ ...s, speedBest: Math.max(correct, s.speedBest ?? 0), speedLast: correct });
  return { prevBest: s.speedBest, prevLast: s.speedLast, isNew };
}

/** จับคู่ครบ 4 คู่ → คืนสถิติก่อนหน้าไว้เทียบ */
export function saveMatchResult(ms: number, mistakes: number): { prevBestMs?: number; prevLastMs?: number; isNew: boolean; stars: number } {
  const s = loadGameStats();
  const stars = starsFor(mistakes);
  const isNew = s.matchBestMs === undefined || ms < s.matchBestMs;
  save({ ...s, matchBestMs: isNew ? ms : s.matchBestMs, matchLastMs: ms, matchStars: Math.max(stars, s.matchStars ?? 0) });
  return { prevBestMs: s.matchBestMs, prevLastMs: s.matchLastMs, isNew, stars };
}

export function clock(ms: number): string {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** ข้อแยกเสียงที่ตอบผิดใน 2 วันล่าสุด (จากคำตอบรายข้อที่จดไว้) */
export function recentEarMisses(now: number): number {
  const since = now - 2 * 86_400_000;
  return loadOutbox().filter((e) => e.generator === "ear_game" && e.is_correct === false && Date.parse(e.answered_at) >= since).length;
}

/** เกมที่ระบบเลือกให้: หูยังแยกเสียง 2/3 ไม่ถึงเกณฑ์ หรือเพิ่งพลาดข้อแยกเสียง → แยกเสียงเร็ว · นอกนั้น → จับคู่ (ถ้ามีคำพอ) */
export function recommendedGame(found: FoundationState, misses: number, canMatch: boolean): "speed" | "match" {
  if (!canMatch) return "speed";
  const tone = groupPct(found, "tone");
  return misses > 0 || (tone !== null && tone < 80) ? "speed" : "match";
}

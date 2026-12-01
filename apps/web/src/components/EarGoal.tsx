// แถบความแม่นของหู 2 กลุ่ม + ขีดเกณฑ์ 80% — ใช้ทุกจอของปูพื้นฐานเสียง (ร่างตะวัน: Foundation-Ear / DayDone / Stuck / Pass / Done)

import { EAR_GROUPS, EAR_PASS, groupPct, groupReached, type EarGroup, type FoundationState } from "@/lib/foundation";

export function GroupLabel({ group, short = false }: { group: EarGroup; short?: boolean }) {
  if (group === "tone")
    return (
      <span>
        วรรณยุกต์ เสียง <b className="font-semibold text-tone2">2</b> กับ <b className="font-semibold text-tone3">3</b>
      </span>
    );
  return <span>เสียงม้วนลิ้น{short ? "" : " zh ch sh"}</span>;
}

export function GoalBar({ pct }: { pct: number }) {
  return (
    <span className="relative block h-2.5 rounded-[5px] bg-sand" role="img" aria-label={`แยกได้ ${pct}% เกณฑ์ ${EAR_PASS}%`}>
      <span className="block h-2.5 rounded-[5px] bg-honey" style={{ width: `${pct}%` }} />
      <span className="absolute -bottom-1 -top-1 w-0.5 bg-ink" style={{ left: `${EAR_PASS}%` }} />
    </span>
  );
}

/** 2 แถว (วรรณยุกต์ · ม้วนลิ้น) · mark: แสดงคำว่าถึงเกณฑ์/ติ๊กถูกเมื่อกลุ่มนั้นถึง 80% */
export function EarGoals({ state, mark = "none", short = false }: { state: FoundationState; mark?: "none" | "text" | "tick"; short?: boolean }) {
  return (
    <>
      {EAR_GROUPS.map((g) => {
        const pct = groupPct(state, g);
        const ok = mark !== "none" && groupReached(state, g);
        return (
          <span key={g} className="flex flex-col gap-2">
            <span className="flex items-baseline justify-between gap-2.5 text-[15px] leading-[22px]">
              <GroupLabel group={g} short={short} />
              <b className={`whitespace-nowrap font-[family-name:var(--font-display)] font-medium ${ok ? "text-bamboo" : ""} ${pct === null ? "text-sm font-normal text-ink-3" : ""}`}>
                {pct === null ? "ยังไม่เริ่ม" : `${pct}%${ok ? (mark === "text" ? " · ถึงเกณฑ์แล้ว" : " ✓") : ""}`}
              </b>
            </span>
            <GoalBar pct={pct ?? 0} />
          </span>
        );
      })}
    </>
  );
}

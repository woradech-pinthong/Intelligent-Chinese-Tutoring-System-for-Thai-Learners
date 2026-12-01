// ชิ้นส่วนที่เกมใช้ร่วมกัน — ตามร่างหน้าบ้านของตะวัน (Game-Match / Game-Speed / Game-Done)

import Link from "next/link";

export function Stars({ n, size = 34 }: { n: number; size?: number }) {
  return (
    <span role="img" aria-label={`ได้ ${n} จาก 3 ดาว`} className="flex items-center gap-1">
      {[1, 2, 3].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z"
            fill={i <= n ? "#D9A441" : "#F3E7D3"}
            stroke={i <= n ? "#B5852B" : "#E6D7BF"}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}

export function Combo({ n }: { n: number }) {
  if (n < 2) return null;
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-bamboo-soft px-3 py-1 text-[13px] font-semibold leading-5 text-bamboo">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13 2L5 14h5l-1 8 8-12h-5z" />
      </svg>
      ถูกติดกัน {n} ครั้ง
    </span>
  );
}

export function Tile({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-0.5 rounded-[18px] px-1 py-3 text-center ${strong ? "bg-bamboo-soft" : "border-[1.5px] border-line bg-card"}`}>
      <span className="text-[13px] leading-[18px] text-ink-3">{label}</span>
      <b className={`font-[family-name:var(--font-display)] text-[22px] font-medium leading-[30px] ${strong ? "text-bamboo" : ""}`}>{value}</b>
    </div>
  );
}

/** หัวจอเกม: กากบาทออก + ชื่อเกม 2 บรรทัด + ของมุมขวา (นาฬิกา) */
export function GameTop({ title, sub, exitHref, right }: { title: string; sub: React.ReactNode; exitHref: string; right?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-2 pb-2 pt-3">
      <Link href={exitHref} aria-label="ออกจากเกม" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-sand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">{title}</div>
        <div className="text-[13px] leading-[18px] text-ink-3">{sub}</div>
      </div>
      <div className="pr-3">{right}</div>
    </div>
  );
}

/** แถบล่างของเกม: หมายเหตุซ้าย + ปุ่มจบเกมขวา */
export function GameFoot({ note, onEnd }: { note: string; onEnd: () => void }) {
  return (
    <div className="sticky bottom-0 z-20 flex items-center justify-between border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),14px)] pt-2.5">
      <span className="text-sm text-ink-3">{note}</span>
      <button type="button" onClick={onEnd} className="flex min-h-11 items-center text-[15px] font-semibold text-bamboo">
        จบเกม
      </button>
    </div>
  );
}

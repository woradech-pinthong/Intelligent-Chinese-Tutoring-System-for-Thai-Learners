// แถบความคืบหน้า — เดิมก๊อปโค้ดเดียวกันอยู่ 7 ที่แล้วเริ่มเพี้ยนกัน (สูงไม่เท่า สีไม่เท่า) รวมไว้ที่เดียว
// ใช้ได้ทุกระดับ (Foundation / HSK 1 / HSK 2) — ต่างกันแค่ค่าที่ส่งเข้ามา

// ร่างตะวัน (1 ธ.ค. 2569): แถบความคืบหน้าใช้ทองน้ำผึ้งบนรางสีทราย สีเรียบ ไม่ไล่สี · เสร็จ/ผ่าน = เขียวไผ่
const TONES = {
  ocean: "bg-honey",
  correct: "bg-bamboo",
  star: "bg-honey",
} as const;

const SIZES = { sm: "h-1.5", md: "h-2", lg: "h-2.5" } as const;

export function ProgressBar({
  value,
  max = 100,
  tone = "ocean",
  size = "md",
  className = "",
  label,
}: {
  value: number;
  max?: number;
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
  className?: string;
  /** ข้อความบอกความหมายให้ screen reader (ถ้าไม่ส่ง จะอ่านเป็นเปอร์เซ็นต์เฉย ๆ) */
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`w-full overflow-hidden rounded-full bg-sand ${SIZES[size]} ${className}`}
    >
      <div className={`${SIZES[size]} rounded-full transition-all duration-500 ${TONES[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

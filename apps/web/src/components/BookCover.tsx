// ปกเล่ม — ในร่างของตะวัน 1 หมวด = หนังสือ 1 เล่ม (หน้าวันนี้: อ่านต่อ + ชั้นหนังสือ · หน้าหมวด: หน้าปก + สารบัญ)
// เล่ม 0 = ปูพื้นฐานเสียง · เล่ม 1–5 = 5 หมวดของ HSK 1 · สีปกหม่นทั้งหมด (สีสดสงวนไว้ให้วรรณยุกต์)
// เล่มที่กำลังอ่านมีกรอบเขียวกับริบบิ้นทอง · เล่มที่ผ่านแล้วมีวงกลมติ๊กถูก

export const BOOKS: Record<number, { label: string; hanzi: string; cover: string }> = {
  0: { label: "พื้นฐาน", hanzi: "音", cover: "bg-book-0" },
  1: { label: "หมวด 1", hanzi: "你", cover: "bg-book-1" },
  2: { label: "หมวด 2", hanzi: "数", cover: "bg-book-2" },
  3: { label: "หมวด 3", hanzi: "吃", cover: "bg-book-3" },
  4: { label: "หมวด 4", hanzi: "学", cover: "bg-book-4" },
  5: { label: "หมวด 5", hanzi: "行", cover: "bg-book-5" },
};

const SIZES = {
  sm: { box: "h-[92px] w-[68px]", hanzi: "text-[30px] leading-[38px]", rib: "right-3 h-[30px] w-[11px]" },
  md: { box: "h-[104px] w-[76px]", hanzi: "text-[40px] leading-[48px]", rib: "right-3 h-[30px] w-[11px]" },
  lg: { box: "h-[150px] w-[110px]", hanzi: "text-[56px] leading-[64px]", rib: "right-4 h-[38px] w-[13px]" },
} as const;

export function BookCover({
  book,
  size = "sm",
  reading = false,
  outlined = false,
  passed = false,
  className = "",
}: {
  book: number;
  size?: keyof typeof SIZES;
  /** เล่มที่กำลังอ่าน — ริบบิ้นทอง */
  reading?: boolean;
  /** กรอบเขียวรอบปก (ใช้บนชั้นหนังสือ ให้เห็นว่าเล่มไหนคือเล่มที่อ่านอยู่) */
  outlined?: boolean;
  /** ผ่านแล้ว — วงกลมติ๊กถูกมุมขวาล่าง */
  passed?: boolean;
  className?: string;
}) {
  const b = BOOKS[book] ?? BOOKS[1];
  const s = SIZES[size];
  return (
    <span
      className={`relative flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-[5px_12px_12px_5px] text-ink shadow-[inset_7px_0_0_rgba(62,42,30,.10),0_3px_0_#E6D7BF] ${b.cover} ${s.box} ${
        outlined ? "outline outline-2 outline-offset-[3px] outline-bamboo" : ""
      } ${className}`}
    >
      <span className="text-[13px] font-semibold leading-4">{b.label}</span>
      <span lang="zh" className={`font-[family-name:var(--font-sc)] font-bold ${s.hanzi}`}>
        {b.hanzi}
      </span>
      {reading && (
        <span
          aria-hidden="true"
          className={`absolute -top-[3px] bg-honey [clip-path:polygon(0_0,100%_0,100%_100%,50%_76%,0_100%)] ${s.rib}`}
        />
      )}
      {passed && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1.5 -right-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-paper bg-bamboo text-on-bamboo"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
      )}
    </span>
  );
}

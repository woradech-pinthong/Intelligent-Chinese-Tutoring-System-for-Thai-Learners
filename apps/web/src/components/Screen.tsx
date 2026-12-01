// โครงจอชั้นใน (จอที่ไม่ใช่ 4 แท็บหลัก) — ตามร่างหน้าบ้านของตะวัน
//   TopBar  = แถบบน: มุมซ้ายคือทางออก (กติกาจัดจอข้อ 2) ลูกศรย้อนเมื่อแค่ดู · กากบาทเมื่อกำลังทำข้อ
//   FootBar = แถบล่างติดจอ: ปุ่มหลักสีเขียวปุ่มเดียว อยู่ในระยะนิ้วโป้ง (กติกาจัดจอข้อ 1)
// จอที่ใช้ 2 ตัวนี้ต้องอยู่ในรายการ OWN_CHROME ของ AppShell (AppShell จะไม่วางหัว 星航 กับเมนูล่างซ้อน)

import Link from "next/link";

export function TopBar({
  title,
  backHref,
  backLabel = "ย้อนกลับ",
  close = false,
  right,
}: {
  title?: React.ReactNode;
  backHref: string;
  backLabel?: string;
  /** true = กากบาท (กำลังทำข้ออยู่) */
  close?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-2 pb-2 pt-3">
      <Link href={backHref} aria-label={backLabel} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-sand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {close ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M15 5l-7 7 7 7" />}
        </svg>
      </Link>
      <div className="flex-1 text-center font-[family-name:var(--font-display)] text-[17px] font-medium leading-[26px]">{title}</div>
      <div className="flex h-11 w-11 shrink-0 items-center justify-center">{right}</div>
    </div>
  );
}

export function FootBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 flex flex-col gap-3 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
      {children}
    </div>
  );
}

export const ArrowRightIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const ChevronIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A6252" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

export const LockIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7A6252" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="ยังล็อกอยู่" className="shrink-0">
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

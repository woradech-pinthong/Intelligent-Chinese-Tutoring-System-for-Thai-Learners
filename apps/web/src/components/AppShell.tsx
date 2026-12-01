"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// โครงจอของผู้เรียน — ตามร่างหน้าบ้านของตะวัน (1 ธ.ค. 2569)
//   .learner = ขอบเขตสีและฟอนต์โทนอุ่น (ดู globals.css) · พื้นครีม · หัว 星航 + วันที่ · เมนูล่าง 4 ช่อง
// เมนูล่างตั้งชื่อตามสิ่งที่ผู้เรียนอยากทำ ไม่ใช่ชื่อฟีเจอร์ — ทุกจอวางของที่เดิม (กติกาจัดจอข้อ 8)
const NAV: { href: string; label: string; icon: React.ReactNode }[] = [
  { href: "/", label: "วันนี้", icon: <path d="M4 10.5L12 4l8 6.5V20H15v-6H9v6H4z" /> },
  {
    href: "/journey",
    label: "เส้นทาง",
    icon: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M15.5 8.5l-2 5-5 2 2-5z" />
      </>
    ),
  },
  {
    href: "/cards",
    label: "บัตรคำ",
    icon: (
      <>
        <rect x="8" y="3.5" width="12" height="16" rx="2" />
        <path d="M5 7v11.5A2 2 0 0 0 7 20.5h9" />
      </>
    ),
  },
  {
    href: "/profile",
    label: "ฉัน",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20.5c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5" />
      </>
    ),
  },
];

// จอชั้นในที่วาดใหม่ตามร่างแล้ว — มีแถบบน (ย้อนกลับ) กับแถบล่าง (ปุ่มหลัก) ของตัวเอง จึงไม่วางหัว 星航 กับเมนูล่างซ้อน
// เพิ่มเส้นทางเข้ารายการนี้เมื่อวาดจอนั้นใหม่เสร็จ (จอที่ยังไม่ได้วาดใหม่ยังต้องพึ่งเมนูล่างในการออก)
const OWN_CHROME = ["/learn/category", "/learn/word", "/review", "/practice/set", "/practice/menu", "/quiz", "/cards/list", "/cards/search", "/cards/word", "/progress", "/settings", "/help", "/foundation", "/games", "/match", "/pretest", "/day-done", "/posttest", "/all-done"];

const DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  // วันที่อ่านหลัง mount เท่านั้น — กันข้อความฝั่งเซิร์ฟเวอร์กับเครื่องผู้ใช้ไม่ตรงกัน (คนละเขตเวลา)
  const [today, setToday] = useState("");
  useEffect(() => {
    queueMicrotask(() => {
      const d = new Date();
      setToday(`${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`);
    });
  }, []);

  // /progress/detail = หน้าสถิติเดิมของทีม ยังใช้หัวกับเมนูล่างของโครงหลัก
  if (path !== "/progress/detail" && OWN_CHROME.some((p) => path.startsWith(p))) {
    return <div className="learner mx-auto flex min-h-screen max-w-md flex-col bg-paper text-ink">{children}</div>;
  }

  return (
    <div className="learner mx-auto flex min-h-screen max-w-md flex-col bg-paper text-ink">
      {/* หัว 星航 + วันที่ */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-paper px-5 pb-2 pt-4">
        <Link href="/" aria-label="星航 กลับหน้าวันนี้" className="flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="#D9A441" stroke="#3E2A1E" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" />
          </svg>
          <span className="font-[family-name:var(--font-sc)] text-2xl font-bold leading-none tracking-[3px] text-ink" lang="zh">
            星航
          </span>
        </Link>
        <span className="text-[13px] text-ink-3">{today}</span>
      </header>

      {/* เนื้อหา */}
      <main className="flex-1 pb-28">{children}</main>

      {/* เมนูล่าง — ช่องที่เลือกมีแผ่นเขียวอ่อนหลังไอคอน */}
      <nav
        aria-label="เมนูหลัก"
        className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-md -translate-x-1/2 grid-cols-4 border-t-[1.5px] border-line bg-card px-2 pb-[max(env(safe-area-inset-bottom),12px)] pt-2"
      >
        {NAV.map((item) => {
          const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 flex-col items-center gap-1 text-[13px] ${active ? "font-semibold text-bamboo" : "text-ink-3 hover:text-bamboo"}`}
            >
              <span className={`flex h-8 w-14 items-center justify-center rounded-2xl ${active ? "bg-bamboo-soft" : ""}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {item.icon}
                </svg>
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

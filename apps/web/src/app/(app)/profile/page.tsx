"use client";

// ฉัน — ตามร่างหน้าบ้านของตะวัน (จอ Profile · 1 ธ.ค. 2569)
// แท็บที่ 4: ทางเข้า ผลของฉัน · ตั้งค่า · ช่วยเหลือ
// ยังไม่ได้ทำ (รอระบบบัญชีผู้ใช้): อีเมลบัญชี · แก้ระดับภาษาตอนสมัคร · เปลี่ยนรหัสผ่าน · ถอนความยินยอม/ลบบัญชี · ออกจากระบบ
//   → ตอนนี้บอกตรง ๆ ว่าความคืบหน้าเก็บในเครื่องนี้ (กติกาจัดจอข้อ 7: ของที่ยังเปิดไม่ได้ต้องบอกเหตุผล)

import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { ChevronIcon } from "@/components/Screen";

const ROWS: { href: string; label: string; icon: React.ReactNode }[][] = [
  [
    {
      href: "/progress",
      label: "ผลของฉัน",
      icon: (
        <>
          <path d="M5 20V10M12 20V4M19 20v-7" />
        </>
      ),
    },
    {
      href: "/settings",
      label: "ตั้งค่า",
      icon: (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
        </>
      ),
    },
  ],
  [
    {
      href: "/help",
      label: "ช่วยเหลือและติดต่อทีม",
      icon: (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 16.6v.2" />
        </>
      ),
    },
  ],
];

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-5 px-5 pb-6 pt-2">
      <h1 className="font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">ฉัน</h1>

      <div className="flex items-center gap-3.5 rounded-[22px] border-[1.5px] border-line bg-card p-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sand-soft">
          <Mascot className="h-12 w-12" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="font-[family-name:var(--font-display)] text-[17px] font-medium leading-6">ผู้เรียน</span>
          <span className="text-[13px] leading-[19px] text-ink-3">ความคืบหน้าเก็บอยู่ในเครื่องนี้</span>
        </div>
      </div>

      {ROWS.map((group, gi) => (
        <div key={gi} className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
          {group.map((r) => (
            <Link key={r.href} href={r.href} className="flex min-h-[62px] items-center gap-3.5 border-t border-dashed border-line px-4 first:border-t-0">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sand text-bamboo">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {r.icon}
                </svg>
              </span>
              <span className="flex-1 text-base font-semibold">{r.label}</span>
              <ChevronIcon />
            </Link>
          ))}
        </div>
      ))}

      <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
        <span className="font-semibold">บัญชีผู้ใช้ยังไม่เปิด</span>
        <span className="text-sm leading-[21px] text-ink-3">สมัครสมาชิก เปลี่ยนรหัสผ่าน และลบบัญชี จะเปิดพร้อมระบบสมาชิก ระหว่างนี้ถ้าเปลี่ยนเครื่องหรือล้างข้อมูลเบราว์เซอร์ ความคืบหน้าจะไม่ตามไป</span>
      </div>
    </div>
  );
}

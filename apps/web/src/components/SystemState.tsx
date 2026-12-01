"use client";

// จอสถานะของทั้งแอป — ตามร่างหน้าบ้านของตะวัน: Loading · Offline · Server-Error (สมุดกฎ FE-12)
//   กำลังโหลด: ถ้าเกิน 10 วินาที เปลี่ยนเป็นจอระบบขัดข้อง
//   ต่ออินเทอร์เน็ตไม่ได้ กับ ระบบขัดข้อง เป็นคนละจอ (เน็ตหลุด = เช็กสัญญาณ · ระบบขัดข้อง = ไม่ได้เป็นที่เครื่องผู้เรียน)
// ทุกจอบอกว่าคำตอบที่ทำไว้ยังอยู่ในเครื่อง และมีทางไปต่อเสมอ (กติกาจัดจอข้อ 7)
// ยังไม่ทำ: ปุ่ม "แจ้งปัญหา" ของจอระบบขัดข้อง (รอระบบแจ้งปัญหา) — ใช้ "กลับหน้าวันนี้" แทน

import { useEffect, useState } from "react";
import Link from "next/link";

const SLOW_MS = 10_000;
const SHOW_AFTER_MS = 350; // โหลดเร็วกว่านี้ไม่ต้องขึ้นจอ (กันจอกะพริบ)

function Shell({ icon, title, note, kept = true, children }: { icon: React.ReactNode; title: string; note: string; kept?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[70vh] flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-center gap-5 px-5 py-8">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-sand-soft text-ink-3">{icon}</div>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-medium leading-9">{title}</h1>
          <span className="text-[15px] leading-[23px] text-ink-3">{note}</span>
        </div>
        {kept && (
          <div className="flex items-center gap-2.5 rounded-[18px] bg-bamboo-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-bamboo text-on-bamboo">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <span>คำตอบที่ทำไว้ยังอยู่ในเครื่อง</span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">{children}</div>
    </div>
  );
}

const Retry = () => (
  <button type="button" onClick={() => window.location.reload()} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
    ลองใหม่
  </button>
);
const HomeLink = ({ label = "กลับหน้าวันนี้" }: { label?: string }) => (
  <Link href="/" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
    {label}
  </Link>
);

export function OfflineScreen() {
  return (
    <Shell
      title="ต่ออินเทอร์เน็ตไม่ได้"
      note="เช็กสัญญาณหรือไวไฟ แล้วลองใหม่อีกครั้ง"
      icon={
        <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 9a14 14 0 0 1 18 0M6.5 12.5a9 9 0 0 1 11 0M10 16a4 4 0 0 1 4 0" />
          <circle cx="12" cy="19" r="0.8" fill="currentColor" />
          <path d="M4 4l16 16" />
        </svg>
      }
    >
      <Retry />
    </Shell>
  );
}

export function ServerErrorScreen() {
  return (
    <Shell
      title="ระบบขัดข้อง"
      note="ไม่ได้เป็นที่เครื่องของคุณ ลองใหม่อีกครั้ง"
      icon={
        <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.8 7.5z" />
          <path d="M12 9.5v4" />
          <circle cx="12" cy="15.8" r="0.7" fill="currentColor" />
        </svg>
      }
    >
      <Retry />
      <HomeLink />
    </Shell>
  );
}

/** โหลดข้อมูลไม่สำเร็จ → เลือกจอเองว่าเน็ตหลุดหรือระบบขัดข้อง */
export function LoadError({ detail }: { detail?: string }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (detail) console.error("โหลดข้อมูลไม่สำเร็จ:", detail);
    queueMicrotask(() => setOffline(typeof navigator !== "undefined" && navigator.onLine === false));
  }, [detail]);
  return offline ? <OfflineScreen /> : <ServerErrorScreen />;
}

/** กำลังโหลด — โหลดเร็วไม่ขึ้นอะไร · ช้าขึ้นจอกำลังโหลด · เกิน 10 วินาทีขึ้นจอระบบขัดข้อง (หรือเน็ตหลุด) */
export function LoadingScreen() {
  const [phase, setPhase] = useState<"quiet" | "loading" | "slow">("quiet");
  useEffect(() => {
    const a = window.setTimeout(() => setPhase("loading"), SHOW_AFTER_MS);
    const b = window.setTimeout(() => setPhase("slow"), SLOW_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  if (phase === "quiet") return <div className="flex-1" aria-busy="true" />;
  if (phase === "slow") return <LoadError />;
  return (
    <div className="flex min-h-[70vh] flex-1 flex-col" aria-busy="true">
      <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-5 text-center">
        <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-sand-soft">
          <div role="progressbar" aria-label="กำลังโหลด" className="h-12 w-12 animate-spin rounded-full border-[5px] border-sand border-t-bamboo" />
        </div>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-medium leading-[34px]">กำลังโหลด</h1>
        <span className="text-[15px] text-ink-3">รอสักครู่</span>
      </div>
      <div className="flex justify-center px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3">
        <Link href="/" className="flex min-h-11 items-center text-[15px] font-semibold text-bamboo">
          ยกเลิก กลับหน้าวันนี้
        </Link>
      </div>
    </div>
  );
}

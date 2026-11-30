import type { Metadata } from "next";

// หลังบ้าน (ผู้ดูแลระบบ) — อยู่นอกกลุ่ม (app) จึงไม่มี AppShell ของผู้เรียน · จอกว้างแบบเดสก์ท็อป
export const metadata: Metadata = {
  title: "หลังบ้าน · 星航",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[#F6F6F3] text-[#1F2328]">{children}</div>;
}

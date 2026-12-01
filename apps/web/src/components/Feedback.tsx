// สถานะกลางที่ใช้ร่วมทุกหน้า (เดิมก๊อปกัน 4 ไฟล์แล้วเริ่ม drift — รวมที่เดียว)
// กติกา: ภาษาคน ไม่โชว์ error ดิบ (PA-13/MO-03) · ไม่ใช้อิโมจิ ใช้ Icon เส้น

import { LoadError } from "@/components/SystemState";

export function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[60vh] items-center justify-center text-slate-600">{children}</div>;
}

/** โหลดข้อมูลไม่สำเร็จ → จอ "ต่ออินเทอร์เน็ตไม่ได้" หรือ "ระบบขัดข้อง" ตามร่างหน้าบ้าน (FE-12) */
export function ErrorState({ detail }: { detail?: string }) {
  return <LoadError detail={detail} />;
}

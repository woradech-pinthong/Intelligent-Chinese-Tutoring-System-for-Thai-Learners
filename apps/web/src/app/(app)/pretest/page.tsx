"use client";

// ข้อสอบก่อนเรียน → แผนของคุณ — จอทั้งหมดอยู่ที่ components/PrePostTest.tsx (ใช้ร่วมกับข้อสอบหลังเรียน)
import { PrePostTest } from "@/components/PrePostTest";

export default function PretestPage() {
  return <PrePostTest kind="pre" />;
}

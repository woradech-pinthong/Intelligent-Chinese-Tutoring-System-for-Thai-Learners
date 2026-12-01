"use client";

// ข้อสอบหลังเรียน — ชุดเดียวกับข้อสอบก่อนเรียน (FE-01) · เปิดเมื่อผ่านควิซครบ 5 หมวด หรือครบ 10 วันนับจากข้อสอบก่อนเรียน · ทำได้ครั้งเดียว (FE-15)
import { PrePostTest } from "@/components/PrePostTest";

export default function PosttestPage() {
  return <PrePostTest kind="post" />;
}

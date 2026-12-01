"use client";

// ช่วยเหลือ — ตามร่างหน้าบ้านของตะวัน (จอ Help · คำตอบตัดสินใช้แล้ว 1 ธ.ค. 2569 ตรงกับสมุดกฎ FE-02 FE-08 FE-15)
// คำถามแตะเปิดคำตอบได้ · ยังไม่ได้ทำ: แจ้งปัญหา / ส่งข้อความถึงทีม (รอที่เก็บข้อความ + หน้าอ่านในหลังบ้าน — FE-20)

import { useState } from "react";
import { TopBar } from "@/components/Screen";

const FAQ: { q: string; a: string[] }[] = [
  { q: "ไม่ได้ยินเสียง ต้องทำยังไง", a: ["ลองเช็ก 3 อย่าง: เปิดเสียงเครื่องและปิดโหมดเงียบ · ถอดหูฟังแล้วเสียบใหม่ · ย้ายไปที่ที่เงียบกว่านี้"] },
  { q: "หายไปหลายวัน ของเดิมหายไหม", a: ["ไม่หาย กลับมาแล้วต่อจากเดิมได้เลย", "ไม่ต้องรีบทวนคำที่ค้างให้หมดในวันเดียว ส่วนที่เหลือยกไปวันถัดไป"] },
  { q: "ทำไมข้อสอบทำได้ครั้งเดียว", a: ["ข้อสอบหลังเรียนเป็นชุดเดียวกับข้อสอบก่อนเรียน ใช้เทียบกับผลวันแรกของคุณ จึงทำได้ครั้งเดียว", "ถ้าอยากซ้อมต่อ ข้อสอบ HSK 1 ทำได้หลายครั้ง"] },
  { q: "ทำไมต้องปูพื้นฐานเสียงก่อนเรียนคำ", a: ["ถ้าคะแนนฟังในข้อสอบก่อนเรียนต่ำกว่า 40% ต้องฝึกแยกเสียงให้ได้ก่อน ถ้าได้ 40–59% แนะนำให้ฝึกก่อนแต่ข้ามได้", "ฝึกแยกเสียงก่อนจะเรียนคำได้ง่ายขึ้น"] },
];

export default function HelpPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <TopBar title="ช่วยเหลือ" backHref="/profile" />
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-2">
        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">คำถามที่พบบ่อย · แตะเพื่อดูคำตอบ</div>
          <div className="flex flex-col overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {FAQ.map((f, i) => (
              <div key={f.q} className="border-t border-dashed border-line first:border-t-0">
                <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex min-h-[58px] w-full items-center gap-3 px-4 text-left text-[15px] font-semibold leading-[22px]">
                  <span className="flex-1">{f.q}</span>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A6252" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`}>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
                {open === i && (
                  <div className="flex flex-col gap-1.5 bg-sand-soft px-4 py-3.5 text-[15px] leading-[23px] text-ink-2">
                    {f.a.map((p) => (
                      <span key={p}>{p}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">เจอของผิด หรืออยากติดต่อทีม</div>
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">ช่องแจ้งปัญหาและส่งข้อความยังไม่เปิด</span>
            <span className="text-sm leading-[21px] text-ink-3">กำลังทำที่เก็บข้อความให้ทีมเปิดอ่านได้ ระหว่างนี้ถ้าเจอคำ เสียง หรือข้อสอบผิด บอกผู้ดูแลที่ชวนคุณมาใช้ได้เลย</span>
          </div>
        </section>

        {/* เครดิตเสียง — เงื่อนไขของสัญญาอนุญาต CC BY-SA ต้องบอกผู้อัดและสัญญาอนุญาต */}
        <section className="flex flex-col gap-2">
          <div className="px-1.5 text-[13px] font-semibold leading-5 text-ink-3">เครดิตเสียง</div>
          <div className="flex flex-col gap-1 rounded-[18px] bg-sand-soft px-4 py-3.5 text-sm leading-[21px] text-ink-3">
            <span>
              เสียงอ่านคำส่วนใหญ่เป็นเสียงคนจริง อัดโดย Yue Tan (มหาวิทยาลัย Caen พ.ศ. 2552) เผยแพร่ภายใต้สัญญาอนุญาต Creative Commons แสดงที่มา-อนุญาตแบบเดียวกัน 3.0 (CC BY-SA 3.0) ปรับความดังให้เท่ากับเสียงอื่นในแอป
            </span>
            <a href="https://github.com/hugolpz/audio-cmn" target="_blank" rel="noreferrer" className="self-start font-semibold text-bamboo underline underline-offset-4">
              ดูชุดเสียงต้นฉบับ
            </a>
            <span>เสียงประโยค และเสียงคำที่ชุดนี้ไม่มี เป็นเสียงสังเคราะห์</span>
          </div>
        </section>
      </div>
    </>
  );
}

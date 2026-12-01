"use client";

// 🧭 เมนูฝึกของหมวด — เข้าจากบรรทัด "ฝึก" ในหน้าหมวด (บอล 2 ธ.ค. 2569: "เอาเป็นฝึก แล้วกดเข้าไปมีฝึกแต่ละอย่าง")
// หน้าหมวดคงสารบัญ 3 บรรทัดตามร่างตะวัน · ทางเลือกทั้งหมดของการฝึกมาอยู่หน้านี้:
//   ① ชุดรวม 10 ข้อ (แนะนำ — ปุ่มหลักปุ่มเดียวของจอ)
//   ② แบบฝึกแยกตามทักษะ ฟัง / อ่าน / เขียน / พูด — รายการเดียวกับเมนูฝึกเดิม (lib/practice-menu)
//      ฟังคำ · อ่านคำ · เรียงประโยค ใช้จอฝึกแบบใหม่ (ชุดเดียวทั้งชุด 10 ข้อของหมวดนี้) · แบบอื่นเปิดหน้าของตัวเอง
// แบบฝึกที่เนื้อหายังไม่ผ่านทีม (ร่าง/เดโม/สมมุติ/รูปชั่วคราว) ติดป้ายบอกตรง ๆ และหายไปเองเมื่อ build รอบทดลอง (NEXT_PUBLIC_SHOW_DEMO=0)

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { CATEGORIES } from "@/data/categories";
import { Center } from "@/components/Feedback";
import { BOOKS } from "@/components/BookCover";
import { ArrowRightIcon, ChevronIcon, FootBar, TopBar } from "@/components/Screen";
import { practiceMenu, rememberPracticeMenu, type MenuItem, type MenuStatus } from "@/lib/practice-menu";

const BADGE: Partial<Record<MenuStatus, string>> = { demo: "เดโม", draft: "ร่าง", mock: "เนื้อหาสมมุติ", tempimg: "รูปชั่วคราว", beta: "ทดลอง" };

function MenuInner({ cat }: { cat: number }) {
  const meta = CATEGORIES.find((c) => c.id === cat);
  const [sentences, setSentences] = useState<number | null>(null); // ประโยคที่ทีมอนุมัติของหมวดนี้

  useEffect(() => {
    rememberPracticeMenu(`/practice/menu?cat=${cat}`); // ออกจากแบบฝึกแล้วกลับมาเมนูนี้
    let alive = true;
    (async () => {
      const { count } = await supabase.from("sentences").select("id", { count: "exact", head: true }).eq("status", "approved").eq("category", cat);
      if (alive) setSentences(count ?? 0);
    })();
    return () => {
      alive = false;
    };
  }, [cat]);

  if (!meta) return <Center>ไม่พบหมวดนี้</Center>;
  const setHref = `/practice/set?cat=${cat}`;

  function target(item: MenuItem): { href?: string; note: string } {
    if (item.start === "order") {
      if (sentences === 0) return { note: "ยังไม่มีประโยคของหมวดนี้" };
      return { href: `${setHref}&skill=order`, note: sentences ? `${Math.min(sentences, 10)} ข้อ · คำในหมวดนี้` : "คำในหมวดนี้" };
    }
    if (item.start) return { href: `${setHref}&skill=${item.start}`, note: "10 ข้อ · คำในหมวดนี้" };
    return { href: item.href, note: item.badge ?? "รวมคำทุกหมวด" };
  }

  return (
    <>
      <TopBar title="ฝึก" backHref={`/learn/category?cat=${cat}`} />
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-1">
        <div className="flex items-center gap-3.5">
          <span lang="zh" aria-hidden="true" className={`flex h-[52px] w-10 shrink-0 items-center justify-center rounded-[4px_10px_10px_4px] font-[family-name:var(--font-sc)] text-[22px] font-bold shadow-[inset_5px_0_0_rgba(62,42,30,.10)] ${BOOKS[cat]?.cover ?? ""}`}>
            {BOOKS[cat]?.hanzi}
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="text-[13px] leading-[18px] text-ink-3">หมวด {cat}</span>
            <h1 className="font-[family-name:var(--font-display)] text-xl font-medium leading-7">{meta.name}</h1>
          </div>
        </div>

        <section className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">แนะนำ</div>
          <Link href={setHref} className="flex items-center gap-3.5 rounded-[22px] border-2 border-bamboo bg-card p-4 shadow-[0_4px_0_var(--color-bamboo-line)]">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">ชุดรวม 10 ข้อ</span>
              <span className="text-[13px] leading-[19px] text-ink-3">ฟัง อ่าน เรียงประโยค คละกัน · ข้อที่พลาดกลับมาให้ลองอีกครั้ง</span>
            </span>
            <ChevronIcon />
          </Link>
        </section>

        {practiceMenu().map((g) => (
          <section key={g.id} className="flex flex-col gap-2">
            <div className="px-1 text-[13px] font-semibold text-ink-3">{g.pageTitle}</div>
            <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
              {g.items.map((item, i) => {
                const t = target(item);
                const badge = item.start ? undefined : BADGE[item.status];
                const body = (
                  <>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className={`text-base font-semibold leading-6 ${t.href ? "" : "text-ink-3"}`}>{item.title}</span>
                        {badge && <span className="rounded-full bg-sand px-2 py-px text-[12px] font-semibold leading-[18px] text-ink-2">{badge}</span>}
                      </span>
                      <span className="text-[13px] leading-[19px] text-ink-3">{t.note}</span>
                    </span>
                    {t.href && <ChevronIcon />}
                  </>
                );
                const cls = `flex min-h-16 items-center gap-3 px-4 py-2.5 ${i > 0 ? "border-t border-dashed border-line" : ""}`;
                return t.href ? (
                  <Link key={item.id} href={t.href} className={cls}>
                    {body}
                  </Link>
                ) : (
                  <div key={item.id} className={cls} aria-disabled="true">
                    {body}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <span className="px-1.5 text-[13px] leading-[19px] text-ink-3">ฝึกไม่นับคะแนนควิซ · แบบที่ติดป้ายคือเนื้อหายังไม่ใช่ฉบับจริง</span>
      </div>
      <FootBar>
        <Link href={setHref} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
          เริ่มชุดรวม 10 ข้อ
          <ArrowRightIcon />
        </Link>
      </FootBar>
    </>
  );
}

export default function PracticeMenuPage() {
  return (
    <Suspense fallback={<Center>กำลังเปิดเมนูฝึก...</Center>}>
      <FromQuery />
    </Suspense>
  );
}

function FromQuery() {
  const sp = useSearchParams();
  const cat = Number(sp.get("cat")) || 1;
  return <MenuInner key={cat} cat={cat} />;
}

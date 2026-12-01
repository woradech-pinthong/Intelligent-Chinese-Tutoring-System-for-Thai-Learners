"use client";

// 🔤 ปูพื้นฐานเสียง (เล่ม 0) — ตามร่างหน้าบ้านของตะวัน: Foundation-Start · Foundation · Foundation-Stuck · Foundation-Done
// หน้ารวมของเล่ม: ปก + ด่านที่ต้องทำต่อ + สารบัญ (บทเรียน 3 ด่าน ไม่มีสอบ · ฝึกหู 1 ด่านที่วัดผล)
// สถานะ: ยังไม่เริ่ม → กำลังเรียน → (ฝึกครบ 3 วันยังไม่ถึงเกณฑ์ → เลือกไปหมวด 1 ก่อนได้) → ผ่านแล้ว กลับมาฝึกได้ทุกเมื่อ

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TopBar, FootBar, ArrowRightIcon, ChevronIcon } from "@/components/Screen";
import { BookCover } from "@/components/BookCover";
import { Mascot } from "@/components/Mascot";
import { EarGoals, GroupLabel } from "@/components/EarGoal";
import { useJourney } from "@/lib/journey";
import {
  EAR_GROUPS,
  EAR_SET,
  STAGES,
  firstDayPct,
  foundationGate,
  groupPct,
  groupReached,
  isStuck,
  lessonsDone,
  loadFoundation,
  nextStage,
  releaseToCategory,
  started,
  type FoundationState,
} from "@/lib/foundation";

const Tick = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export default function Foundation() {
  const j = useJourney();
  const router = useRouter();
  const [state, setState] = useState<FoundationState | null>(null);

  useEffect(() => {
    queueMicrotask(() => setState(loadFoundation()));
  }, []);

  if (!state) return <div className="flex-1" aria-busy="true" />;

  if (state.passedAt) return <Passed state={state} />;
  if (isStuck(state))
    return (
      <Stuck
        state={state}
        onGo={() => {
          releaseToCategory();
          router.push("/learn/category?cat=1");
        }}
      />
    );

  const gate = foundationGate(state, j.learnedWords > 0);
  const next = nextStage(state);
  const isNew = !started(state);
  const earHref = "/foundation/ear";
  const lessonHref = (id: number) => `/foundation/lesson?stage=${id}`;
  const primary = next
    ? { href: lessonHref(next.id), label: isNew ? `เริ่มด่าน ${next.id} · ประมาณ ${next.time}` : `เรียนต่อ ด่าน ${next.id}` }
    : { href: earHref, label: `ฝึกหู ${EAR_SET} ข้อ · ประมาณ 5 นาที` };

  return (
    <>
      <TopBar title="ปูพื้นฐานเสียง" backHref="/" />
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-1">
        <div className="flex items-center gap-4">
          <BookCover book={0} size="lg" reading />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[13px] leading-[18px] text-ink-3">{isNew ? "เล่มแรก · ยังไม่เริ่ม" : "เล่มที่กำลังอ่าน"}</span>
            <h1 className="font-[family-name:var(--font-display)] text-[23px] font-medium leading-8">ปูพื้นฐานเสียง</h1>
            <span className="text-sm text-ink-3">
              {gate === "required" ? "ทำครบ 4 ด่าน แล้วจะเปิดหมวด 1" : state.released ? "ฝึกหูต่อวันละนิดจนถึงเกณฑ์" : "ฝึกได้ทุกเมื่อ ไม่บังคับ"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-[18px] bg-sand-soft px-4 py-3.5">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2E5E4E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
            <path d="M6 4v16M6 5h11l-2.5 3.5L17 12H6" />
          </svg>
          <div className="flex min-w-0 flex-col">
            <span className="text-base font-semibold leading-6">
              {next ? `${isNew ? "เริ่มที่" : "ต่อ"}ด่าน ${next.id} · ${next.title}` : "ต่อด่าน 4 · ฝึกหูแยกคู่เสียง"}
            </span>
            <span className="text-[13px] leading-[18px] text-ink-3">
              {next ? (isNew ? `ประมาณ ${next.time}` : `กำลังเรียน · ${next.parts > 1 ? `${next.parts} ตอน` : next.time}`) : `${EAR_SET} ข้อ · ฝึก ไม่ใช่สอบ`}
            </span>
          </div>
        </div>

        <section className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">บทเรียน · ไม่มีสอบ จบได้ในวันแรก</div>
          <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {STAGES.map((st, i) => {
              const done = (state.parts[st.id] ?? 0) >= st.parts;
              const now = next?.id === st.id;
              const doing = (state.parts[st.id] ?? 0) > 0 && !done;
              return (
                <Link
                  key={st.id}
                  href={lessonHref(st.id)}
                  className={`flex min-h-16 items-center gap-3.5 px-4 py-2.5 ${i > 0 ? "border-t border-line" : ""} ${now ? "bg-bamboo-soft/50" : ""}`}
                >
                  <span
                    className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-medium ${
                      done || now ? "bg-bamboo text-on-bamboo" : "bg-sand text-ink-2"
                    }`}
                  >
                    {done ? <Tick /> : st.id}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-base font-semibold leading-6">{st.title}</span>
                    <span className="text-[13px] text-ink-3">
                      {done ? "จบแล้ว" : now && isNew ? `เริ่มที่นี่ · ${st.time}` : doing || now ? `กำลังเรียน · ${st.time}` : `ยังไม่เริ่ม${st.parts > 1 ? ` · ${st.parts} ตอน` : ""}`}
                    </span>
                  </span>
                  {now ? (
                    <span className="whitespace-nowrap rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">
                      {isNew ? "เริ่มที่นี่" : "ต่อที่นี่"}
                    </span>
                  ) : done ? (
                    <ChevronIcon />
                  ) : null}
                </Link>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">ฝึกหู · ด่านเดียวที่วัดผล</div>
          <Link href={earHref} className="flex flex-col gap-2.5 rounded-[22px] border-[1.5px] border-line bg-card p-[18px]">
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-medium ${
                  !next ? "bg-bamboo text-on-bamboo" : "bg-sand text-ink-2"
                }`}
              >
                4
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-semibold leading-6">ฝึกหูแยกคู่เสียง</span>
                <span className="text-[13px] text-ink-3">ต้องแยกได้ 80% ทั้ง 2 กลุ่ม</span>
              </span>
              <ChevronIcon />
            </div>
            {state.days.length > 0 ? (
              <EarGoals state={state} mark="text" />
            ) : (
              EAR_GROUPS.map((g) => (
                <div key={g} className="flex items-baseline justify-between gap-2.5 border-t border-dashed border-line pt-2.5 text-[15px] leading-[22px]">
                  <GroupLabel group={g} />
                  <span className="text-sm text-ink-3">ยังไม่เริ่ม</span>
                </div>
              ))
            )}
          </Link>
        </section>
      </div>
      <FootBar>
        <Link href={primary.href} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
          {primary.label}
          <ArrowRightIcon />
        </Link>
      </FootBar>
    </>
  );
}

// ---------- ฝึกหูครบ 3 วัน ยังไม่ถึงเกณฑ์ (Foundation-Stuck · สมุดกฎ PA-08) ----------
function Stuck({ state, onGo }: { state: FoundationState; onGo: () => void }) {
  const left = EAR_GROUPS.filter((g) => !groupReached(state, g));
  const worst = [...left].sort((a, b) => (groupPct(state, a) ?? 0) - (groupPct(state, b) ?? 0))[0];
  const first = worst ? firstDayPct(state, worst) : null;
  const nowPct = worst ? groupPct(state, worst) : null;
  return (
    <>
      <TopBar title="ปูพื้นฐานเสียง" backHref="/" />
      <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-1">
        <div className="flex items-end gap-2">
          <Mascot className="h-[84px] w-[84px] shrink-0" mood="encourage" shadow />
          <div className="mb-2.5 flex flex-1 flex-col gap-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3">
            <h1 className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-[30px]">ฝึกหูมา {state.days.length} วันแล้ว</h1>
            <span className="text-sm text-ink-3">{left.length === 1 ? "เหลืออีกกลุ่มเดียวที่ยังไม่ถึงเกณฑ์" : "ยังไม่ถึงเกณฑ์ทั้ง 2 กลุ่ม ไม่เป็นไร"}</span>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 rounded-[22px] border-[1.5px] border-line bg-card p-[18px]">
          <EarGoals state={state} mark="text" />
          {first !== null && nowPct !== null && (
            <span className="text-[13px] text-ink-3">
              วันแรก {first}% → วันนี้ {nowPct}%
            </span>
          )}
        </div>
        <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
          <span className="font-semibold">กลุ่มที่ยังแยกไม่ค่อยชัด</span>
          <span className="text-ink-3">
            {left.map((g) => (g === "tone" ? "วรรณยุกต์เสียง 2 กับเสียง 3" : "เสียงม้วนลิ้น zh ch sh กับเสียงลิ้นแบน z c s")).join(" · ")}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
          <span className="font-semibold">ไปเรียนหมวด 1 ก่อนก็ได้</span>
          <span className="text-ink-3">ฝึกหูจะแทรกในหน้าวันนี้วันละ 5 ข้อ จนถึงเกณฑ์</span>
        </div>
      </div>
      <FootBar>
        <button type="button" onClick={onGo} className="btn-main flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-lg">
          ไปเรียนหมวด 1
          <ArrowRightIcon />
        </button>
        <Link href="/foundation/ear" className="btn-second flex min-h-[52px] w-full items-center justify-center rounded-2xl text-base">
          ฝึกหูอีกชุด
        </Link>
      </FootBar>
    </>
  );
}

// ---------- ผ่านแล้ว กลับมาฝึก (Foundation-Done) ----------
function Passed({ state }: { state: FoundationState }) {
  return (
    <>
      <TopBar title="ปูพื้นฐานเสียง" backHref="/journey" />
      <div className="flex flex-1 flex-col gap-5 px-5 pb-8 pt-1">
        <div className="flex items-center gap-4">
          <BookCover book={0} size="lg" passed />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="self-start rounded-full bg-bamboo-soft px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-bamboo">ผ่านแล้ว</span>
            <h1 className="font-[family-name:var(--font-display)] text-[23px] font-medium leading-8">ปูพื้นฐานเสียง</h1>
            <span className="text-sm text-ink-3">อยากฝึกเพิ่ม มาที่นี่ได้ทุกเมื่อ</span>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 rounded-[22px] border-[1.5px] border-line bg-card p-[18px]">
          <div className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">หูของคุณตอนนี้</div>
          <EarGoals state={state} />
          <span className="text-[13px] text-ink-3">ขีด = เกณฑ์ 80%</span>
          <Link href="/foundation/ear" className="btn-main mt-1 flex min-h-14 w-full items-center justify-center rounded-2xl px-3 text-center text-[17px]">
            ฝึกหูอีกชุด · {EAR_SET} ข้อ ประมาณ 5 นาที
          </Link>
        </div>
        <section className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">อ่านบทเรียนซ้ำ</div>
          <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
            {STAGES.map((st, i) => (
              <Link key={st.id} href={`/foundation/lesson?stage=${st.id}`} className={`flex min-h-16 items-center gap-3.5 px-4 py-2.5 ${i > 0 ? "border-t border-line" : ""}`}>
                <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-bamboo text-on-bamboo">
                  <Tick />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-semibold leading-6">
                    ด่าน {st.id} · {st.title}
                  </span>
                  <span className="text-[13px] text-ink-3">{(state.parts[st.id] ?? 0) >= st.parts ? "จบแล้ว" : "เปิดอ่านได้"}</span>
                </span>
                <ChevronIcon />
              </Link>
            ))}
          </div>
        </section>
        {!lessonsDone(state) && <span className="px-1 text-[13px] text-ink-3">บทเรียนไม่มีสอบ เปิดอ่านเมื่อไหร่ก็ได้</span>}
      </div>
    </>
  );
}

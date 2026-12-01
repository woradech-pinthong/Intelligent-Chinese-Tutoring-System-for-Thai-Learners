"use client";

// 📖 บทเรียนปูพื้นฐานเสียง ด่าน 1–3 — ตามร่างหน้าบ้านของตะวัน (จอ Foundation-Lesson): 1 จอ 1 ตอนสั้น ไม่มีสอบ ข้ามไปฝึกหูได้
// เนื้อหา: ใช้ของที่มีอยู่แล้วเท่านั้น — ถ้อยคำอธิบายวรรณยุกต์จากร่างของตะวัน + หน้าปูพื้นฐานเดิม · คำตัวอย่าง พินอิน คำแปล เสียง มาจากคลังคำ
// ⚠️ ด่าน 2 ยังไม่มี "ตารางเทียบเสียงไทย" (งานเนื้อหา C1 ของทีม) — ตอนนี้สอนแค่ว่าพินอินคืออะไรและมีกี่ส่วน
// เสียง mā má mǎ mà ใช้เสียงอ่านของเครื่อง (ยังไม่มีไฟล์เสียงพยางค์เดี่ยว) · คู่คำจริงด้านล่างใช้ไฟล์เสียงของคลังคำ

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, audioUrl, type Word } from "@/lib/supabase";
import { FootBar } from "@/components/Screen";
import { Mascot } from "@/components/Mascot";
import { Pinyin } from "@/components/Pinyin";
import { playAtUserRate } from "@/lib/daily";
import { speakZh } from "@/lib/speak";
import { toNumbered } from "@/lib/thai-l1-rules";
import { STAGES, TONE_HINT, loadFoundation, markPart } from "@/lib/foundation";

const NEED = ["我", "是", "学生", "你", "好", "谢谢", "妈妈", "玩", "晚", "歌", "个"];
const MA = [
  { tone: 1, py: "mā", zh: "妈", th: "แม่" },
  { tone: 2, py: "má", zh: "麻", th: "ป่าน" },
  { tone: 3, py: "mǎ", zh: "马", th: "ม้า" },
  { tone: 4, py: "mà", zh: "骂", th: "ด่า" },
];
let wordCache: Word[] | null = null; // คำตัวอย่างโหลดครั้งเดียว ใช้ต่อทุกด่าน (เปลี่ยนด่านแล้วไม่ต้องรอโหลดใหม่)
const TONE_TEXT = ["", "text-tone1", "text-tone2", "text-tone3", "text-tone4", "text-tone5"];
const CONTOUR = ["", "M8 10H56", "M8 32L56 8", "M8 14Q24 46 56 10", "M8 8L56 32"];

type Part = { title: React.ReactNode; sub: string; say: string; body: (ctx: Ctx) => React.ReactNode };
type Ctx = { w: (hanzi: string) => Word | undefined; say: (zh: string) => void; noVoice: boolean };

/** คำแปลสั้น: ตัดส่วนขยายหลัง , / ( ออก */
const gloss = (th: string) => th.split(/[,/(]/)[0].trim();

function Speaker({ onClick, label, small = false }: { onClick: () => void; label: string; small?: boolean }) {
  const s = small ? 40 : 48;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      style={{ width: s, height: s }}
      className="flex shrink-0 items-center justify-center rounded-full bg-bamboo text-on-bamboo shadow-[0_4px_0_var(--color-bamboo-dark)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-bamboo-dark)]"
    >
      <svg width={small ? 18 : 22} height={small ? 18 : 22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" />
        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
      </svg>
    </button>
  );
}

/** การ์ดคำจากคลังคำ: ตัวจีน พินอิน คำแปล + ปุ่มฟังไฟล์เสียงจริง */
function WordCard({ word }: { word: Word | undefined }) {
  if (!word) return null;
  return (
    <div className="flex flex-col items-center gap-1 rounded-[22px] border-[1.5px] border-line bg-card px-2.5 pb-4 pt-3.5 text-center shadow-[0_4px_0_var(--color-line)]">
      <span lang="zh" className="font-[family-name:var(--font-sc)] text-[34px] font-bold leading-[44px]">
        {word.hanzi}
      </span>
      <Pinyin text={word.pinyin.toLowerCase()} className="text-lg" />
      <span className="text-[13px] leading-[19px] text-ink-3">{gloss(word.meaning_th)}</span>
      {word.audio_path && <Speaker small label={`ฟังเสียง ${word.pinyin}`} onClick={() => playAtUserRate(audioUrl(word.audio_path as string))} />}
    </div>
  );
}

/** การ์ดวรรณยุกต์ (mā má mǎ mà): เส้นทิศเสียง + พินอิน + ปุ่มฟัง + วิธีทำมือ */
function ToneCard({ tone, ctx }: { tone: number; ctx: Ctx }) {
  const m = MA[tone - 1];
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-[22px] border-[1.5px] border-line bg-card px-2.5 pb-4 pt-3.5 text-center shadow-[0_4px_0_var(--color-line)]">
      <svg width="64" height="40" viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={TONE_TEXT[tone]}>
        <path d={CONTOUR[tone]} />
      </svg>
      <span className="font-[family-name:var(--font-display)] text-base font-medium">เสียง {tone}</span>
      <span className={`font-pinyin text-[28px] leading-9 ${TONE_TEXT[tone]}`}>{m.py}</span>
      <Speaker label={`ฟังเสียง ${m.py}`} onClick={() => ctx.say(m.zh)} />
      <span className="text-[13px] leading-[19px] text-ink-3">{TONE_HINT[tone]}</span>
    </div>
  );
}

/** คู่คำจริงจากคลังคำที่ต่างกันแค่วรรณยุกต์ — ฟังจากไฟล์เสียงจริง */
function RealPair({ a, b }: { a: Word | undefined; b: Word | undefined }) {
  if (!a || !b) return null;
  return (
    <div className="flex flex-col gap-2 rounded-[18px] bg-sand-soft px-4 py-3.5">
      <span className="text-[15px] font-semibold leading-[22px]">คู่คำจริงที่ต่างกันแค่วรรณยุกต์</span>
      {[a, b].map((w) => (
        <div key={w.id} className="flex items-center gap-3">
          {w.audio_path && <Speaker small label={`ฟังเสียง ${w.pinyin}`} onClick={() => playAtUserRate(audioUrl(w.audio_path as string))} />}
          <span lang="zh" className="font-[family-name:var(--font-sc)] text-2xl font-bold">
            {w.hanzi}
          </span>
          <Pinyin text={w.pinyin.toLowerCase()} className="text-lg" />
          <span className="min-w-0 flex-1 truncate text-sm text-ink-3">{gloss(w.meaning_th)}</span>
        </div>
      ))}
    </div>
  );
}

const two = "grid grid-cols-2 gap-3";

const PARTS: Record<number, Part[]> = {
  1: [
    {
      title: "ภาษาจีนเรียงคำก็สื่อสารได้",
      sub: "ไม่ผันคำ ไม่มีเพศ ไม่มีพจน์",
      say: "แตะปุ่มลำโพงเพื่อฟังทีละคำ",
      body: ({ w }) => (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            {["我", "是", "学生"].map((h) => (
              <WordCard key={h} word={w(h)} />
            ))}
          </div>
          <div className="flex flex-col gap-0.5 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
            <span className="font-semibold">วางคำเรียงกันตามลำดับ</span>
            <span lang="zh" className="font-[family-name:var(--font-sc)] text-xl font-bold">
              我 + 是 + 学生
            </span>
            <span className="text-ink-3">เรียงคำถูกก็สื่อสารได้ ไม่ต้องเปลี่ยนรูปคำ</span>
          </div>
        </>
      ),
    },
  ],
  2: [
    {
      title: "พินอินคือตัวช่วยอ่าน",
      sub: "ตัวจีนไม่ได้บอกเสียงอ่าน พินอินเขียนเสียงอ่านกำกับไว้",
      say: "ดูพินอินไปพร้อมกับฟังเสียง",
      body: ({ w }) => (
        <div className="grid grid-cols-3 gap-2.5">
          {["你", "好", "谢谢"].map((h) => (
            <WordCard key={h} word={w(h)} />
          ))}
        </div>
      ),
    },
    {
      title: "พินอิน 1 พยางค์มี 3 ส่วน",
      sub: "เสียงต้น เสียงท้าย และวรรณยุกต์",
      say: "วรรณยุกต์คือขีดเหนือสระ เรียนต่อในด่าน 3",
      body: ({ w }) => {
        const hao = w("好");
        const s = hao ? toNumbered(hao.pinyin)[0] : undefined;
        return (
          <>
            {hao && s && (
              <div className="flex flex-col items-center gap-3 rounded-[22px] border-[1.5px] border-line bg-card px-4 py-5">
                <div className="flex items-center gap-3">
                  <span lang="zh" className="font-[family-name:var(--font-sc)] text-[40px] font-bold leading-[48px]">
                    {hao.hanzi}
                  </span>
                  <Pinyin text={hao.pinyin.toLowerCase()} className="text-[28px]" />
                  {hao.audio_path && <Speaker small label={`ฟังเสียง ${hao.pinyin}`} onClick={() => playAtUserRate(audioUrl(hao.audio_path as string))} />}
                </div>
                <div className="grid w-full grid-cols-3 gap-2 text-center">
                  {[
                    ["เสียงต้น", s.initial],
                    ["เสียงท้าย", s.final],
                    ["วรรณยุกต์", `เสียง ${s.tone}`],
                  ].map(([k, v]) => (
                    <div key={k} className="flex flex-col gap-0.5 rounded-2xl bg-sand-soft px-1 py-2.5">
                      <span className="text-[13px] text-ink-3">{k}</span>
                      <span className="font-pinyin text-xl font-semibold">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1 rounded-[18px] bg-sand-soft px-4 py-3.5 text-[15px] leading-[22px]">
              <span>
                <span className="font-semibold">เสียงต้น</span> เช่น <span className="font-pinyin">b p m f</span>
              </span>
              <span>
                <span className="font-semibold">เสียงท้าย</span> เช่น <span className="font-pinyin">a o e i u ü</span>
              </span>
            </div>
          </>
        );
      },
    },
  ],
  3: [
    {
      title: "วรรณยุกต์มี 4 เสียง",
      sub: "พยางค์เดียวกัน เปลี่ยนวรรณยุกต์ ความหมายเปลี่ยน",
      say: "แตะฟังไล่ทีละเสียง",
      body: (ctx) => (
        <div className="overflow-hidden rounded-[22px] border-[1.5px] border-line bg-card">
          {MA.map((m, i) => (
            <div key={m.py} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? "border-t border-line" : ""}`}>
              <Speaker small label={`ฟังเสียง ${m.py}`} onClick={() => ctx.say(m.zh)} />
              <span className={`w-12 font-pinyin text-2xl ${TONE_TEXT[m.tone]}`}>{m.py}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold leading-[22px]">
                  เสียง {m.tone} ·{" "}
                  <span lang="zh" className="font-[family-name:var(--font-sc)]">
                    {m.zh}
                  </span>{" "}
                  {m.th}
                </span>
                <span className="text-[13px] leading-[19px] text-ink-3">{TONE_HINT[m.tone]}</span>
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      title: (
        <>
          เสียง <span className="text-tone2">2</span> กับเสียง <span className="text-tone3">3</span>
        </>
      ),
      sub: "ฟังแล้วทำมือตาม",
      say: "ลองฟังสลับกัน 2–3 ครั้ง",
      body: (ctx) => (
        <>
          <div className={two}>
            <ToneCard tone={2} ctx={ctx} />
            <ToneCard tone={3} ctx={ctx} />
          </div>
          <RealPair a={ctx.w("玩")} b={ctx.w("晚")} />
        </>
      ),
    },
    {
      title: (
        <>
          เสียง <span className="text-tone1">1</span> กับเสียง <span className="text-tone4">4</span>
        </>
      ),
      sub: "ฟังแล้วทำมือตาม",
      say: "เสียง 1 ลากยาว เสียง 4 สั้นและหนัก",
      body: (ctx) => (
        <>
          <div className={two}>
            <ToneCard tone={1} ctx={ctx} />
            <ToneCard tone={4} ctx={ctx} />
          </div>
          <RealPair a={ctx.w("歌")} b={ctx.w("个")} />
        </>
      ),
    },
    {
      title: "สีบอกวรรณยุกต์",
      sub: "พินอินในแอปนี้ใช้สีเดียวกันทุกหน้า",
      say: "เห็นสีก็รู้ว่าเสียงไหน",
      body: ({ w }) => (
        <>
          <div className="grid grid-cols-5 gap-1.5 text-center">
            {[1, 2, 3, 4, 5].map((t) => (
              <div key={t} className="flex flex-col items-center gap-0.5 rounded-2xl border-[1.5px] border-line bg-card px-1 py-2.5">
                <span className={`font-pinyin text-xl ${TONE_TEXT[t]}`}>{t === 5 ? "ma" : MA[t - 1].py}</span>
                <span className="text-[12px] leading-4 text-ink-3">{t === 5 ? "เสียงเบา" : `เสียง ${t}`}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {["妈妈", "学生", "谢谢"].map((h) => (
              <WordCard key={h} word={w(h)} />
            ))}
          </div>
        </>
      ),
    },
  ],
};

export default function LessonPage() {
  return (
    <Suspense>
      <LessonKeyed />
    </Suspense>
  );
}

function LessonKeyed() {
  const sp = useSearchParams();
  return <Lesson key={sp.toString()} stageId={Number(sp.get("stage")) || 1} />;
}

function Lesson({ stageId }: { stageId: number }) {
  const router = useRouter();
  const stage = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
  const parts = PARTS[stage.id];
  const [part, setPart] = useState<number | null>(null); // 0-based · null = กำลังอ่านว่าค้างตอนไหน
  const [words, setWords] = useState<Word[]>(wordCache ?? []);
  const [noVoice, setNoVoice] = useState(false);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      const done = loadFoundation().parts[stage.id] ?? 0;
      setPart(done >= parts.length ? 0 : done); // อ่านจบแล้วกลับมา = เริ่มตอนแรก · ค้างอยู่ = ต่อตอนที่ค้าง
    });
    (async () => {
      if (wordCache) return;
      const { data } = await supabase
        .from("words")
        .select("id, hanzi, pinyin, meaning_th, meaning_en, th_reviewed, audio_path, hsk_level, category")
        .eq("hsk_level", 1)
        .in("hanzi", NEED);
      if (!data) return;
      wordCache = data as Word[];
      if (alive) setWords(wordCache);
    })();
    return () => {
      alive = false;
    };
  }, [stage.id, parts.length]);

  const ctx = useMemo<Ctx>(
    () => ({
      w: (h) => words.find((x) => x.hanzi === h),
      say: (zh) => {
        if (!speakZh(zh)) setNoVoice(true);
      },
      noVoice,
    }),
    [words, noVoice],
  );

  if (part === null) return <div className="flex-1" aria-busy="true" />;
  const p = parts[part];
  const last = part === parts.length - 1;
  const nextStage = STAGES.find((s) => s.id === stage.id + 1);

  function next() {
    markPart(stage.id, (part ?? 0) + 1);
    if (!last) setPart((part ?? 0) + 1);
    else router.push(nextStage ? `/foundation/lesson?stage=${nextStage.id}` : "/foundation/ear");
  }

  return (
    <>
      <div className="sticky top-0 z-20 flex items-center gap-2 bg-paper px-2 pb-2 pt-3">
        <Link href="/foundation" aria-label="ปิด" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-sand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="font-[family-name:var(--font-display)] text-base font-medium leading-[22px]">
            ด่าน {stage.id} · {stage.title}
          </div>
          <div className="text-[13px] leading-[18px] text-ink-3">
            {parts.length > 1 ? `ตอนที่ ${part + 1} จาก ${parts.length} · ไม่เกิน 2 นาที` : `ประมาณ ${stage.time} · ไม่มีสอบ`}
          </div>
        </div>
        {parts.length > 1 && (
          <div className="pr-3 font-[family-name:var(--font-display)] text-[15px] font-medium">
            {part + 1} / {parts.length}
          </div>
        )}
      </div>
      <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-[5px] bg-sand">
        <span className="block h-2.5 rounded-[5px] bg-honey transition-[width]" style={{ width: `${((part + 1) / parts.length) * 100}%` }} />
      </span>

      <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-5">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-[family-name:var(--font-display)] text-[22px] font-medium leading-8">{p.title}</h1>
          <span className="text-[15px] leading-[22px] text-ink-3">{p.sub}</span>
        </div>
        {p.body(ctx)}
        {noVoice && (
          <p className="rounded-[18px] bg-sand-soft px-4 py-3 text-sm leading-[21px] text-ink-2">
            เครื่องนี้ไม่มีเสียงอ่านภาษาจีน ปุ่มฟังของ mā má mǎ mà จึงไม่มีเสียง ฟังจากคู่คำจริงแทนได้
          </p>
        )}
        <div className="flex items-end gap-2">
          <Mascot className="h-14 w-14 shrink-0" mood="encourage" />
          <div className="flex-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-3.5 py-3 text-[15px] leading-[22px]">{p.say}</div>
        </div>
      </div>

      <FootBar>
        <div className="flex gap-3">
          {!(last && !nextStage) && (
            <Link href="/foundation/ear" className="btn-second flex min-h-14 flex-1 basis-0 items-center justify-center rounded-2xl text-base">
              ข้ามไปฝึกหู
            </Link>
          )}
          <button type="button" onClick={next} className="btn-main flex min-h-14 flex-[2] basis-0 items-center justify-center rounded-2xl text-lg">
            {!last ? "ถัดไป" : nextStage ? `ไปด่าน ${nextStage.id}` : "ไปฝึกหู"}
          </button>
        </div>
      </FootBar>
    </>
  );
}

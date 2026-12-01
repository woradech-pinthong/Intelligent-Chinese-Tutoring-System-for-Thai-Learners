"use client";

// 🎮 เกม — ตามร่างหน้าบ้านของตะวัน: Game-Menu (ขั้นที่ 3 ของแผนวันนี้ · ?plan=1) กับ Game-Free (เล่นเพิ่มเองนอกแผน)
// ระบบเลือกเกมให้ 1 เกม เลือกเองได้ (สมุดกฎ FE-05) · ทำอย่างเดียวก็พอ · ไม่นับคะแนนควิซ
// เกมที่มี: แยกเสียงเร็ว (FE-17) · จับคู่เสียงกับความหมาย (FE-16 · ต้องเรียนแล้วอย่างน้อย 4 คำ)

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TopBar } from "@/components/Screen";
import { Mascot } from "@/components/Mascot";
import { LoadingScreen } from "@/components/SystemState";
import { Stars } from "@/components/GameBits";
import { useJourney } from "@/lib/journey";
import { loadFoundation } from "@/lib/foundation";
import { MATCH_PAIRS, clock, loadGameStats, recentEarMisses, recommendedGame, type GameStats } from "@/lib/games";

const Play = ({ on }: { on: boolean }) => (
  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${on ? "bg-bamboo text-on-bamboo shadow-[0_3px_0_var(--color-bamboo-dark)]" : "bg-sand text-bamboo"}`}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  </span>
);

const Ill = ({ kind }: { kind: "speed" | "match" }) => (
  <span aria-hidden="true" className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-[18px] bg-sand-soft text-bamboo">
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {kind === "speed" ? (
        <>
          <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
          <path d="M4 14h3v5H4zM17 14h3v5h-3z" />
        </>
      ) : (
        <>
          <rect x="3.5" y="5" width="7" height="14" rx="2" />
          <rect x="13.5" y="5" width="7" height="14" rx="2" />
          <path d="M10.5 12h3" />
        </>
      )}
    </svg>
  </span>
);

export default function GamesPage() {
  return (
    <Suspense>
      <GamesInner />
    </Suspense>
  );
}

function GamesInner() {
  const plan = useSearchParams().get("plan") === "1";
  const j = useJourney();
  const [stats, setStats] = useState<GameStats | null>(null);
  const [misses, setMisses] = useState(0);
  const [rec, setRec] = useState<"speed" | "match" | null>(null);
  const canMatch = j.learnedWords >= MATCH_PAIRS;

  useEffect(() => {
    if (j.loading) return;
    queueMicrotask(() => {
      const m = recentEarMisses(Date.now());
      setStats(loadGameStats());
      setMisses(m);
      setRec(recommendedGame(loadFoundation(), m, canMatch));
    });
  }, [j.loading, canMatch]);

  if (!stats || !rec) return <LoadingScreen />;

  const q = plan ? "?plan=1" : "";
  const games = {
    speed: {
      href: `/games/speed${q}`,
      title: (
        <>
          แยกเสียง <span className="text-tone2">2</span> กับ <span className="text-tone3">3</span>
        </>
      ),
      note: (
        <>
          ได้ยินแล้วแตะให้ทัน · <span className="whitespace-nowrap">ประมาณ 2 นาที</span>
        </>
      ),
      extra:
        stats.speedBest !== undefined ? (
          <span className="mt-0.5 self-start rounded-full bg-sand px-2.5 py-[3px] text-[13px] font-semibold leading-[18px] text-ink-2">ดีที่สุด ถูก {stats.speedBest} ข้อ</span>
        ) : null,
      minutes: 2,
      locked: false,
    },
    match: {
      href: `/match${q}`,
      title: <>จับคู่เสียงกับความหมาย</>,
      note: canMatch ? `${MATCH_PAIRS} คู่ · ประมาณ 3 นาที` : "เปิดหลังเรียนครบ 4 คำ",
      extra: stats.matchStars ? (
        <span className="mt-0.5 flex items-center gap-2">
          <Stars n={stats.matchStars} size={18} />
          {stats.matchBestMs !== undefined && <span className="text-[13px] text-ink-3">เร็วที่สุด {clock(stats.matchBestMs)}</span>}
        </span>
      ) : null,
      minutes: 3,
      locked: !canMatch,
    },
  };
  const other = rec === "speed" ? "match" : "speed";
  const recLabel = rec === "speed" && misses > 0 ? `ล่าสุดพลาดข้อแยกเสียง ${misses} ข้อ` : rec === "speed" ? "ฝึกหูเสียง 2 กับ 3" : "ทวนคำที่เรียนแล้ว";

  const gameCard = (id: "speed" | "match", go: boolean) => {
    const g = games[id];
    const inner = (
      <>
        <Ill kind={id} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">{g.title}</span>
          <span className="text-[13px] leading-[19px] text-ink-3">{g.note}</span>
          {g.extra}
        </span>
        {!g.locked && <Play on={go} />}
      </>
    );
    const cls = `flex items-center gap-3.5 rounded-[22px] bg-card p-4 ${go ? "border-2 border-bamboo shadow-[0_4px_0_var(--color-bamboo-line)]" : "border-[1.5px] border-line"}`;
    return g.locked ? (
      <div className={`${cls} opacity-70`} aria-disabled="true">
        {inner}
      </div>
    ) : (
      <Link href={g.href} className={cls}>
        {inner}
      </Link>
    );
  };

  return (
    <>
      <TopBar title={plan ? "ซ่อมจุดที่พลาด" : "เกม"} backHref="/" />
      {plan && (
        <span aria-hidden="true" className="mx-5 block h-2.5 overflow-hidden rounded-[5px] bg-sand">
          <span className="block h-2.5 w-full rounded-[5px] bg-honey" />
        </span>
      )}
      <div className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-3">
        {plan && <span className="text-center text-[15px] text-ink-3">ขั้นสุดท้ายของแผนวันนี้ · ซ่อมจุดที่พลาด</span>}
        <div className="flex items-end gap-2">
          <Mascot className="h-[68px] w-[68px] shrink-0" mood="greet" />
          <div className="mb-1.5 flex flex-1 flex-col gap-0.5 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-3.5 py-3">
            <span className="font-[family-name:var(--font-display)] text-lg font-medium leading-[26px]">{plan ? "ขั้นสุดท้าย เล่นเกมสั้น ๆ" : "เล่นสั้น ๆ จากคำที่เรียนแล้ว"}</span>
            <span className="text-[13px] leading-[19px] text-ink-3">{plan ? "ระบบเลือกจากข้อที่คุณพลาด · " : ""}
              <span className="whitespace-nowrap">ไม่นับคะแนนควิซ</span>
              {plan ? "" : " · เล่นกี่รอบก็ได้"}</span>
          </div>
        </div>
        <section className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">
            {plan ? "ระบบเลือกให้" : "แนะนำ"} · {recLabel}
          </div>
          {gameCard(rec, true)}
        </section>
        <section className="flex flex-col gap-2">
          <div className="px-1 text-[13px] font-semibold text-ink-3">{plan ? "หรือเลือกเอง" : "เกมอื่น"}</div>
          {gameCard(other, false)}
          {plan && <span className="px-1.5 text-[13px] text-ink-3">ทำอย่างเดียวก็พอ</span>}
        </section>
      </div>
      {plan && (
        <div className="sticky bottom-0 z-20 flex flex-col gap-1 border-t-[1.5px] border-line bg-card px-5 pb-[max(env(safe-area-inset-bottom),14px)] pt-3">
          <Link href={games[rec].href} className="btn-main flex min-h-14 w-full items-center justify-center rounded-2xl text-lg">
            เล่นเกมที่แนะนำ · {games[rec].minutes} นาที
          </Link>
          <Link href="/" className="flex min-h-11 items-center justify-center text-[15px] font-semibold text-bamboo">
            ข้ามขั้นนี้
          </Link>
        </div>
      )}
    </>
  );
}

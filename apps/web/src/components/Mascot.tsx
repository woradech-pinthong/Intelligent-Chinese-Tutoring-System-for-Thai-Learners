// มาสคอต 小星 (เสี่ยวซิง) — ดาวดวงเดียวกับโลโก้ 星航 เป็นตัวละครนำทาง
// วาดตามแผ่น "แนวทางหน้าตา" ในร่างหน้าบ้านผู้เรียนของตะวัน (1 ธ.ค. 2569)
// กติกาการใช้: แนะนำตัวที่จอแรก แล้วโผล่เฉพาะตอนสำคัญ · ไม่โผล่ระหว่างทำข้อสอบ · มีตัวเดียว ไม่เพิ่มตัวอื่น
//   greet     = ทักทาย (จอแรก เข้าสู่ระบบ หน้าวันนี้ หน้าหมวด แผนของคุณ ประโยคตัวอย่าง)
//   encourage = ให้กำลังใจ (เฉลยข้อที่พลาด จอแจ้งผิด ยังไม่ผ่านเกณฑ์)
//   celebrate = ฉลอง (จบวัน ผ่านควิซ ผ่านด่าน ฝึกครบชุด ผลหลังเรียน)

export type MascotMood = "greet" | "encourage" | "celebrate";

const INK = "#3E2A1E";
const BODY = "50,14 63.5,35.4 88,41.6 71.9,61.1 73.5,86.4 50,77 26.5,86.4 28.1,61.1 12,41.6 36.5,35.4";

export function Mascot({
  className = "h-14 w-14",
  mood = "greet",
  shadow = false,
  sparkle = false,
}: {
  className?: string;
  mood?: MascotMood;
  /** เงาใต้ตัว (ใช้ตอนยืนทักทายข้างกรอบคำพูด) */
  shadow?: boolean;
  /** ประกายดาวเล็กมุมขวาบน */
  sparkle?: boolean;
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="เสี่ยวซิง">
      {shadow && <ellipse cx="50" cy="95" rx="24" ry="3.5" fill="#E6D7BF" />}
      <polygon points={BODY} fill="#F2C46D" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      {mood === "greet" && (
        <>
          <circle cx="43" cy="52" r="3.4" fill={INK} />
          <circle cx="57" cy="52" r="3.4" fill={INK} />
          <circle cx="44.2" cy="50.8" r="1.1" fill="#FFFDF8" />
          <circle cx="58.2" cy="50.8" r="1.1" fill="#FFFDF8" />
          <ellipse cx="36.5" cy="60" rx="4.2" ry="2.6" fill="#E8957A" opacity=".55" />
          <ellipse cx="63.5" cy="60" rx="4.2" ry="2.6" fill="#E8957A" opacity=".55" />
          <path d="M45.5 60.5q4.5 4.5 9 0" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {mood === "encourage" && (
        <>
          <circle cx="43" cy="53" r="3.6" fill={INK} />
          <circle cx="57" cy="53" r="3.6" fill={INK} />
          <path d="M45 63h10" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {mood === "celebrate" && (
        <>
          <path d="M39 53q4-4.5 8 0M53 53q4-4.5 8 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="36.5" cy="60" rx="4.2" ry="2.6" fill="#E8957A" opacity=".6" />
          <ellipse cx="63.5" cy="60" rx="4.2" ry="2.6" fill="#E8957A" opacity=".6" />
          <path d="M43 59q7 9 14 0z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        </>
      )}
      {sparkle && <path d="M88 10l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z" fill="#D9A441" />}
    </svg>
  );
}

// เสี่ยวซิงพูด — กรอบคำพูดที่มีหางชี้หาตัว (มุมล่างซ้ายของกรอบแหลม) พูดสั้น ๆ
export function MascotSays({
  children,
  className = "",
  mascotClassName = "h-[84px] w-[84px]",
  mood = "greet",
}: {
  children: React.ReactNode;
  className?: string;
  mascotClassName?: string;
  mood?: MascotMood;
}) {
  return (
    <div className={`flex items-end gap-2 ${className}`}>
      <Mascot className={`${mascotClassName} shrink-0`} mood={mood} shadow />
      <div className="mb-2.5 flex-1 rounded-[20px] rounded-bl-md border-[1.5px] border-line bg-card px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">
        {children}
      </div>
    </div>
  );
}

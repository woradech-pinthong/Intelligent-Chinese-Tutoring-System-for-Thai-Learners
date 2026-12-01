import { createClient } from "@supabase/supabase-js";

// ต่อ Supabase จากฝั่งเว็บด้วย anon key (public — ปลอดภัยที่จะอยู่ใน frontend)
// ตาราง words เปิดอ่านสาธารณะ (RLS: public read) → ดึงได้เลยไม่ต้องล็อกอิน
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// คำที่เปลี่ยนไปใช้ "เสียงคนจริง" แทนเสียงสังเคราะห์ (บอลฟังเทียบแล้วเลือก 2 ธ.ค. 2569 — เริ่มจากคำเดียวก่อน)
//   ที่มา: ชุดเสียงคำ HSK ของ Yue Tan (มหาวิทยาลัย Caen · 2009) สัญญาอนุญาต CC BY-SA 3.0 — ต้องให้เครดิต (หน้าช่วยเหลือ + data/audio-credits.md)
//   ไฟล์อยู่คนละที่กับเสียงเดิม (words-human/) จึงไม่กระทบเว็บรุ่นที่ยังไม่มีโค้ดนี้ · จะเพิ่มคำ: อัปไฟล์แล้วเติม path ตรงนี้
const HUMAN_AUDIO: Record<string, string> = {
  "words/1.mp3": "words-human/1.mp3", // 爱
};

// public URL ของไฟล์เสียงใน Storage (bucket 'audio')
export function audioUrl(path: string): string {
  return `${supabaseUrl}/storage/v1/object/public/audio/${HUMAN_AUDIO[path] ?? path}`;
}

export type Word = {
  id: number;
  hanzi: string;
  pinyin: string;
  meaning_th: string;
  meaning_en: string[];
  th_reviewed: boolean;
  audio_path: string | null;
  hsk_level: number;
  category?: number | null; // หมวด 1-5 (โครงทีมอนุมัติ 26 ก.ค.)
};

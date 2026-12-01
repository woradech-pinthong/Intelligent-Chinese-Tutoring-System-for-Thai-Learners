// สั่ง next build แล้วลองใหม่เองเมื่อล้มเพราะ "โหลดฟอนต์จาก Google ไม่ครบ" เท่านั้น
//
// ทำไมต้องมี (2 ธ.ค. 2569): next build (Turbopack) ล้มแบบสุ่มราว 1 ใน 3–6 ครั้ง ทั้งในเครื่องและบน Vercel ด้วยข้อความ
//   Module not found: Can't resolve '@vercel/turbopack-next/internal/font/google/font'
//   next/font/google queries have exactly one entry
// ฟอนต์ที่ล้มเปลี่ยนไปทุกครั้ง (noto_sans บ้าง noto_sans_sc บ้าง) และรันซ้ำโดยไม่แก้อะไรก็ผ่าน = ไม่ใช่ความผิดของโค้ด
// ตั้งแต่หน้าบ้านใหม่ใช้ฟอนต์ Google 6 ตัว (เดิม 3) โอกาสล้มต่อครั้งจึงสูงขึ้น — ตัวอย่างบน Vercel ของรอบ 11 กับรอบ 12 ล้มเพราะเรื่องนี้
//
// ข้อผิดพลาดอื่นทั้งหมด (type error · import ผิด ฯลฯ) ไม่ลองใหม่ จบด้วยรหัสเดิมทันที — สคริปต์นี้ไม่กลบบั๊กจริง

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const MAX_TRIES = 6; // เคยเจอล้มติดกัน 3 ครั้ง (ตอน build ถี่ ๆ) จึงเผื่อไว้
const WAIT_MS = 4000; // เว้นจังหวะก่อนลองใหม่
const FONT_FLAKE = /internal\/font\/google|next\/font\/google queries/;
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");

for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
  const r = spawnSync(process.execPath, [next, "build", ...process.argv.slice(2)], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  const fontFlake = r.status !== 0 && FONT_FLAKE.test(out);
  if (fontFlake && attempt < MAX_TRIES) {
    // ไม่พ่น error ฟอนต์หลายร้อยบรรทัดของรอบที่จะลองใหม่ — บอกบรรทัดเดียวพอ
    console.log(`[build] ครั้งที่ ${attempt}: โหลดฟอนต์จาก Google ไม่ครบ (อาการสุ่มของ next build) — ลองใหม่`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, WAIT_MS);
    continue;
  }
  process.stdout.write(r.stdout ?? "");
  process.stderr.write(r.stderr ?? "");
  if (attempt > 1 && r.status === 0) console.log(`[build] ผ่านในครั้งที่ ${attempt}`);
  process.exit(r.status ?? 1);
}

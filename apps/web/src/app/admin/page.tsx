"use client";

// หลังบ้าน (ผู้ดูแลระบบ) — ทำตามร่างหน้าของตะวันฉบับที่ 26 (docs/02_ดีไซน์-Mockup/ร่างหน้าผู้ดูแลระบบ · ตัดสิน 1 ธ.ค. 2569)
// และขั้นตอนที่อาจารย์วาง (นัดรอบ 9): ชนิดชุด → หมวด → จำนวนข้อต่อรูปแบบ → "สร้าง" → ชุดมีเลขฉบับ → เปิดให้ผู้เรียน
// ทุกอย่างคุยกับ API /admin/* (apps/api/app/admin.py) · ข้อทุกข้อเป็นแถวในตาราง items อ้างรหัสคำ ไม่ปั้นสดในเบราว์เซอร์
// สิทธิ์: ผู้ดูแลพิมพ์รหัส (ADMIN_TOKEN) 1 ครั้งต่อแท็บ → เก็บใน sessionStorage ส่งเป็นหัว X-Admin-Token (ไม่ฝังในโค้ด ไม่ลง localStorage)
// สถานะชุด: draft ร่าง · approved เปิดให้ผู้เรียน · closed ปิด · suspended เลิกใช้ (migration 0008)

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { audioUrl } from "@/lib/supabase";
import { Icon, type IconName } from "@/components/Icon";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const TOKEN_KEY = "xh_admin_token";

// ---------- ชนิดข้อมูลจาก API ----------
type Kind = "quiz" | "practice" | "pretest" | "mock" | "placement";
type KindRule = { id: Kind; label: string; minutes: number; min: number; scope: "one" | "all"; clock: boolean; exact?: number; listen?: number; pass_pct?: number };
type Catalog = {
  kinds: KindRule[];
  categories: { id: number; name_th: string; words_ready: number; words_with_audio: number; words_with_image: number; sentences_ready: number; sentences_pending: number; sentences_audio: number; tone_ready: number; retro_ready: number }[];
  formats: { id: string; label: string; module: string; skill: string | null; needs: string | null; available: boolean; note: string | null }[];
};
type Status = "draft" | "pending" | "approved" | "closed" | "rejected" | "suspended";
type FormRow = {
  id: number; code: string; version: number; name_th: string; kind: Kind; hsk_level: number; item_count: number | null; time_limit_s: number | null;
  status: Status; published_at: string | null; created_at: string;
  categories: string | null; sessions: number; pending_items: number; imported_items: number; ai_items: number;
};
type BlueprintRow = { id: number; module: string; item_format: string; category: number | null; skill_id: number | null; item_count: number };
type Approver = { id: string; display_name: string | null; role: string };
type Choice = { label: string; correct: boolean };
type ItemView = { position: number; id: number; format: string; category: number | null; stem: string; audio_path: string | null; choices: Choice[]; status: string; imported: boolean; answerText?: string; traps?: Record<string, string>; audioText?: string };
type FormHead = { id: number; code: string; version: number; name_th: string; kind: Kind; item_count: number; status: string };
type DetailItem = {
  position: number; id: number; item_type: string; module: string; category: number | null; stem: string; audio_path: string | null; status: string;
  choices: { word_id?: number | null; sentence_id?: number | null; label: string; role?: string }[] | null;
  answer_key: { word_id?: number; sentence_id?: number; answer?: boolean; position?: number; order?: string[]; traps?: Record<string, string>; variant?: string };
  choice_texts: { position: number; text: string; is_correct: boolean }[] | null;
};
type Sentence = {
  id: number; category: number | null; tokens: string[]; pinyin: string; meaning_th: string; focus_th: string | null; status: string; approved_at: string | null;
  source_attribution: string | null; skill_code: string | null; skill_name: string | null; approved_by_name: string | null; used_in_items: number; audio_path: string | null;
};
type Word = { id: number; hanzi: string; pinyin: string; meaning_th: string | null; category: number | null; audio_path: string | null; th_reviewed: boolean; review_status: string | null };

const STATUS_TH: Record<string, string> = { draft: "ร่าง", pending: "รอตรวจ", approved: "เปิดให้ผู้เรียน", closed: "ปิด", rejected: "ตีกลับ", suspended: "เลิกใช้" };
const KIND_DESC: Record<Kind, string> = {
  quiz: "ผู้เรียนทำตอนจบหมวด เพื่อเช็กว่าเข้าใจหมวดนั้นหรือยัง · ครั้งแรกได้ชุดนี้ ทำซ้ำได้ข้อสุ่มใหม่ตามสัดส่วนเดิม",
  practice: "ผู้เรียนทำระหว่างเรียน ตอนกดฝึกฟังหรือฝึกอ่านในหมวด ไม่แสดงนาฬิกา · ค่าเริ่มต้นมีครบทุกแบบฝึกที่ตรวจคำตอบได้ในแอป (ฟัง 5 อ่าน 5 เรียงประโยค 2)",
  pretest: "ทำก่อนเริ่มเรียน แล้วทำชุดเดิมอีกครั้งหลังเรียน ใช้เทียบผลก่อนกับหลังเรียน (ชุดเดียว เจนครั้งเดียว)",
  mock: "ข้อสอบจำลองรูปแบบ HSK 1 ผู้เรียนเลือกทำเองจากเมนู ไม่บังคับ · 40 ข้อ ฟัง 20 อ่าน 20",
  placement: "แบบทดสอบวัดระดับ — นำเข้าจากไฟล์ที่ให้ AI ร่าง ทีมตรวจก่อนเปิด",
};
// จำนวนข้อเริ่มต้นต่อหมวด เมื่อเลือกชนิดชุด (ตามร่างตะวัน: ควิซ/ฝึก ฟัง 4 อ่าน 4 จริงเท็จ 2 · ก่อน-หลัง รวม 20 · จำลอง ฟัง 20 อ่าน 20)
// ควิซ/ฝึก (ต่อชุด) ตามกฎ QZ-01 ฟัง 4 + อ่าน 4 + เขียน 2: ฟังคำ 2 · ฟังแยกวรรณยุกต์ 2 · อ่านความหมาย 2 · ความหมาย→ตัวจีน 2 · เรียงประโยค 2
//   (หมวดที่ประโยคอนุมัติยังไม่พอ ใช้จริง/เท็จ 2 แทนเรียงประโยคชั่วคราว) · ก่อน-หลังเรียน หมวดละ 4 · จำลอง หมวดละ ฟัง 4 อ่าน 4 = 40
const DEFAULT_COUNTS: Record<string, Record<string, number>> = {
  quiz: { listen_word: 2, listen_tone: 2, read_meaning: 2, meaning_hanzi: 2, word_order: 2 },
  // ชุดฝึกในหมวด = ครบทุกแบบฝึกที่ตรวจคำตอบได้ในแอป (12 ข้อ · ข้อจากประโยครวม 5 = ประโยคหมวดละ 5 ใช้ประโยคละข้อ)
  practice: { listen_word: 2, listen_tone: 1, listen_initial: 1, listen_sentence_tf: 1, read_meaning: 1, meaning_hanzi: 1, true_false: 1, read_sentence: 1, fill_blank: 1, word_order: 2 },
  pretest: { listen_word: 2, read_meaning: 2 },
  mock: { listen_word: 2, listen_tone: 2, read_meaning: 2, meaning_hanzi: 2 },
};
const moduleTh = (m: string) => (m === "listening" ? "ฟัง" : m === "grammar" ? "เรียงประโยค (เขียน)" : "อ่าน");
const TRAP_TH: Record<string, string> = {
  "TL-TONE-T3AS2": "ดักจุดผิดคนไทย: ได้ยินเสียง 3 เป็นเสียง 2", "TL-TONE-T2AS3": "ดักจุดผิดคนไทย: ได้ยินเสียง 2 เป็นเสียง 3",
  "TL-RETRO-FLAT-MERGE": "ดักจุดผิดคนไทย: แยกเสียงม้วนลิ้น zh ch sh กับ z c s ไม่ออก", "TL-RETRO-R-L": "ดักจุดผิดคนไทย: ได้ยิน r เป็น l",
};
// ข้อที่ใช้ประโยค (1 ประโยคใช้ได้ข้อเดียวต่อชุด) · ข้อที่ต้องมีเสียงประโยค
const SENTENCE_FMTS = ["word_order", "read_sentence", "fill_blank", "listen_sentence_tf"];
const FORMAT_OF_TYPE: Record<string, string> = { true_false: "true_false", listen_pick_image: "listen_image", word_order: "word_order", sentence_mcq: "read_sentence", fill_blank: "fill_blank", sentence_tf: "listen_sentence_tf" };
const timeText = (k: KindRule | undefined, s?: number | null) => {
  const min = s ? Math.round(s / 60) : k?.minutes;
  if (!min) return "ไม่จำกัดเวลา";
  return `${min} นาที${k && !k.clock ? " ไม่แสดงนาฬิกา" : ""}`;
};

// ---------- ตัวช่วยเรียก API ----------
class ApiError extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}
async function api<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", "X-Admin-Token": token, ...(init?.headers ?? {}) } });
  } catch {
    throw new ApiError(0, "ติดต่อเซิร์ฟเวอร์ไม่ได้ — ถ้าใช้บนคลาวด์ เซิร์ฟเวอร์อาจกำลังตื่น รอสักครู่แล้วลองใหม่");
  }
  if (!res.ok) {
    let detail = `${res.status}`;
    try {
      const j = await res.json();
      detail = typeof j.detail === "string" ? j.detail : Array.isArray(j.detail) ? j.detail.map((d: { msg?: string }) => d.msg ?? JSON.stringify(d)).join(" · ") : JSON.stringify(j.detail ?? j);
    } catch { /* ไม่มี body */ }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

function fromDetail(it: DetailItem): ItemView {
  let choices: Choice[] = [];
  if (it.choice_texts?.length) choices = it.choice_texts.map((c) => ({ label: c.text, correct: c.is_correct }));
  else if (it.choices?.length) {
    if (it.item_type === "true_false" || it.item_type === "sentence_tf") choices = [{ label: "จริง", correct: it.answer_key.answer === true }, { label: "เท็จ", correct: it.answer_key.answer === false }];
    else if (it.item_type === "sentence_mcq") choices = it.choices.map((c) => ({ label: c.label, correct: c.sentence_id === it.answer_key.sentence_id }));
    else choices = it.choices.map((c) => ({ label: c.label, correct: c.word_id === it.answer_key.word_id }));
  }
  const imported = it.item_type === "imported_mcq";
  const format = imported ? "imported" : it.item_type === "pick_pinyin" ? (it.answer_key.variant === "retro" ? "listen_initial" : "listen_tone")
    : FORMAT_OF_TYPE[it.item_type] ?? (it.module === "listening" ? "listen_word" : it.module === "vocab" ? "meaning_hanzi" : "read_meaning");
  if (it.item_type === "word_order") choices = (it.choices ?? []).map((c) => ({ label: c.label, correct: false }));
  return { position: it.position, id: it.id, format, category: it.category, stem: it.stem, audio_path: it.audio_path, choices, status: it.status, imported,
    answerText: it.answer_key.order?.join(" "), traps: it.answer_key.traps,
    audioText: it.item_type === "sentence_tf" ? it.choices?.find((c) => c.role === "audio")?.label : undefined };
}

/** โจทย์ของข้อ — ข้อเรียงคำ/ฟังประโยคเป็นข้อความไทย · เติมคำ = ประโยคเว้นช่อง + คำแปลไทยกำกับ · ฟังประโยคบอกด้วยว่าเสียงที่เปิดคือประโยคไหน */
function StemView({ it }: { it: ItemView }) {
  const thai = it.format === "word_order" || it.format === "listen_sentence_tf";
  const [zh, th] = it.format === "fill_blank" ? [it.stem.split(" — ")[0], it.stem.split(" — ").slice(1).join(" — ")] : [it.stem, ""];
  return (
    <>
      <div className={`mt-0.5 break-words text-lg ${thai ? "" : "font-[family-name:var(--font-sc)]"}`}>
        {it.format === "word_order" ? `เรียงคำให้เป็นประโยค: “${it.stem}”` : it.format === "listen_sentence_tf" ? `ข้อความ: “${it.stem}” ตรงกับเสียงไหม` : zh}
      </div>
      {th && <div className="text-sm text-[#555B63]">คำแปล: {th}</div>}
      {it.audioText && <div className="text-xs text-[#555B63]">เสียงที่เปิด: <span className="font-[family-name:var(--font-sc)] text-sm">{it.audioText}</span></div>}
    </>
  );
}

// ---------- ชิ้นส่วน UI เล็ก ๆ ----------
type BtnKind = "primary" | "ghost" | "danger" | "review";
function Btn({ children, onClick, kind = "ghost", disabled, type = "button", label }: { children: React.ReactNode; onClick?: () => void; kind?: BtnKind; disabled?: boolean; type?: "button" | "submit"; label?: string }) {
  const base = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
  const look = {
    primary: "bg-ocean-700 text-white hover:bg-ocean-800",
    ghost: "border border-[#DEDED8] bg-white text-[#39414B] hover:bg-[#F0F0EC]",
    danger: "border border-[#E3B4AA] bg-white text-[#A3301B] hover:bg-coral-soft",
    review: "border border-[#E4C77A] bg-star-soft text-star-ink hover:bg-[#FBE9C0]",
  }[kind];
  return <button type={type} onClick={onClick} disabled={disabled} aria-label={label} className={`${base} ${look}`}>{children}</button>;
}
function Badge({ children, tone = "gray" }: { children: React.ReactNode; tone?: "gray" | "green" | "amber" | "blue" | "red" | "slate" }) {
  const t = { gray: "bg-[#EEEEEA] text-[#555B63]", green: "bg-[#E3F4EB] text-[#146C43]", amber: "bg-star-soft text-star-ink", blue: "bg-ocean-50 text-ocean-700", red: "bg-coral-soft text-[#9B3B30]", slate: "bg-[#E6E8EC] text-[#39414B]" }[tone];
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}
const statusTone = (s: string) => (s === "approved" ? "green" : s === "closed" ? "slate" : s === "suspended" ? "gray" : "amber") as "green" | "slate" | "gray" | "amber";
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#DEDED8] bg-white p-5 ${className}`}>{children}</section>;
}
function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" | "error" | "ok" }) {
  const t = { info: "border-ocean-200 bg-ocean-50 text-ocean-800", warn: "border-[#F3D9A4] bg-star-soft text-star-ink", error: "border-[#F3C4BE] bg-coral-soft text-[#9B3B30]", ok: "border-[#B8E0C9] bg-[#E9F6EF] text-[#146C43]" }[tone];
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${t}`}>{children}</div>;
}

// ---------- กล่องยืนยัน (แทน window.confirm ให้เหมือนร่าง) ----------
type AskOpts = { text: string; yes: string; no?: string; danger?: boolean };
type Ask = (o: AskOpts) => Promise<boolean>;
function useAsk(): [React.ReactNode, Ask] {
  const [cur, setCur] = useState<(AskOpts & { resolve: (v: boolean) => void }) | null>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const ask = useCallback<Ask>((o) => new Promise<boolean>((resolve) => setCur({ ...o, resolve })), []);
  useEffect(() => { if (cur) yesRef.current?.focus(); }, [cur]);
  const close = (v: boolean) => { cur?.resolve(v); setCur(null); };
  const el = cur ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4" onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="ask-text" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <p id="ask-text" className="text-[15px] leading-relaxed text-[#1F2328]">{cur.text}</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Btn onClick={() => close(false)}>{cur.no ?? "ยกเลิก"}</Btn>
          <button ref={yesRef} type="button" onClick={() => close(true)}
            className={`inline-flex min-h-11 items-center rounded-lg px-3.5 py-2 text-sm font-medium text-white ${cur.danger ? "bg-[#A3301B] hover:bg-[#8A2816]" : "bg-ocean-700 hover:bg-ocean-800"}`}>{cur.yes}</button>
        </div>
      </div>
    </div>
  ) : null;
  return [el, ask];
}

// ---------- หน้าหลัก ----------
type Preset = { kind: Kind; cats: number[]; counts: Record<string, number>; step: number };
type View =
  | { name: "list" }
  | { name: "create"; preset?: Preset; key: number }
  | { name: "import" }
  | { name: "bank" }
  | { name: "form"; id: number; fresh?: boolean; shortages?: string[] };

export default function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [tokenChecked, setTokenChecked] = useState(false);
  useEffect(() => {
    try { setToken(sessionStorage.getItem(TOKEN_KEY)); } catch { /* private mode */ }
    setTokenChecked(true);
  }, []);
  const logout = useCallback(() => { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } setToken(null); }, []);
  if (!tokenChecked) return null;
  if (!token) return <TokenGate onOk={(t) => { try { sessionStorage.setItem(TOKEN_KEY, t); } catch { /* ignore */ } setToken(t); }} />;
  return <Admin token={token} onLogout={logout} />;
}

function TokenGate({ onOk }: { onOk: (t: string) => void }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api<Catalog>("/admin/catalog", v.trim()); onOk(v.trim()); }
    catch (ex) { setErr(ex instanceof ApiError && ex.status === 401 ? "รหัสไม่ถูก" : (ex as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <Card>
        <h1 className="text-xl font-semibold">หลังบ้าน 星航</h1>
        <p className="mt-1 text-sm text-[#555B63]">ใส่รหัสผู้ดูแล (ADMIN_TOKEN ของเซิร์ฟเวอร์) — จำไว้เฉพาะแท็บนี้ ปิดแท็บแล้วต้องใส่ใหม่</p>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
          <label className="text-sm font-medium" htmlFor="tok">รหัสผู้ดูแล</label>
          <input id="tok" type="password" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" className="min-h-11 rounded-lg border border-[#DEDED8] px-3 py-2" />
          {err && <Notice tone="error">{err}</Notice>}
          <Btn kind="primary" type="submit" disabled={!v.trim() || busy}>{busy ? "กำลังตรวจ…" : "เข้าหลังบ้าน"}</Btn>
        </form>
        <p className="mt-4 text-xs text-[#6B7178]">API: {API_URL}</p>
      </Card>
    </main>
  );
}

const NAV: { id: "create" | "list" | "import" | "bank"; label: string; icon: IconName }[] = [
  { id: "create", label: "สร้างชุดใหม่", icon: "pencil" },
  { id: "list", label: "ชุดข้อสอบ", icon: "cards" },
  { id: "import", label: "นำเข้าแบบทดสอบวัดระดับ", icon: "target" },
  { id: "bank", label: "คลังคำศัพท์", icon: "book" },
];

function Admin({ token, onLogout }: { token: string; onLogout: () => void }) {
  const [view, setView] = useState<View>({ name: "list" });
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [forms, setForms] = useState<FormRow[]>([]);
  const [approvers, setApprovers] = useState<Approver[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [crumb, setCrumb] = useState<string | null>(null);
  const [askEl, ask] = useAsk();
  const createKey = useRef(1);

  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [c, f, a] = await Promise.all([api<Catalog>("/admin/catalog", token), api<{ forms: FormRow[] }>("/admin/forms", token), api<{ approvers: Approver[] }>("/admin/approvers", token)]);
      setCatalog(c); setForms(f.forms); setApprovers(a.approvers);
    } catch (ex) {
      if (ex instanceof ApiError && ex.status === 401) { onLogout(); return; }
      setError((ex as Error).message);
    } finally { setLoading(false); }
  }, [token, onLogout]);
  useEffect(() => { void reload(); }, [reload]);

  // กันปิดแท็บ/รีเฟรชตอนมีงานค้าง
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // เปลี่ยนหน้า — ถ้ามีงานค้าง ถามก่อน (ภาพ "กดเมนูตอนมีงานค้าง" ในร่างตะวัน)
  const go = useCallback(async (v: View) => {
    if (dirty && !(await ask({ text: "มีงานที่ยังไม่ได้บันทึก ออกจากหน้านี้ไหม งานที่ทำค้างไว้จะหาย", yes: "ออกจากหน้านี้", no: "อยู่ต่อ", danger: true }))) return;
    setDirty(false); setCrumb(null); setFlash(null); setView(v);
  }, [dirty, ask]);
  const goNav = (id: (typeof NAV)[number]["id"]) => void go(id === "create" ? { name: "create", key: ++createKey.current } : ({ name: id } as View));
  const navActive = view.name === "form" ? "list" : view.name;

  const formName = view.name === "form" ? forms.find((f) => f.id === view.id)?.name_th : null;
  const crumbs: { label: string; onClick?: () => void }[] = [{ label: "หลังบ้าน" }];
  if (view.name === "list") crumbs.push({ label: "ชุดข้อสอบ" });
  if (view.name === "create") crumbs.push({ label: "ชุดข้อสอบ", onClick: () => void go({ name: "list" }) }, { label: "สร้างชุดใหม่" });
  if (view.name === "form") crumbs.push({ label: "ชุดข้อสอบ", onClick: () => void go({ name: "list" }) }, { label: formName ?? `ชุด ${view.id}` });
  if (view.name === "import") crumbs.push({ label: "นำเข้าแบบทดสอบวัดระดับ" });
  if (view.name === "bank") crumbs.push({ label: "คลังคำศัพท์" });
  if (crumb) crumbs.push({ label: crumb });

  return (
    <div className="md:flex md:min-h-screen">
      {askEl}
      <aside className="border-b border-[#DEDED8] bg-white md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-2 px-4 py-3 md:block md:px-5 md:py-5">
          <div>
            <div className="text-lg font-semibold text-ocean-800">หลังบ้าน 星航</div>
            <div className="hidden text-xs text-[#6B7178] md:block">ผู้ดูแลระบบ · HSK 1</div>
          </div>
          <div className="flex gap-2 md:hidden">
            <Link href="/" className="inline-flex min-h-11 items-center px-1 text-sm text-ocean-700 underline-offset-2 hover:underline">หน้าผู้เรียน</Link>
            <Btn onClick={onLogout}>ออก</Btn>
          </div>
        </div>
        <nav aria-label="เมนูหลังบ้าน" className="flex flex-wrap gap-1 px-2 pb-2 md:flex-col md:flex-nowrap md:px-3 md:pb-0">
          {NAV.map((n) => (
            <button key={n.id} type="button" onClick={() => goNav(n.id)} aria-current={navActive === n.id ? "page" : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium ${navActive === n.id ? "bg-ocean-700 text-white" : "text-[#39414B] hover:bg-[#F0F0EC]"}`}>
              <Icon name={n.icon} className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{n.label}</span>
            </button>
          ))}
        </nav>
        <div className="hidden flex-col gap-2 px-5 pt-6 md:flex">
          <Link href="/" className="text-sm text-ocean-700 underline-offset-2 hover:underline">← หน้าผู้เรียน</Link>
          <button type="button" onClick={onLogout} className="self-start text-sm text-[#555B63] underline-offset-2 hover:underline">ออกจากหลังบ้าน</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-6">
        <nav aria-label="ตำแหน่งหน้า" className="mb-4 text-sm text-[#555B63]">
          <ol className="flex flex-wrap items-center gap-1">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden="true">›</span>}
                {c.onClick ? <button type="button" onClick={c.onClick} className="text-ocean-700 underline-offset-2 hover:underline">{c.label}</button>
                  : <span className={i === crumbs.length - 1 ? "font-medium text-[#1F2328]" : ""} aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
              </li>
            ))}
          </ol>
        </nav>
        {error && <div className="mb-4"><Notice tone="error">{error} <button className="ml-2 underline" onClick={() => void reload()}>ลองใหม่</button></Notice></div>}
        {loading && !catalog ? <p className="text-[#555B63]">กำลังโหลด…</p> : catalog && (
          <>
            {view.name === "list" && flash && <div className="mb-4"><Notice tone="ok">{flash} <button className="ml-2 underline" onClick={() => setFlash(null)}>ปิด</button></Notice></div>}
            {view.name === "list" && <FormList forms={forms} catalog={catalog} token={token} ask={ask} onChanged={reload} onOpen={(id) => void go({ name: "form", id })} onImport={() => void go({ name: "import" })} onCreate={() => void go({ name: "create", key: ++createKey.current })} />}
            {view.name === "create" && <CreateWizard key={view.key} preset={view.preset} catalog={catalog} forms={forms} token={token} onDirty={setDirty} onCrumb={setCrumb}
              onDone={(id, shortages) => { setDirty(false); setCrumb(null); void reload(); setView({ name: "form", id, fresh: true, shortages }); }}
              onManyDone={(n, shortages) => { setDirty(false); setCrumb(null); void reload(); setFlash(`สร้างแล้ว ${n} ชุด (หมวดละ 1 ชุด) — เป็นร่างทั้งหมด กด “ดูข้อสอบ” ทีละชุดเพื่อตรวจแล้วเปิดให้ผู้เรียน` + (shortages.length ? ` · ได้ไม่ครบ: ${shortages.join(" · ")}` : "")); setView({ name: "list" }); }}
              onCancel={() => void go({ name: "list" })} />}
            {view.name === "import" && <ImportView token={token} catalog={catalog} onDirty={setDirty} onCrumb={setCrumb} onDone={(id) => { setDirty(false); setCrumb(null); void reload(); setView({ name: "form", id, fresh: true }); }} onCancel={() => void go({ name: "list" })} />}
            {view.name === "bank" && <WordBank token={token} catalog={catalog} approvers={approvers} ask={ask} onChanged={reload} onCrumb={setCrumb} />}
            {view.name === "form" && <FormDetail key={view.id} id={view.id} fresh={!!view.fresh} shortages={view.shortages ?? []} token={token} catalog={catalog} forms={forms} approvers={approvers} ask={ask} onChanged={reload}
              onBack={() => void go({ name: "list" })}
              onCopyNext={(p) => void go({ name: "create", preset: p, key: ++createKey.current })} />}
          </>
        )}
      </main>
    </div>
  );
}
function kindRule(catalog: Catalog, k: Kind) { return catalog.kinds.find((x) => x.id === k); }
function kindLabel(catalog: Catalog, k: Kind) { return kindRule(catalog, k)?.label ?? k; }

// ---------- ปุ่มสถานะชุด (ใช้ทั้งหน้ารายการและหน้าชุด) ----------
function useFormActions(token: string, ask: Ask, catalog: Catalog, forms: FormRow[], onChanged: () => Promise<void>) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (f: FormRow, path: string, method = "POST", after?: () => void) => {
    setBusyId(f.id); setMsg(null);
    try { await api(path, token, { method }); after?.(); await onChanged(); }
    catch (ex) { setMsg((ex as Error).message); }
    finally { setBusyId(null); }
  };
  const open = async (f: FormRow) => {
    const cur = forms.find((x) => x.code === f.code && x.status === "approved" && x.id !== f.id);
    if (cur && !(await ask({ text: `ตอนนี้ผู้เรียนเห็น “${cur.name_th}” อยู่ เปลี่ยนเป็น “${f.name_th}” ไหม ชุดเดิมจะถูกปิด`, yes: "เปลี่ยนชุดที่เปิด" }))) return;
    await run(f, `/admin/forms/${f.id}/publish`);
  };
  const close = async (f: FormRow) => {
    const who = f.kind === "quiz" || f.kind === "practice" ? "ผู้เรียนในหมวดนี้" : "ผู้เรียน";
    const post = f.kind === "pretest" && f.sessions > 0 ? ` ผู้เรียน ${f.sessions} รอบที่ทำชุดนี้ตอนก่อนเรียนยังได้ชุดนี้ตอนหลังเรียน` : "";
    if (!(await ask({ text: `ปิด “${f.name_th}” ใช่ไหม ${who}จะไม่เห็น${kindLabel(catalog, f.kind)}จนกว่าจะเปิดชุดใดชุดหนึ่ง${post}`, yes: "ปิดชุดนี้" }))) return;
    await run(f, `/admin/forms/${f.id}/close`);
  };
  const remove = async (f: FormRow, after?: () => void) => {
    if (!(await ask({ text: `ลบ “${f.name_th}” ใช่ไหม ยังไม่มีผู้เรียนทำชุดนี้ ลบแล้วกู้คืนไม่ได้`, yes: "ลบชุด", danger: true }))) return;
    await run(f, `/admin/forms/${f.id}`, "DELETE", after);
  };
  const retire = async (f: FormRow) => {
    if (!(await ask({ text: `เลิกใช้ “${f.name_th}” ใช่ไหม ชุดนี้มีผู้เรียนทำแล้ว ${f.sessions} รอบ จึงไม่ลบทิ้ง ระบบจะเก็บชุดนี้และผลของผู้เรียนไว้ ย้ายไปอยู่ใน “ชุดที่เลิกใช้แล้ว” นำกลับมาใช้ได้`, yes: "เลิกใช้ชุดนี้" }))) return;
    await run(f, `/admin/forms/${f.id}/retire`);
  };
  const restore = (f: FormRow) => run(f, `/admin/forms/${f.id}/restore`);
  return { busyId, msg, open, close, remove, retire, restore };
}

function FormButtons({ f, a, onView, onDeleted }: { f: FormRow; a: ReturnType<typeof useFormActions>; onView?: () => void; onDeleted?: () => void }) {
  const busy = a.busyId === f.id;
  const active = f.status === "approved";
  const retired = f.status === "suspended";
  const needPost = f.kind === "pretest" && f.sessions > 0;
  return (
    <div className="flex flex-wrap gap-2">
      {onView && (f.pending_items > 0 ? <Btn kind="review" onClick={onView}>ตรวจและอนุมัติ</Btn> : <Btn onClick={onView}>ดูข้อสอบ</Btn>)}
      {retired ? <Btn disabled={busy} onClick={() => void a.restore(f)}>นำกลับมาใช้</Btn> : active ? (
        <Btn disabled={busy} onClick={() => void a.close(f)}>ปิด</Btn>
      ) : (
        <>
          {f.pending_items === 0 && <Btn kind="primary" disabled={busy} onClick={() => void a.open(f)}>เปิดให้ผู้เรียน</Btn>}
          {f.sessions === 0 ? <Btn kind="danger" disabled={busy} onClick={() => void a.remove(f, onDeleted)}>ลบ</Btn>
            : !needPost && <Btn disabled={busy} onClick={() => void a.retire(f)}>เลิกใช้</Btn>}
        </>
      )}
    </div>
  );
}

// ---------- รายการชุด ----------
function FormList({ forms, catalog, token, ask, onChanged, onOpen, onImport, onCreate }: { forms: FormRow[]; catalog: Catalog; token: string; ask: Ask; onChanged: () => Promise<void>; onOpen: (id: number) => void; onImport: () => void; onCreate: () => void }) {
  const a = useFormActions(token, ask, catalog, forms, onChanged);
  const [showRetired, setShowRetired] = useState<Record<string, boolean>>({});
  const live = forms.filter((f) => f.status === "approved");
  const catName = (id: number) => catalog.categories.find((c) => c.id === id)?.name_th ?? `หมวด ${id}`;
  const inCat = (f: FormRow, c: number) => (f.kind === "quiz" || f.kind === "practice") && (f.categories ?? "").split(",").includes(String(c));
  const groups: { id: string; title: string; sub: string; rows: FormRow[]; always?: boolean }[] = [
    { id: "pl", title: "แบบทดสอบวัดระดับ", sub: "นำเข้าจากไฟล์ที่ให้ AI ร่าง · ทีมตรวจก่อน · เปิดให้ผู้เรียนได้ทีละ 1 ชุด · ถูกตั้งแต่ 60% แนะนำ HSK 2", rows: forms.filter((f) => f.kind === "placement"), always: true },
    { id: "all", title: "ทุกหมวด — ก่อน-หลังเรียน และข้อสอบจำลอง", sub: "ชุดดึงข้อจากทุกหมวด หมวดละเท่ากัน", rows: forms.filter((f) => f.kind === "pretest" || f.kind === "mock") },
    ...catalog.categories.map((c) => ({ id: `c${c.id}`, title: `หมวด ${c.id} · ${c.name_th}`, sub: `คำที่ใช้ได้ ${c.words_ready} คำ`, rows: forms.filter((f) => inCat(f, c.id)) })),
  ];
  const plOpen = live.some((f) => f.kind === "placement");
  const renderRow = (f: FormRow) => {
    const rule = kindRule(catalog, f.kind);
    const catsText = f.categories && f.categories !== "รวม" && (f.kind === "quiz" || f.kind === "practice") ? f.categories.split(",").map((x) => catName(Number(x))).join(" / ") : "ทุกหมวด";
    return (
      <li key={f.id} className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{f.name_th}</span>
            <Badge tone={statusTone(f.status)}>{STATUS_TH[f.status] ?? f.status}</Badge>
            {f.ai_items > 0 && <Badge tone="blue">AI ร่าง</Badge>}
            {f.pending_items > 0 && <Badge tone="red">รอตรวจ {f.pending_items} ข้อ</Badge>}
          </div>
          <p className="text-xs text-[#555B63]">{kindLabel(catalog, f.kind)} · {f.code} · ฉบับ {f.version} · {f.item_count ?? 0} ข้อ · {timeText(rule, f.time_limit_s)} · {catsText} · ผู้เรียนทำแล้ว {f.sessions} รอบ</p>
        </div>
        <FormButtons f={f} a={a} onView={() => onOpen(f.id)} />
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ชุดข้อสอบ</h1>
        <Btn kind="primary" onClick={onCreate}>+ สร้างชุดใหม่</Btn>
      </div>
      <Card className="border-ocean-200 bg-ocean-50">
        <h2 className="text-base font-semibold text-ocean-800">ตอนนี้ผู้เรียนเห็นอะไร</h2>
        {live.length === 0 ? <p className="mt-1 text-sm text-ocean-700">ยังไม่มีชุดที่เปิดให้ผู้เรียน</p> : (
          <ul className="mt-2 grid gap-1 text-sm text-ocean-800 md:grid-cols-2">
            {live.map((f) => <li key={f.id}>• <span className="font-medium">{kindLabel(catalog, f.kind)}</span>{(f.kind === "quiz" || f.kind === "practice") && f.categories ? ` หมวด ${f.categories}` : ""} — {f.name_th} <span className="text-ocean-600">({f.code} ฉบับ {f.version} · {f.item_count ?? 0} ข้อ)</span></li>)}
          </ul>
        )}
      </Card>
      {a.msg && <Notice tone="error">{a.msg}</Notice>}
      {forms.length === 0 && <Notice>ยังไม่มีชุดเลย — กด “สร้างชุดใหม่” เพื่อประกอบชุดแรกจากคลังคำ</Notice>}
      {groups.map((g) => {
        const act = g.rows.filter((f) => f.status !== "suspended");
        const ret = g.rows.filter((f) => f.status === "suspended");
        if (!g.always && g.rows.length === 0) return null;
        const open = !!showRetired[g.id];
        return (
          <Card key={g.id}>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-base font-semibold">{g.title}</h2><p className="text-xs text-[#555B63]">{g.sub}</p></div>
              {g.id === "pl" && <Btn onClick={onImport}>นำเข้าชุดใหม่</Btn>}
            </div>
            {g.id === "pl" && !plOpen && <div className="mb-2"><Notice tone="warn">{g.rows.length ? "ยังไม่ได้เปิดชุดไหน" : "ยังไม่มีชุด"} ผู้เรียนจึงยังไม่เห็นแบบทดสอบวัดระดับ</Notice></div>}
            {act.length > 0 && <ul className="divide-y divide-[#EEEEEA]">{act.map(renderRow)}</ul>}
            {ret.length > 0 && (
              <div className="mt-2 border-t border-[#EEEEEA] pt-2">
                <button type="button" aria-expanded={open} onClick={() => setShowRetired((p) => ({ ...p, [g.id]: !open }))} className="flex min-h-11 items-center gap-1 text-sm font-medium text-[#555B63]">
                  <span aria-hidden="true" className={`inline-block transition ${open ? "rotate-90" : ""}`}>›</span> ชุดที่เลิกใช้แล้ว {ret.length} ชุด
                </button>
                {open && <ul className="divide-y divide-[#EEEEEA]">{ret.map(renderRow)}</ul>}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// ---------- สร้างชุด 4 ขั้น ----------
const STEPS = [{ n: 1, label: "ชนิดชุด" }, { n: 2, label: "หมวด" }, { n: 3, label: "จำนวนข้อ" }, { n: 4, label: "สรุปและสร้าง" }];
function CreateWizard({ preset, catalog, forms, token, onDirty, onCrumb, onDone, onManyDone, onCancel }: {
  preset?: Preset; catalog: Catalog; forms: FormRow[]; token: string; onDirty: (d: boolean) => void; onCrumb: (c: string | null) => void;
  onDone: (id: number, shortages: string[]) => void; onManyDone: (n: number, shortages: string[]) => void; onCancel: () => void;
}) {
  const [step, setStep] = useState(preset?.step ?? 1);
  const [kind, setKind] = useState<Kind | null>(preset?.kind ?? null);
  const [cats, setCats] = useState<number[]>(preset?.cats ?? []);
  const [counts, setCountsRaw] = useState<Record<string, number>>(preset?.counts ?? {});
  const [touched, setTouched] = useState(!!preset);
  const setCounts = (fn: (p: Record<string, number>) => Record<string, number>) => { setTouched(true); setCountsRaw(fn); };
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const kinds = catalog.kinds.filter((k) => k.id !== "placement");
  const rule = kind ? kindRule(catalog, kind) : undefined;
  const formats = catalog.formats.filter((f) => f.available && !(kind === "mock" && f.id === "word_order"));
  const scopeAll = rule?.scope === "all";
  const chosenCats = scopeAll ? catalog.categories.map((c) => c.id) : cats;
  const perCat = formats.reduce((a, f) => a + (counts[f.id] ?? 0), 0);
  const listenPerCat = formats.filter((f) => f.module === "listening").reduce((a, f) => a + (counts[f.id] ?? 0), 0);
  const total = perCat * chosenCats.length;
  const setTotal = scopeAll ? total : perCat;   // จำนวนข้อต่อ 1 ชุด
  const minReady = Math.min(...chosenCats.map((id) => catalog.categories.find((c) => c.id === id)?.words_ready ?? 0), Infinity);
  const catOf = (id: number) => catalog.categories.find((c) => c.id === id);
  // ข้อจากประโยค 1 ประโยคใช้ได้ข้อเดียวต่อชุด → รวมทุกแบบที่ใช้ประโยคต้องไม่เกินจำนวนประโยคที่อนุมัติแล้วของหมวด
  const sentNeed = SENTENCE_FMTS.reduce((a, id) => a + (formats.some((f) => f.id === id) ? counts[id] ?? 0 : 0), 0);
  const sentShort = chosenCats.filter((id) => (catOf(id)?.sentences_ready ?? 0) < sentNeed);
  const audioShort = chosenCats.filter((id) => (catOf(id)?.sentences_audio ?? 0) < (counts.listen_sentence_tf ?? 0));
  const toneShort = chosenCats.filter((id) => (catOf(id)?.tone_ready ?? 0) < (counts.listen_tone ?? 0));
  const retroShort = chosenCats.filter((id) => (catOf(id)?.retro_ready ?? 0) < (counts.listen_initial ?? 0));
  // ค่าเริ่มต้นตามชนิดชุด — แบบที่ยังทำไม่ได้/ประโยคไม่พอ ย้ายจำนวนไปแบบที่ใช้คำแทน (เรียงประโยคเก็บไว้ท้ายสุด ตาม QZ-01)
  const FALLBACK: Record<string, string> = { read_sentence: "read_meaning", fill_blank: "meaning_hanzi", listen_sentence_tf: "listen_word", word_order: "true_false", listen_initial: "listen_tone" };
  const fit = (start: Record<string, number>, cs: number[]) => {
    const d: Record<string, number> = { ...start };
    const move = (id: string, n: number) => { if (n <= 0) return; const to = FALLBACK[id]; d[id] -= n; if (!d[id]) delete d[id]; d[to] = (d[to] ?? 0) + n; };
    const ok = (id: string) => catalog.formats.some((f) => f.id === id && f.available);
    const minOf = (key: "sentences_ready" | "sentences_audio" | "retro_ready") => Math.min(...cs.map((id) => catOf(id)?.[key] ?? 0), Infinity);
    for (const id of Object.keys(FALLBACK)) if (d[id] && !ok(id)) move(id, d[id]);
    if (d.listen_sentence_tf && minOf("sentences_audio") < d.listen_sentence_tf) move("listen_sentence_tf", d.listen_sentence_tf - Math.max(0, minOf("sentences_audio")));
    if (d.listen_initial && minOf("retro_ready") < d.listen_initial) move("listen_initial", d.listen_initial - Math.max(0, minOf("retro_ready")));
    for (const id of ["read_sentence", "fill_blank", "listen_sentence_tf", "word_order"]) {
      const over = SENTENCE_FMTS.reduce((a, x) => a + (d[x] ?? 0), 0) - minOf("sentences_ready");
      if (over > 0 && d[id]) move(id, Math.min(over, d[id]));
    }
    return d;
  };
  const defaultsFor = (k: Kind, cs: number[]) => fit(DEFAULT_COUNTS[k] ?? {}, cs);
  const contentShort = sentShort.length + audioShort.length + retroShort.length > 0;
  const groups = ["ฟัง", "อ่าน", "เรียงประโยค (เขียน)"].map((g) => ({ g, list: formats.filter((f) => moduleTh(f.module) === g) })).filter((x) => x.list.length);
  const perCatText = (key: "sentences_ready" | "sentences_audio" | "retro_ready" | "tone_ready") => chosenCats.map((id) => `หมวด ${id}: ${catOf(id)?.[key] ?? 0}`).join(" · ");
  const HINT: Record<string, () => string> = {
    listen_tone: () => "ตัวลวงเป็นวรรณยุกต์ใกล้กัน (เน้นคู่ 2↔3) ติดป้ายจุดผิดคนไทยให้อัตโนมัติ",
    listen_initial: () => `ตัวลวงสลับเสียงม้วนลิ้น zh ch sh ↔ z c s และ r ↔ l ติดป้ายจุดผิดคนไทยให้อัตโนมัติ · คำที่ใช้ได้ ${perCatText("retro_ready")}`,
    listen_sentence_tf: () => `เปิดเสียงประโยค แล้วโชว์คำแปล (ตรงหรือเป็นของประโยคที่ใช้คำคล้ายกัน) · ประโยคที่มีเสียง ${perCatText("sentences_audio")}`,
    read_sentence: () => "ตัวลวงเป็นคำแปลของประโยคอื่นที่ใช้คำคล้ายกัน ต้องอ่านทั้งประโยคถึงแยกออก",
    fill_blank: () => "เจาะคำไวยากรณ์ที่คนไทยมักพลาดก่อน (的 个 也 都 了 …) · มีคำแปลไทยกำกับ ให้เฉลยมีข้อเดียว",
    word_order: () => "สลับลำดับคำของประโยค ผู้เรียนเรียงกลับให้ถูก",
  };
  const countProblem = (() => {
    if (!rule) return null;
    if (perCat === 0) return "ยังไม่ได้ใส่จำนวนข้อ";
    if (rule.exact) {
      const listen = listenPerCat * chosenCats.length;
      const read = rule.exact - (rule.listen ?? 0);
      if (setTotal !== rule.exact || listen !== rule.listen) return `${rule.label}ต้องมี ${rule.exact} ข้อพอดี ฟัง ${rule.listen} อ่าน ${read} (หมวดละ ฟัง ${(rule.listen ?? 0) / 5} อ่าน ${read / 5}) — ตอนนี้ ${setTotal} ข้อ ฟัง ${listen} อ่าน ${setTotal - listen}`;
    }
    if (setTotal < rule.min) return `${rule.label}ต้องมีอย่างน้อย ${rule.min} ข้อต่อชุด — ตอนนี้ ${setTotal} ข้อ`;
    if (sentShort.length) return `ข้อที่ใช้ประโยค (เรียงคำ · อ่านประโยค · เติมคำ · ฟังประโยค) รวม ${sentNeed} ข้อต่อหมวด แต่ประโยคที่ทีมอนุมัติแล้วมีไม่พอ: ${sentShort.map((id) => `หมวด ${id} มี ${catOf(id)?.sentences_ready ?? 0}`).join(" · ")} — 1 ประโยคใช้ได้ข้อเดียวต่อชุด ลดข้อพวกนี้ หรือให้ทีมอนุมัติประโยคเพิ่มที่ คลังคำศัพท์ › ประโยค`;
    if (audioShort.length) return `ประโยคที่มีไฟล์เสียงไม่พอสำหรับข้อฟังประโยค: ${audioShort.map((id) => `หมวด ${id} มี ${catOf(id)?.sentences_audio ?? 0}`).join(" · ")}`;
    if (toneShort.length) return `คำที่ออกข้อแยกวรรณยุกต์ได้ไม่พอ: ${toneShort.map((id) => `หมวด ${id} มี ${catOf(id)?.tone_ready ?? 0}`).join(" · ")}`;
    if (retroShort.length) return `คำที่ออกข้อแยกเสียงม้วนลิ้นได้ไม่พอ: ${retroShort.map((id) => `หมวด ${id} มี ${catOf(id)?.retro_ready ?? 0}`).join(" · ")}`;
    if (perCat > minReady) return `เกินจำนวนคำที่ใช้ได้ในหมวดที่เล็กสุด (${minReady} คำ) — ลดจำนวนลง`;
    return null;
  })();
  const valid: Record<number, boolean> = { 1: !!kind, 2: chosenCats.length > 0, 3: !countProblem, 4: true };
  const reachable = (n: number) => STEPS.filter((s) => s.n < n).every((s) => valid[s.n]);

  useEffect(() => { onDirty(!!kind); }, [kind, onDirty]);
  useEffect(() => { onCrumb(`ขั้น ${step} · ${STEPS[step - 1].label}`); return () => onCrumb(null); }, [step, onCrumb]);

  const pickKind = (k: Kind) => {
    setKind(k);
    const all = kindRule(catalog, k)?.scope === "all";
    setCountsRaw(defaultsFor(k, all ? catalog.categories.map((c) => c.id) : cats)); setTouched(false);
    if (all) setCats([]);
  };
  const goStep = (n: number) => {
    if (n === 3 && kind && !touched) setCountsRaw(defaultsFor(kind, chosenCats));   // ปรับค่าเริ่มต้นตามหมวดที่เลือก (ถ้ายังไม่ได้แก้เอง)
    setStep(n);
  };
  // หมวดที่ "ยังไม่มี" ชุดชนิดนี้ (ปุ่มเลือกทุกหมวดที่ยังไม่มี — ร่างตะวัน)
  const missingCats = kind && !scopeAll ? catalog.categories.map((c) => c.id).filter((c) => !forms.some((f) => f.kind === kind && f.status !== "suspended" && (f.categories ?? "").split(",").includes(String(c)))) : [];

  const create = async () => {
    if (!kind || !rule) return;
    setBusy(true); setErr(null);
    const rowsFor = (cs: number[]) => cs.flatMap((c) => formats.filter((f) => (counts[f.id] ?? 0) > 0).map((f) => ({ item_format: f.id, category: c, item_count: counts[f.id] })));
    // ชุดทุกหมวด (ก่อน-หลังเรียน/จำลอง) = 1 ชุดรวม · ชุดรายหมวด (ควิซ/ฝึก) = หมวดละ 1 ชุด
    const groups = scopeAll ? [chosenCats] : chosenCats.map((c) => [c]);
    const made: { id: number; shortages: string[] }[] = [];
    try {
      for (const cs of groups) {
        const nm = name.trim() ? (groups.length > 1 ? `${name.trim()} หมวด ${cs[0]}` : name.trim()) : null;
        const out = await api<{ form: FormHead; shortages: string[] }>("/admin/forms/compose", token, { method: "POST", body: JSON.stringify({ kind, hsk_level: 1, name_th: nm, time_limit_s: rule.minutes * 60, blueprint: rowsFor(cs) }) });
        made.push({ id: out.form.id, shortages: out.shortages });
      }
      if (made.length === 1) onDone(made[0].id, made[0].shortages);
      else onManyDone(made.length, made.flatMap((m) => m.shortages));
    } catch (ex) {
      setErr((made.length ? `สร้างแล้ว ${made.length} ชุด แล้วสะดุด: ` : "สร้างไม่สำเร็จ: ") + (ex as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">สร้างชุดใหม่</h1>
        <Btn onClick={onCancel}>ยกเลิก กลับไปรายการ</Btn>
      </div>
      <ol className="flex flex-wrap gap-2 text-sm" aria-label="ขั้นตอน">
        {STEPS.map((s) => {
          const can = s.n !== step && reachable(s.n);
          return (
            <li key={s.n}>
              <button type="button" disabled={!can && s.n !== step} onClick={() => { if (can) goStep(s.n); }} aria-current={s.n === step ? "step" : undefined}
                className={`min-h-11 rounded-full px-3 py-1 ${s.n === step ? "bg-ocean-700 text-white" : can ? "bg-ocean-100 text-ocean-800 hover:bg-ocean-200" : "bg-[#EEEEEA] text-[#6B7178]"}`}>
                {s.n} · {s.label}
              </button>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <Card>
          <h2 className="mb-3 text-base font-semibold">ขั้น 1 · เลือกชนิดชุด</h2>
          {[{ t: "ใช้ระหว่างเรียน", s: "ชุดอยู่ในหมวดเดียว", ks: ["quiz", "practice"] }, { t: "วัดผลก่อน-หลังเรียน และข้อสอบจำลอง", s: "ชุดดึงข้อจากทุกหมวด", ks: ["pretest", "mock"] }].map((g) => (
            <div key={g.t} className="mb-4 last:mb-0">
              <div className="mb-2"><div className="text-sm font-semibold">{g.t}</div><div className="text-xs text-[#555B63]">{g.s}</div></div>
              <div className="grid gap-3 md:grid-cols-2">
                {kinds.filter((k) => g.ks.includes(k.id)).map((k) => (
                  <button key={k.id} type="button" onClick={() => pickKind(k.id)} aria-pressed={kind === k.id}
                    className={`rounded-xl border p-4 text-left transition ${kind === k.id ? "border-ocean-600 bg-ocean-50" : "border-[#DEDED8] hover:bg-[#F6F6F3]"}`}>
                    <div className="font-semibold">{k.label}</div>
                    <div className="mt-1 text-sm text-[#555B63]">{KIND_DESC[k.id]}</div>
                    <div className="mt-2 text-xs text-ocean-700">เวลาทำ {timeText(k)} · {k.exact ? `${k.exact} ข้อพอดี` : `อย่างน้อย ${k.min} ข้อ`}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}

      {step === 2 && (
        <Card>
          <h2 className="mb-1 text-base font-semibold">ขั้น 2 · เลือกหมวด</h2>
          <p className="mb-3 text-sm text-[#555B63]">{scopeAll ? "ชุดชนิดนี้ดึงข้อจากทุกหมวดเท่า ๆ กัน (เลือกไว้ให้แล้ว)" : "เลือกได้หลายหมวด — ระบบจะสร้างหมวดละ 1 ชุด"}</p>
          {!scopeAll && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-[#555B63]">เลือกแล้ว {cats.length} หมวด</span>
              {missingCats.length > 0 && <Btn onClick={() => setCats(missingCats)}>เลือกทุกหมวดที่ยังไม่มี{rule?.label}</Btn>}
            </div>
          )}
          <div className="grid gap-2 md:grid-cols-2">
            {catalog.categories.map((c) => {
              const on = chosenCats.includes(c.id);
              return (
                <button key={c.id} type="button" disabled={scopeAll} aria-pressed={on} onClick={() => setCats((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id].sort()))}
                  className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left ${on ? "border-ocean-600 bg-ocean-50" : "border-[#DEDED8]"} disabled:opacity-80`}>
                  <span><span className="font-medium">หมวด {c.id}</span> · {c.name_th}</span>
                  <span className="shrink-0 text-xs text-[#555B63]">{c.words_ready} คำ</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <h2 className="mb-1 text-base font-semibold">ขั้น 3 · กำหนดจำนวนข้อของแต่ละรูปแบบ ({scopeAll ? "ต่อหมวด × 5 หมวด" : "ต่อชุด"})</h2>
          <p className="mb-3 text-sm text-[#555B63]">ระบบประกอบข้อจากคลังคำและประโยคที่ทีมตรวจแล้ว — ตัวลวงมาจากหมวดเดียวกันก่อน · ข้อทุกข้อลงตารางข้อสอบ อ้างรหัสคำ/รหัสประโยค · {rule?.exact ? `ต้องได้ ${rule.exact} ข้อพอดี` : `ขั้นต่ำ ${rule?.min} ข้อต่อชุด`}</p>
          {sentNeed > 0 && <p className="mb-2 rounded-lg bg-[#F4F4F0] px-3 py-2 text-xs text-[#555B63]">ข้อที่ใช้ประโยครวม {sentNeed} ข้อต่อหมวด · ประโยคที่ทีมอนุมัติแล้ว {perCatText("sentences_ready")} — 1 ประโยคใช้ได้ข้อเดียวต่อชุด (ไม่งั้นข้อหนึ่งเฉลยอีกข้อ)</p>}
          {groups.map(({ g, list }) => (
          <section key={g} aria-label={`ทักษะ${g}`}>
          <h3 className="mt-3 text-sm font-semibold text-ocean-700">ทักษะ{g} · {list.reduce((a, f) => a + (counts[f.id] ?? 0), 0)} ข้อ{scopeAll ? "ต่อหมวด" : ""}</h3>
          <ul className="divide-y divide-[#EEEEEA]">
            {list.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{f.label}</div>
                  {HINT[f.id] && <div className="text-xs text-[#555B63]">{HINT[f.id]()}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <Btn label={`ลด ${f.label}`} onClick={() => setCounts((p) => ({ ...p, [f.id]: Math.max(0, (p[f.id] ?? 0) - 1) }))}>−</Btn>
                  <input type="number" min={0} max={30} value={counts[f.id] ?? 0} onChange={(e) => setCounts((p) => ({ ...p, [f.id]: Math.max(0, Math.min(30, Number(e.target.value) || 0)) }))} className="min-h-11 w-16 rounded-lg border border-[#DEDED8] px-2 text-center" aria-label={`จำนวนข้อ ${f.label}`} />
                  <Btn label={`เพิ่ม ${f.label}`} onClick={() => setCounts((p) => ({ ...p, [f.id]: Math.min(30, (p[f.id] ?? 0) + 1) }))}>+</Btn>
                </div>
              </li>
            ))}
          </ul>
          </section>
          ))}
          {catalog.formats.some((f) => !f.available) && <h3 className="mt-4 text-sm font-semibold text-[#6B7178]">แบบฝึกในแอปที่ยังออกข้อจากหลังบ้านไม่ได้</h3>}
          {catalog.formats.filter((f) => !f.available).map((f) => <p key={f.id} className="mt-1 text-xs text-[#6B7178]">— {f.label}: {f.note}</p>)}
          {kind === "mock" && <p className="mt-2 text-xs text-[#6B7178]">— เรียงคำให้เป็นประโยค: ไม่ใช้ในข้อสอบจำลอง (HSK 1 มีแต่ฟังกับอ่าน)</p>}
          <div className="mt-4 flex flex-col gap-2 text-sm">
            <div><Badge tone="blue">{scopeAll ? `${perCat} ข้อ/หมวด × 5 หมวด = ${total} ข้อ` : `${perCat} ข้อต่อชุด${chosenCats.length > 1 ? ` × ${chosenCats.length} ชุด` : ""}`}</Badge></div>
            {countProblem && <Notice tone="warn">{countProblem}
              {contentShort && <button type="button" className="ml-2 font-semibold underline" onClick={() => setCounts((p) => fit(p, chosenCats))}>ย้ายข้อส่วนเกินไปแบบที่ใช้คำแทน</button>}
            </Notice>}
          </div>
        </Card>
      )}

      {step === 4 && kind && rule && (
        <Card>
          <h2 className="mb-3 text-base font-semibold">ขั้น 4 · ตรวจสรุป แล้วสร้างชุดจากคลังคำ</h2>
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            <div><dt className="text-[#555B63]">ชนิดชุด</dt><dd className="font-medium">{rule.label}</dd></div>
            <div><dt className="text-[#555B63]">หมวด</dt><dd className="font-medium">{scopeAll ? "ทุกหมวด (1–5) หมวดละเท่ากัน" : chosenCats.map((c) => `หมวด ${c}`).join(", ")}</dd></div>
            <div><dt className="text-[#555B63]">ข้อ{scopeAll ? "ต่อหมวด" : "ต่อชุด"}</dt><dd className="font-medium">{formats.filter((f) => (counts[f.id] ?? 0) > 0).map((f) => `${f.label} ${counts[f.id]}`).join(" · ")}</dd></div>
            <div><dt className="text-[#555B63]">รวม</dt><dd className="font-medium">{setTotal} ข้อต่อชุด{!scopeAll && chosenCats.length > 1 ? ` · สร้าง ${chosenCats.length} ชุด (หมวดละชุด)` : ""}</dd></div>
            <div><dt className="text-[#555B63]">เวลาทำ</dt><dd className="font-medium">{timeText(rule)}</dd></div>
            <div><dt className="text-[#555B63]">ที่มาของข้อ</dt><dd className="font-medium">ประกอบจากคลังคำที่ทีมตรวจแล้ว (ไม่ได้ใช้ AI)</dd></div>
          </dl>
          <label className="mt-4 block text-sm font-medium" htmlFor="nm">ชื่อชุด (ไม่บังคับ — ว่างไว้ระบบตั้งให้ เช่น “ควิซท้ายหมวด หมวด 1 ฉบับ 2”)</label>
          <input id="nm" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="mt-1 min-h-11 w-full rounded-lg border border-[#DEDED8] px-3 py-2" />
          <p className="mt-3 text-xs text-[#555B63]">ชุดใหม่เป็น “ร่าง” ก่อน — ดูข้อสอบ สุ่มข้อใหม่หรือตัดข้อได้ แล้วกด “เปิดให้ผู้เรียน” · เลขฉบับใหม่ = เลขสูงสุดที่เคยใช้ + 1 (ของเดิมไม่ถูกแก้)</p>
          {err && <div className="mt-3"><Notice tone="error">{err}</Notice></div>}
        </Card>
      )}

      <div className="flex justify-between gap-3">
        <Btn disabled={step === 1} onClick={() => setStep((s) => s - 1)}>ย้อนกลับ</Btn>
        {step < 4 ? <Btn kind="primary" disabled={!valid[step]} onClick={() => goStep(step + 1)}>ถัดไป</Btn>
          : <Btn kind="primary" disabled={busy || !valid[3]} onClick={() => void create()}>{busy ? "กำลังประกอบชุด…" : scopeAll || chosenCats.length === 1 ? "สร้างชุดจากคลังคำ" : `สร้าง ${chosenCats.length} ชุดจากคลังคำ`}</Btn>}
      </div>
    </div>
  );
}

// ---------- รายละเอียดชุด / ผลที่สร้าง ----------
type Undo = { itemId: number; position: number; previous: Record<string, unknown> };
function FormDetail({ id, fresh, shortages, token, catalog, forms, approvers, ask, onChanged, onBack, onCopyNext }: {
  id: number; fresh: boolean; shortages: string[]; token: string; catalog: Catalog; forms: FormRow[]; approvers: Approver[]; ask: Ask;
  onChanged: () => Promise<void>; onBack: () => void; onCopyNext: (p: Preset) => void;
}) {
  const [form, setForm] = useState<FormRow | null>(null);
  const [blueprint, setBlueprint] = useState<BlueprintRow[]>([]);
  const [items, setItems] = useState<ItemView[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [approver, setApprover] = useState<string>(approvers.find((a) => a.role === "approver")?.id ?? "");
  const gone = useRef(false);   // ลบชุดแล้ว → ไม่โหลดรายละเอียดซ้ำ (กัน 404)
  const load = useCallback(async () => {
    try {
      const d = await api<{ form: FormRow; blueprint: BlueprintRow[]; items: DetailItem[] }>(`/admin/forms/${id}`, token);
      setForm(d.form); setBlueprint(d.blueprint); setItems(d.items.map(fromDetail));
    } catch (ex) { setErr((ex as Error).message); }
  }, [id, token]);
  useEffect(() => { void load(); }, [load]);
  const changed = useCallback(async () => { await onChanged(); if (!gone.current) await load(); }, [onChanged, load]);
  const a = useFormActions(token, ask, catalog, forms, changed);
  const act = async (path: string, method = "POST", body?: unknown) => {
    setBusy(true); setErr(null);
    try { const out = await api<Record<string, unknown>>(path, token, { method, body: body ? JSON.stringify(body) : undefined }); await onChanged(); await load(); return out; }
    catch (ex) { setErr((ex as Error).message); return null; }
    finally { setBusy(false); }
  };
  const regen = async (it: ItemView) => {
    const out = await act(`/admin/forms/${id}/items/${it.id}/regenerate`);
    if (out?.previous) setUndo({ itemId: it.id, position: it.position, previous: out.previous as Record<string, unknown> });
  };
  const doUndo = async () => { if (!undo) return; const u = undo; setUndo(null); await act(`/admin/forms/${id}/items/${u.itemId}/undo`, "POST", u.previous); };
  const cut = async (it: ItemView) => {
    if (!(await ask({ text: `ตัดข้อ ${it.position} ออกจากชุด? ข้อถัดไปจะเลื่อนขึ้น`, yes: "ตัดข้อนี้ออก", danger: true }))) return;
    setUndo(null); await act(`/admin/forms/${id}/items/${it.id}`, "DELETE");
  };
  if (!form) return <p className="text-[#555B63]">{err ?? "กำลังโหลด…"}</p>;
  const rule = kindRule(catalog, form.kind);
  const pending = items.filter((i) => i.status !== "approved").length;
  const editable = form.status === "draft" && !form.published_at && form.sessions === 0;   // แก้รายข้อได้เฉพาะชุดร่างที่ยังไม่เคยเปิด (PL-09)
  const minNeed = rule?.exact ?? rule?.min ?? 0;
  const tooFew = rule?.exact ? items.length !== rule.exact : items.length < minNeed;
  const fmtLabel = (f: string) => (f === "imported" ? "อ่านโจทย์แล้วเลือกคำตอบ (นำเข้า)" : catalog.formats.find((x) => x.id === f)?.label ?? f);
  const oneCat = (form.kind === "quiz" || form.kind === "practice") && form.categories && !form.categories.includes(",") ? Number(form.categories) : null;
  const copyNext = fresh && oneCat && oneCat < 5 ? () => {
    const counts: Record<string, number> = {};
    blueprint.forEach((b) => { counts[b.item_format] = (counts[b.item_format] ?? 0) + b.item_count; });
    onCopyNext({ kind: form.kind, cats: [oneCat + 1], counts, step: 3 });
  } : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{form.name_th}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#555B63]">
            <span>{kindLabel(catalog, form.kind)} · {form.code} · ฉบับ {form.version} · HSK {form.hsk_level} · {items.length} ข้อ · {timeText(rule, form.time_limit_s)}</span>
            <Badge tone={statusTone(form.status)}>{STATUS_TH[form.status] ?? form.status}</Badge>
            {form.ai_items > 0 && <Badge tone="blue">AI ร่าง</Badge>}
          </p>
        </div>
        <FormButtons f={form} a={a} onDeleted={() => { gone.current = true; onBack(); }} />
      </div>
      {a.msg && <Notice tone="error">{a.msg}</Notice>}
      {fresh && <Notice tone="ok">{form.imported_items > 0 ? "นำเข้าแล้ว — ข้อทั้งหมดเป็น “รอตรวจ” ให้ทีมตรวจแล้วอนุมัติก่อนเปิดให้ผู้เรียน" : "สร้างชุดแล้ว — ข้อทั้งหมดถูกบันทึกเป็นแถวในตารางข้อสอบ (items) และผูกเข้าชุดนี้ (form_items) · ไม่พอใจข้อไหนกด “สุ่มข้อนี้ใหม่” หรือ “ตัดข้อนี้ออก” ได้ตราบที่ยังเป็นร่าง"}</Notice>}
      {copyNext && <div><Btn onClick={copyNext}>สร้างแบบเดียวกันในหมวด {(oneCat ?? 0) + 1} →</Btn></div>}
      {shortages.length > 0 && <Notice tone="warn">ได้ไม่ครบตามที่ขอ: {shortages.join(" · ")}</Notice>}
      {form.kind === "placement" && <Notice>เกณฑ์: ตอบถูกตั้งแต่ {rule?.pass_pct ?? 60}% (เทียบ 120 จาก 200) แนะนำ HSK 2 · ต่ำกว่านั้นเรียน HSK 1 · เวลาทำ {timeText(rule, form.time_limit_s)}</Notice>}
      {!editable && form.published_at && <p className="text-xs text-[#555B63]">ชุดนี้เคยเปิดให้ผู้เรียนแล้ว จึงถูกแช่แข็ง แก้ข้อไม่ได้ (ผลวิจัยจะได้ไม่เปลี่ยนกลางทาง) — อยากเปลี่ยนให้สร้างฉบับใหม่</p>}
      {pending > 0 && (
        <Card className="border-[#F3D9A4] bg-star-soft">
          <h2 className="font-semibold text-star-ink">ข้อที่นำเข้า {pending} ข้อ ยังรอตรวจ — เปิดให้ผู้เรียนไม่ได้จนกว่าทีมจะอนุมัติ (กติกา CG-02 / CG-09)</h2>
          {tooFew && <p className="mt-1 text-sm text-star-ink">ชุดนี้มี {items.length} ข้อ — {rule?.exact ? `ต้องมี ${rule.exact} ข้อพอดี` : `ต้องมีอย่างน้อย ${minNeed} ข้อ`}จึงอนุมัติได้</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="apv">ผู้ตรวจ</label>
            <select id="apv" value={approver} onChange={(e) => setApprover(e.target.value)} className="min-h-11 rounded-lg border border-[#DEDED8] bg-white px-2">
              <option value="">— เลือกบัญชีผู้ตรวจ —</option>
              {approvers.map((x) => <option key={x.id} value={x.id}>{x.display_name ?? x.id} ({x.role})</option>)}
            </select>
            <Btn kind="primary" disabled={!approver || busy || tooFew} onClick={() => void act(`/admin/forms/${id}/approve-all`, "POST", { approved_by: approver })}>อนุมัติทุกข้อในชุดนี้</Btn>
          </div>
          <p className="mt-2 text-xs text-star-ink">ฐานข้อมูลตรวจซ้ำว่าบัญชีนี้มีสิทธิ์อนุมัติจริง (RO-03) · บันทึกว่าใครอนุมัติและเมื่อไหร่ · ข้อที่ผิดตัดออกได้ก่อนอนุมัติ</p>
        </Card>
      )}
      {undo && <Notice>สุ่มข้อ {undo.position} ใหม่แล้ว <button type="button" disabled={busy} onClick={() => void doUndo()} className="ml-2 font-semibold underline">เลิกทำ</button></Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      <Card>
        {items.length === 0 ? <p className="text-sm text-[#555B63]">ชุดนี้ไม่มีข้อ</p> : (
          <ol className="divide-y divide-[#EEEEEA]">
            {items.map((it) => (
              <li key={it.id} className="grid gap-2 py-3 md:grid-cols-[2.5rem_1fr_1fr]">
                <div className="text-sm text-[#6B7178]">{it.position}.</div>
                <div className="min-w-0">
                  <div className="text-xs text-[#555B63]">{fmtLabel(it.format)}{it.category ? ` · หมวด ${it.category}` : ""}{it.status !== "approved" ? ` · ${STATUS_TH[it.status] ?? it.status}` : ""}</div>
                  <StemView it={it} />
                  {it.audio_path && <audio controls preload="none" src={audioUrl(it.audio_path)} className="mt-1 h-8 w-56 max-w-full" />}
                </div>
                <div className="flex flex-col gap-2 self-center">
                  <ul className="flex flex-wrap gap-2 text-sm">
                    {it.choices.map((c, i) => (
                      <li key={i} className={`rounded-lg border px-2.5 py-1 ${c.correct ? "border-correct bg-[#E3F4EB] font-semibold text-[#146C43]" : it.traps?.[c.label] ? "border-[#E4C77A] bg-star-soft" : "border-[#DEDED8]"} ${it.format === "word_order" || it.format === "fill_blank" ? "font-[family-name:var(--font-sc)]" : ""}`}>
                        {c.label}{c.correct ? " ✓" : ""}
                        {it.traps?.[c.label] && <span className="block text-[11px] font-normal text-star-ink">{TRAP_TH[it.traps[c.label]] ?? it.traps[c.label]}</span>}
                      </li>
                    ))}
                  </ul>
                  {it.answerText && <p className="text-sm text-[#146C43]">เฉลย: <span className="font-semibold font-[family-name:var(--font-sc)]">{it.answerText}</span></p>}
                  {editable && (
                    <div className="flex flex-wrap gap-3">
                      {!it.imported && <button type="button" disabled={busy} onClick={() => void regen(it)} className="min-h-11 text-xs text-ocean-700 underline-offset-2 hover:underline disabled:opacity-40">สุ่มข้อนี้ใหม่</button>}
                      <button type="button" disabled={busy || items.length <= 1} onClick={() => void cut(it)} className="min-h-11 text-xs text-[#9B3B30] underline-offset-2 hover:underline disabled:opacity-40">ตัดข้อนี้ออก</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

// ---------- นำเข้าแบบทดสอบวัดระดับ ----------
const SAMPLE_JSON = {
  name_th: "แบบทดสอบวัดระดับ HSK1 (AI ร่าง) ฉบับ 1",
  kind: "placement",
  hsk_level: 1,
  items: [
    { stem: "我___学生。", choices: ["是", "有", "在", "不"], answer_index: 0 },
    { stem: "你好！— ___", choices: ["再见", "你好", "谢谢", "不客气"], answer_index: 1 },
  ],
};
const AI_PROMPT = `สร้างแบบทดสอบวัดระดับภาษาจีนรูปแบบ HSK 1 จำนวน 25 ข้อ เป็นข้อปรนัย 4 ตัวเลือก ใช้เฉพาะคำศัพท์ในลิสต์ HSK 1 (300 คำ) ไล่จากง่ายไปยาก เฉลยกระจายตำแหน่ง โจทย์ไม่ซ้ำกัน ตอบเป็น JSON ตามโครงนี้เท่านั้น: {"name_th":"...","kind":"placement","hsk_level":1,"items":[{"stem":"โจทย์ (ไม่เกิน 200 ตัวอักษร)","choices":["ก","ข","ค","ง"],"answer_index":0}]} · choices ต้องมี 4 ตัวพอดี ตัวละไม่เกิน 60 ตัวอักษร ห้ามซ้ำกัน · answer_index เริ่มที่ 0 · ไม่มีคำอธิบายอื่น`;
type PlRow = { key: number; q: string; choices: string[]; correct: number | null; note: string | null; edited: boolean };
const PL_MIN = 10;
function plProblems(r: PlRow, dupOf: number | null): string[] {
  const out: string[] = [];
  if (!r.q.trim()) out.push("ไม่มีโจทย์");
  const filled = r.choices.filter((c) => c.trim()).length;
  if (filled < 4) out.push(`ตัวเลือกไม่ครบ 4 ตัว (มี ${filled} ตัว)`);
  const vals = r.choices.map((c) => c.trim()).filter(Boolean);
  if (new Set(vals).size < vals.length) out.push("มีตัวเลือกซ้ำกัน");
  if (vals.some((x) => x.length > 60)) out.push("ตัวเลือกยาวเกิน 60 ตัวอักษร");
  if (r.q.trim().length > 200) out.push("โจทย์ยาวเกิน 200 ตัวอักษร");
  if (r.correct === null) out.push("ไม่ได้ระบุเฉลย");
  if (r.note) out.push(r.note);
  if (dupOf) out.push(`โจทย์ซ้ำกับข้อ ${dupOf}`);
  return out;
}

function ImportView({ token, catalog, onDirty, onCrumb, onDone, onCancel }: { token: string; catalog: Catalog; onDirty: (d: boolean) => void; onCrumb: (c: string | null) => void; onDone: (id: number) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileErr, setFileErr] = useState<{ title: string; lines: string[] } | null>(null);
  const [rows, setRows] = useState<PlRow[] | null>(null);
  const [removed, setRemoved] = useState(0);
  const [name, setName] = useState("");
  const [aiTag, setAiTag] = useState(true);
  const [onlyBad, setOnlyBad] = useState(false);
  const [edit, setEdit] = useState<PlRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const rule = kindRule(catalog, "placement");

  useEffect(() => { onDirty(!!text.trim() || !!rows); }, [text, rows, onDirty]);
  useEffect(() => { onCrumb(rows ? "ตรวจไฟล์ก่อนบันทึก" : null); return () => onCrumb(null); }, [rows, onCrumb]);

  const onFile = async (f: File | undefined) => { if (!f) return; setFileName(f.name); setText(await f.text()); setFileErr(null); setRows(null); };
  const download = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_JSON, null, 2)], { type: "application/json" });
    const el = document.createElement("a"); el.href = URL.createObjectURL(blob); el.download = "placement-template.json"; el.click(); URL.revokeObjectURL(el.href);
  };
  const copyPrompt = async () => { try { await navigator.clipboard.writeText(AI_PROMPT); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } };

  // ตรวจไฟล์: ① อ่าน JSON ② ชื่อช่องตรงแบบฟอร์ม ③ แตกเป็นข้อที่แก้ได้
  const check = () => {
    setErr(null); setFileErr(null);
    let data: unknown;
    try { data = JSON.parse(text); } catch {
      setFileErr({ title: "อ่านไฟล์ไม่ได้ — ไม่ใช่ JSON", lines: ["ไฟล์ต้องเป็นข้อความ JSON ตามแบบฟอร์มในขั้นที่ 1 (ถ้า AI ตอบมีคำอธิบายปนมา ให้ตัดออกให้เหลือแต่ {…})"] }); return;
    }
    const lines: string[] = [];
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      setFileErr({ title: "นำเข้าไม่ได้ · ช่องในไฟล์ไม่ตรงกับแบบฟอร์ม", lines: ["ไฟล์ต้องเป็นวัตถุ {…} ที่มีช่อง name_th และ items"] }); return;
    }
    const obj = data as Record<string, unknown>;
    if (!Array.isArray(obj.items)) lines.push(`ไม่มีช่อง items (รายการข้อ) — พบช่อง: ${Object.keys(obj).join(", ") || "ไม่มี"}`);
    else (obj.items as unknown[]).forEach((raw, i) => {
      if (typeof raw !== "object" || raw === null) { lines.push(`ข้อ ${i + 1} ไม่ใช่ {…}`); return; }
      const it = raw as Record<string, unknown>;
      const miss = ["stem", "choices", "answer_index"].filter((k) => !(k in it));
      if (miss.length) lines.push(`ข้อ ${i + 1} ไม่มีช่อง ${miss.join(", ")} — พบช่อง: ${Object.keys(it).join(", ")}`);
      else if (!Array.isArray(it.choices)) lines.push(`ข้อ ${i + 1} ช่อง choices ต้องเป็นรายการ ["…","…","…","…"]`);
    });
    if (lines.length) { setFileErr({ title: "นำเข้าไม่ได้ · ช่องในไฟล์ไม่ตรงกับแบบฟอร์ม", lines: lines.slice(0, 8).concat(lines.length > 8 ? [`… และอีก ${lines.length - 8} จุด`] : []) }); return; }
    const items = obj.items as { stem: unknown; choices: unknown[]; answer_index: unknown }[];
    setRows(items.map((it, i) => {
      const ch = it.choices.map((c) => String(c ?? ""));
      const idx = typeof it.answer_index === "number" && Number.isInteger(it.answer_index) && it.answer_index >= 0 && it.answer_index < Math.min(4, ch.length) ? it.answer_index : null;
      return { key: i + 1, q: String(it.stem ?? ""), choices: [0, 1, 2, 3].map((k) => ch[k] ?? ""), correct: idx, note: ch.length > 4 ? `ไฟล์มีตัวเลือก ${ch.length} ตัว เก็บได้ 4 ตัวแรก — กดแก้เพื่อตรวจแล้วยืนยัน` : null, edited: false };
    }));
    setName(typeof obj.name_th === "string" ? obj.name_th : "");
    setRemoved(0); setOnlyBad(false);
  };

  const view = useMemo(() => {
    if (!rows) return [];
    const seen = new Map<string, number>();
    return rows.map((r, i) => {
      const k = r.q.trim();
      const dup = k && seen.has(k) ? seen.get(k) ?? null : null;
      if (k && !seen.has(k)) seen.set(k, i + 1);
      return { r, no: i + 1, problems: plProblems(r, dup) };
    });
  }, [rows]);
  const bad = view.filter((v) => v.problems.length).length;
  const ok = view.length - bad;
  const canSave = !!rows && bad === 0 && view.length >= PL_MIN && !!name.trim();

  const save = async () => {
    if (!rows) return;
    setBusy(true); setErr(null);
    try {
      const body = { name_th: name.trim(), kind: "placement", hsk_level: 1, ai_drafted: aiTag, source_note: aiTag ? "AI ร่าง · ทีมตรวจ" : "ทีมเขียนเอง",
        items: rows.map((r) => ({ stem: r.q.trim(), choices: r.choices.map((c) => c.trim()), answer_index: r.correct })) };
      const out = await api<{ form: FormHead }>("/admin/forms/import", token, { method: "POST", body: JSON.stringify(body) });
      onDone(out.form.id);
    } catch (ex) { setErr("บันทึกไม่สำเร็จ: " + (ex as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">นำเข้าแบบทดสอบวัดระดับ</h1><p className="text-sm text-[#555B63]">ระดับ HSK 1 · อย่างน้อย {PL_MIN} ข้อ (แนะนำ 25) · เวลาทำ {timeText(rule)} · ข้อทั้งหมดเข้าเป็น “รอตรวจ” ทีมอนุมัติแล้วจึงเปิดให้ผู้เรียน</p></div>
        <Btn onClick={onCancel}>ยกเลิก กลับไปรายการ</Btn>
      </div>

      {!rows && (
        <>
          <Card>
            <h2 className="font-semibold">1 · ตัวช่วยให้ AI ร่างไฟล์ (ไม่บังคับ)</h2>
            <p className="mt-1 text-sm text-[#555B63]">คัดลอกคำสั่งไปให้ AI (Gemini / ChatGPT / Claude) พร้อมแนบแบบฟอร์ม เพื่อให้ได้ไฟล์ที่ระบบอ่านได้ · ช่องในไฟล์: name_th · items › stem · choices 4 ตัว · answer_index (เริ่มนับ 0)</p>
            <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={download}>ดาวน์โหลดแบบฟอร์ม (JSON)</Btn><Btn onClick={() => void copyPrompt()}>{copied ? "คัดลอกแล้ว ✓" : "คัดลอกคำสั่งสำหรับ AI"}</Btn></div>
            <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-[#F6F6F3] p-3 text-xs text-[#39414B]">{AI_PROMPT}</pre>
          </Card>
          <Card>
            <h2 className="font-semibold">2 · เลือกไฟล์ .json (1 ไฟล์ = 1 ชุด) หรือวางข้อความ JSON</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[#DEDED8] bg-white px-3.5 text-sm font-medium text-[#39414B] focus-within:ring-2 focus-within:ring-ocean-400 hover:bg-[#F0F0EC]">
                เลือกไฟล์
                <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.target.files?.[0])} className="sr-only" />
              </label>
              <span className="text-sm text-[#555B63]">{fileName ?? "ยังไม่ได้เลือกไฟล์"}</span>
            </div>
            <label htmlFor="pljson" className="mt-3 block text-sm text-[#555B63]">หรือวางข้อความ JSON</label>
            <textarea id="pljson" value={text} onChange={(e) => { setText(e.target.value); setFileErr(null); }} rows={8} placeholder='{"name_th": "...", "items": [...]}' className="mt-1 w-full rounded-lg border border-[#DEDED8] p-3 font-mono text-xs" />
            {fileErr && (
              <div className="mt-3 rounded-xl border border-[#E3B4AA] bg-[#FCECE8] px-4 py-3 text-sm text-[#6E1F10]" role="alert">
                <div className="font-semibold">{fileErr.title}</div>
                <div className="mt-1">ไฟล์{fileName ? ` “${fileName}”` : ""} ยังไม่ถูกนำเข้า ไม่มีข้อไหนถูกบันทึก · แบบฟอร์มต้องมี name_th และ items โดยทุกข้อมี stem · choices · answer_index</div>
                <ul className="mt-2 list-disc pl-5">{fileErr.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </div>
            )}
            <div className="mt-3"><Btn kind="primary" disabled={!text.trim()} onClick={check}>ตรวจไฟล์</Btn></div>
          </Card>
        </>
      )}

      {rows && (
        <>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">ตรวจไฟล์ก่อนบันทึก</h2>
                <p className="text-sm text-[#555B63]">{fileName ?? "ข้อความที่วาง"} · อ่านได้ {view.length + removed} ข้อ{removed ? ` · ลบออก ${removed} ข้อ` : ""} · พร้อมใช้ {ok} ข้อ · ต้องแก้ {bad} ข้อ</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {bad > 0 && <Btn onClick={() => setOnlyBad((v) => !v)}>{onlyBad ? "แสดงทุกข้อ" : "แสดงเฉพาะข้อที่ต้องแก้"}</Btn>}
                <Btn onClick={() => { setRows(null); setEdit(null); }}>เลือกไฟล์ใหม่</Btn>
              </div>
            </div>
            <label className="mt-3 block text-sm font-medium" htmlFor="plname">ชื่อชุด</label>
            <input id="plname" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="mt-1 min-h-11 w-full rounded-lg border border-[#DEDED8] px-3" />
            <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={aiTag} onChange={(e) => setAiTag(e.target.checked)} className="mt-1 h-4 w-4" /><span>ข้อสอบในไฟล์นี้สร้างโดย AI — ชุดจะมีป้าย “AI ร่าง” ในรายการและหน้าดูข้อสอบ ถ้าทีมเขียนเองให้เอาติ๊กออก</span></label>
          </Card>
          {view.length === 0 ? <Notice tone="warn">ลบข้อออกหมดแล้ว เลือกไฟล์ใหม่</Notice> : (
            <Card>
              <ol className="divide-y divide-[#EEEEEA]">
                {view.filter((v) => !onlyBad || v.problems.length).map(({ r, no, problems }) => (
                  <li key={r.key} className="py-3">
                    {edit?.key === r.key ? (
                      <div className="flex flex-col gap-2">
                        <div className="text-sm font-semibold">แก้ข้อ {no}</div>
                        <label className="text-xs text-[#555B63]" htmlFor={`q${r.key}`}>โจทย์</label>
                        <textarea id={`q${r.key}`} value={edit.q} onChange={(e) => setEdit({ ...edit, q: e.target.value })} rows={2} className="rounded-lg border border-[#DEDED8] p-2 font-[family-name:var(--font-sc)]" />
                        <fieldset className="flex flex-col gap-2">
                          <legend className="text-xs text-[#555B63]">ตัวเลือก (เลือกวงกลมหน้าตัวที่ถูก)</legend>
                          {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="flex items-center gap-2">
                              <input type="radio" name={`c${r.key}`} checked={edit.correct === i} onChange={() => setEdit({ ...edit, correct: i })} aria-label={`ตัวเลือก ${i + 1} ถูก`} className="h-4 w-4" />
                              <input value={edit.choices[i]} onChange={(e) => setEdit({ ...edit, choices: edit.choices.map((c, k) => (k === i ? e.target.value : c)) })} aria-label={`ตัวเลือก ${i + 1}`} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#DEDED8] px-2 font-[family-name:var(--font-sc)]" />
                            </div>
                          ))}
                        </fieldset>
                        <div className="flex gap-2">
                          <Btn kind="primary" onClick={() => { setRows((p) => (p ?? []).map((x) => (x.key === r.key ? { ...edit, note: null, edited: true } : x))); setEdit(null); }}>บันทึกการแก้</Btn>
                          <Btn onClick={() => setEdit(null)}>ยกเลิก</Btn>
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-2 md:grid-cols-[2.5rem_1fr_auto]">
                        <div className="text-sm text-[#6B7178]">{no}.</div>
                        <div className="min-w-0">
                          <div className="break-words font-[family-name:var(--font-sc)] text-lg">{r.q.trim() || <span className="text-sm text-[#9B3B30]">[ไม่มีโจทย์]</span>}</div>
                          <ul className="mt-1 flex flex-wrap gap-2 text-sm">
                            {r.choices.map((c, i) => <li key={i} className={`rounded-lg border px-2.5 py-1 ${r.correct === i ? "border-correct bg-[#E3F4EB] font-semibold text-[#146C43]" : "border-[#DEDED8]"}`}>{c.trim() || "—"}{r.correct === i ? " ✓" : ""}</li>)}
                          </ul>
                          {problems.length > 0 && <p className="mt-1 text-sm text-[#9B3B30]">ต้องแก้: {problems.join(" · ")}</p>}
                          {r.edited && !problems.length && <p className="mt-1 text-xs text-[#146C43]">แก้แล้ว</p>}
                        </div>
                        <div className="flex gap-2 md:flex-col">
                          <Btn onClick={() => setEdit({ ...r })}>แก้</Btn>
                          <Btn kind="danger" onClick={() => { setRows((p) => (p ?? []).filter((x) => x.key !== r.key)); setRemoved((n) => n + 1); }}>ลบ</Btn>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
          )}
          {err && <Notice tone="error">{err}</Notice>}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {!canSave && <span className="text-sm text-[#555B63]">{bad ? `แก้หรือลบข้อที่มีปัญหาอีก ${bad} ข้อ` : view.length < PL_MIN ? `ต้องมีอย่างน้อย ${PL_MIN} ข้อ (ตอนนี้ ${view.length})` : !name.trim() ? "ใส่ชื่อชุด" : ""}</span>}
            <Btn kind="primary" disabled={!canSave || busy} onClick={() => void save()}>{busy ? "กำลังบันทึก…" : `บันทึกเป็นชุดรอตรวจ (${view.length} ข้อ)`}</Btn>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- คลังคำศัพท์ (ดูและค้นหาอย่างเดียว) ----------
const stripTone = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "").toLowerCase();
function WordBank({ token, catalog, approvers, ask, onChanged, onCrumb }: { token: string; catalog: Catalog; approvers: Approver[]; ask: Ask; onChanged: () => Promise<void>; onCrumb: (c: string | null) => void }) {
  const [tab, setTab] = useState<"words" | "sentences">("words");
  const [pendingLocal, setPendingLocal] = useState<number | null>(null);   // ตัวเลขจากรายการประโยคเอง (ตรงกับที่เห็นทันที)
  const pendingSent = pendingLocal ?? catalog.categories.reduce((a, c) => a + c.sentences_pending, 0);
  const [words, setWords] = useState<Word[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cat, setCat] = useState(1);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"none" | "p" | "m">("none");
  const [show, setShow] = useState(25);
  useEffect(() => {
    let alive = true;
    api<{ words: Word[] }>("/admin/words", token).then((d) => { if (alive) setWords(d.words); }).catch((ex) => { if (alive) setErr((ex as Error).message); });
    return () => { alive = false; };
  }, [token]);
  const query = q.trim();
  useEffect(() => { onCrumb(tab === "sentences" ? "ประโยค" : query ? `ค้นหา “${query}”` : `หมวด ${cat}`); return () => onCrumb(null); }, [cat, query, tab, onCrumb]);
  const rows = useMemo(() => {
    if (!words) return [];
    let r = words;
    if (query) {
      const n = stripTone(query);
      r = r.filter((w) => w.hanzi.includes(query) || stripTone(w.pinyin).includes(n) || (w.meaning_th ?? "").toLowerCase().includes(query.toLowerCase()));
    } else r = r.filter((w) => w.category === cat);
    if (sort === "p") r = [...r].sort((a, b) => stripTone(a.pinyin).localeCompare(stripTone(b.pinyin)));
    if (sort === "m") r = [...r].sort((a, b) => (a.meaning_th ?? "").localeCompare(b.meaning_th ?? "", "th"));
    return r;
  }, [words, query, cat, sort]);
  const play = (w: Word) => { if (w.audio_path) void new Audio(audioUrl(w.audio_path)).play().catch(() => undefined); };
  const count = (c: number) => words?.filter((w) => w.category === c).length ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">คลังคำศัพท์</h1>
        <p className="text-sm text-[#555B63]">รายการคำ HSK 3.0 ระดับ 1 ที่นำเข้าทั้งชุดและทีมตรวจคำแปลแล้ว · ชุดข้อสอบทุกชุดประกอบจากคำในคลังนี้ · หน้านี้ดูและค้นหาได้อย่างเดียว ไม่มีการเพิ่มคำ</p>
      </div>
      <div role="tablist" aria-label="คลัง" className="flex gap-2 border-b border-[#DEDED8]">
        {([["words", "คำศัพท์"], ["sentences", `ประโยค${pendingSent ? ` (รอตรวจ ${pendingSent})` : ""}`]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-medium ${tab === id ? "border-ocean-700 text-ocean-800" : "border-transparent text-[#555B63] hover:text-[#1F2328]"}`}>{label}</button>
        ))}
      </div>
      {tab === "sentences" ? <SentenceBank token={token} catalog={catalog} approvers={approvers} ask={ask} onChanged={onChanged} onCount={setPendingLocal} /> : <>
      {err && <Notice tone="error">{err}</Notice>}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {catalog.categories.map((c) => (
          <button key={c.id} type="button" aria-pressed={!query && cat === c.id} onClick={() => { setCat(c.id); setQ(""); setShow(25); }}
            className={`min-h-11 rounded-xl border px-3 py-2 text-left ${!query && cat === c.id ? "border-ocean-600 bg-ocean-50" : "border-[#DEDED8] bg-white hover:bg-[#F6F6F3]"}`}>
            <div className="text-xs text-[#555B63]">หมวด {c.id}</div>
            <div className="text-sm font-medium leading-snug">{c.name_th}</div>
            <div className="text-xs text-ocean-700">{count(c.id)} คำ</div>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="bankq" className="text-sm font-medium">ค้นหาทุกหมวด</label>
        <input id="bankq" value={q} onChange={(e) => { setQ(e.target.value); setShow(25); }} placeholder="อักษรจีน · พินอิน (ไม่ต้องใส่วรรณยุกต์) · ความหมาย" className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#DEDED8] px-3" />
        {q && <Btn onClick={() => setQ("")}>ล้างคำค้น</Btn>}
      </div>
      <Card className="p-0">
        {!words ? <p className="p-5 text-[#555B63]">กำลังโหลด…</p> : rows.length === 0 ? <p className="p-5 text-sm text-[#555B63]">ไม่พบคำที่ตรงกับ “{query}”</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="border-b border-[#EEEEEA] text-xs text-[#555B63]">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">อักษรจีน</th>
                  <th scope="col" className="px-4 py-2"><button type="button" aria-pressed={sort === "p"} onClick={() => setSort((s) => (s === "p" ? "none" : "p"))} className="min-h-11 font-semibold text-ocean-700 underline underline-offset-2">พินอิน{sort === "p" ? " ▲" : ""}</button></th>
                  <th scope="col" className="px-4 py-2"><button type="button" aria-pressed={sort === "m"} onClick={() => setSort((s) => (s === "m" ? "none" : "m"))} className="min-h-11 font-semibold text-ocean-700 underline underline-offset-2">ความหมาย{sort === "m" ? " ▲" : ""}</button></th>
                  {query && <th scope="col" className="px-4 py-2 font-medium">หมวด</th>}
                  <th scope="col" className="px-4 py-2 font-medium">เสียง</th>
                  <th scope="col" className="px-4 py-2 font-medium">ตรวจคำแปล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEA]">
                {rows.slice(0, show).map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-2 font-[family-name:var(--font-sc)] text-lg">{w.hanzi}</td>
                    <td className="px-4 py-2">{w.pinyin}</td>
                    <td className="px-4 py-2">{w.meaning_th ?? "—"}</td>
                    {query && <td className="px-4 py-2 text-[#555B63]">{w.category ?? "—"}</td>}
                    <td className="px-4 py-2">{w.audio_path ? <button type="button" onClick={() => play(w)} aria-label={`ฟังเสียง ${w.hanzi}`} className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ocean-700 hover:bg-ocean-50"><Icon name="speaker" className="h-5 w-5" aria-hidden="true" /></button> : "—"}</td>
                    <td className="px-4 py-2">{w.th_reviewed || w.review_status === "approved" ? <Badge tone="green">ตรวจแล้ว</Badge> : <Badge tone="amber">ยังไม่ตรวจ</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {words && rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#555B63]">
          <span>แสดง {Math.min(show, rows.length)} จาก {rows.length} คำ{query ? " (ทุกหมวด)" : ""}</span>
          {show < rows.length && <Btn onClick={() => setShow((s) => s + 25)}>แสดงเพิ่มอีก 25 คำ</Btn>}
        </div>
      )}
      </>}
    </div>
  );
}

// ---------- คลังประโยค: ทีมตรวจประโยคที่ AI ร่างก่อนใช้ออกข้อเรียงประโยค (CG-01) ----------
type SentEdit = { id: number; tokens: string; pinyin: string; meaning_th: string; focus_th: string };
function SentenceBank({ token, catalog, approvers, ask, onChanged, onCount }: { token: string; catalog: Catalog; approvers: Approver[]; ask: Ask; onChanged: () => Promise<void>; onCount: (n: number) => void }) {
  const [rows, setRows] = useState<Sentence[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [edit, setEdit] = useState<SentEdit | null>(null);
  const [approver, setApprover] = useState<string>(approvers.find((a) => a.role === "approver")?.id ?? "");
  const load = useCallback(async () => {
    try { setRows((await api<{ sentences: Sentence[] }>("/admin/sentences", token)).sentences); }
    catch (ex) { setErr((ex as Error).message); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (rows) onCount(rows.filter((r) => r.status !== "approved").length); }, [rows, onCount]);
  const run = async (id: number, path: string, method: string, body: unknown) => {
    setBusy(id); setErr(null);
    try { await api(path, token, { method, body: JSON.stringify(body) }); await load(); await onChanged(); return true; }
    catch (ex) { setErr((ex as Error).message); return false; }
    finally { setBusy(null); }
  };
  const catName = (id: number | null) => (id ? `หมวด ${id} · ${catalog.categories.find((c) => c.id === id)?.name_th ?? ""}` : "ยังไม่ได้จัดหมวด");
  if (!rows) return <p className="text-[#555B63]">{err ?? "กำลังโหลด…"}</p>;
  const pending = rows.filter((r) => r.status !== "approved").length;
  return (
    <div className="flex flex-col gap-4">
      <Notice>ประโยคที่ AI ร่าง ต้องให้ทีมตรวจก่อน อนุมัติแล้วจึงใช้ออกข้อ <b>เรียงคำให้เป็นประโยค</b> ได้ (กติกา CG-01) · หมวดที่ใส่ไว้เป็นการเดาเบื้องต้นจากคำในประโยค ตรวจแล้วแก้ได้ · ประโยคใช้ได้เฉพาะคำในคลัง HSK 1</Notice>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>รอตรวจ {pending} · อนุมัติแล้ว {rows.length - pending} ประโยค</span>
        <span className="mx-1 text-[#C9C9C2]">|</span>
        <label htmlFor="sapv">ผู้ตรวจ</label>
        <select id="sapv" value={approver} onChange={(e) => setApprover(e.target.value)} className="min-h-11 rounded-lg border border-[#DEDED8] bg-white px-2">
          <option value="">— เลือกบัญชีผู้ตรวจ —</option>
          {approvers.map((x) => <option key={x.id} value={x.id}>{x.display_name ?? x.id} ({x.role})</option>)}
        </select>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      <Card className="p-0">
        <ul className="divide-y divide-[#EEEEEA]">
          {rows.map((s) => {
            const approved = s.status === "approved";
            const b = busy === s.id;
            return (
              <li key={s.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-start md:justify-between">
                {edit?.id === s.id ? (
                  <div className="flex w-full flex-col gap-2">
                    <div className="text-sm font-semibold">แก้ประโยค</div>
                    <label className="text-xs text-[#555B63]" htmlFor={`st${s.id}`}>คำเรียงตามลำดับที่ถูก (แยกคำด้วยช่องว่าง · ต้องเป็นคำในคลัง)</label>
                    <input id={`st${s.id}`} value={edit.tokens} onChange={(e) => setEdit({ ...edit, tokens: e.target.value })} className="min-h-11 rounded-lg border border-[#DEDED8] px-2 font-[family-name:var(--font-sc)] text-lg" />
                    <label className="text-xs text-[#555B63]" htmlFor={`sp${s.id}`}>พินอิน</label>
                    <input id={`sp${s.id}`} value={edit.pinyin} onChange={(e) => setEdit({ ...edit, pinyin: e.target.value })} className="min-h-11 rounded-lg border border-[#DEDED8] px-2" />
                    <label className="text-xs text-[#555B63]" htmlFor={`sm${s.id}`}>คำแปลไทย (เป็นโจทย์ของข้อ)</label>
                    <input id={`sm${s.id}`} value={edit.meaning_th} onChange={(e) => setEdit({ ...edit, meaning_th: e.target.value })} className="min-h-11 rounded-lg border border-[#DEDED8] px-2" />
                    <label className="text-xs text-[#555B63]" htmlFor={`sf${s.id}`}>จุดที่ฝึก</label>
                    <input id={`sf${s.id}`} value={edit.focus_th} onChange={(e) => setEdit({ ...edit, focus_th: e.target.value })} className="min-h-11 rounded-lg border border-[#DEDED8] px-2" />
                    <div className="flex gap-2">
                      <Btn kind="primary" disabled={b} onClick={async () => { if (await run(s.id, `/admin/sentences/${s.id}`, "PATCH", { tokens: edit.tokens.split(/\s+/).filter(Boolean), pinyin: edit.pinyin, meaning_th: edit.meaning_th, focus_th: edit.focus_th })) setEdit(null); }}>บันทึกการแก้</Btn>
                      <Btn onClick={() => setEdit(null)}>ยกเลิก</Btn>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={approved ? "green" : s.status === "rejected" ? "red" : "amber"}>{approved ? "อนุมัติแล้ว" : s.status === "rejected" ? "ตีกลับ" : "รอตรวจ"}</Badge>
                        {s.skill_code && <Badge tone="blue">{s.skill_name ?? s.skill_code}</Badge>}
                        {s.used_in_items > 0 && <span className="text-xs text-[#555B63]">ใช้ออกข้อแล้ว {s.used_in_items} ข้อ</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5">{s.tokens.map((x, i) => <span key={i} className="rounded-md border border-[#DEDED8] bg-white px-2 py-0.5 font-[family-name:var(--font-sc)] text-lg">{x}</span>)}</div>
                      <div className="mt-1 text-sm text-[#555B63]">{s.pinyin}</div>
                      <div className="text-sm">{s.meaning_th}{s.focus_th ? <span className="text-[#555B63]"> · {s.focus_th}</span> : null}</div>
                      {s.audio_path ? (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#555B63]">
                          <audio controls preload="none" src={audioUrl(s.audio_path)} aria-label={`เสียงประโยค ${s.tokens.join("")}`} className="h-8 w-56 max-w-full" />
                          <span>เสียงจากเครื่อง (TTS) — ฟังก่อนเปิดชุดให้ผู้เรียน</span>
                        </div>
                      ) : approved ? <div className="mt-1 text-xs text-[#6B7178]">ยังไม่มีไฟล์เสียง — ข้อฟังประโยคยังใช้ประโยคนี้ไม่ได้</div> : null}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#555B63]">
                        <label htmlFor={`sc${s.id}`}>หมวด</label>
                        <select id={`sc${s.id}`} value={s.category ?? ""} disabled={approved || b} onChange={(e) => void run(s.id, `/admin/sentences/${s.id}`, "PATCH", { category: Number(e.target.value) })} className="min-h-9 rounded-md border border-[#DEDED8] bg-white px-1 disabled:opacity-70">
                          {!s.category && <option value="">ยังไม่ได้จัดหมวด</option>}
                          {catalog.categories.map((c) => <option key={c.id} value={c.id}>{catName(c.id)}</option>)}
                        </select>
                        {approved && s.approved_by_name && <span>· อนุมัติโดย {s.approved_by_name}</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {approved ? (
                        <Btn disabled={b} onClick={async () => { if (await ask({ text: `ถอนอนุมัติประโยค “${s.tokens.join("")}”? ประโยคจะกลับเป็นรอตรวจ และใช้ออกข้อใหม่ไม่ได้จนกว่าจะอนุมัติอีกครั้ง (ข้อที่ออกไปแล้วไม่เปลี่ยน)`, yes: "ถอนอนุมัติ" })) void run(s.id, `/admin/sentences/${s.id}/review`, "POST", { status: "pending" }); }}>ถอนอนุมัติ</Btn>
                      ) : (
                        <>
                          <Btn disabled={b} onClick={() => setEdit({ id: s.id, tokens: s.tokens.join(" "), pinyin: s.pinyin, meaning_th: s.meaning_th, focus_th: s.focus_th ?? "" })}>แก้</Btn>
                          <Btn kind="primary" disabled={b || !approver || !s.category} onClick={() => void run(s.id, `/admin/sentences/${s.id}/review`, "POST", { status: "approved", approved_by: approver })}>อนุมัติ</Btn>
                          {s.status !== "rejected" && <Btn kind="danger" disabled={b} onClick={() => void run(s.id, `/admin/sentences/${s.id}/review`, "POST", { status: "rejected" })}>ตีกลับ</Btn>}
                        </>
                      )}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

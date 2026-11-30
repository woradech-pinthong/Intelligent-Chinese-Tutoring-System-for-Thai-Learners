"use client";

// หลังบ้าน (ผู้ดูแลระบบ) — ทำตามร่างหน้าของตะวัน (docs/02_ดีไซน์-Mockup/ร่างหน้าผู้ดูแลระบบ ฉบับที่ 21)
// และขั้นตอนที่อาจารย์วาง (นัดรอบ 9): เลือกชนิดชุด → หมวด → จำนวนข้อต่อรูปแบบ → กด "สร้าง" → ชุดมีเลขรัน → เปิดให้ผู้เรียน
// ทุกอย่างคุยกับ API /admin/* (apps/api/app/admin.py) · ข้อทุกข้อเป็นแถวในตาราง items อ้างรหัสคำ ไม่ปั้นสดในเบราว์เซอร์
// สิทธิ์: ผู้ดูแลพิมพ์รหัส (ADMIN_TOKEN) 1 ครั้งต่อแท็บ → เก็บใน sessionStorage ส่งเป็นหัว X-Admin-Token (ไม่ฝังในโค้ด ไม่ลง localStorage)

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { audioUrl } from "@/lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const TOKEN_KEY = "xh_admin_token";

// ---------- ชนิดข้อมูลจาก API ----------
type Kind = "quiz" | "practice" | "pretest" | "mock" | "placement";
type Catalog = {
  kinds: { id: Kind; label: string }[];
  categories: { id: number; name_th: string; words_ready: number; words_with_audio: number; words_with_image: number }[];
  formats: { id: string; label: string; module: string; skill: string; available: boolean; note: string | null }[];
};
type FormRow = {
  id: number; code: string; version: number; name_th: string; kind: Kind; hsk_level: number; item_count: number | null;
  status: "draft" | "pending" | "approved" | "rejected" | "suspended"; published_at: string | null; created_at: string;
  categories: string | null; sessions: number; pending_items: number; imported_items: number;
};
type Approver = { id: string; display_name: string | null; role: string };
type Choice = { label: string; correct: boolean };
type ItemView = { position: number; id: number; format: string; category: number | null; stem: string; audio_path: string | null; choices: Choice[]; status?: string };
type FormHead = { id: number; code: string; version: number; name_th: string; kind: Kind; hsk_level: number; item_count: number; status: string };

const KIND_DESC: Record<Kind, { scope: "one" | "all"; desc: string }> = {
  quiz: { scope: "one", desc: "ผู้เรียนทำตอนจบหมวด เพื่อเช็กว่าเข้าใจหมวดนั้นหรือยัง" },
  practice: { scope: "one", desc: "ผู้เรียนทำระหว่างเรียน ตอนกดฝึกฟังหรือฝึกอ่านในหมวด" },
  pretest: { scope: "all", desc: "ทำก่อนเริ่มเรียน แล้วทำชุดเดิมอีกครั้งหลังเรียน ใช้เทียบผลก่อน-หลัง (ชุดเดียว เจนครั้งเดียว)" },
  mock: { scope: "all", desc: "ข้อสอบจำลองรูปแบบ HSK ผู้เรียนเลือกทำเองจากเมนู ไม่บังคับ" },
  placement: { scope: "all", desc: "ข้อสอบวัดระดับ — นำเข้าจากไฟล์ที่ให้ AI ร่าง ทีมตรวจก่อนเปิด" },
};
const STATUS_TH: Record<string, string> = { draft: "ร่าง", pending: "รอตรวจ", approved: "เปิดให้ผู้เรียน", rejected: "ตีกลับ", suspended: "เลิกใช้" };

// ---------- ตัวช่วยเรียก API ----------
class ApiError extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}
async function api<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Admin-Token": token, ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = `${res.status}`;
    try { const j = await res.json(); detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j); } catch { /* ไม่มี body */ }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

// แปลงข้อจาก /admin/forms/{id} ให้เป็นรูปเดียว (ทั้งข้อจากคลังคำและข้อ import)
type DetailItem = {
  position: number; id: number; item_type: string; module: string; category: number | null; stem: string; audio_path: string | null; status: string;
  choices: { word_id?: number; label: string; role?: string }[] | null; answer_key: { word_id?: number; answer?: boolean; position?: number };
  choice_texts: { position: number; text: string; is_correct: boolean }[] | null;
};
function fromDetail(it: DetailItem): ItemView {
  let choices: Choice[] = [];
  if (it.choice_texts?.length) choices = it.choice_texts.map((c) => ({ label: c.text, correct: c.is_correct }));
  else if (it.choices?.length) {
    if (it.item_type === "true_false") choices = [{ label: "จริง", correct: it.answer_key.answer === true }, { label: "เท็จ", correct: it.answer_key.answer === false }];
    else choices = it.choices.map((c) => ({ label: c.label, correct: c.word_id === it.answer_key.word_id }));
  }
  const format = it.item_type === "imported_mcq" ? "นำเข้า (AI ร่าง)" : it.item_type === "true_false" ? "true_false" : it.item_type === "listen_pick_image" ? "listen_image"
    : it.module === "listening" ? "listen_word" : it.module === "vocab" ? "meaning_hanzi" : "read_meaning";
  return { position: it.position, id: it.id, format, category: it.category, stem: it.stem, audio_path: it.audio_path, choices, status: it.status };
}

// ---------- ชิ้นส่วน UI เล็ก ๆ ----------
function Btn({ children, onClick, kind = "ghost", disabled, type = "button" }: { children: React.ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; type?: "button" | "submit" }) {
  const base = "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
  const look = kind === "primary" ? "bg-ocean-700 text-white hover:bg-ocean-800" : kind === "danger" ? "border border-coral text-coral hover:bg-coral-soft" : "border border-[#DEDED8] bg-white text-[#39414B] hover:bg-[#F0F0EC]";
  return <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${look}`}>{children}</button>;
}
function Badge({ children, tone = "gray" }: { children: React.ReactNode; tone?: "gray" | "green" | "amber" | "blue" | "red" }) {
  const t = { gray: "bg-[#EEEEEA] text-[#555B63]", green: "bg-[#E3F4EB] text-[#146C43]", amber: "bg-star-soft text-star-ink", blue: "bg-ocean-50 text-ocean-700", red: "bg-coral-soft text-[#9B3B30]" }[tone];
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#DEDED8] bg-white p-5 ${className}`}>{children}</section>;
}
function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" | "error" }) {
  const t = { info: "border-ocean-200 bg-ocean-50 text-ocean-800", warn: "border-[#F3D9A4] bg-star-soft text-star-ink", error: "border-[#F3C4BE] bg-coral-soft text-[#9B3B30]" }[tone];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${t}`}>{children}</div>;
}

// ---------- หน้าหลัก ----------
type View = { name: "list" } | { name: "create" } | { name: "import" } | { name: "form"; id: number; fresh?: boolean; shortages?: string[] };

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
    catch (ex) { setErr(ex instanceof ApiError && ex.status === 401 ? "รหัสไม่ถูก" : `ติดต่อ API ไม่ได้ (${(ex as Error).message})`); }
    finally { setBusy(false); }
  };
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <Card>
        <h1 className="text-xl font-semibold">หลังบ้าน 星航</h1>
        <p className="mt-1 text-sm text-[#555B63]">ใส่รหัสผู้ดูแล (ADMIN_TOKEN ของเซิร์ฟเวอร์) — จำไว้เฉพาะแท็บนี้ ปิดแท็บแล้วต้องใส่ใหม่</p>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
          <label className="text-sm font-medium" htmlFor="tok">รหัสผู้ดูแล</label>
          <input id="tok" type="password" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" className="rounded-lg border border-[#DEDED8] px-3 py-2" />
          {err && <Notice tone="error">{err}</Notice>}
          <Btn kind="primary" type="submit" disabled={!v.trim() || busy}>{busy ? "กำลังตรวจ…" : "เข้าหลังบ้าน"}</Btn>
        </form>
        <p className="mt-4 text-xs text-[#8A9099]">API: {API_URL}</p>
      </Card>
    </main>
  );
}

function Admin({ token, onLogout }: { token: string; onLogout: () => void }) {
  const [view, setView] = useState<View>({ name: "list" });
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [forms, setForms] = useState<FormRow[]>([]);
  const [approvers, setApprovers] = useState<Approver[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);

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

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-sm text-ocean-700 underline-offset-2 hover:underline">← หน้าผู้เรียน</Link>
          <h1 className="text-2xl font-semibold">ชุดข้อสอบ</h1>
        </div>
        <nav className="flex flex-wrap gap-2">
          <Btn onClick={() => setView({ name: "list" })}>รายการชุด</Btn>
          <Btn kind="primary" onClick={() => setView({ name: "create" })}>+ สร้างชุดใหม่</Btn>
          <Btn onClick={() => setView({ name: "import" })}>นำเข้าแบบทดสอบวัดระดับ</Btn>
          <Btn onClick={onLogout}>ออก</Btn>
        </nav>
      </header>
      {error && <div className="mb-4"><Notice tone="error">{error} <button className="ml-2 underline" onClick={() => void reload()}>ลองใหม่</button></Notice></div>}
      {loading && !catalog ? <p className="text-[#555B63]">กำลังโหลด…</p> : catalog && (
        <>
          {view.name === "list" && flash && <div className="mb-4"><Notice>{flash} <button className="ml-2 underline" onClick={() => setFlash(null)}>ปิด</button></Notice></div>}
          {view.name === "list" && <FormList forms={forms} catalog={catalog} token={token} onChanged={reload} onOpen={(id) => setView({ name: "form", id })} />}
          {view.name === "create" && <CreateWizard catalog={catalog} token={token} onDone={(id, shortages) => { void reload(); setView({ name: "form", id, fresh: true, shortages }); }} onManyDone={(n, shortages) => { void reload(); setFlash(`สร้างแล้ว ${n} ชุด (หมวดละ 1 ชุด) — เป็นร่างทั้งหมด กด “ดูข้อสอบ” ทีละชุดเพื่อตรวจแล้วเปิดให้ผู้เรียน` + (shortages.length ? ` · ได้ไม่ครบ: ${shortages.join(" · ")}` : "")); setView({ name: "list" }); }} onCancel={() => setView({ name: "list" })} />}
          {view.name === "import" && <ImportView token={token} onDone={(id) => { void reload(); setView({ name: "form", id, fresh: true }); }} onCancel={() => setView({ name: "list" })} />}
          {view.name === "form" && <FormDetail id={view.id} fresh={!!view.fresh} shortages={view.shortages ?? []} token={token} catalog={catalog} approvers={approvers} onChanged={reload} onBack={() => setView({ name: "list" })} />}
        </>
      )}
    </div>
  );
}

// ---------- รายการชุด ----------
function FormList({ forms, catalog, token, onChanged, onOpen }: { forms: FormRow[]; catalog: Catalog; token: string; onChanged: () => Promise<void>; onOpen: (id: number) => void }) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const act = async (id: number, path: string, method = "POST") => {
    setBusyId(id); setMsg(null);
    try { await api(path, token, { method }); await onChanged(); }
    catch (ex) { setMsg((ex as Error).message); }
    finally { setBusyId(null); }
  };
  const live = forms.filter((f) => f.status === "approved");
  const catName = (id: number) => catalog.categories.find((c) => c.id === id)?.name_th ?? `หมวด ${id}`;
  const groups: { title: string; sub: string; rows: FormRow[] }[] = [
    { title: "แบบทดสอบวัดระดับ", sub: "นำเข้าจากไฟล์ที่ให้ AI ร่าง · ทีมตรวจก่อน · เปิดให้ผู้เรียนได้ทีละ 1 ชุด", rows: forms.filter((f) => f.kind === "placement") },
    { title: "ทุกหมวด — ก่อน-หลังเรียน และข้อสอบจำลอง", sub: "ชุดดึงข้อจากทุกหมวด", rows: forms.filter((f) => f.kind === "pretest" || f.kind === "mock") },
    ...catalog.categories.map((c) => ({ title: `หมวด ${c.id} · ${c.name_th}`, sub: `คำที่ใช้ได้ ${c.words_ready} คำ`, rows: forms.filter((f) => (f.kind === "quiz" || f.kind === "practice") && (f.categories ?? "").split(",").includes(String(c.id))) })),
  ];
  return (
    <div className="flex flex-col gap-5">
      <Card className="border-ocean-200 bg-ocean-50">
        <h2 className="text-base font-semibold text-ocean-800">ตอนนี้ผู้เรียนเห็นอะไร</h2>
        {live.length === 0 ? <p className="mt-1 text-sm text-ocean-700">ยังไม่มีชุดที่เปิดให้ผู้เรียน — ผู้เรียนยังเห็นแบบฝึกที่ปั้นสดในเครื่องแบบเดิม</p> : (
          <ul className="mt-2 grid gap-1 text-sm text-ocean-800 md:grid-cols-2">
            {live.map((f) => <li key={f.id}>• <span className="font-medium">{kindLabel(catalog, f.kind)}</span> {f.categories && f.categories !== "รวม" ? `หมวด ${f.categories}` : ""} — {f.name_th} <span className="text-ocean-600">({f.code} ฉบับ {f.version} · {f.item_count ?? 0} ข้อ)</span></li>)}
          </ul>
        )}
      </Card>
      {msg && <Notice tone="error">{msg}</Notice>}
      {forms.length === 0 && <Notice>ยังไม่มีชุดเลย — กด “สร้างชุดใหม่” เพื่อประกอบชุดแรกจากคลังคำ</Notice>}
      {groups.map((g) => g.rows.length > 0 && (
        <Card key={g.title}>
          <div className="mb-3"><h2 className="text-base font-semibold">{g.title}</h2><p className="text-xs text-[#555B63]">{g.sub}</p></div>
          <ul className="divide-y divide-[#EEEEEA]">
            {g.rows.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{f.name_th}</span>
                    <Badge tone={f.status === "approved" ? "green" : f.status === "suspended" ? "gray" : "amber"}>{STATUS_TH[f.status] ?? f.status}</Badge>
                    {f.imported_items > 0 && <Badge tone="blue">AI ร่าง</Badge>}
                    {f.pending_items > 0 && <Badge tone="red">รอตรวจ {f.pending_items} ข้อ</Badge>}
                  </div>
                  <p className="text-xs text-[#555B63]">{f.code} · ฉบับ {f.version} · {f.item_count ?? 0} ข้อ · {f.categories && f.categories !== "รวม" ? f.categories.split(",").map((x) => catName(Number(x))).join(" / ") : "ทุกหมวด"} · ผู้เรียนทำแล้ว {f.sessions} รอบ</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn onClick={() => onOpen(f.id)}>ดูข้อสอบ</Btn>
                  {f.status !== "approved" && <Btn kind="primary" disabled={busyId === f.id || f.pending_items > 0} onClick={() => void act(f.id, `/admin/forms/${f.id}/publish`)}>เปิดให้ผู้เรียน</Btn>}
                  {f.status === "approved" && <Btn disabled={busyId === f.id} onClick={() => void act(f.id, `/admin/forms/${f.id}/unpublish`)}>เลิกใช้</Btn>}
                  {f.status !== "approved" && f.sessions === 0 && <Btn kind="danger" disabled={busyId === f.id} onClick={() => { if (confirm(`ลบชุด "${f.name_th}" ฉบับ ${f.version}? ข้อที่สร้างให้ชุดนี้จะถูกลบด้วย`)) void act(f.id, `/admin/forms/${f.id}`, "DELETE"); }}>ลบ</Btn>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
function kindLabel(catalog: Catalog, k: Kind) { return catalog.kinds.find((x) => x.id === k)?.label ?? k; }

// ---------- สร้างชุด 4 ขั้น ----------
function CreateWizard({ catalog, token, onDone, onManyDone, onCancel }: { catalog: Catalog; token: string; onDone: (id: number, shortages: string[]) => void; onManyDone: (n: number, shortages: string[]) => void; onCancel: () => void }) {
  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<Kind | null>(null);
  const [cats, setCats] = useState<number[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const kinds = catalog.kinds.filter((k) => k.id !== "placement");
  const formats = catalog.formats.filter((f) => f.available);
  const scopeAll = kind ? KIND_DESC[kind].scope === "all" : false;
  const chosenCats = scopeAll ? catalog.categories.map((c) => c.id) : cats;
  const perCat = Object.values(counts).reduce((a, b) => a + b, 0);
  const total = perCat * chosenCats.length;
  const minReady = Math.min(...chosenCats.map((id) => catalog.categories.find((c) => c.id === id)?.words_ready ?? 0), Infinity);
  const overBank = perCat > minReady;
  const canNext = step === 1 ? !!kind : step === 2 ? chosenCats.length > 0 : step === 3 ? perCat > 0 && !overBank : true;
  const steps = [{ n: 1, label: "ชนิดชุด" }, { n: 2, label: "หมวด" }, { n: 3, label: "จำนวนข้อ" }, { n: 4, label: "สรุปและสร้าง" }];

  const create = async () => {
    if (!kind) return;
    setBusy(true); setErr(null);
    const rowsFor = (cs: number[]) => cs.flatMap((c) => formats.filter((f) => (counts[f.id] ?? 0) > 0).map((f) => ({ item_format: f.id, category: c, item_count: counts[f.id] })));
    // ชุดทุกหมวด (ก่อน-หลังเรียน/จำลอง) = 1 ชุดรวม · ชุดรายหมวด (ควิซ/ฝึก) = หมวดละ 1 ชุด ตามที่หน้าจอบอก
    const groups = scopeAll ? [chosenCats] : chosenCats.map((c) => [c]);
    const made: { id: number; shortages: string[] }[] = [];
    try {
      for (const cs of groups) {
        const nm = name.trim() ? (groups.length > 1 ? `${name.trim()} หมวด ${cs[0]}` : name.trim()) : null;
        const out = await api<{ form: FormHead; shortages: string[] }>("/admin/forms/compose", token, { method: "POST", body: JSON.stringify({ kind, hsk_level: 1, name_th: nm, blueprint: rowsFor(cs) }) });
        made.push({ id: out.form.id, shortages: out.shortages });
      }
      if (made.length === 1) onDone(made[0].id, made[0].shortages);
      else onManyDone(made.length, made.flatMap((m) => m.shortages));
    } catch (ex) {
      setErr((made.length ? `สร้างแล้ว ${made.length} ชุด แล้วสะดุด: ` : "") + (ex as Error).message);
    }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">สร้างชุดใหม่</h2>
        <Btn onClick={onCancel}>ยกเลิก กลับไปรายการ</Btn>
      </div>
      <ol className="flex flex-wrap gap-2 text-sm">
        {steps.map((s) => <li key={s.n} className={`rounded-full px-3 py-1 ${s.n === step ? "bg-ocean-700 text-white" : s.n < step ? "bg-ocean-100 text-ocean-800" : "bg-[#EEEEEA] text-[#8A9099]"}`}>{s.n} · {s.label}</li>)}
      </ol>

      {step === 1 && (
        <Card>
          <h3 className="mb-3 text-base font-semibold">ขั้น 1 · เลือกชนิดชุด</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {kinds.map((k) => (
              <button key={k.id} type="button" onClick={() => { setKind(k.id); if (KIND_DESC[k.id].scope === "all") setCats([]); }}
                className={`rounded-xl border p-4 text-left transition ${kind === k.id ? "border-ocean-600 bg-ocean-50" : "border-[#DEDED8] hover:bg-[#F6F6F3]"}`}>
                <div className="font-semibold">{k.label}</div>
                <div className="mt-1 text-sm text-[#555B63]">{KIND_DESC[k.id].desc}</div>
                <div className="mt-2 text-xs text-ocean-700">{KIND_DESC[k.id].scope === "one" ? "ชุดอยู่ในหมวดเดียว (เลือกได้หลายหมวด = สร้างหมวดละชุด)" : "ชุดดึงข้อจากทุกหมวด"}</div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <h3 className="mb-1 text-base font-semibold">ขั้น 2 · เลือกหมวด</h3>
          <p className="mb-3 text-sm text-[#555B63]">{scopeAll ? "ชุดชนิดนี้ดึงข้อจากทุกหมวดเท่า ๆ กัน (เลือกไว้ให้แล้ว)" : "เลือกได้หลายหมวด — ระบบจะสร้างหมวดละ 1 ชุด"}</p>
          <div className="grid gap-2 md:grid-cols-2">
            {catalog.categories.map((c) => {
              const on = chosenCats.includes(c.id);
              return (
                <button key={c.id} type="button" disabled={scopeAll} onClick={() => setCats((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id].sort()))}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left ${on ? "border-ocean-600 bg-ocean-50" : "border-[#DEDED8]"} disabled:opacity-80`}>
                  <span><span className="font-medium">หมวด {c.id}</span> · {c.name_th}</span>
                  <span className="text-xs text-[#555B63]">{c.words_ready} คำ · เสียง {c.words_with_audio}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <h3 className="mb-1 text-base font-semibold">ขั้น 3 · กำหนดจำนวนข้อของแต่ละรูปแบบ (ต่อหมวด)</h3>
          <p className="mb-3 text-sm text-[#555B63]">ระบบประกอบข้อจากคลังคำที่ทีมตรวจแล้ว — เลือกคำเป้าหมาย + ตัวลวง 3 คำในหมวดเดียวกัน · ข้อทุกข้อลงตารางข้อสอบ อ้างรหัสคำ</p>
          <ul className="divide-y divide-[#EEEEEA]">
            {formats.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><div className="font-medium">{f.label}</div><div className="text-xs text-[#555B63]">ทักษะ {f.skill === "SKILL-LISTEN" ? "ฟัง" : "อ่าน"} · {f.id}</div></div>
                <div className="flex items-center gap-2">
                  <Btn onClick={() => setCounts((p) => ({ ...p, [f.id]: Math.max(0, (p[f.id] ?? 0) - 1) }))}>−</Btn>
                  <input type="number" min={0} max={30} value={counts[f.id] ?? 0} onChange={(e) => setCounts((p) => ({ ...p, [f.id]: Math.max(0, Math.min(30, Number(e.target.value) || 0)) }))} className="w-16 rounded-lg border border-[#DEDED8] px-2 py-1.5 text-center" aria-label={`จำนวนข้อ ${f.label}`} />
                  <Btn onClick={() => setCounts((p) => ({ ...p, [f.id]: Math.min(30, (p[f.id] ?? 0) + 1) }))}>+</Btn>
                </div>
              </li>
            ))}
          </ul>
          {catalog.formats.filter((f) => !f.available).map((f) => <p key={f.id} className="mt-2 text-xs text-[#8A9099]">— {f.label}: ยังสร้างไม่ได้ ({f.note})</p>)}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <Badge tone="blue">{perCat} ข้อ/หมวด × {chosenCats.length} หมวด = {total} ข้อ</Badge>
            {overBank && <Notice tone="warn">เกินจำนวนคำที่ใช้ได้ในหมวดที่เล็กสุด ({minReady} คำ) — ลดจำนวนลง</Notice>}
          </div>
        </Card>
      )}

      {step === 4 && kind && (
        <Card>
          <h3 className="mb-3 text-base font-semibold">ขั้น 4 · ตรวจสรุป แล้วสร้างชุดจากคลังคำ</h3>
          <dl className="grid gap-2 text-sm md:grid-cols-2">
            <div><dt className="text-[#555B63]">ชนิดชุด</dt><dd className="font-medium">{kindLabel(catalog, kind)}</dd></div>
            <div><dt className="text-[#555B63]">หมวด</dt><dd className="font-medium">{scopeAll ? "ทุกหมวด (1–5)" : chosenCats.map((c) => `หมวด ${c}`).join(", ")}</dd></div>
            <div><dt className="text-[#555B63]">ข้อต่อหมวด</dt><dd className="font-medium">{formats.filter((f) => (counts[f.id] ?? 0) > 0).map((f) => `${f.label} ${counts[f.id]}`).join(" · ")}</dd></div>
            <div><dt className="text-[#555B63]">รวม</dt><dd className="font-medium">{total} ข้อ{!scopeAll && chosenCats.length > 1 ? ` (แยกเป็น ${chosenCats.length} ชุด)` : ""}</dd></div>
          </dl>
          <label className="mt-4 block text-sm font-medium" htmlFor="nm">ชื่อชุด (ไม่บังคับ — ว่างไว้ระบบตั้งให้ เช่น “ควิซท้ายหมวด หมวด 1 ฉบับ 2”)</label>
          <input id="nm" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DEDED8] px-3 py-2" />
          <p className="mt-3 text-xs text-[#555B63]">ชุดใหม่จะเป็น “ร่าง” ก่อน — ดูข้อสอบแล้วค่อยกด “เปิดให้ผู้เรียน” · รหัสชุดเดิมสร้างซ้ำ = ฉบับที่ +1 (ของเดิมไม่ถูกแก้)</p>
          {err && <div className="mt-3"><Notice tone="error">{err}</Notice></div>}
        </Card>
      )}

      <div className="flex justify-between">
        <Btn disabled={step === 1} onClick={() => setStep((s) => s - 1)}>ย้อนกลับ</Btn>
        {step < 4 ? <Btn kind="primary" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>ถัดไป</Btn>
          : <Btn kind="primary" disabled={busy} onClick={() => void create()}>{busy ? "กำลังประกอบชุด…" : scopeAll || chosenCats.length === 1 ? "สร้างชุดจากคลังคำ" : `สร้าง ${chosenCats.length} ชุดจากคลังคำ`}</Btn>}
      </div>
    </div>
  );
}

// ---------- รายละเอียดชุด / ผลที่สร้าง ----------
function FormDetail({ id, fresh, shortages, token, catalog, approvers, onChanged, onBack }: { id: number; fresh: boolean; shortages: string[]; token: string; catalog: Catalog; approvers: Approver[]; onChanged: () => Promise<void>; onBack: () => void }) {
  const [form, setForm] = useState<FormRow | null>(null);
  const [items, setItems] = useState<ItemView[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [approver, setApprover] = useState<string>(approvers.find((a) => a.role === "approver")?.id ?? "");
  const load = useCallback(async () => {
    try {
      const d = await api<{ form: FormRow; items: DetailItem[] }>(`/admin/forms/${id}`, token);
      setForm(d.form); setItems(d.items.map(fromDetail));
    } catch (ex) { setErr((ex as Error).message); }
  }, [id, token]);
  useEffect(() => { void load(); }, [load]);
  const act = async (path: string, method = "POST", body?: unknown, after?: () => void) => {
    setBusy(true); setErr(null);
    try { await api(path, token, { method, body: body ? JSON.stringify(body) : undefined }); await onChanged(); if (method !== "DELETE" || path.includes("/items/")) await load(); after?.(); }
    catch (ex) { setErr((ex as Error).message); }
    finally { setBusy(false); }
  };
  const pending = items.filter((i) => i.status && i.status !== "approved").length;
  const editable = form?.status === "draft" && !form.published_at && form.sessions === 0;   // แก้รายข้อได้เฉพาะชุดร่างที่ยังไม่เคยเปิด (PL-09)
  const fmtLabel = (f: string) => catalog.formats.find((x) => x.id === f)?.label ?? f;
  if (!form) return <p className="text-[#555B63]">{err ?? "กำลังโหลด…"}</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button className="text-sm text-ocean-700 hover:underline" onClick={onBack}>← กลับไปรายการ</button>
          <h2 className="mt-1 text-xl font-semibold">{form.name_th}</h2>
          <p className="text-sm text-[#555B63]">{form.code} · ฉบับ {form.version} · {kindLabel(catalog, form.kind)} · HSK {form.hsk_level} · {items.length} ข้อ · <Badge tone={form.status === "approved" ? "green" : form.status === "suspended" ? "gray" : "amber"}>{STATUS_TH[form.status] ?? form.status}</Badge></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {form.status !== "approved" && <Btn kind="primary" disabled={busy || pending > 0} onClick={() => void act(`/admin/forms/${id}/publish`)}>เปิดให้ผู้เรียน</Btn>}
          {form.status === "approved" && <Btn disabled={busy} onClick={() => void act(`/admin/forms/${id}/unpublish`)}>เลิกใช้</Btn>}
          {form.status !== "approved" && form.sessions === 0 && <Btn kind="danger" disabled={busy} onClick={() => { if (confirm("ลบชุดนี้และข้อที่สร้างให้ชุดนี้?")) void act(`/admin/forms/${id}`, "DELETE", undefined, onBack); }}>ลบชุด</Btn>}
        </div>
      </div>
      {fresh && <Notice>สร้างชุดแล้ว — ข้อทั้งหมดถูกบันทึกเป็นแถวในตารางข้อสอบ (items) และผูกเข้าชุดนี้ (form_items) · ไม่พอใจข้อไหนกด “สุ่มข้อนี้ใหม่” หรือ “ตัดข้อนี้ออก” ได้ตราบที่ยังเป็นร่าง · ตรวจดูแล้วกด “เปิดให้ผู้เรียน”</Notice>}
      {shortages.length > 0 && <Notice tone="warn">ได้ไม่ครบตามที่ขอ: {shortages.join(" · ")}</Notice>}
      {pending > 0 && (
        <Card className="border-[#F3D9A4] bg-star-soft">
          <h3 className="font-semibold text-star-ink">ข้อที่ AI ร่าง {pending} ข้อ ยังรอตรวจ — เปิดให้ผู้เรียนไม่ได้จนกว่าทีมจะอนุมัติ (กติกา CG-01 / CG-02)</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="apv">ผู้ตรวจ</label>
            <select id="apv" value={approver} onChange={(e) => setApprover(e.target.value)} className="rounded-lg border border-[#DEDED8] bg-white px-2 py-1.5">
              <option value="">— เลือกบัญชีผู้ตรวจ —</option>
              {approvers.map((a) => <option key={a.id} value={a.id}>{a.display_name ?? a.id} ({a.role})</option>)}
            </select>
            <Btn kind="primary" disabled={!approver || busy} onClick={() => void act(`/admin/forms/${id}/approve-all`, "POST", { approved_by: approver })}>อนุมัติทุกข้อในชุดนี้</Btn>
          </div>
          <p className="mt-2 text-xs text-star-ink">ฐานข้อมูลตรวจซ้ำว่าบัญชีนี้มีสิทธิ์อนุมัติจริง (RO-03) · บันทึกว่าใครอนุมัติและเมื่อไหร่</p>
        </Card>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      <Card>
        <ol className="divide-y divide-[#EEEEEA]">
          {items.map((it) => (
            <li key={it.id} className="grid gap-2 py-3 md:grid-cols-[3rem_1fr_1fr]">
              <div className="text-sm text-[#8A9099]">{it.position}.</div>
              <div>
                <div className="text-xs text-[#555B63]">{fmtLabel(it.format)}{it.category ? ` · หมวด ${it.category}` : ""}{it.status && it.status !== "approved" ? ` · ${STATUS_TH[it.status] ?? it.status}` : ""}</div>
                <div className="mt-0.5 font-[family-name:var(--font-sc)] text-lg">{it.stem}</div>
                {it.audio_path && <audio controls preload="none" src={audioUrl(it.audio_path)} className="mt-1 h-8 w-56" />}
              </div>
              <div className="flex flex-col gap-2 self-center">
                <ul className="flex flex-wrap gap-2 text-sm">
                  {it.choices.map((c, i) => <li key={i} className={`rounded-lg border px-2.5 py-1 ${c.correct ? "border-correct bg-[#E3F4EB] font-semibold text-[#146C43]" : "border-[#DEDED8]"}`}>{c.label}{c.correct ? " ✓" : ""}</li>)}
                </ul>
                {editable && (
                  <div className="flex flex-wrap gap-2">
                    {it.format !== "นำเข้า (AI ร่าง)" && <button type="button" disabled={busy} onClick={() => void act(`/admin/forms/${id}/items/${it.id}/regenerate`)} className="text-xs text-ocean-700 underline-offset-2 hover:underline disabled:opacity-40">สุ่มข้อนี้ใหม่</button>}
                    <button type="button" disabled={busy || items.length <= 1} onClick={() => { if (confirm(`ตัดข้อ ${it.position} ออกจากชุด?`)) void act(`/admin/forms/${id}/items/${it.id}`, "DELETE"); }} className="text-xs text-[#9B3B30] underline-offset-2 hover:underline disabled:opacity-40">ตัดข้อนี้ออก</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

// ---------- นำเข้าแบบทดสอบวัดระดับ ----------
const SAMPLE_JSON = {
  name_th: "แบบทดสอบวัดระดับ HSK1 (AI ร่าง) ฉบับ 1",
  kind: "placement",
  hsk_level: 1,
  source_note: "Gemini ร่างจากคำสั่งของทีม · รอทีมตรวจ",
  items: [
    { stem: "___ 是学生。", choices: ["我", "你", "他", "她"], answer_index: 0 },
    { stem: "你好！— ___", choices: ["再见", "你好", "谢谢", "不客气"], answer_index: 1 },
  ],
};
const AI_PROMPT = `สร้างข้อสอบวัดระดับภาษาจีนรูปแบบ HSK 1 จำนวน 25 ข้อ เป็นข้อปรนัย 4 ตัวเลือก ใช้เฉพาะคำศัพท์ในลิสต์ HSK 1 (300 คำ) ตอบเป็น JSON ตามโครงนี้เท่านั้น: {"name_th":"...","kind":"placement","hsk_level":1,"items":[{"stem":"โจทย์ (ตัวจีน)","choices":["ก","ข","ค","ง"],"answer_index":0}]} · answer_index เริ่มที่ 0 · ไม่มีคำอธิบายอื่น`;

function ImportView({ token, onDone, onCancel }: { token: string; onDone: (id: number) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const [check, setCheck] = useState<{ ok: boolean; msg: string; count?: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiTag, setAiTag] = useState(true);
  const parsed = useMemo(() => { try { return text.trim() ? JSON.parse(text) : null; } catch { return null; } }, [text]);
  const onFile = async (f: File | undefined) => { if (f) setText(await f.text()); };
  const download = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_JSON, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "placement-template.json"; a.click(); URL.revokeObjectURL(a.href);
  };
  const run = async (dry: boolean) => {
    if (!parsed) { setCheck({ ok: false, msg: "ไฟล์ไม่ใช่ JSON ที่อ่านได้" }); return; }
    setBusy(true); setCheck(null);
    try {
      const body = { ...parsed, kind: parsed.kind ?? "placement", source_note: aiTag ? (parsed.source_note ?? "AI ร่าง · รอทีมตรวจ") : "ทีมเขียนเอง", dry_run: dry };
      const out = await api<{ form: FormHead; items_pending: number }>("/admin/forms/import", token, { method: "POST", body: JSON.stringify(body) });
      if (dry) setCheck({ ok: true, msg: `ไฟล์ผ่านการตรวจ: ${out.items_pending} ข้อ · ชุด "${out.form.name_th}"`, count: out.items_pending });
      else onDone(out.form.id);
    } catch (ex) { setCheck({ ok: false, msg: (ex as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div><h2 className="text-xl font-semibold">นำเข้าแบบทดสอบวัดระดับ</h2><p className="text-sm text-[#555B63]">ระดับ HSK 1 · จำนวนข้อเป็นไปตามไฟล์ · ข้อทั้งหมดเข้าเป็น “รอตรวจ” ก่อน ทีมอนุมัติแล้วจึงเปิดให้ผู้เรียน</p></div>
        <Btn onClick={onCancel}>ยกเลิก กลับไปรายการ</Btn>
      </div>
      <Card>
        <h3 className="font-semibold">1 · ให้ AI ร่างไฟล์ แล้วดาวน์โหลดแบบฟอร์มดูโครง</h3>
        <div className="mt-2 flex flex-wrap gap-2"><Btn onClick={download}>ดาวน์โหลดแบบฟอร์ม (JSON)</Btn><Btn onClick={() => void navigator.clipboard.writeText(AI_PROMPT)}>คัดลอกคำสั่งสำหรับ AI</Btn></div>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-[#F6F6F3] p-3 text-xs text-[#39414B]">{AI_PROMPT}</pre>
      </Card>
      <Card>
        <h3 className="font-semibold">2 · เลือกไฟล์ที่ได้ (1 ไฟล์ = 1 ชุด) หรือวางข้อความ JSON</h3>
        <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.target.files?.[0])} className="mt-2 block text-sm" />
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder='{"name_th": "...", "items": [...]}' className="mt-3 w-full rounded-lg border border-[#DEDED8] p-3 font-mono text-xs" />
        <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={aiTag} onChange={(e) => setAiTag(e.target.checked)} className="mt-1" /><span>ข้อสอบในไฟล์นี้สร้างโดย AI — ชุดจะมีป้าย “AI ร่าง” ในรายการและหน้าดูข้อสอบ ถ้าทีมเขียนเองให้เอาติ๊กออก</span></label>
        {check && <div className="mt-3"><Notice tone={check.ok ? "info" : "error"}>{check.msg}</Notice></div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn disabled={!parsed || busy} onClick={() => void run(true)}>ตรวจไฟล์</Btn>
          <Btn kind="primary" disabled={!parsed || busy || !check?.ok} onClick={() => void run(false)}>บันทึกเป็นชุดรอตรวจ</Btn>
        </div>
      </Card>
    </div>
  );
}

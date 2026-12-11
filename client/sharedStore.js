// ponytail: IndexedDB-backed tenant store (kapasitas puluhan MB untuk soal bergambar figural) dengan fallback localStorage; upgrade ke REST API + DB saat multi-device sync live dibutuhkan

export const TENANT_PRESETS = {
  cakrahenta: {
    slug: "cakrahenta",
    name: "Bimbel Cakra Henta",
    shortName: "Cakra Henta",
    subtitle: "Portal Resmi Simulasi CAT — TNI, Polri & Sekolah Kedinasan",
    subdomain: "cakrahenta.cat.wadiweb.my.id",
    planBadge: "Trial Perdana (Maks. 40 Peserta)",
    primaryColor: "#1d4ed8",
    navyColor: "#0f172a",
    accentColor: "#d97706",
    adminUsername: "admin",
    adminPassword: "cakra2026",
    strictMode: true,
    maxViolations: 3
  },
  default: {
    slug: "default",
    name: "Wadiweb CAT Client",
    shortName: "Wadiweb CAT",
    subtitle: "Portal Simulasi Computer Assisted Test — Base Mode",
    subdomain: "cat.wadiweb.my.id",
    planBadge: "Base Mode",
    primaryColor: "#1d4ed8",
    navyColor: "#0f172a",
    accentColor: "#d97706",
    adminUsername: "admin",
    adminPassword: "wadiweb2026",
    strictMode: true,
    maxViolations: 3
  }
};

export function resolveTenantPreset(hostname = "") {
  const host = String(hostname || (typeof window !== "undefined" ? window.location.hostname : "")).toLowerCase();
  if (host.startsWith("cakrahenta.")) return TENANT_PRESETS.cakrahenta;
  if (host === "localhost" || host === "127.0.0.1" || !host) return TENANT_PRESETS.cakrahenta;
  const sub = host.split(".")[0];
  return TENANT_PRESETS[sub] || TENANT_PRESETS.cakrahenta;
}

export const INITIAL_CLIENT_EXAMS = [
  {
    id: "sesi-cakra-01",
    title: "Tryout Perdana CAT Terpadu — Batch 1",
    category: "TIU / SKD / Psikotes",
    token: "CAKRA26",
    durationMinutes: 60,
    passingGrade: 65,
    strictMode: true,
    maxViolations: 3,
    isOpen: true,
    scheduleLabel: "Batch Uji Coba • 40 Peserta"
  }
];

// Bank soal awal dibiarkan KOSONG (0 soal) — admin/operator Cakra Henta import mandiri via Word (.docx + KJ)
export const INITIAL_CLIENT_QUESTIONS = [];

export function getTenantStorageKey(slug = resolveTenantPreset().slug) {
  return `wadiweb_cat_tenant_${slug}_v2`;
}

export function createInitialTenantStore(preset = resolveTenantPreset()) {
  return {
    branding: { ...preset },
    exams: structuredClone(INITIAL_CLIENT_EXAMS),
    questions: structuredClone(INITIAL_CLIENT_QUESTIONS),
    submissions: []
  };
}

/* =========================================================
   INDEXEDDB STORAGE WRAPPER (MENDUKUNG RATUSAN SOAL + GAMBAR)
   ========================================================= */
const IDB_NAME = "wadiweb_cat_tenant_db_v2";
const IDB_STORE = "tenants";

function openTenantDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbRead(key) {
  const db = await openTenantDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbWrite(key, value) {
  const db = await openTenantDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

function normalizeStore(parsed, preset) {
  if (parsed && parsed.branding && Array.isArray(parsed.exams) && Array.isArray(parsed.questions)) {
    return {
      branding: { ...preset, ...parsed.branding },
      exams: parsed.exams,
      questions: parsed.questions,
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : []
    };
  }
  return createInitialTenantStore(preset);
}

export async function loadTenantStoreAsync(preset = resolveTenantPreset()) {
  const key = getTenantStorageKey(preset.slug);
  try {
    const fromIdb = await idbRead(key);
    if (fromIdb) return normalizeStore(fromIdb, preset);
  } catch {
    // fallback ke localStorage
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw) return normalizeStore(JSON.parse(raw), preset);
  } catch {
    // fallback ke seed kosong
  }
  return createInitialTenantStore(preset);
}

export async function saveTenantStoreAsync(store, slug = store?.branding?.slug || resolveTenantPreset().slug) {
  const key = getTenantStorageKey(slug);
  let saved = false;
  try {
    await idbWrite(key, store);
    saved = true;
  } catch {
    // fallback ke localStorage jika IDB tidak tersedia
  }
  try {
    localStorage.setItem(key, JSON.stringify(store));
    saved = true;
  } catch {
    // Jika payload gambar >5MB, IndexedDB sudah menyimpan penuh; abaikan QuotaExceeded di localStorage
  }
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("wadiweb_cat_tenant_sync");
      bc.postMessage({ slug, updatedAt: Date.now() });
      bc.close();
    }
  } catch {
    // noop
  }
  return saved;
}

export function subscribeTenantSync(onChange) {
  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel("wadiweb_cat_tenant_sync");
    bc.onmessage = () => onChange();
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", () => onChange());
  }
}

export function scoreClientExam(questions, answersMap, passingGrade = 65) {
  let correct = 0;
  let answered = 0;
  for (const q of questions) {
    const selected = answersMap[q.id];
    if (typeof selected === "number") {
      answered += 1;
      if (selected === q.answerIndex) correct += 1;
    }
  }
  const total = questions.length;
  const score100 = total > 0 ? Math.round((correct / total) * 100) : 0;
  return {
    total,
    answered,
    unanswered: total - answered,
    correct,
    wrong: answered - correct,
    score100,
    passed: score100 >= passingGrade
  };
}

export function validateExamAccessToken(exams, rawToken) {
  const clean = String(rawToken || "").trim().toUpperCase();
  if (!clean) return { ok: false, error: "Token ujian wajib diisi." };
  const exam = exams.find((e) => String(e.token || "").trim().toUpperCase() === clean);
  if (!exam) return { ok: false, error: `Token "${clean}" tidak ditemukan. Hubungi admin bimbel.` };
  if (!exam.isOpen) return { ok: false, error: `Sesi "${exam.title}" sedang ditutup oleh admin.` };
  return { ok: true, exam };
}

export function buildClientResultsCsv(submissions) {
  const header = ["Waktu Selesai", "No Peserta", "Nama Peserta", "Sesi Ujian", "Benar", "Salah", "Kosong", "Skor", "Status", "Pelanggaran"];
  const rows = submissions.map((s) => [
    `"${s.finishedAt || "-"}"`,
    `"${s.participantCode || "-"}"`,
    `"${String(s.participantName || "").replace(/"/g, '""')}"`,
    `"${String(s.examTitle || "").replace(/"/g, '""')}"`,
    s.correct,
    s.wrong,
    s.unanswered,
    s.score100,
    `"${s.statusLabel}"`,
    `${s.violations}/${s.maxViolations}`
  ]);
  return [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

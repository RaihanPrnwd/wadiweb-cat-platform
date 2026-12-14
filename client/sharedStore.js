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

export const DEFAULT_SCORING_CONFIG = {
  pointsCorrect: 5,
  pointsWrong: 0,
  pointsEmpty: 0
};

export function resolveTenantPreset(hostname = "") {
  const host = String(hostname || (typeof window !== "undefined" ? window.location.hostname : "")).toLowerCase();
  if (host.startsWith("cakrahenta.")) return TENANT_PRESETS.cakrahenta;
  if (host === "localhost" || host === "127.0.0.1" || !host) return TENANT_PRESETS.cakrahenta;
  const sub = host.split(".")[0];
  return TENANT_PRESETS[sub] || TENANT_PRESETS.cakrahenta;
}

// Sistem ujian & bank soal awal dikosongkan (0 ujian, 0 soal) — admin membuat ujian & import Soal+KJ mandiri
export const INITIAL_CLIENT_EXAMS = [];
export const INITIAL_CLIENT_QUESTIONS = [];

export function getTenantStorageKey(slug = resolveTenantPreset().slug) {
  return `wadiweb_cat_tenant_${slug}_v5`;
}

export function createInitialTenantStore(preset = resolveTenantPreset()) {
  return {
    branding: { ...preset },
    exams: [],
    questions: [],
    submissions: []
  };
}

/* =========================================================
   INDEXEDDB STORAGE WRAPPER (MENDUKUNG RATUSAN SOAL + GAMBAR)
   ========================================================= */
const IDB_NAME = "wadiweb_cat_tenant_db_v5";
const IDB_STORE = "tenants";
let legacyCleaned = false;

function purgeLegacyTenantData(slug) {
  if (legacyCleaned) return;
  legacyCleaned = true;
  try {
    if (typeof localStorage !== "undefined") {
      ["v1", "v2", "v3", "v4"].forEach((v) => {
        localStorage.removeItem(`wadiweb_cat_tenant_${slug}_${v}`);
      });
    }
    if (typeof indexedDB !== "undefined" && indexedDB.deleteDatabase) {
      indexedDB.deleteDatabase("wadiweb_cat_tenant_db_v2");
      indexedDB.deleteDatabase("wadiweb_cat_tenant_db_v3");
      indexedDB.deleteDatabase("wadiweb_cat_tenant_db_v4");
    }
  } catch {
    // noop
  }
}

export async function resetTenantStoreClean(preset = resolveTenantPreset()) {
  const clean = createInitialTenantStore(preset);
  purgeLegacyTenantData(preset.slug);
  await saveTenantStoreAsync(clean, preset.slug);
  try {
    await fetch(`/api/tenant/${encodeURIComponent(preset.slug)}/live?mode=all`, { method: "DELETE" });
  } catch { /* offline fallback */ }
  return clean;
}

function getLocalLiveKey(slug) {
  return `wadiweb_cat_live_fallback_${slug}_v1`;
}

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
  if (parsed && parsed.branding && Array.isArray(parsed.exams)) {
    return {
      branding: { ...preset, ...parsed.branding },
      exams: parsed.exams,
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : []
    };
  }
  return createInitialTenantStore(preset);
}

export async function loadTenantStoreAsync(preset = resolveTenantPreset()) {
  purgeLegacyTenantData(preset.slug);
  const key = getTenantStorageKey(preset.slug);

  // 1. Coba muat dari VPS Live API terlebih dahulu (sinkron multi-device seluruh siswa & admin)
  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(`/api/tenant/${encodeURIComponent(preset.slug)}/state`, { cache: "no-store" });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.ok && json.found && json.data) {
          const normalized = normalizeStore(json.data, preset);
          try { await idbWrite(key, normalized); } catch { /* noop */ }
          return normalized;
        }
        if (json?.ok && !json.found) {
          return createInitialTenantStore(preset);
        }
      }
    } catch {
      // fallback ke local IndexedDB / localStorage saat offline
    }
  }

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

  // 1. Simpan ke VPS Live API jika tersedia
  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(`/api/tenant/${encodeURIComponent(slug)}/state`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(store)
      });
      if (resp.ok) saved = true;
    } catch {
      // lanjut simpan lokal
    }
  }

  try {
    await idbWrite(key, store);
    saved = true;
  } catch {
    // fallback ke localStorage
  }
  try {
    localStorage.setItem(key, JSON.stringify(store));
    saved = true;
  } catch {
    // Jika payload gambar >5MB, IndexedDB & server API sudah menyimpan penuh
  }
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("wadiweb_cat_tenant_sync_v5");
      bc.postMessage({ slug, updatedAt: Date.now() });
      bc.close();
    }
  } catch {
    // noop
  }
  return saved;
}

export async function submitExamResultAsync(slug, submission, sessionId = null) {
  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(`/api/tenant/${encodeURIComponent(slug)}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission, sessionId })
      });
      if (resp.ok) return true;
    } catch { /* fallback ke lokal */ }
  }
  return false;
}

export async function sendLiveHeartbeatAsync(slug, telemetry) {
  try {
    const lk = getLocalLiveKey(slug);
    const cur = JSON.parse(localStorage.getItem(lk) || "{}");
    cur[telemetry.sessionId] = { ...telemetry, lastSeenAt: Date.now(), isOnline: telemetry.status !== "Selesai" };
    localStorage.setItem(lk, JSON.stringify(cur));
  } catch { /* noop */ }

  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(`/api/tenant/${encodeURIComponent(slug)}/live/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(telemetry)
      });
      if (resp.ok) return await resp.json();
    } catch { /* offline fallback */ }
  }
  return { ok: false, command: null };
}

export async function fetchLiveSessionsAsync(slug) {
  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(`/api/tenant/${encodeURIComponent(slug)}/live`, { cache: "no-store" });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.ok && Array.isArray(json.sessions)) {
          return { sessions: json.sessions, onlineApi: true };
        }
      }
    } catch { /* fallback ke localStorage */ }
  }
  try {
    const cur = JSON.parse(localStorage.getItem(getLocalLiveKey(slug)) || "{}");
    const now = Date.now();
    const sessions = Object.values(cur).map((s) => ({
      ...s,
      isOnline: s.status !== "Selesai" && now - (s.lastSeenAt || 0) <= 20000,
      secondsSinceSeen: Math.max(0, Math.round((now - (s.lastSeenAt || 0)) / 1000))
    }));
    return { sessions, onlineApi: false };
  } catch {
    return { sessions: [], onlineApi: false };
  }
}

export async function sendAdminLiveCommandAsync(slug, sessionId, command) {
  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/live/${encodeURIComponent(sessionId)}/command`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command })
        }
      );
      if (resp.ok) return true;
    } catch { /* noop */ }
  }
  return false;
}

export async function clearLiveSessionsAsync(slug, mode = "finished") {
  try { localStorage.removeItem(getLocalLiveKey(slug)); } catch { /* noop */ }
  if (typeof fetch === "function" && typeof window !== "undefined" && /^https?:/.test(window.location.protocol)) {
    try {
      const resp = await fetch(`/api/tenant/${encodeURIComponent(slug)}/live?mode=${encodeURIComponent(mode)}`, {
        method: "DELETE"
      });
      if (resp.ok) return true;
    } catch { /* noop */ }
  }
  return false;
}

export function subscribeTenantSync(onChange) {
  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel("wadiweb_cat_tenant_sync_v5");
    bc.onmessage = () => onChange();
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", () => onChange());
  }
}

/* =========================================================
   AUTO SHUFFLE (ACAK URUTAN SOAL + ACAK PILIHAN GANDA)
   ========================================================= */
function shuffleArray(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function inferSharedGroupKey(q) {
  if (q && q.groupId) return String(q.groupId).trim();
  const firstLine = String(q?.question || "").split(/\n/)[0]?.trim() || "";
  if (
    /^(?:Teks|Bacaan|Wacana|Informasi|Cerita|Tabel|Grafik|Gambar|Stimulus|Kasus|Untuk\s+(?:menjawab\s+)?soal|Soal\s+(?:nomor|no\.?))\b[\s\S]{0,60}?\d{1,3}\s*(?:sampai(?:\s+dengan)?|s\.?d\.?|hingga|[-–—])\s*(?:(?:nomor|no\.?)\s*)?\d{1,3}/i.test(
      firstLine
    )
  ) {
    return `auto:${firstLine.toLowerCase()}`;
  }
  return "";
}

/**
 * Menyiapkan paket soal per peserta:
 * - Acak urutan soal otomatis (shuffleQuestions = true), KECUALI soal bergrup wacana/bacaan bersama
 *   (groupId sama) yang diikat menjadi 1 blok dan tetap berurutan (1 -> 2 -> 3) tidak terpisah.
 * - Acak urutan pilihan ganda A–E otomatis + remap answerIndex (shuffleOptions = true),
 *   kecuali soal figural gambar-only di mana label A–E tercetak permanen di dalam gambar.
 */
export function prepareExamQuestions(questions, options = {}) {
  const shuffleQuestions = options.shuffleQuestions !== false;
  const shuffleOptions = options.shuffleOptions !== false;
  const rng = options.rng || Math.random;

  const cloned = (questions || []).map((q, origIdx) => {
    const opts = Array.isArray(q.options) ? [...q.options] : [];
    const canShuffleOpts = shuffleOptions && !q.isImageOnlyOptions && opts.length >= 2;

    if (!canShuffleOpts) {
      return { ...q, options: opts, _origIdx: origIdx };
    }

    const indexed = opts.map((text, idx) => ({ text, isCorrect: idx === q.answerIndex }));
    const mixed = shuffleArray(indexed, rng);
    const newAnswerIndex = mixed.findIndex((item) => item.isCorrect);

    return {
      ...q,
      options: mixed.map((item) => item.text),
      answerIndex: newAnswerIndex >= 0 ? newAnswerIndex : 0,
      _origIdx: origIdx
    };
  });

  // Kelompokkan soal dengan groupId / wacana bersama agar tetap berurutan sebagai satu blok utuh
  const units = [];
  const groupBuckets = new Map();

  for (const item of cloned) {
    const gKey = inferSharedGroupKey(item);
    if (!gKey) {
      units.push([item]);
    } else if (groupBuckets.has(gKey)) {
      groupBuckets.get(gKey).push(item);
    } else {
      const bucket = [item];
      groupBuckets.set(gKey, bucket);
      units.push(bucket);
    }
  }

  for (const bucket of groupBuckets.values()) {
    bucket.sort((a, b) => {
      const ao = Number.isFinite(Number(a.groupOrder)) && a.groupOrder !== null ? Number(a.groupOrder) : a._origIdx;
      const bo = Number.isFinite(Number(b.groupOrder)) && b.groupOrder !== null ? Number(b.groupOrder) : b._origIdx;
      return ao - bo;
    });
    if (bucket.length > 1) {
      bucket.forEach((item, idx) => {
        item._groupPosition = idx + 1;
        item._groupTotal = bucket.length;
      });
    }
  }

  const orderedUnits = shuffleQuestions ? shuffleArray(units, rng) : units;
  let cursor = 1;
  for (const unit of orderedUnits) {
    if (unit.length > 1) {
      const startNum = cursor;
      const endNum = cursor + unit.length - 1;
      unit.forEach((item, idx) => {
        item._groupPosition = idx + 1;
        item._groupTotal = unit.length;
        item._groupStartNum = startNum;
        item._groupEndNum = endNum;
      });
    }
    cursor += unit.length;
  }
  return orderedUnits.flat().map(({ _origIdx, ...rest }) => rest);
}

/* =========================================================
   SISTEM PENILAIAN KUSTOM (POIN BENAR / SALAH / KOSONG)
   ========================================================= */
export function scoreClientExam(questions, answersMap, scoringOrPassing = DEFAULT_SCORING_CONFIG, passingGradeArg = null) {
  // Kompatibel jika dipanggil dengan object scoring { pointsCorrect, pointsWrong, pointsEmpty }
  const scoring =
    typeof scoringOrPassing === "object" && scoringOrPassing !== null
      ? {
          pointsCorrect: Number(scoringOrPassing.pointsCorrect ?? 5),
          pointsWrong: Number(scoringOrPassing.pointsWrong ?? 0),
          pointsEmpty: Number(scoringOrPassing.pointsEmpty ?? 0)
        }
      : { ...DEFAULT_SCORING_CONFIG };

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
  const wrong = answered - correct;
  const unanswered = total - answered;

  const rawScore =
    correct * scoring.pointsCorrect +
    wrong * scoring.pointsWrong +
    unanswered * scoring.pointsEmpty;
  const totalScore = Math.round(rawScore * 100) / 100;
  const maxScore = Math.round(total * scoring.pointsCorrect * 100) / 100;
  const score100 = total > 0 ? Math.round((correct / total) * 100) : 0;

  const passingGrade =
    passingGradeArg !== null
      ? Number(passingGradeArg)
      : typeof scoringOrPassing === "number"
        ? scoringOrPassing
        : Math.round(maxScore * 0.65);

  return {
    total,
    answered,
    unanswered,
    correct,
    wrong,
    scoring,
    totalScore,
    maxScore,
    score100,
    passingGrade,
    passed: totalScore >= passingGrade
  };
}

export function validateExamAccessToken(exams, rawToken) {
  const clean = String(rawToken || "").trim().toUpperCase();
  if (!clean) return { ok: false, error: "Token ujian wajib diisi." };
  const exam = exams.find((e) => String(e.token || "").trim().toUpperCase() === clean);
  if (!exam) return { ok: false, error: `Token "${clean}" tidak ditemukan. Hubungi admin bimbel.` };
  if (!exam.isOpen) return { ok: false, error: `Ujian "${exam.title}" sedang ditutup oleh admin.` };
  return { ok: true, exam };
}

export function buildClientResultsCsv(submissions) {
  const header = [
    "Waktu Selesai",
    "No Peserta",
    "Nama Peserta",
    "Nama Ujian",
    "Benar",
    "Salah",
    "Kosong",
    "Skor Total",
    "Skor Maks",
    "Akurasi (%)",
    "Status",
    "Pelanggaran"
  ];
  const rows = submissions.map((s) => [
    `"${s.finishedAt || "-"}"`,
    `"${s.participantCode || "-"}"`,
    `"${String(s.participantName || "").replace(/"/g, '""')}"`,
    `"${String(s.examTitle || "").replace(/"/g, '""')}"`,
    s.correct,
    s.wrong,
    s.unanswered,
    s.totalScore ?? s.score100,
    s.maxScore ?? 100,
    `${s.score100}%`,
    `"${s.statusLabel}"`,
    `${s.violations}/${s.maxViolations}`
  ]);
  return [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

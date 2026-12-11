// ponytail: client-side localStorage store scoped per tenant hostname; upgrade ke REST API + DB saat multi-device sync live dibutuhkan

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
  // Default ke cakrahenta saat diakses di localhost untuk preview langsung klien pertama
  if (host === "localhost" || host === "127.0.0.1" || !host) return TENANT_PRESETS.cakrahenta;
  const sub = host.split(".")[0];
  return TENANT_PRESETS[sub] || TENANT_PRESETS.cakrahenta;
}

export const INITIAL_CLIENT_EXAMS = [
  {
    id: "sesi-cakra-01",
    title: "Tryout Perdana CAT Terpadu — Batch 1",
    category: "SKD (TWK, TIU, TKP) & Psikologi",
    token: "CAKRA26",
    durationMinutes: 30,
    passingGrade: 65,
    strictMode: true,
    maxViolations: 3,
    isOpen: true,
    scheduleLabel: "Batch Uji Coba • 40 Peserta"
  }
];

export const INITIAL_CLIENT_QUESTIONS = [
  {
    id: "ch-q-1",
    category: "TWK",
    question: "Sumpah Pemuda 28 Oktober 1928 merupakan tonggak persatuan bangsa. Makna utama persatuan dalam konteks pertahanan dan keamanan negara bagi calon aparatur/abdi negara adalah...",
    options: [
      "Mengutamakan kepentingan daerah asal di atas kepentingan nasional",
      "Mewujudkan kesadaran bela negara dan kesetiaan mutlak kepada keutuhan NKRI",
      "Membatasi kerja sama antar institusi pemerintah",
      "Memprioritaskan kelompok tertentu dalam penegakan hukum",
      "Menyerahkan seluruh tanggung jawab kedaulatan kepada pihak asing"
    ],
    answerIndex: 1,
    explanation: "Nilai Sumpah Pemuda menegaskan satu tanah air, satu bangsa, dan satu bahasa persatuan sebagai fondasi kesadaran bela negara."
  },
  {
    id: "ch-q-2",
    category: "TWK",
    question: "Berdasarkan UUD 1945 pasal 30 ayat (2), usaha pertahanan dan keamanan negara dilaksanakan melalui sistem Sishankamrata dengan komponen utama yaitu...",
    options: [
      "Kepolisian Negara RI dan Satuan Pengamanan Swakarsa",
      "Tentara Nasional Indonesia dan Kepolisian Negara Republik Indonesia",
      "Lembaga Peradilan dan Kementerian Pertahanan",
      "Organisasi kemasyarakatan dan seluruh partai politik",
      "Pemerintah Daerah dan Satpol PP"
    ],
    answerIndex: 1,
    explanation: "Pasal 30 ayat (2) UUD 1945 menetapkan TNI dan Polri sebagai kekuatan utama, sedangkan rakyat sebagai kekuatan pendukung."
  },
  {
    id: "ch-q-3",
    category: "TIU",
    question: "Dalam sebuah tes kesamaptaan fisik, seorang peserta berlari 12 menit menempuh jarak 2.800 meter. Jika kecepatannya konstan, berapa meter jarak yang ditempuh dalam 18 menit?",
    options: ["3.600 meter", "3.900 meter", "4.000 meter", "4.200 meter", "4.500 meter"],
    answerIndex: 3,
    explanation: "Jarak 18 menit = (18 / 12) × 2.800 = 1,5 × 2.800 = 4.200 meter."
  },
  {
    id: "ch-q-4",
    category: "TIU",
    question: "Perhatikan pola deret angka berikut: 4, 9, 19, 39, 79, ... Angka selanjutnya adalah:",
    options: ["149", "158", "159", "161", "169"],
    answerIndex: 2,
    explanation: "Pola deret: Un = 2 × Un-1 + 1. Maka 79 × 2 + 1 = 159."
  },
  {
    id: "ch-q-5",
    category: "TIU",
    question: "Semua calon aparatur wajib lulus tes kesehatan dan psikologi. Budi lulus tes kesehatan tetapi tidak lulus tes psikologi. Kesimpulan yang tepat adalah...",
    options: [
      "Budi tetap dinyatakan lulus karena sehat jasmani",
      "Budi tidak memenuhi syarat kelulusan seleksi",
      "Budi hanya perlu mengulang tes akademik saja",
      "Budi otomatis diikutsertakan tahap pantukhir",
      "Tidak dapat ditarik kesimpulan"
    ],
    answerIndex: 1,
    explanation: "Syarat wajib bersifat konjungsi (DAN); gagal salah satu berarti belum memenuhi syarat kelulusan."
  },
  {
    id: "ch-q-6",
    category: "Psikologi",
    question: "Pilih pasangan kata yang memiliki hubungan paling setara dengan: KOMPAS : ARAH",
    options: [
      "Termometer : Suhu",
      "Kamera : Foto",
      "Buku : Perpustakaan",
      "Jam : Tangan",
      "Pena : Kertas"
    ],
    answerIndex: 0,
    explanation: "Kompas adalah alat penunjuk Arah, sebagaimana Termometer adalah alat pengukur Suhu."
  },
  {
    id: "ch-q-7",
    category: "TWK",
    question: "Sila keempat Pancasila menekankan musyawarah mufakat. Sikap yang mencerminkan pengamalan sila ini dalam kepemimpinan adalah...",
    options: [
      "Mengutamakan musyawarah dan menghargai masukan bersama demi kepentingan publik",
      "Mengambil keputusan secara sepihak tanpa mendengar pertimbangan teknis",
      "Mendahulukan kepentingan kelompok sendiri di atas kepentingan bangsa",
      "Memaksakan kehendak pribadi kepada bawahan secara mutlak",
      "Menghindari tanggung jawab tugas saat terjadi kendala operasional"
    ],
    answerIndex: 0,
    explanation: "Sila keempat mengajarkan musyawarah untuk mufakat dengan semangat kekeluargaan dan kebijaksanaan."
  },
  {
    id: "ch-q-8",
    category: "TIU",
    question: "Sebuah bimbel memberikan diskon pendaftaran 20% untuk paket seharga Rp 1.250.000. Berapa biaya setelah diskon?",
    options: ["Rp 950.000", "Rp 1.000.000", "Rp 1.050.000", "Rp 1.100.000", "Rp 1.150.000"],
    answerIndex: 1,
    explanation: "Diskon 20% = Rp 250.000. Biaya akhir = Rp 1.250.000 - Rp 250.000 = Rp 1.000.000."
  }
];

export function getTenantStorageKey(slug = resolveTenantPreset().slug) {
  return `wadiweb_cat_tenant_${slug}_v1`;
}

export function createInitialTenantStore(preset = resolveTenantPreset()) {
  return {
    branding: { ...preset },
    exams: structuredClone(INITIAL_CLIENT_EXAMS),
    questions: structuredClone(INITIAL_CLIENT_QUESTIONS),
    submissions: []
  };
}

export function loadTenantStore(preset = resolveTenantPreset()) {
  const key = getTenantStorageKey(preset.slug);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.branding && Array.isArray(parsed.exams) && Array.isArray(parsed.questions)) {
        return {
          branding: { ...preset, ...parsed.branding },
          exams: parsed.exams,
          questions: parsed.questions,
          submissions: Array.isArray(parsed.submissions) ? parsed.submissions : []
        };
      }
    }
  } catch {
    // fallback ke seed
  }
  return createInitialTenantStore(preset);
}

export function saveTenantStore(store, slug = store?.branding?.slug || resolveTenantPreset().slug) {
  try {
    localStorage.setItem(getTenantStorageKey(slug), JSON.stringify(store));
  } catch {
    // abaikan jika storage diblokir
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

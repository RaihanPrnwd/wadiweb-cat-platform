import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BRAND_CONFIG,
  NAV_PAGES,
  PACKAGE_CLASSES,
  ALL_SPECS,
  ALL_PACKAGES,
  DEMO_QUESTIONS,
  recommendPackageForParticipants,
  calculateExamScore,
  buildWhatsAppUrl
} from "./data.js";
import {
  ASSISTANT_INFO,
  createInitialChatContext,
  getBotResponse,
  buildChatWhatsAppUrl
} from "./chatKnowledge.js";
import {
  INFRA_CONFIG,
  INITIAL_CLIENTS,
  INITIAL_EXAMS,
  INITIAL_QUESTIONS,
  INITIAL_MONITORING,
  buildClientSubdomain,
  computeDashboardMetrics,
  buildNginxConfig,
  buildMonitoringCsv
} from "./admin/adminData.js";
import {
  TENANT_PRESETS,
  INITIAL_CLIENT_EXAMS,
  INITIAL_CLIENT_QUESTIONS,
  resolveTenantPreset,
  prepareExamQuestions,
  validateExamAccessToken,
  scoreClientExam,
  buildClientResultsCsv
} from "./client/sharedStore.js";
import {
  filterAndSortSubmissions,
  computeRekapStats,
  paginateRows,
  resolveExportRows,
  removeSubmissionsByKeys,
  filterExamQuestions,
  buildStyledExcelWorkbook,
  buildPrintablePdfHtml
} from "./client/reportExporter.js";
import { parseOptionsLine, parseSharedPassageHeader } from "./client/docxImporter.js";
import os from "node:os";
import path from "node:path";

// 1. Validasi brand, navigasi multi-halaman & struktur 3 kelas paket
assert.equal(BRAND_CONFIG.targetDomain, "cat.wadiweb.my.id");
assert.equal(BRAND_CONFIG.whatsappNumber, "6285133383215");
assert.equal(NAV_PAGES.length, 6, "Harus memiliki 6 halaman navbar terpisah");
assert.equal(PACKAGE_CLASSES.length, 3, "Harus memiliki 3 kelas: Kere Hore, Profesional, Exclusive");
assert.equal(ALL_SPECS.length, 9, "Harus memiliki 9 spek (3 kelas x 3 spek RAM)");
assert.equal(ALL_PACKAGES.length, 36, "Harus memiliki 36 kombinasi paket (3 kelas x 3 spek x 4 tenor)");
assert.ok(DEMO_QUESTIONS.length >= 5, "Harus memiliki minimal 5 soal demo");

// Validasi kelas Kere Hore (Cloud VPS Lite)
const kereHore = PACKAGE_CLASSES.find((c) => c.id === "kere-hore");
assert.equal(kereHore.infraName, "Cloud VPS Lite");
assert.equal(kereHore.popular, false);
assert.equal(kereHore.specs[0].maxActive, 75);
assert.equal(kereHore.specs[1].maxActive, 180);
assert.equal(kereHore.specs[2].maxActive, 450);
assert.equal(kereHore.specs[0].durations.find((d) => d.durKey === "1bln").priceNum, 299000);
assert.equal(kereHore.specs[0].durations.find((d) => d.durKey === "1thn").priceNum, 2699000);

// Validasi kelas Profesional Populer (Cloud Hosting Cirrus)
const pro = PACKAGE_CLASSES.find((c) => c.id === "profesional");
assert.equal(pro.infraName, "Cloud Hosting Cirrus");
assert.equal(pro.popular, true);
assert.equal(pro.specs[0].maxActive, 60);
assert.equal(pro.specs[1].maxActive, 150);
assert.equal(pro.specs[2].maxActive, 300);
assert.equal(pro.specs[0].durations.find((d) => d.durKey === "1bln").priceNum, 449000);
assert.equal(pro.specs[1].durations.find((d) => d.durKey === "3bln").priceNum, 1799000);
assert.equal(pro.specs[2].durations.find((d) => d.durKey === "1thn").priceNum, 9299000);

// Validasi kelas Exclusive (Cloud VPS Turbo)
const exc = PACKAGE_CLASSES.find((c) => c.id === "exclusive");
assert.equal(exc.infraName, "Cloud VPS Turbo");
assert.equal(exc.popular, false);
assert.equal(exc.specs[0].maxActive, 100);
assert.equal(exc.specs[1].maxActive, 250);
assert.equal(exc.specs[2].maxActive, 600);
assert.equal(exc.specs[0].durations.find((d) => d.durKey === "1bln").priceNum, 649000);
assert.equal(exc.specs[2].durations.find((d) => d.durKey === "1thn").priceNum, 21499000);

// Validasi konsistensi: harga per bulan makin murah untuk tenor lebih panjang
for (const spec of ALL_SPECS) {
  const [m1, m3, m6, m12] = spec.durations;
  assert.ok(m3.perMonthNum < m1.perMonthNum, `Tenor 3bln harus lebih hemat/bln di ${spec.id}`);
  assert.ok(m6.perMonthNum < m3.perMonthNum, `Tenor 6bln harus lebih hemat/bln di ${spec.id}`);
  assert.ok(m12.perMonthNum < m6.perMonthNum, `Tenor 1thn harus lebih hemat/bln di ${spec.id}`);
}

// Validasi helper rekomendasi peserta (contoh kasus 40 peserta & 400 peserta)
const rec40 = recommendPackageForParticipants(40);
assert.equal(rec40.recommended.id, "profesional-2gb");
assert.equal(rec40.budget.id, "kere-hore-2gb");

const rec400 = recommendPackageForParticipants(400);
assert.equal(rec400.recommended.id, "exclusive-8gb");
assert.equal(rec400.budget.id, "kere-hore-8gb");

// 2. Validasi kalkulasi nilai sempurna (100%)
const allCorrectAnswers = Object.fromEntries(
  DEMO_QUESTIONS.map((q) => [q.id, q.answerIndex])
);
const fullReport = calculateExamScore(DEMO_QUESTIONS, allCorrectAnswers);
assert.equal(fullReport.score100, 100);
assert.equal(fullReport.correct, DEMO_QUESTIONS.length);
assert.equal(fullReport.unanswered, 0);
assert.equal(fullReport.passed, true);

// 3. Validasi kalkulasi nilai sebagian & tidak dijawab
const firstQ = DEMO_QUESTIONS[0];
const secondQ = DEMO_QUESTIONS[1];
const partialAnswers = {
  [firstQ.id]: firstQ.answerIndex,
  [secondQ.id]: (secondQ.answerIndex + 1) % secondQ.options.length
};
const partialReport = calculateExamScore(DEMO_QUESTIONS, partialAnswers);
assert.equal(partialReport.answered, 2);
assert.equal(partialReport.correct, 1);
assert.equal(partialReport.wrong, 1);
assert.equal(partialReport.unanswered, DEMO_QUESTIONS.length - 2);
assert.equal(partialReport.passed, false);

// 4. Validasi generator link WhatsApp Form
const waUrl = buildWhatsAppUrl(BRAND_CONFIG.whatsappNumber, {
  packageName: "Paket Profesional — Cirrus 2 GB RAM (1 Bulan) — Rp 449.000",
  clientName: "Bimbel Presisi",
  participants: "40",
  notes: "Tes hari ini"
});
assert.ok(waUrl.startsWith("https://wa.me/6285133383215?text="));
assert.ok(decodeURIComponent(waUrl).includes("Bimbel Presisi"));
assert.ok(decodeURIComponent(waUrl).includes("449.000"));

// 5. Validasi Smart Chat Assistant "Derema" (3 Kelas Paket + Anti-Cheat + Lead Summary)
assert.equal(ASSISTANT_INFO.name, "Derema");
assert.ok(fs.existsSync(new URL("./public/images/derema-avatar.svg", import.meta.url)), "Aset avatar Derema harus ada");

let chatCtx = createInitialChatContext();

const resAll = getBotResponse("Lihat 3 Kelas Paket", chatCtx);
assert.ok(resAll.reply.includes("Paket Kere Hore"));
assert.ok(resAll.reply.includes("Paket Profesional"));
assert.ok(resAll.reply.includes("Paket Exclusive"));
assert.equal(resAll.showWaCta, true);
assert.equal(resAll.action, "open_pricing");
chatCtx = resAll.updatedContext;

const resKH = getBotResponse("Paket Kere Hore (VPS Lite)", chatCtx);
assert.ok(resKH.reply.includes("Cloud VPS Lite"));
assert.ok(resKH.reply.includes("Rp 299.000"));
assert.ok(resKH.reply.includes("75 peserta"));

const resPro = getBotResponse("Paket Profesional (Populer)", chatCtx);
assert.ok(resPro.reply.includes("Cloud Hosting Cirrus"));
assert.ok(resPro.reply.includes("Rp 449.000"));
assert.ok(resPro.reply.includes("150 peserta"));

const resExc = getBotResponse("Paket Exclusive (VPS Turbo)", chatCtx);
assert.ok(resExc.reply.includes("Cloud VPS Turbo"));
assert.ok(resExc.reply.includes("Rp 649.000"));
assert.ok(resExc.reply.includes("600 peserta"));

const resLead = getBotResponse("Saya tertarik Profesional 4 GB 3 bulan di Bimbel Garuda dengan 120 siswa", chatCtx);
chatCtx = resLead.updatedContext;
assert.ok(chatCtx.selectedPackage.includes("Paket Profesional"));
assert.ok(chatCtx.bimbelName.includes("Bimbel Garuda"));
assert.equal(chatCtx.participants, "120 siswa");

const chatWaUrl = buildChatWhatsAppUrl(BRAND_CONFIG.whatsappNumber, chatCtx);
const decodedChatWa = decodeURIComponent(chatWaUrl);
assert.ok(decodedChatWa.includes("*Rangkuman Konsultasi Bersama Derema:*"));
assert.ok(decodedChatWa.includes("Paket Profesional"));
assert.ok(decodedChatWa.includes("Bimbel Garuda"));
assert.ok(decodedChatWa.includes("120 siswa"));

// 6. Validasi Multi-Halaman per Navbar, Mobile Drawer, Responsivitas & Anti-Cheat
const cssText = fs.readFileSync(new URL("./style.css", import.meta.url), "utf8");
const htmlText = fs.readFileSync(new URL("./index.html", import.meta.url), "utf8");
const appText = fs.readFileSync(new URL("./app.js", import.meta.url), "utf8");

for (const page of NAV_PAGES) {
  assert.ok(
    htmlText.includes(`data-page="${page.id}"`),
    `HTML harus memiliki kontainer halaman terpisah untuk: ${page.id}`
  );
  assert.ok(
    htmlText.includes(`data-nav-page="${page.id}"`),
    `Navbar harus memiliki tautan untuk halaman: ${page.id}`
  );
}

assert.ok(htmlText.includes("nav-mobile-toggle"), "Harus memiliki tombol hamburger mobile");
assert.ok(
  htmlText.includes('href="./#demo-cat" class="nav-item" data-nav-page="demo-cat" target="_blank"'),
  "Tautan Demo CAT harus membuka tab baru (target=_blank) untuk pengujian Anti-Cheat"
);
assert.ok(appText.includes('window.open("./#demo-cat", "_blank"'), "Derema harus membuka Demo CAT di tab baru");
assert.ok(appText.includes("lastViolationAt"), "Harus mencegah double-count blur + visibilitychange");
assert.equal(BRAND_CONFIG.maxExamViolations, 3, "Batas auto-submit pelanggaran harus 3x");
assert.ok(htmlText.includes("exam-lock-overlay"), "HTML harus memuat Web Strict Mode lock overlay");
assert.ok(htmlText.includes("exam-submit-modal"), "HTML harus memuat custom modal konfirmasi kumpulkan ujian (aman di fullscreen)");
assert.ok(!appText.includes("window.confirm("), "app.js tidak boleh memakai window.confirm saat fullscreen (memicu blur/keluar fullscreen)");
assert.ok(htmlText.includes("btn-resume-fullscreen"), "HTML harus memuat tombol kembali ke fullscreen");
assert.ok(appText.includes("fullscreenchange"), "app.js harus memantau keluar dari fullscreen");
assert.ok(appText.includes("requestFullscreen"), "app.js harus memicu Auto-Fullscreen saat mulai ujian");
assert.ok(appText.includes("violation_limit"), "app.js harus memicu Auto-Submit paksa saat batas pelanggaran tercapai");
assert.ok(cssText.includes("body.exam-strict-mode"), "CSS harus menyembunyikan chrome halaman saat mode ujian ketat aktif");
assert.ok(htmlText.includes("class-tab-switcher"), "Harus memiliki switcher 3 kelas paket");
assert.ok(htmlText.includes("spec-tab-switcher"), "Harus memiliki switcher 3 spek RAM");
assert.ok(htmlText.includes("full-pricing-matrix"), "Harus memiliki tabel matriks lengkap");
assert.ok(cssText.includes("overflow-x: clip"), "Harus mencegah horizontal overflow");
assert.ok(cssText.includes("min-height: 44px"), "Harus menerapkan touch target minimal 44px");
assert.ok(cssText.includes(".nav-mobile-toggle"), "CSS harus mendukung menu drawer mobile");
assert.ok(cssText.includes(".anti-cheat-locked"), "CSS harus memuat proteksi copy & seleksi teks");
assert.ok(appText.includes("hashchange"), "app.js harus mendukung navigasi browser Back/Forward");
assert.ok(appText.includes("visibilitychange"), "app.js harus memantau visibilitychange tab");

const resSecurity = getBotResponse("Apakah ada fitur anti-cheat?", chatCtx);
assert.ok(resSecurity.reply.includes("Anti-Cheat"));
assert.ok(resSecurity.reply.includes("Pindah Tab"));

// Validasi alamat kantor & Google Maps di data, HTML & Derema
assert.equal(BRAND_CONFIG.officeAddress.postalCode, "16451");
assert.ok(BRAND_CONFIG.officeAddress.full.includes("Kesatrian Amji Attak Korps Brimob Polri"));
assert.ok(BRAND_CONFIG.googleMapsEmbedUrl.includes("maps.google.com/maps"));
assert.ok(htmlText.includes("Kesatrian Amji Attak Korps Brimob Polri"), "HTML harus menampilkan alamat kantor Wadiweb");
assert.ok(htmlText.includes("Jalan Seruni III No D.2"), "HTML harus menampilkan Jalan Seruni III No D.2");
assert.ok(htmlText.includes("office-map-frame"), "HTML harus memuat embed iframe Google Maps di halaman pesan");
assert.ok(htmlText.includes("footer-map-card"), "HTML harus memuat kartu preview Google Maps profesional di footer");
assert.ok(htmlText.includes("footer-map-iframe"), "Footer harus memiliki iframe preview peta interaktif");
const resLoc = getBotResponse("Dimana alamat kantor dan google maps wadiweb?", chatCtx);
assert.ok(resLoc.reply.includes("Kesatrian Amji Attak Korps Brimob Polri"));
assert.ok(resLoc.reply.includes("16451"));

// 7. Validasi integritas seluruh aset visual
const assetFiles = [
  "assets/favicon.svg",
  "assets/logo-wadiweb.svg",
  "assets/logo-wadiweb-dark.svg",
  "public/images/derema-avatar.svg"
];

for (const relPath of assetFiles) {
  assert.ok(fs.existsSync(new URL(`./${relPath}`, import.meta.url)), `Aset hilang: ${relPath}`);
  assert.ok(htmlText.includes(relPath), `Aset tidak terhubung di index.html: ${relPath}`);
}

// 8. Validasi Master Admin Panel Base Mode (admin.cat.wadiweb.my.id) & Klien Trial Bimbel Cakra Henta
assert.equal(INFRA_CONFIG.adminDomain, "admin.cat.wadiweb.my.id");
assert.equal(INFRA_CONFIG.serverIp, "202.155.14.193");
assert.equal(INITIAL_CLIENTS.length, 1, "Seed awal harus tepat 1 klien (Bimbel Cakra Henta)");
assert.equal(INITIAL_CLIENTS[0].name, "Bimbel Cakra Henta");
assert.equal(INITIAL_CLIENTS[0].subdomain, "cakrahenta.cat.wadiweb.my.id");
assert.equal(INITIAL_CLIENTS[0].status, "Trial", "Klien pertama Bimbel Cakra Henta berstatus Trial");
assert.equal(INITIAL_CLIENTS[0].priceNum, 0, "Klien Trial memiliki tagihan Rp 0");
assert.equal(INITIAL_CLIENTS[0].plannedParticipants, 40);
assert.equal(buildClientSubdomain("Bimbel Cakra Henta"), "cakrahenta.cat.wadiweb.my.id");

const adminMetrics = computeDashboardMetrics(INITIAL_CLIENTS, INITIAL_EXAMS, INITIAL_QUESTIONS);
assert.equal(adminMetrics.activeClients, 1);
assert.equal(adminMetrics.trialClients, 1);
assert.equal(adminMetrics.paidClients, 0);
assert.equal(adminMetrics.totalRevenueMonthly, 0);
assert.equal(adminMetrics.totalPlannedParticipants, 40);
assert.equal(adminMetrics.serverUtilizationPct, 53);

const nginxCfg = buildNginxConfig(INITIAL_CLIENTS);
assert.ok(nginxCfg.includes("admin.cat.wadiweb.my.id"), "Nginx config harus memuat admin.cat.wadiweb.my.id");
assert.ok(nginxCfg.includes("cakrahenta.cat.wadiweb.my.id"), "Nginx config harus memuat subdomain klien Cakra Henta");

const csvOut = buildMonitoringCsv([
  { participantCode: "CH-001", name: "Andi", device: "Chrome", progress: 100, violations: 0, status: "Selesai", score: 90 }
]);
assert.ok(csvOut.includes("CH-001"), "CSV export harus memuat kode peserta");
assert.equal(INITIAL_EXAMS.length, 0, "Data ujian dummy master admin harus clean (0)");
assert.equal(INITIAL_QUESTIONS.length, 0, "Data soal dummy master admin harus clean (0)");
assert.equal(INITIAL_MONITORING.length, 0, "Data monitoring dummy master admin harus clean (0)");

const adminHtml = fs.readFileSync(new URL("./admin/index.html", import.meta.url), "utf8");
const adminCss = fs.readFileSync(new URL("./admin/admin.css", import.meta.url), "utf8");
assert.ok(adminHtml.includes("admin.cat.wadiweb.my.id"), "Admin HTML harus menampilkan domain admin.cat.wadiweb.my.id");
assert.ok(adminHtml.includes("mobile-bottom-nav"), "Admin HTML harus memiliki bottom nav untuk kenyamanan mobile");
assert.ok(adminCss.includes("overflow-x: clip"), "Admin CSS harus mencegah horizontal overflow");
assert.ok(adminCss.includes(".mobile-bottom-nav"), "Admin CSS harus mengatur navigasi mobile");

// 9. Validasi Portal CAT & Admin Mandiri Klien Bimbel Cakra Henta (Create Ujian + Bobot Nilai + Auto-Acak)
assert.equal(resolveTenantPreset("cakrahenta.cat.wadiweb.my.id").name, "Bimbel Cakra Henta");
assert.equal(TENANT_PRESETS.cakrahenta.adminPassword, "cakra2026");
assert.equal(INITIAL_CLIENT_EXAMS.length, 0, "Daftar ujian awal Cakra Henta harus KOSONG (0 ujian)");
assert.equal(INITIAL_CLIENT_QUESTIONS.length, 0, "Bank soal awal Cakra Henta harus KOSONG (0 soal)");

const mockExams = [{ id: "e1", title: "TO AKPOL", token: "AKPOL26", isOpen: true }];
assert.equal(validateExamAccessToken(mockExams, "akpol26").ok, true, "Token ujian harus valid case-insensitive");
assert.equal(validateExamAccessToken(mockExams, "SALAH").ok, false, "Token salah harus ditolak");

// Validasi auto-acak urutan soal + auto-acak pilihan ganda (kunci jawaban tetap akurat!) + proteksi soal gambar-only
const origQs = [
  { id: "q1", question: "1+1", options: ["1", "2", "3", "4"], answerIndex: 1, isImageOnlyOptions: false },
  { id: "q2", question: "2+2", options: ["2", "3", "4", "5"], answerIndex: 2, isImageOnlyOptions: false },
  { id: "q3", question: "Gambar", options: ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Pilihan E"], answerIndex: 3, isImageOnlyOptions: true }
];
let seed = 0.73;
const detRng = () => {
  seed = (seed * 9301 + 49297) % 233280;
  return seed / 233280;
};
const prepared = prepareExamQuestions(origQs, { shuffleQuestions: true, shuffleOptions: true, rng: detRng });
assert.equal(prepared.length, 3);
const p1 = prepared.find((q) => q.id === "q1");
const p2 = prepared.find((q) => q.id === "q2");
const p3 = prepared.find((q) => q.id === "q3");
assert.equal(p1.options[p1.answerIndex], "2", "Acak opsi harus tetap menjaga kunci jawaban benar untuk q1");
assert.equal(p2.options[p2.answerIndex], "4", "Acak opsi harus tetap menjaga kunci jawaban benar untuk q2");
assert.equal(p3.answerIndex, 3, "Soal gambar-only (Pilihan A-E di gambar) tidak boleh mengacak indeks kunci");
assert.deepEqual(p3.options, origQs[2].options);

// Validasi sistem penilaian kustom (Benar +4, Salah -1, Kosong 0)
const customScore = scoreClientExam(
  prepared,
  {
    q1: p1.answerIndex,                         // benar (+4)
    q2: (p2.answerIndex + 1) % p2.options.length // salah (-1)
    // q3 kosong (0)
  },
  { pointsCorrect: 4, pointsWrong: -1, pointsEmpty: 0 },
  2
);
assert.equal(customScore.correct, 1);
assert.equal(customScore.wrong, 1);
assert.equal(customScore.unanswered, 1);
assert.equal(customScore.totalScore, 3);
assert.equal(customScore.maxScore, 12);
assert.equal(customScore.passed, true);

const clientCsv = buildClientResultsCsv([
  { finishedAt: "11/12/2026", participantCode: "CH-001", participantName: "Andi", examTitle: "TO AKPOL", correct: 8, wrong: 1, unanswered: 1, totalScore: 31, maxScore: 40, score100: 80, statusLabel: "Lulus", violations: 0, maxViolations: 3 }
]);
assert.ok(clientCsv.includes("CH-001") && clientCsv.includes("31"));

const clientHtml = fs.readFileSync(new URL("./client/index.html", import.meta.url), "utf8");
const clientAdminHtml = fs.readFileSync(new URL("./client/admin/index.html", import.meta.url), "utf8");
assert.ok(clientHtml.includes("Bimbel Cakra Henta"), "Portal siswa harus khusus branding Bimbel Cakra Henta");
assert.ok(!clientHtml.includes("active-session-box") && !clientHtml.includes("info-session-token"), "Portal siswa tidak boleh membocorkan info sesi aktif ataupun token ujian");
assert.ok(clientHtml.includes("exam-submit-modal"), "Portal siswa harus memakai custom in-DOM submit modal");
assert.ok(clientHtml.includes("q-image-slot") && clientHtml.includes("q-table-slot"), "Portal siswa harus mendukung soal bergambar & tabel data");
assert.ok(clientAdminHtml.includes("create-exam-modal"), "Panel admin klien harus memiliki modal Create Ujian terpadu");
assert.ok(clientAdminHtml.includes("ce-pts-correct") && clientAdminHtml.includes("ce-pts-wrong"), "Create Ujian harus bisa atur poin Benar/Salah/Kosong");
assert.ok(clientAdminHtml.includes("ce-shuffle-q") && clientAdminHtml.includes("ce-shuffle-opt"), "Create Ujian harus punya acak soal & acak pilihan ganda otomatis");
assert.ok(clientAdminHtml.includes("btn-export-excel") && clientAdminHtml.includes("btn-export-pdf"), "Rekap nilai harus memiliki tombol Export Excel (.xls) & Cetak PDF Resmi");
assert.ok(clientAdminHtml.includes("f-rekap-search") && clientAdminHtml.includes("f-rekap-integrity"), "Rekap nilai harus memiliki filter pencarian, paket ujian, kelulusan & integritas");
assert.ok(fs.existsSync(new URL("./client/docxImporter.js", import.meta.url)), "Parser DOCX zero-dependency harus tersedia");

// 10. Validasi Rekap Nilai Profesional (Multi-Filter, Ranking, Styled Excel & Printable PDF)
const sampleSubs = [
  { id: "s1", participantCode: "CH-01", participantName: "Budi", examTitle: "TO AKPOL", correct: 90, wrong: 10, unanswered: 0, totalScore: 450, maxScore: 500, score100: 90, passed: true, statusLabel: "Lulus Ambang", violations: 0, maxViolations: 3, finishedAt: "13/12/2026" },
  { id: "s2", participantCode: "CH-02", participantName: "Andi", examTitle: "TO AKPOL", correct: 50, wrong: 50, unanswered: 0, totalScore: 250, maxScore: 500, score100: 50, passed: false, statusLabel: "Auto-Submit (Pelanggaran)", violations: 3, maxViolations: 3, finishedAt: "13/12/2026" },
  { id: "s3", participantCode: "CH-03", participantName: "Citra", examTitle: "TO Numerik", correct: 48, wrong: 2, unanswered: 0, totalScore: 240, maxScore: 250, score100: 96, passed: true, statusLabel: "Lulus Ambang", violations: 1, maxViolations: 3, finishedAt: "13/12/2026" }
];
const rankedAll = filterAndSortSubmissions(sampleSubs, { sortBy: "score_desc" });
assert.equal(rankedAll[0].participantName, "Budi", "Rank #1 harus skor tertinggi (450)");
assert.equal(rankedAll[0].rank, 1);

const onlyClean = filterAndSortSubmissions(sampleSubs, { integrity: "clean" });
assert.equal(onlyClean.length, 1);
assert.equal(onlyClean[0].participantCode, "CH-01");

const onlyAutoViol = filterAndSortSubmissions(sampleSubs, { status: "violation_auto" });
assert.equal(onlyAutoViol.length, 1);
assert.equal(onlyAutoViol[0].participantCode, "CH-02");

const rekapStats = computeRekapStats(rankedAll);
assert.equal(rekapStats.total, 3);
assert.equal(rekapStats.passedCount, 2);
assert.equal(rekapStats.highestScore, 450);
assert.equal(rekapStats.warnedCount, 2);

const xlsOut = buildStyledExcelWorkbook(rankedAll, TENANT_PRESETS.cakrahenta, { status: "all" });
assert.ok(xlsOut.includes("urn:schemas-microsoft-com:office:excel"), "Export Excel harus berformat SpreadsheetML/Excel");
assert.ok(xlsOut.includes("BIMBEL CAKRA HENTA"), "Export Excel harus memuat kop resmi Bimbel Cakra Henta");

const emptyXls = buildStyledExcelWorkbook([], TENANT_PRESETS.cakrahenta, { status: "all" });
assert.ok(emptyXls.includes("Belum ada data peserta pada filter ini"), "Export Excel kosong harus tetap menghasilkan baris placeholder");

const pdfHtml = buildPrintablePdfHtml(rankedAll, TENANT_PRESETS.cakrahenta, { status: "all" });
assert.ok(pdfHtml.includes("@page { size: A4 landscape;"), "Template PDF harus menggunakan layout A4 Landscape");
assert.ok(pdfHtml.includes("Koordinator / Pengawas Ujian"), "Template PDF harus memuat blok pengesahan resmi");

const emptyPdf = buildPrintablePdfHtml([], TENANT_PRESETS.cakrahenta, { status: "all" });
assert.ok(emptyPdf.includes("Belum ada data peserta pada filter ini"), "Template PDF kosong harus tetap valid untuk pratinjau");

const clientAdminJs = fs.readFileSync(new URL("./client/admin/clientAdmin.js", import.meta.url), "utf8");
assert.ok(clientAdminJs.includes("triggerFileDownload") && clientAdminJs.includes("document.body.appendChild(a)"), "Download Excel/CSV harus menempelkan anchor ke DOM sebelum klik");
assert.ok(clientAdminJs.includes("printHtmlViaIframe") && !clientAdminJs.includes('window.open("", "_blank")'), "Cetak PDF harus memakai hidden iframe agar tidak diblokir popup blocker");

// Pastikan seluruh icon UI memakai crisp inline SVG (tanpa emoji OS mentah)
const uiEmojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}]/u;
for (const uiFile of ["index.html", "data.js", "admin/index.html", "admin/admin.js", "client/index.html", "client/admin/index.html", "client/admin/clientAdmin.js"]) {
  const src = fs.readFileSync(new URL(`./${uiFile}`, import.meta.url), "utf8");
  assert.ok(!uiEmojiRe.test(src), `${uiFile} tidak boleh memakai emoji mentah sebagai icon UI`);
  assert.ok(src.includes("<svg"), `${uiFile} harus menggunakan inline SVG icon`);
}

// Validasi View (20 / 50 / 100 / 200) + Select All lintas seluruh halaman (skenario 300 siswa)
assert.ok(clientAdminHtml.includes("btn-rekap-select-all") && clientAdminHtml.includes("rekap-check-all"), "Rekap harus punya tombol Select All & checkbox header");
assert.ok(clientAdminHtml.includes('value="20"') && clientAdminHtml.includes('value="50"') && clientAdminHtml.includes('value="100"') && clientAdminHtml.includes('value="200"'), "Rekap harus punya pilihan 20, 50, 100, 200 View");

const mock300 = Array.from({ length: 300 }, (_, i) => ({
  id: `sub-${i + 1}`,
  participantCode: `CH-${String(i + 1).padStart(3, "0")}`,
  participantName: `Peserta ${i + 1}`,
  examTitle: "TO AKPOL 300",
  correct: 80,
  wrong: 20,
  unanswered: 0,
  totalScore: 300 - i,
  maxScore: 500,
  score100: 80,
  passed: true,
  statusLabel: "Lulus Ambang",
  violations: 0,
  maxViolations: 3,
  finishedAt: "13/12/2026"
}));
const ranked300 = filterAndSortSubmissions(mock300, { sortBy: "score_desc" });
assert.equal(paginateRows(ranked300, 1, 20).pageItems.length, 20);
assert.equal(paginateRows(ranked300, 1, 20).totalPages, 15);
assert.equal(paginateRows(ranked300, 1, 50).pageItems.length, 50);
assert.equal(paginateRows(ranked300, 1, 50).totalPages, 6);
assert.equal(paginateRows(ranked300, 1, 100).pageItems.length, 100);
assert.equal(paginateRows(ranked300, 1, 100).totalPages, 3);
assert.equal(paginateRows(ranked300, 1, 200).pageItems.length, 200);
assert.equal(paginateRows(ranked300, 2, 200).pageItems.length, 100);

// Select All saat View=20 tetap memilih SEMUA 300 siswa (bukan cuma 20 di halaman aktif)
const selectAll300 = new Set(ranked300.map((r) => r._rowKey));
assert.equal(selectAll300.size, 300);
assert.equal(resolveExportRows(ranked300, selectAll300).length, 300);

// Select parsial lintas halaman (peserta #1 di halaman 1 & peserta #250 di halaman 13)
const partialSel = new Set([ranked300[0]._rowKey, ranked300[249]._rowKey]);
assert.equal(resolveExportRows(ranked300, partialSel).length, 2);
assert.equal(removeSubmissionsByKeys(mock300, partialSel).length, 298, "Hapus 2 peserta terpilih harus menyisakan 298 peserta");
assert.equal(removeSubmissionsByKeys(mock300, selectAll300).length, 0, "Hapus semua 300 peserta terpilih harus menyisakan 0 peserta");
assert.ok(clientAdminHtml.includes('id="btn-delete-selected-results"') && clientAdminHtml.includes('id="rekap-delete-modal"'), "Rekap harus punya tombol Hapus Terpilih & modal konfirmasi hapus");
assert.ok(clientAdminJs.includes("data-del-rekap"), "Rekap harus punya tombol hapus per baris peserta");

// Validasi responsif lintas resolusi (desktop ultra-wide >=1440px hingga mobile kecil 320px + safe-area)
for (const htmlFile of ["index.html", "admin/index.html", "client/index.html", "client/admin/index.html"]) {
  const h = fs.readFileSync(new URL(`./${htmlFile}`, import.meta.url), "utf8");
  assert.ok(h.includes("viewport-fit=cover"), `${htmlFile} harus memakai viewport-fit=cover untuk layar mobile modern`);
}
for (const cssFile of ["style.css", "admin/admin.css", "client/exam.css", "client/admin/clientAdmin.css"]) {
  const c = fs.readFileSync(new URL(`./${cssFile}`, import.meta.url), "utf8");
  assert.ok(c.includes("overflow-x: clip"), `${cssFile} harus mencegah horizontal overflow`);
  assert.ok(c.includes("@media (min-width: 1440px)"), `${cssFile} harus punya aturan desktop ultra-wide (>=1440px)`);
  assert.ok(c.includes("env(safe-area-inset-bottom)"), `${cssFile} harus mendukung safe-area mobile`);
}

// Validasi anti-terpotong parser opsi DOCX + fitur Edit Soal & Search Bank Soal
const gluedNums = parseOptionsLine("A. 10B. 20C. 30D. 40E. 50");
assert.equal(gluedNums.length, 5, "Opsi menempel angka (10B. 20) harus terpecah utuh 5 opsi");
assert.deepEqual(gluedNums.map((o) => o.text), ["10", "20", "30", "40", "50"]);

const abbrevSafe = parseOptionsLine("A. Menurut Dr. B. Habibie teknologi dirgantara sangat penting");
assert.equal(abbrevSafe.length, 1, "Singkatan nama Dr. B. Habibie tidak boleh salah memotong teks opsi A");
assert.ok(abbrevSafe[0].text.includes("Habibie"), "Teks opsi dengan singkatan tidak boleh terpotong");

const mockBank = [
  { id: "q1", category: "SINONIM", question: "LAZIM =", options: ["Umum", "Langka"], answerIndex: 0, explanation: "Lazim berarti umum" },
  { id: "q2", category: "NUMERIK", question: "Hasil 12 x 5 adalah", options: ["50", "60"], answerIndex: 1, explanation: "12 kali 5 sama dengan 60" },
  { id: "q3", category: "ANALITIS", question: "Urutan pelari tercepat", options: ["Andi", "Budi"], answerIndex: 0, explanation: "Andi di posisi pertama" }
];
assert.equal(filterExamQuestions(mockBank, { search: "#2" })[0].originalNumber, 2, "Search nomor #2 harus mempertahankan nomor asli #2");
assert.equal(filterExamQuestions(mockBank, { search: "Budi" })[0].originalNumber, 3, "Search teks opsi jawaban harus menemukan soal #3");
assert.equal(filterExamQuestions(mockBank, { search: "lazim", category: "SINONIM" }).length, 1);

assert.ok(clientAdminHtml.includes('id="q-search"') && clientAdminHtml.includes('id="q-edit-id"'), "Bank Soal harus punya input search dan modal edit soal");
assert.ok(clientAdminJs.includes("openQuestionModal") && clientAdminJs.includes("data-edit-q"), "Admin klien harus mendukung Edit Soal (teks soal, teks opsi, dan kunci jawaban)");

// Validasi deteksi soal 1 bacaan beberapa pertanyaan + Block-Shuffle tetap berurutan
assert.deepEqual(parseSharedPassageHeader("Teks untuk menjawab soal nomor 6 sampai dengan nomor 8."), { startNum: 6, endNum: 8 });
assert.deepEqual(parseSharedPassageHeader("Bacaan berikut untuk soal no. 1-4:"), { startNum: 1, endNum: 4 });
assert.deepEqual(parseSharedPassageHeader("Soal nomor 10 s.d. 12 berdasarkan tabel berikut"), { startNum: 10, endNum: 12 });

const groupedMix = [
  { id: "s1", question: "Mandiri 1", options: ["A", "B"], answerIndex: 0 },
  { id: "s2", question: "Mandiri 2", options: ["A", "B"], answerIndex: 0 },
  { id: "g1", question: "Bacaan 1 — Q1", options: ["A", "B"], answerIndex: 0, groupId: "grp-1", groupOrder: 1 },
  { id: "g2", question: "Bacaan 1 — Q2", options: ["A", "B"], answerIndex: 1, groupId: "grp-1", groupOrder: 2 },
  { id: "g3", question: "Bacaan 1 — Q3", options: ["A", "B"], answerIndex: 0, groupId: "grp-1", groupOrder: 3 },
  { id: "s3", question: "Mandiri 3", options: ["A", "B"], answerIndex: 1 },
  { id: "lg1", question: "Teks untuk menjawab soal nomor 9 sampai dengan nomor 10.\nCerita...\n\nQ9?", options: ["A", "B"], answerIndex: 0 },
  { id: "lg2", question: "Teks untuk menjawab soal nomor 9 sampai dengan nomor 10.\nCerita...\n\nQ10?", options: ["A", "B"], answerIndex: 1 }
];
for (let trial = 1; trial <= 15; trial += 1) {
  let tSeed = trial * 137;
  const rngT = () => {
    tSeed = (tSeed * 9301 + 49297) % 233280;
    return tSeed / 233280;
  };
  const shuffled = prepareExamQuestions(groupedMix, { shuffleQuestions: true, shuffleOptions: true, rng: rngT });
  assert.equal(shuffled.length, groupedMix.length);
  const i1 = shuffled.findIndex((x) => x.id === "g1");
  const i2 = shuffled.findIndex((x) => x.id === "g2");
  const i3 = shuffled.findIndex((x) => x.id === "g3");
  assert.equal(i2, i1 + 1, "Grup bacaan soal ke-2 harus langsung setelah soal ke-1");
  assert.equal(i3, i2 + 1, "Grup bacaan soal ke-3 harus langsung setelah soal ke-2");
  assert.equal(shuffled[i1]._groupPosition, 1);
  assert.equal(shuffled[i1]._groupTotal, 3);
  assert.equal(shuffled[i1]._groupStartNum, i1 + 1, "Nomor awal grup harus sesuai nomor tampil pasca-acak");
  assert.equal(shuffled[i1]._groupEndNum, i3 + 1, "Nomor akhir grup harus sesuai nomor tampil pasca-acak");
  const l1 = shuffled.findIndex((x) => x.id === "lg1");
  const l2 = shuffled.findIndex((x) => x.id === "lg2");
  assert.equal(l2, l1 + 1, "Soal wacana bersama legacy (tanpa groupId) juga harus tetap berurutan");
  assert.equal(shuffled[l1]._groupStartNum, l1 + 1);
  assert.equal(shuffled[l1]._groupEndNum, l2 + 1);
}
assert.ok(clientHtml.includes('id="q-group-notice"'), "Portal siswa harus punya banner pemberitahuan rentang nomor soal satu bacaan");

// 11. Validasi Live Monitoring, Spectate Modal & End-to-End Native Node.js API Server
assert.ok(clientAdminHtml.includes('data-panel="live"'), "Admin klien harus punya panel Monitor & Spectate Live");
assert.ok(clientAdminHtml.includes("spectate-modal"), "Admin klien harus punya modal Spectate Live siswa");
assert.ok(clientAdminHtml.includes("btn-spec-force-submit"), "Spectate modal harus punya kontrol Force Submit");

const tmpApiDir = fs.mkdtempSync(path.join(os.tmpdir(), "wadiweb-cat-api-test-"));
process.env.CAT_DATA_DIR = tmpApiDir;
const { createCatApiServer } = await import("./server/catApiServer.mjs");
const apiSrv = createCatApiServer();
await new Promise((resolve) => apiSrv.listen(0, "127.0.0.1", resolve));
const apiPort = apiSrv.address().port;
const apiBase = `http://127.0.0.1:${apiPort}`;

try {
  const health = await (await fetch(`${apiBase}/api/health`)).json();
  assert.equal(health.ok, true);

  // Heartbeat siswa online
  const hb1 = await (
    await fetch(`${apiBase}/api/tenant/cakrahenta/live/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: "sess-test-1",
        participantName: "Andi Pratama",
        participantCode: "CH-001",
        examTitle: "TO AKPOL",
        currentNumber: 5,
        totalQuestions: 35,
        answeredCount: 4,
        progressPct: 11,
        violations: 1,
        maxViolations: 3,
        isLocked: false,
        status: "Aktif Mengerjakan"
      })
    })
  ).json();
  assert.equal(hb1.ok, true);
  assert.equal(hb1.command, null);

  // Admin melihat siswa di daftar Live Monitor
  const liveList = await (await fetch(`${apiBase}/api/tenant/cakrahenta/live`)).json();
  assert.equal(liveList.sessions.length, 1);
  assert.equal(liveList.sessions[0].participantName, "Andi Pratama");
  assert.equal(liveList.sessions[0].isOnline, true);

  // Admin mengirim perintah remote Force Submit dari Spectate Modal
  const cmdResp = await (
    await fetch(`${apiBase}/api/tenant/cakrahenta/live/sess-test-1/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "force_submit" })
    })
  ).json();
  assert.equal(cmdResp.ok, true);

  // Heartbeat berikutnya menerima perintah force_submit
  const hb2 = await (
    await fetch(`${apiBase}/api/tenant/cakrahenta/live/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: "sess-test-1", participantName: "Andi Pratama" })
    })
  ).json();
  assert.equal(hb2.command, "force_submit", "Perintah Force Submit dari Spectate harus diterima siswa");

  // Siswa mengirim submission hasil ujian -> tersimpan atomik di server
  const subResp = await (
    await fetch(`${apiBase}/api/tenant/cakrahenta/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: "sess-test-1",
        submission: { id: "sub-1", participantName: "Andi Pratama", participantCode: "CH-001", totalScore: 425, maxScore: 500, score100: 85, passed: true, statusLabel: "Lulus Ambang", violations: 1, maxViolations: 3 }
      })
    })
  ).json();
  assert.equal(subResp.ok, true);
  assert.equal(subResp.totalSubmissions, 1);
} finally {
  apiSrv.close();
  fs.rmSync(tmpApiDir, { recursive: true, force: true });
}

console.log("ALL TESTS PASSED");

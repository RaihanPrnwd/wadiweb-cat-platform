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
assert.ok(!fs.existsSync(new URL("./client", import.meta.url)), "Folder client/ Cakra Henta sudah dipindahkan ke project terpisah");

// 9. Validasi icon SVG & responsif lintas resolusi untuk Landing Page + Master Admin
const uiEmojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}]/u;
for (const uiFile of ["index.html", "data.js", "admin/index.html", "admin/admin.js"]) {
  const src = fs.readFileSync(new URL(`./${uiFile}`, import.meta.url), "utf8");
  assert.ok(!uiEmojiRe.test(src), `${uiFile} tidak boleh memakai emoji mentah sebagai icon UI`);
  assert.ok(src.includes("<svg"), `${uiFile} harus menggunakan inline SVG icon`);
}
for (const htmlFile of ["index.html", "admin/index.html"]) {
  const h = fs.readFileSync(new URL(`./${htmlFile}`, import.meta.url), "utf8");
  assert.ok(h.includes("viewport-fit=cover"), `${htmlFile} harus memakai viewport-fit=cover untuk layar mobile modern`);
}
for (const cssFile of ["style.css", "admin/admin.css"]) {
  const c = fs.readFileSync(new URL(`./${cssFile}`, import.meta.url), "utf8");
  assert.ok(c.includes("overflow-x: clip"), `${cssFile} harus mencegah horizontal overflow`);
  assert.ok(c.includes("@media (min-width: 1440px)"), `${cssFile} harus punya aturan desktop ultra-wide (>=1440px)`);
  assert.ok(c.includes("env(safe-area-inset-bottom)"), `${cssFile} harus mendukung safe-area mobile`);
}

// 10. Validasi End-to-End Native Node.js API Server (multi-tenant base)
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

  const hb1 = await (
    await fetch(`${apiBase}/api/tenant/demo/live/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: "sess-test-1",
        participantName: "Peserta Demo",
        participantCode: "DEMO-001",
        examTitle: "Tryout Base",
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

  const liveList = await (await fetch(`${apiBase}/api/tenant/demo/live`)).json();
  assert.equal(liveList.sessions.length, 1);
  assert.equal(liveList.sessions[0].isOnline, true);

  const cmdResp = await (
    await fetch(`${apiBase}/api/tenant/demo/live/sess-test-1/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "force_submit" })
    })
  ).json();
  assert.equal(cmdResp.ok, true);

  const hb2 = await (
    await fetch(`${apiBase}/api/tenant/demo/live/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: "sess-test-1", participantName: "Peserta Demo" })
    })
  ).json();
  assert.equal(hb2.command, "force_submit");

  const subResp = await (
    await fetch(`${apiBase}/api/tenant/demo/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: "sess-test-1",
        submission: { id: "sub-1", participantName: "Peserta Demo", participantCode: "DEMO-001", totalScore: 425, maxScore: 500, score100: 85, passed: true, statusLabel: "Lulus Ambang", violations: 1, maxViolations: 3 }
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

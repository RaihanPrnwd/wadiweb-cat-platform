import {
  resolveTenantPreset,
  loadTenantStoreAsync,
  saveTenantStoreAsync,
  resetTenantStoreClean,
  fetchLiveSessionsAsync,
  sendAdminLiveCommandAsync,
  clearLiveSessionsAsync,
  subscribeTenantSync,
  buildClientResultsCsv,
  DEFAULT_SCORING_CONFIG
} from "../sharedStore.js";
import { importDocxPair } from "../docxImporter.js";
import {
  filterAndSortSubmissions,
  computeRekapStats,
  paginateRows,
  resolveExportRows,
  removeSubmissionsByKeys,
  filterExamQuestions,
  getSubmissionRowKey,
  buildStyledExcelWorkbook,
  buildPrintablePdfHtml
} from "../reportExporter.js";

const AUTH_SESSION_KEY = "wadiweb_client_admin_auth_v1";
const LETTERS = ["A", "B", "C", "D", "E"];
let store = null;
let parsedCreateQuestions = null;
let activeBankExamId = "";
let liveSessionsCache = [];
let activeSpectateSessionId = null;
let livePollInterval = null;
let lastFinishedLiveCount = -1;
let toastTimer = null;
const selectedRekapKeys = new Set();
let pendingDeleteRekapKeys = null;
let rekapPage = 1;
let rekapPageSize = 20;

function triggerFileDownload(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function printHtmlViaIframe(html) {
  // ponytail: native browser print-to-PDF via hidden iframe; upgrade to server PDF renderer if headless batch export needed
  document.getElementById("pdf-print-iframe")?.remove();
  const iframe = document.createElement("iframe");
  iframe.id = "pdf-print-iframe";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document || iframe.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 180);
}

function showToast(msg) {
  const el = document.getElementById("admin-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function generateShortToken(prefix = "CH") {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = prefix;
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function renderMiniTableHtml(tableRows) {
  if (!Array.isArray(tableRows) || tableRows.length === 0) return "";
  return `
    <div class="q-mini-table-wrap">
      <table class="q-mini-table">
        <tbody>
          ${tableRows
            .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function formatPts(n) {
  const v = Number(n || 0);
  return v > 0 ? `+${v}` : String(v);
}

function getAllQuestionsCount() {
  if (!store) return 0;
  return store.exams.reduce((sum, ex) => sum + (Array.isArray(ex.questions) ? ex.questions.length : 0), 0);
}

function applyBranding() {
  if (!store) return;
  const b = store.branding;
  document.title = `Admin ${b.name} — Panel Kontrol CAT`;
  document.documentElement.style.setProperty("--primary", b.primaryColor);
  document.documentElement.style.setProperty("--navy", b.navyColor);

  const mono =
    b.shortName
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "CH";

  document.getElementById("gate-monogram").textContent = mono;
  document.getElementById("gate-plan-pill").textContent = b.planBadge;
  document.getElementById("gate-title").textContent = `Admin Panel ${b.name}`;
  document.getElementById("side-monogram").textContent = mono;
  document.getElementById("side-brand-name").textContent = b.name;
  document.getElementById("side-domain").textContent = b.subdomain;

  document.getElementById("set-name").value = b.name;
  document.getElementById("set-sub").value = b.subtitle;
  document.getElementById("set-primary").value = b.primaryColor;
  document.getElementById("set-navy").value = b.navyColor;
}

function switchView(viewId) {
  const titles = {
    dashboard: `Dashboard ${store?.branding?.name || "Bimbel"}`,
    exams: "Buat & Kelola Ujian CAT",
    questions: "Bank Soal per Ujian",
    live: "Monitor & Spectate Live Siswa",
    results: "Rekap Nilai & Anti-Cheat",
    settings: "Branding & Pengaturan Portal"
  };

  document.querySelectorAll(".admin-view").forEach((s) => {
    s.classList.toggle("hidden", s.getAttribute("data-panel") !== viewId);
  });
  document.querySelectorAll("[data-view]").forEach((btn) => {
    if (btn.classList.contains("side-link") || btn.classList.contains("mob-nav-btn")) {
      btn.classList.toggle("active", btn.getAttribute("data-view") === viewId);
    }
  });
  document.getElementById("topbar-title").textContent = titles[viewId] || titles.dashboard;
  setSidebarOpen(false);
  if (viewId === "results" || viewId === "dashboard") {
    renderAll();
  }
}

function setSidebarOpen(open) {
  document.getElementById("admin-sidebar").classList.toggle("open", open);
  document.getElementById("sidebar-backdrop").classList.toggle("hidden", !open);
}

async function renderAll() {
  store = await loadTenantStoreAsync(resolveTenantPreset());
  applyBranding();

  const totalExams = store.exams.length;
  const openExams = store.exams.filter((e) => e.isOpen).length;
  const totalQ = getAllQuestionsCount();
  const totalRes = store.submissions.length;
  const avgAccuracy =
    totalRes > 0
      ? Math.round(store.submissions.reduce((sum, s) => sum + Number(s.score100 || 0), 0) / totalRes)
      : 0;

  document.getElementById("nav-exam-count").textContent = String(totalExams);
  document.getElementById("nav-q-count").textContent = String(totalQ);
  document.getElementById("nav-res-count").textContent = String(totalRes);

  // KPI
  document.getElementById("kpi-grid").innerHTML = `
    <article class="kpi-card"><small>Total Paket Ujian</small><strong>${openExams} / ${totalExams}</strong><span>Ujian terbuka untuk siswa</span></article>
    <article class="kpi-card"><small>Total Bank Soal</small><strong>${totalQ} Soal</strong><span>${totalQ === 0 ? "Kosong • siap Create Ujian" : "Tersebar di seluruh ujian"}</span></article>
    <article class="kpi-card"><small>Peserta Selesai</small><strong>${totalRes} / 40</strong><span>Target uji coba batch 1</span></article>
    <article class="kpi-card"><small>Rata-rata Akurasi</small><strong>${avgAccuracy}%</strong><span>Dari seluruh peserta masuk</span></article>
  `;

  // Dashboard active exams
  const dashExamEl = document.getElementById("dash-active-exam");
  dashExamEl.innerHTML =
    totalExams > 0
      ? store.exams
          .slice(0, 3)
          .map((ex) => {
            const sc = ex.scoring || DEFAULT_SCORING_CONFIG;
            const qCount = (ex.questions || []).length;
            return `
              <div class="exam-card" style="margin-bottom:0.65rem;">
                <div class="panel-head" style="margin-bottom:0;">
                  <strong>${escapeHtml(ex.title)}</strong>
                  <span class="status-badge ${ex.isOpen ? "ok" : "err"}">${ex.isOpen ? "Terbuka" : "Ditutup"}</span>
                </div>
                <div class="token-box">
                  <span>Token Masuk Siswa</span>
                  <strong>${escapeHtml(ex.token)}</strong>
                </div>
                <div class="exam-meta-pills">
                  <span class="meta-chip">${qCount} Soal</span>
                  <span class="meta-chip">${ex.durationMinutes} mnt</span>
                  <span class="meta-chip accent">Benar ${formatPts(sc.pointsCorrect)} / Salah ${formatPts(sc.pointsWrong)} / Kosong ${formatPts(sc.pointsEmpty)}</span>
                  ${ex.shuffleQuestions !== false ? `<span class="meta-chip">Acak Soal ✓</span>` : ""}
                  ${ex.shuffleOptions !== false ? `<span class="meta-chip">Acak Opsi ✓</span>` : ""}
                </div>
              </div>
            `;
          })
          .join("")
      : `
        <div class="empty-state">
          <strong style="display:block;color:var(--navy);margin-bottom:0.35rem;">Belum Ada Paket Ujian (Kosong)</strong>
          <p style="margin-bottom:0.85rem;">Klik <strong>+ Buat Ujian Baru</strong> untuk mengatur bobot nilai Benar/Salah/Kosong, acak soal &amp; opsi otomatis, lalu langsung upload file Word Soal + KJ (<code>.docx</code>).</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-empty-create-exam">+ Buat Ujian Pertama</button>
        </div>
      `;
  document.getElementById("btn-empty-create-exam")?.addEventListener("click", () => openCreateExamModal());

  // Dashboard recent submissions
  document.getElementById("dash-recent-results").innerHTML =
    totalRes > 0
      ? store.submissions
          .slice(0, 4)
          .map(
            (s) => `
              <div class="exam-card" style="margin-bottom:0.55rem;">
                <div class="panel-head" style="margin-bottom:0;">
                  <div><strong>${escapeHtml(s.participantName)}</strong> <small>(${escapeHtml(s.participantCode)})</small></div>
                  <span class="status-badge ${s.passed ? "ok" : "err"}">Skor ${s.totalScore ?? s.score100} / ${s.maxScore ?? 100}</span>
                </div>
                <small style="color:var(--text-muted)">${escapeHtml(s.examTitle)} • ${escapeHtml(s.finishedAt)} • Pelanggaran: ${s.violations}/${s.maxViolations}</small>
              </div>
            `
          )
          .join("")
      : `<div class="empty-state">Belum ada hasil ujian peserta masuk.</div>`;

  // Exams management view
  const examsGrid = document.getElementById("exams-grid");
  examsGrid.innerHTML =
    totalExams > 0
      ? store.exams
          .map((ex) => {
            const sc = ex.scoring || DEFAULT_SCORING_CONFIG;
            const qCount = (ex.questions || []).length;
            const maxPts = Math.round(qCount * sc.pointsCorrect * 100) / 100;
            return `
              <article class="exam-card">
                <div class="panel-head" style="margin-bottom:0;">
                  <div>
                    <strong>${escapeHtml(ex.title)}</strong>
                    <small style="display:block;color:var(--text-muted)">${qCount} Soal • Skor Maks: ${maxPts} • Lulus ≥ ${ex.passingGrade}</small>
                  </div>
                  <span class="status-badge ${ex.isOpen ? "ok" : "err"}">${ex.isOpen ? "Terbuka" : "Ditutup"}</span>
                </div>

                <div class="token-box">
                  <span>Token Masuk</span>
                  <strong>${escapeHtml(ex.token)}</strong>
                </div>

                <div class="exam-meta-pills">
                  <span class="meta-chip accent">Benar: ${formatPts(sc.pointsCorrect)}</span>
                  <span class="meta-chip">Salah: ${formatPts(sc.pointsWrong)}</span>
                  <span class="meta-chip">Kosong: ${formatPts(sc.pointsEmpty)}</span>
                  <span class="meta-chip">Durasi: ${ex.durationMinutes} mnt</span>
                  <span class="meta-chip">${ex.shuffleQuestions !== false ? "Acak Soal ✓" : "Urutan Tetap"}</span>
                  <span class="meta-chip">${ex.shuffleOptions !== false ? "Acak Opsi ✓" : "Opsi Tetap"}</span>
                  <span class="meta-chip">${ex.strictMode ? `Strict ${ex.maxViolations}x` : "Standar"}</span>
                </div>

                <div class="toolbar-row">
                  <button type="button" class="btn btn-outline btn-sm" data-copy="${escapeHtml(ex.token)}">Salin Token</button>
                  <button type="button" class="btn btn-outline btn-sm" data-inspect-exam-q="${ex.id}">Lihat Soal (${qCount})</button>
                  <button type="button" class="btn btn-outline btn-sm" data-edit-exam="${ex.id}">Edit / Import</button>
                  <button type="button" class="btn btn-primary btn-sm" data-toggle-exam="${ex.id}">${ex.isOpen ? "Tutup" : "Buka"}</button>
                  <button type="button" class="btn btn-danger-soft btn-sm" data-delete-exam="${ex.id}">Hapus</button>
                </div>
              </article>
            `;
          })
          .join("")
      : `
        <div class="empty-state">
          <strong style="display:block;color:var(--navy);margin-bottom:0.35rem;">Belum Ada Ujian Dibuat</strong>
          <p style="margin-bottom:0.85rem;">Buat ujian pertama Anda, atur poin Benar/Salah/Kosong, lalu unggah file Word Soal + KJ (<code>.docx</code>).</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-empty-exams-create">+ Buat Ujian Baru</button>
        </div>
      `;
  document.getElementById("btn-empty-exams-create")?.addEventListener("click", () => openCreateExamModal());

  // Bank Soal Exam Selector
  const examSel = document.getElementById("q-exam-select");
  if (store.exams.length === 0) {
    activeBankExamId = "";
    examSel.innerHTML = `<option value="">Belum ada ujian</option>`;
  } else {
    if (!store.exams.some((e) => e.id === activeBankExamId)) {
      activeBankExamId = store.exams[0].id;
    }
    examSel.innerHTML = store.exams
      .map((ex) => `<option value="${ex.id}">${escapeHtml(ex.title)} (${(ex.questions || []).length} Soal)</option>`)
      .join("");
    examSel.value = activeBankExamId;
  }

  renderQuestionsView();
  syncRekapExamFilterOptions();
  renderRekapTable();
}

function getActiveRekapFilters() {
  return {
    search: document.getElementById("f-rekap-search")?.value || "",
    exam: document.getElementById("f-rekap-exam")?.value || "all",
    status: document.getElementById("f-rekap-status")?.value || "all",
    integrity: document.getElementById("f-rekap-integrity")?.value || "all",
    sortBy: document.getElementById("f-rekap-sort")?.value || "score_desc"
  };
}

function syncRekapExamFilterOptions() {
  const sel = document.getElementById("f-rekap-exam");
  if (!sel || !store) return;
  const prev = sel.value || "all";
  const titles = [
    ...new Set([
      ...store.exams.map((e) => e.title),
      ...store.submissions.map((s) => s.examTitle)
    ].filter(Boolean))
  ];
  sel.innerHTML =
    `<option value="all">Semua Paket Ujian</option>` +
    titles.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
  sel.value = titles.includes(prev) ? prev : "all";
}

function renderRekapTable() {
  if (!store) return;
  const filters = getActiveRekapFilters();
  const rows = filterAndSortSubmissions(store.submissions, filters);
  const st = computeRekapStats(rows);

  // Bersihkan pilihan yang sudah tidak ada di store
  const validAllKeys = new Set(store.submissions.map((item, idx) => getSubmissionRowKey(item, idx)));
  for (const key of selectedRekapKeys) {
    if (!validAllKeys.has(key)) selectedRekapKeys.delete(key);
  }

  const pg = paginateRows(rows, rekapPage, rekapPageSize);
  rekapPage = pg.page;

  const selectedInFilteredCount = rows.reduce((cnt, r) => cnt + (selectedRekapKeys.has(r._rowKey) ? 1 : 0), 0);
  const allFilteredSelected = rows.length > 0 && selectedInFilteredCount === rows.length;

  const checkAllEl = document.getElementById("rekap-check-all");
  if (checkAllEl) {
    checkAllEl.disabled = rows.length === 0;
    checkAllEl.checked = allFilteredSelected;
    checkAllEl.indeterminate = selectedInFilteredCount > 0 && !allFilteredSelected;
  }

  const selAllBtn = document.getElementById("btn-rekap-select-all");
  const selAllLabel = document.getElementById("btn-rekap-select-all-label");
  if (selAllBtn && selAllLabel) {
    selAllBtn.disabled = rows.length === 0;
    selAllLabel.textContent = allFilteredSelected
      ? `Batal Select All (${rows.length})`
      : `Select All (${rows.length})`;
  }

  const clearSelBtn = document.getElementById("btn-rekap-clear-sel");
  const delSelBtn = document.getElementById("btn-delete-selected-results");
  const delSelLabel = document.getElementById("btn-delete-selected-label");
  const selInfoEl = document.getElementById("rekap-selection-info");
  if (clearSelBtn) clearSelBtn.classList.toggle("hidden", selectedInFilteredCount === 0);
  if (delSelBtn) {
    delSelBtn.disabled = selectedInFilteredCount === 0;
  }
  if (delSelLabel) {
    delSelLabel.textContent = `Hapus Terpilih (${selectedInFilteredCount})`;
  }
  if (selInfoEl) {
    selInfoEl.classList.toggle("active", selectedInFilteredCount > 0);
    selInfoEl.textContent =
      selectedInFilteredCount > 0
        ? allFilteredSelected && pg.totalPages > 1
          ? `${selectedInFilteredCount} dari ${rows.length} peserta dipilih (semua halaman)`
          : `${selectedInFilteredCount} dari ${rows.length} peserta dipilih`
        : "0 peserta dipilih";
  }

  const statsEl = document.getElementById("rekap-stats-strip");
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="rekap-stat-card navy">
        <small>Peserta Ditampilkan</small>
        <strong>${st.total} Siswa</strong>
        <span>Dari total ${store.submissions.length} hasil masuk</span>
      </div>
      <div class="rekap-stat-card ok">
        <small>Kelulusan</small>
        <strong>${st.passRate}%</strong>
        <span>${st.passedCount} Lulus • ${st.failedCount} Belum Lulus</span>
      </div>
      <div class="rekap-stat-card">
        <small>Skor Rata-rata</small>
        <strong>${st.avgScore}</strong>
        <span>Tertinggi ${st.highestScore} • Terendah ${st.lowestScore}</span>
      </div>
      <div class="rekap-stat-card gold">
        <small>Kepatuhan Anti-Cheat</small>
        <strong>${st.cleanCount} / ${st.total} Bersih</strong>
        <span>${st.warnedCount} peserta tercatat pelanggaran</span>
      </div>
    `;
  }

  document.getElementById("results-tbody").innerHTML = pg.pageItems.length
    ? pg.pageItems
        .map((s) => {
          const rankCls = s.rank === 1 ? "r1" : s.rank === 2 ? "r2" : s.rank === 3 ? "r3" : "";
          const viol = Number(s.violations || 0);
          const maxV = Number(s.maxViolations || 3);
          const isChecked = selectedRekapKeys.has(s._rowKey);
          return `
            <tr class="${isChecked ? "row-selected" : ""}">
              <td class="col-check">
                <input type="checkbox" class="rekap-checkbox" data-rekap-select="${escapeHtml(s._rowKey)}" ${isChecked ? "checked" : ""} aria-label="Pilih ${escapeHtml(s.participantName)}" />
              </td>
              <td><span class="rank-badge ${rankCls}">#${s.rank}</span></td>
              <td><strong>${escapeHtml(s.participantName)}</strong><br/><small style="color:var(--text-muted)">${escapeHtml(s.participantCode)}</small></td>
              <td>${escapeHtml(s.examTitle)}</td>
              <td><strong style="color:var(--emerald)">${s.correct}</strong> / <span style="color:var(--danger)">${s.wrong}</span> / ${s.unanswered}</td>
              <td><strong>${s.totalScore ?? s.score100}</strong> <small style="color:var(--text-muted)">/ ${s.maxScore ?? 100}</small></td>
              <td>
                <div class="acc-bar-wrap">
                  <div class="acc-bar"><div class="acc-bar-fill" style="width:${Math.min(100, Math.max(0, s.score100 || 0))}%"></div></div>
                  <strong>${s.score100}%</strong>
                </div>
              </td>
              <td><span class="status-badge ${viol >= maxV ? "err" : viol > 0 ? "trial" : "ok"}">${viol}/${maxV}</span></td>
              <td><span class="status-badge ${s.passed ? "ok" : "err"}">${escapeHtml(s.statusLabel)}</span></td>
              <td><small style="color:var(--text-muted)">${escapeHtml(s.finishedAt)}</small></td>
              <td>
                <button type="button" class="btn btn-danger-soft btn-sm" data-del-rekap="${escapeHtml(s._rowKey)}" title="Hapus peserta ini">Hapus</button>
              </td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="11" style="text-align:center;color:var(--text-muted);padding:1.6rem;">${
        store.submissions.length === 0
          ? "Belum ada data hasil ujian peserta."
          : "Tidak ada peserta yang cocok dengan kombinasi filter saat ini."
      }</td></tr>`;

  const pageInfoEl = document.getElementById("rekap-page-info");
  const pageBadgeEl = document.getElementById("rekap-page-badge");
  const prevBtn = document.getElementById("btn-rekap-prev");
  const nextBtn = document.getElementById("btn-rekap-next");
  if (pageInfoEl) {
    pageInfoEl.textContent =
      pg.totalItems > 0
        ? `Menampilkan ${pg.startIndex}–${pg.endIndex} dari ${pg.totalItems} peserta (View ${pg.pageSize})`
        : "Menampilkan 0 dari 0 peserta";
  }
  if (pageBadgeEl) pageBadgeEl.textContent = `Hal ${pg.page} / ${pg.totalPages}`;
  if (prevBtn) prevBtn.disabled = pg.page <= 1;
  if (nextBtn) nextBtn.disabled = pg.page >= pg.totalPages;
}

function renderQuestionsView() {
  const listEl = document.getElementById("questions-list");
  const catFilterEl = document.getElementById("q-filter-cat");
  const searchEl = document.getElementById("q-search");
  const countEl = document.getElementById("q-search-count");
  const resetSearchBtn = document.getElementById("btn-reset-q-search");
  const clearBtn = document.getElementById("btn-clear-exam-q");
  const addManualBtn = document.getElementById("btn-open-q-modal");

  const activeExam = store?.exams.find((e) => e.id === activeBankExamId);
  if (!activeExam) {
    clearBtn.classList.add("hidden");
    addManualBtn.disabled = true;
    catFilterEl.innerHTML = `<option value="all">Semua Sub-Materi</option>`;
    if (countEl) countEl.textContent = "0 soal";
    if (resetSearchBtn) resetSearchBtn.classList.add("hidden");
    listEl.innerHTML = `
      <div class="empty-state">
        <strong style="display:block;color:var(--navy);margin-bottom:0.35rem;">Bank Soal Kosong (0 Ujian)</strong>
        <p style="margin-bottom:0.85rem;">Buat ujian terlebih dahulu melalui <strong>+ Buat Ujian Baru</strong> untuk mengunggah file Word Soal + KJ.</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-empty-q-create">+ Buat Ujian Baru</button>
      </div>
    `;
    document.getElementById("btn-empty-q-create")?.addEventListener("click", () => openCreateExamModal());
    return;
  }

  addManualBtn.disabled = false;
  const qs = activeExam.questions || [];
  clearBtn.classList.toggle("hidden", qs.length === 0);

  const prevCat = catFilterEl.value || "all";
  const uniqueCats = [...new Set(qs.map((q) => q.category).filter(Boolean))];
  catFilterEl.innerHTML =
    `<option value="all">Semua Sub-Materi (${qs.length})</option>` +
    uniqueCats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  catFilterEl.value = uniqueCats.includes(prevCat) ? prevCat : "all";

  const selectedCat = catFilterEl.value;
  const searchQuery = searchEl?.value || "";
  const filtered = filterExamQuestions(qs, { search: searchQuery, category: selectedCat });
  const isFiltered = Boolean(searchQuery.trim()) || selectedCat !== "all";

  if (countEl) {
    countEl.textContent = isFiltered
      ? `Menampilkan ${filtered.length} dari ${qs.length} soal`
      : `${qs.length} soal tersedia`;
    countEl.classList.toggle("active", isFiltered);
  }
  if (resetSearchBtn) resetSearchBtn.classList.toggle("hidden", !isFiltered);

  if (qs.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p style="margin-bottom:0.85rem;">Ujian <strong>${escapeHtml(activeExam.title)}</strong> belum memiliki soal.</p>
        <button type="button" class="btn btn-primary btn-sm" data-edit-exam="${activeExam.id}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg> Upload Soal + KJ (.docx)</button>
      </div>
    `;
    return;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p style="margin-bottom:0.65rem;">Tidak ditemukan soal yang cocok dengan pencarian <strong>"${escapeHtml(searchQuery.trim())}"</strong>.</p>
        <button type="button" class="btn btn-outline btn-sm" id="btn-empty-reset-q-search">Tampilkan Semua Soal</button>
      </div>
    `;
    document.getElementById("btn-empty-reset-q-search")?.addEventListener("click", () => {
      if (searchEl) searchEl.value = "";
      catFilterEl.value = "all";
      renderQuestionsView();
    });
    return;
  }

  listEl.innerHTML = filtered
    .map(
      ({ question: q, originalNumber }) => `
        <article class="q-card">
          <div class="panel-head wrap" style="margin-bottom:0;">
            <div>
              <span class="status-badge trial">${escapeHtml(q.category)}</span>
              <strong>Soal #${originalNumber}</strong>
              <span class="status-badge ok" style="margin-left:0.35rem;">Kunci: ${LETTERS[q.answerIndex] || "A"}</span>
              ${q.groupId ? `<span class="status-badge trial" style="margin-left:0.25rem;" title="Tetap berurutan saat soal diacak">Grup Berurutan: ${escapeHtml(q.groupLabel || q.groupId)}</span>` : ""}
              ${q.imageDataUrl ? `<span class="status-badge ok" style="margin-left:0.25rem;">Bergambar</span>` : ""}
            </div>
            <div class="q-card-actions">
              <button type="button" class="btn btn-outline btn-sm" data-edit-q="${escapeHtml(q.id)}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                Edit
              </button>
              <button type="button" class="btn btn-danger-soft btn-sm" data-del-q="${escapeHtml(q.id)}">Hapus</button>
            </div>
          </div>
          <p class="q-card-text">${escapeHtml(q.question)}</p>
          ${renderMiniTableHtml(q.tableRows)}
          ${q.imageDataUrl ? `<img src="${q.imageDataUrl}" alt="Gambar Soal #${originalNumber}" class="q-media-img" loading="lazy" />` : ""}
          <div class="q-opts">
            ${q.options
              .map((o, i) => `<div class="q-opt ${i === q.answerIndex ? "correct" : ""}">${LETTERS[i]}. ${escapeHtml(o)}</div>`)
              .join("")}
          </div>
          ${q.explanation ? `<small class="q-card-exp"><strong>Pembahasan:</strong> ${escapeHtml(q.explanation)}</small>` : ""}
        </article>
      `
    )
    .join("");
}

function openQuestionModal(editQuestionId = null) {
  const ex = store?.exams.find((x) => x.id === activeBankExamId);
  if (!ex) return;

  const form = document.getElementById("question-form");
  form.reset();

  if (editQuestionId) {
    const idx = (ex.questions || []).findIndex((q) => q.id === editQuestionId);
    const target = idx >= 0 ? ex.questions[idx] : null;
    if (!target) return;

    document.getElementById("question-modal-title").textContent = `Edit Soal #${idx + 1}`;
    document.getElementById("btn-save-question").textContent = "Simpan Perubahan";
    document.getElementById("q-edit-id").value = target.id;
    document.getElementById("q-cat").value = target.category || "TIU";
    document.getElementById("q-text").value = target.question || "";
    const opts = Array.isArray(target.options) ? target.options : [];
    for (let i = 0; i < 5; i += 1) {
      document.getElementById(`q-o${i}`).value = opts[i] ?? "";
    }
    document.getElementById("q-ans").value = String(Math.max(0, Math.min(4, Number(target.answerIndex) || 0)));
    document.getElementById("q-group-id").value = target.groupId || "";
    document.getElementById("q-exp").value = target.explanation || "";
  } else {
    document.getElementById("question-modal-title").textContent = "Tambah Soal Manual";
    document.getElementById("btn-save-question").textContent = "Simpan Soal";
    document.getElementById("q-edit-id").value = "";
    document.getElementById("q-cat").value = "TIU";
    document.getElementById("q-ans").value = "0";
    document.getElementById("q-group-id").value = "";
  }

  document.getElementById("question-modal").classList.remove("hidden");
  document.getElementById("q-text").focus();
}

/* =========================================================
   CREATE / EDIT EXAM MODAL + LIVE DOCX PARSER + SCORING HINT
   ========================================================= */
function updateScoreCalcHint() {
  const ptsC = Number(document.getElementById("ce-pts-correct").value) || 0;
  const ptsW = Number(document.getElementById("ce-pts-wrong").value) || 0;
  const ptsE = Number(document.getElementById("ce-pts-empty").value) || 0;
  const editId = document.getElementById("ce-edit-id").value;
  const existingExam = editId ? store?.exams.find((e) => e.id === editId) : null;
  const qCount = parsedCreateQuestions
    ? parsedCreateQuestions.questions.length
    : existingExam
      ? (existingExam.questions || []).length
      : 0;

  const hintEl = document.getElementById("ce-score-calc-hint");
  if (qCount > 0) {
    const maxScore = Math.round(qCount * ptsC * 100) / 100;
    const suggestedPass = Math.round(maxScore * 0.65);
    hintEl.innerHTML = `Skala: Benar <strong>${formatPts(ptsC)}</strong> • Salah <strong>${formatPts(ptsW)}</strong> • Kosong <strong>${formatPts(ptsE)}</strong> — Dengan <strong>${qCount} soal</strong>, Skor Maksimal = <strong>${maxScore}</strong> (saran ambang lulus 65%: <strong>${suggestedPass}</strong>).`;
  } else {
    hintEl.innerHTML = `Skala: Benar <strong>${formatPts(ptsC)}</strong> • Salah <strong>${formatPts(ptsW)}</strong> • Kosong <strong>${formatPts(ptsE)}</strong>. Upload file Soal (.docx) di bawah untuk hitung skor maksimal otomatis.`;
  }
}

function resetDropzoneUI() {
  const dzSoal = document.getElementById("dropzone-soal");
  const dzKj = document.getElementById("dropzone-kj");
  const stSoal = document.getElementById("status-soal-file");
  const stKj = document.getElementById("status-kj-file");
  if (dzSoal) dzSoal.classList.remove("has-file");
  if (dzKj) dzKj.classList.remove("has-file");
  if (stSoal) stSoal.textContent = "Klik untuk pilih file Word soal";
  if (stKj) stKj.textContent = "Klik untuk pilih file Word KJ";
}

function openCreateExamModal(editExamId = null) {
  parsedCreateQuestions = null;
  const form = document.getElementById("create-exam-form");
  form.reset();
  resetDropzoneUI();
  document.getElementById("ce-error-box").classList.add("hidden");
  document.getElementById("ce-preview-panel").classList.add("hidden");

  if (editExamId) {
    const ex = store.exams.find((e) => e.id === editExamId);
    if (!ex) return;
    const sc = ex.scoring || DEFAULT_SCORING_CONFIG;
    document.getElementById("create-exam-title").textContent = `Edit Ujian — ${ex.title}`;
    document.getElementById("ce-edit-id").value = ex.id;
    document.getElementById("ce-title").value = ex.title;
    document.getElementById("ce-token").value = ex.token;
    document.getElementById("ce-duration").value = ex.durationMinutes;
    document.getElementById("ce-max-viol").value = ex.maxViolations;
    document.getElementById("ce-pts-correct").value = sc.pointsCorrect;
    document.getElementById("ce-pts-wrong").value = sc.pointsWrong;
    document.getElementById("ce-pts-empty").value = sc.pointsEmpty;
    document.getElementById("ce-passing").value = ex.passingGrade;
    document.getElementById("ce-shuffle-q").checked = ex.shuffleQuestions !== false;
    document.getElementById("ce-shuffle-opt").checked = ex.shuffleOptions !== false;
    document.getElementById("ce-strict-mode").checked = ex.strictMode !== false;
    document.getElementById("btn-submit-create-exam").textContent = "Simpan Perubahan Ujian";
  } else {
    document.getElementById("create-exam-title").textContent = "Buat Ujian Baru (Soal + KJ & Bobot Nilai)";
    document.getElementById("ce-edit-id").value = "";
    document.getElementById("ce-token").value = generateShortToken("CH");
    document.getElementById("ce-duration").value = 60;
    document.getElementById("ce-max-viol").value = 3;
    document.getElementById("ce-pts-correct").value = 5;
    document.getElementById("ce-pts-wrong").value = 0;
    document.getElementById("ce-pts-empty").value = 0;
    document.getElementById("ce-passing").value = 65;
    document.getElementById("ce-shuffle-q").checked = true;
    document.getElementById("ce-shuffle-opt").checked = true;
    document.getElementById("ce-strict-mode").checked = true;
    document.getElementById("btn-submit-create-exam").textContent = "Buat Ujian & Simpan Soal";
  }

  updateScoreCalcHint();
  document.getElementById("create-exam-modal").classList.remove("hidden");
}

async function previewExamDocxUpload() {
  const soalInput = document.getElementById("ce-soal-file");
  const kjInput = document.getElementById("ce-kj-file");
  const errBox = document.getElementById("ce-error-box");
  const previewPanel = document.getElementById("ce-preview-panel");

  const soalFile = soalInput.files?.[0];
  const kjFile = kjInput.files?.[0];

  const dzSoal = document.getElementById("dropzone-soal");
  const stSoal = document.getElementById("status-soal-file");
  if (dzSoal && stSoal) {
    dzSoal.classList.toggle("has-file", Boolean(soalFile));
    stSoal.textContent = soalFile ? `✓ ${soalFile.name}` : "Klik untuk pilih file Word soal";
  }

  const dzKj = document.getElementById("dropzone-kj");
  const stKj = document.getElementById("status-kj-file");
  if (dzKj && stKj) {
    dzKj.classList.toggle("has-file", Boolean(kjFile));
    stKj.textContent = kjFile ? `✓ ${kjFile.name}` : "Klik untuk pilih file Word KJ";
  }

  if (!soalFile) {
    parsedCreateQuestions = null;
    previewPanel.classList.add("hidden");
    updateScoreCalcHint();
    return;
  }

  errBox.classList.add("hidden");
  try {
    const soalBuf = await soalFile.arrayBuffer();
    const kjBuf = kjFile ? await kjFile.arrayBuffer() : null;
    const defaultCat = document.getElementById("ce-default-cat").value.trim() || "TIU";

    const res = await importDocxPair(soalBuf, kjBuf, { defaultCategory: defaultCat });
    if (res.questions.length === 0) {
      throw new Error("Tidak ada soal bernomor (1., 2., ...) yang terdeteksi di file Soal.");
    }

    parsedCreateQuestions = res;

    // Auto-isi saran nama ujian dari nama file jika masih kosong
    const titleInput = document.getElementById("ce-title");
    if (!titleInput.value.trim()) {
      titleInput.value = soalFile.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim();
    }

    // Auto-hitung ambang lulus 65% dari skor maksimal
    const ptsC = Number(document.getElementById("ce-pts-correct").value) || 5;
    document.getElementById("ce-passing").value = String(Math.round(res.questions.length * ptsC * 0.65));
    updateScoreCalcHint();

    const st = res.stats;
    const keyMismatch = kjFile && st.matchedKeys !== st.totalQuestions;
    document.getElementById("ce-stats-bar").innerHTML = `
      <span class="import-stat-chip ok">✓ ${st.totalQuestions} Soal Siap</span>
      <span class="import-stat-chip ${kjFile ? (keyMismatch ? "warn" : "ok") : "warn"}">
        ${kjFile ? `KJ Cocok: ${st.matchedKeys}/${st.totalQuestions}` : "Tanpa File KJ"}
      </span>
      <span class="import-stat-chip">${st.categories.length} Sub-Materi</span>
      ${st.imageQuestions > 0 ? `<span class="import-stat-chip ok">${st.imageQuestions} Gambar Figural</span>` : ""}
      ${st.tableQuestions > 0 ? `<span class="import-stat-chip ok">${st.tableQuestions} Tabel</span>` : ""}
      ${st.groupCount > 0 ? `<span class="import-stat-chip ok">${st.groupCount} Grup Bacaan Berurutan</span>` : ""}
    `;

    document.getElementById("ce-preview-list").innerHTML = res.questions
      .slice(0, 3)
      .map(
        (q, i) => `
          <div class="import-preview-item">
            <div><strong>#${i + 1} [${escapeHtml(q.category)}]</strong> • Kunci: <strong>${LETTERS[q.answerIndex]}</strong> ${q.imageDataUrl ? "• [Gambar]" : ""}</div>
            <div style="margin-top:0.2rem;color:var(--text-muted);white-space:pre-line;overflow-wrap:anywhere;">${escapeHtml(q.question)}</div>
          </div>
        `
      )
      .join("");

    previewPanel.classList.remove("hidden");
  } catch (err) {
    parsedCreateQuestions = null;
    previewPanel.classList.add("hidden");
    errBox.textContent = `Gagal membaca file .docx: ${err.message}`;
    errBox.classList.remove("hidden");
  }
}

function formatTimerShort(sec) {
  const s = Math.max(0, Number(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

async function pollLiveMonitor() {
  if (!store) return;
  const slug = store.branding.slug;
  const { sessions } = await fetchLiveSessionsAsync(slug);
  liveSessionsCache = sessions || [];

  const finishedCount = liveSessionsCache.filter((s) => s.status === "Selesai").length;
  if (lastFinishedLiveCount >= 0 && finishedCount !== lastFinishedLiveCount) {
    renderAll();
  }
  lastFinishedLiveCount = finishedCount;

  const onlineCount = liveSessionsCache.filter((s) => s.isOnline).length;
  const lockedCount = liveSessionsCache.filter((s) => s.isLocked).length;
  const totalViol = liveSessionsCache.reduce((sum, s) => sum + Number(s.violations || 0), 0);
  const avgProg =
    liveSessionsCache.length > 0
      ? Math.round(liveSessionsCache.reduce((sum, s) => sum + Number(s.progressPct || 0), 0) / liveSessionsCache.length)
      : 0;

  const navLive = document.getElementById("nav-live-count");
  if (navLive) navLive.textContent = String(onlineCount);

  const kpiEl = document.getElementById("live-kpi-strip");
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="rekap-stat-card ok">
        <small>Sedang Aktif Online</small>
        <strong>${onlineCount} Siswa</strong>
        <span>Dari ${liveSessionsCache.length} sesi terpantau</span>
      </div>
      <div class="rekap-stat-card" style="border-left-color:#dc2626;">
        <small>Terkunci Anti-Cheat</small>
        <strong>${lockedCount} Siswa</strong>
        <span>Keluar fullscreen / pindah tab</span>
      </div>
      <div class="rekap-stat-card">
        <small>Rata-rata Progress</small>
        <strong>${avgProg}%</strong>
        <span>Pengerjaan soal berlangsung</span>
      </div>
      <div class="rekap-stat-card gold">
        <small>Total Pelanggaran Live</small>
        <strong>${totalViol}x</strong>
        <span>Terpantau Web Strict Mode</span>
      </div>
    `;
  }

  const filterStatus = document.getElementById("f-live-status")?.value || "all";
  const filtered = liveSessionsCache.filter((s) => {
    if (filterStatus === "online") return s.isOnline && !s.isLocked;
    if (filterStatus === "locked") return Boolean(s.isLocked);
    if (filterStatus === "finished") return s.status === "Selesai";
    return true;
  });

  const gridEl = document.getElementById("live-students-grid");
  if (gridEl) {
    gridEl.innerHTML = filtered.length
      ? filtered
          .map((s) => {
            const cardCls = s.isLocked ? "is-locked" : s.isOnline ? "is-online" : "";
            const badgeCls = s.isLocked ? "err" : s.isOnline ? "ok" : s.status === "Selesai" ? "trial" : "err";
            return `
              <article class="live-student-card ${cardCls}">
                <div class="live-card-head">
                  <div>
                    <strong>${escapeHtml(s.participantName)}</strong>
                    <small>${escapeHtml(s.participantCode)} • ${escapeHtml(s.device || "Browser")}</small>
                    <small style="color:var(--primary);font-weight:600;">${escapeHtml(s.examTitle)}</small>
                  </div>
                  <span class="status-badge ${badgeCls}">${escapeHtml(s.status)}</span>
                </div>

                <div class="live-progress-row">
                  <div class="live-progress-meta">
                    <span>Soal aktif: <strong>#${s.currentNumber || 1}</strong> (${s.answeredCount || 0}/${s.totalQuestions || 0})</span>
                    <strong>${s.progressPct || 0}%</strong>
                  </div>
                  <div class="live-progress-track">
                    <div class="live-progress-fill" style="width:${Math.min(100, s.progressPct || 0)}%"></div>
                  </div>
                </div>

                <div class="live-mini-stats">
                  <div><small>Sisa Waktu</small><strong>${formatTimerShort(s.remainingSeconds)}</strong></div>
                  <div><small>Skor Live</small><strong>${s.liveScore ?? 0} / ${s.maxScore ?? 0}</strong></div>
                  <div><small>Pelanggaran</small><strong style="color:${(s.violations || 0) > 0 ? "var(--danger)" : "var(--emerald)"}">${s.violations || 0} / ${s.maxViolations || 3}</strong></div>
                </div>

                <button type="button" class="btn btn-primary btn-sm btn-block" data-spectate-id="${escapeHtml(s.sessionId)}">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg> Spectate Live Siswa
                </button>
              </article>
            `;
          })
          .join("")
      : `<div class="empty-state" style="grid-column:1/-1;">Belum ada siswa yang sedang aktif mengerjakan ujian pada filter ini. Begitu siswa login di Portal Siswa, statistik real-time otomatis muncul di sini setiap 2,5 detik.</div>`;
  }

  if (activeSpectateSessionId) {
    renderSpectateModalContent(activeSpectateSessionId);
  }
}

function renderSpectateModalContent(sessionId) {
  const s = liveSessionsCache.find((item) => item.sessionId === sessionId);
  if (!s) return;

  const badgeCls = s.isLocked ? "err" : s.isOnline ? "ok" : "trial";
  const pill = document.getElementById("spec-status-pill");
  pill.className = `status-badge ${badgeCls}`;
  pill.textContent = s.isOnline ? `● ${s.status}` : s.status;

  document.getElementById("spec-student-name").textContent = `${s.participantName} (${s.participantCode})`;
  document.getElementById("spec-student-meta").textContent = `${s.examTitle} • ${s.device || "Browser"} • Sisa Waktu: ${formatTimerShort(s.remainingSeconds)}`;

  document.getElementById("spec-stats-grid").innerHTML = `
    <div class="rekap-stat-card navy"><small>Progress</small><strong>${s.answeredCount || 0} / ${s.totalQuestions || 0}</strong><span>${s.progressPct || 0}% terjawab • ${s.doubtCount || 0} ragu</span></div>
    <div class="rekap-stat-card"><small>Skor Sementara</small><strong>${s.liveScore ?? 0}</strong><span>Maks ${s.maxScore ?? 0} • Akurasi ${s.liveAccuracy ?? 0}%</span></div>
    <div class="rekap-stat-card ok"><small>Benar / Salah / Kosong</small><strong>${s.liveCorrect ?? 0} / ${s.liveWrong ?? 0} / ${s.emptyCount ?? 0}</strong><span>Update real-time</span></div>
    <div class="rekap-stat-card gold"><small>Anti-Cheat Strict</small><strong>${s.violations || 0} / ${s.maxViolations || 3}</strong><span>${s.isLocked ? "Layar sedang terkunci" : "Fullscreen normal"}</span></div>
  `;

  const cq = s.currentQuestion;
  const cqBox = document.getElementById("spec-current-q");
  if (cq) {
    cqBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
        <strong>Soal No. ${cq.number} (${escapeHtml(cq.category || "CAT")})</strong>
        ${cq.hasImage ? `<span class="status-badge ok">Soal Bergambar</span>` : ""}
      </div>
      <p style="white-space:pre-line;">${escapeHtml(cq.text)}</p>
      ${(cq.options || [])
        .map((opt, idx) => {
          const isChosen = cq.selectedIndex === idx;
          const isKey = cq.answerIndex === idx;
          const tag = isChosen
            ? `<span>${isKey ? "✓ Dipilih Siswa (Benar)" : "✗ Dipilih Siswa (Salah)"}</span>`
            : isKey
              ? `<span style="color:var(--emerald);font-weight:700;">Kunci</span>`
              : "";
          return `<div class="spec-opt-row ${isChosen ? "chosen" : ""} ${isKey ? "is-key" : ""}"><span>${LETTERS[idx]}. ${escapeHtml(opt)}</span>${tag}</div>`;
        })
        .join("")}
    `;
  } else {
    cqBox.innerHTML = `<div class="empty-state">Tidak ada soal aktif saat ini.</div>`;
  }

  document.getElementById("spec-nav-grid").innerHTML = (s.questionStates || [])
    .map(
      (q) => `<div class="spec-nav-cell ${q.state} ${q.isCurrent ? "current" : ""}" title="Soal #${q.num}: ${q.state}">${q.num}</div>`
    )
    .join("");

  const logs = s.violationLogs || [];
  document.getElementById("spec-viol-logs").innerHTML = logs.length
    ? logs
        .map((l) => `<div class="spec-viol-item"><strong>[${escapeHtml(l.time)}]</strong> ${escapeHtml(l.reason)}</div>`)
        .join("")
    : `<div class="empty-state" style="padding:0.75rem;">Bersih — belum ada pelanggaran tercatat.</div>`;

  const isDone = s.status === "Selesai";
  document.getElementById("btn-spec-unlock").disabled = isDone;
  document.getElementById("btn-spec-reset-viol").disabled = isDone;
  document.getElementById("btn-spec-force-submit").disabled = isDone;
}

function startLivePolling() {
  if (livePollInterval) clearInterval(livePollInterval);
  pollLiveMonitor();
  livePollInterval = setInterval(() => {
    if (sessionStorage.getItem(AUTH_SESSION_KEY) === "1") {
      pollLiveMonitor();
    }
  }, 2500);
}

async function setLoggedIn(isAuth) {
  document.getElementById("admin-login-gate").classList.toggle("hidden", isAuth);
  document.getElementById("client-admin-app").classList.toggle("hidden", !isAuth);
  if (isAuth) {
    await renderAll();
    startLivePolling();
  }
}

async function init() {
  store = await loadTenantStoreAsync(resolveTenantPreset());
  applyBranding();

  const isAuthed = sessionStorage.getItem(AUTH_SESSION_KEY) === "1";
  await setLoggedIn(isAuthed);

  document.getElementById("admin-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const u = document.getElementById("login-user").value.trim();
    const p = document.getElementById("login-pass").value;
    const err = document.getElementById("gate-error");
    if (u === store.branding.adminUsername && p === store.branding.adminPassword) {
      err.classList.add("hidden");
      sessionStorage.setItem(AUTH_SESSION_KEY, "1");
      await setLoggedIn(true);
    } else {
      err.textContent = "Username atau password salah. Gunakan akun trial: admin / cakra2026";
      err.classList.remove("hidden");
    }
  });

  document.getElementById("btn-logout-admin").addEventListener("click", () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    setLoggedIn(false);
  });

  document.addEventListener("click", async (e) => {
    const vBtn = e.target.closest("[data-view]");
    if (vBtn) {
      switchView(vBtn.getAttribute("data-view"));
      return;
    }
    const cBtn = e.target.closest("[data-close]");
    if (cBtn) {
      document.getElementById(cBtn.getAttribute("data-close"))?.classList.add("hidden");
      return;
    }
    const cpBtn = e.target.closest("[data-copy]");
    if (cpBtn) {
      const val = cpBtn.getAttribute("data-copy");
      navigator.clipboard?.writeText(val);
      showToast(`Token ${val} disalin!`);
      return;
    }
    const inspBtn = e.target.closest("[data-inspect-exam-q]");
    if (inspBtn) {
      activeBankExamId = inspBtn.getAttribute("data-inspect-exam-q");
      switchView("questions");
      await renderAll();
      return;
    }
    const editExamBtn = e.target.closest("[data-edit-exam]");
    if (editExamBtn) {
      openCreateExamModal(editExamBtn.getAttribute("data-edit-exam"));
      return;
    }
    const togBtn = e.target.closest("[data-toggle-exam]");
    if (togBtn) {
      const ex = store.exams.find((x) => x.id === togBtn.getAttribute("data-toggle-exam"));
      if (ex) {
        ex.isOpen = !ex.isOpen;
        await saveTenantStoreAsync(store);
        await renderAll();
        showToast(`Ujian ${ex.isOpen ? "dibuka" : "ditutup"}.`);
      }
      return;
    }
    const delExamBtn = e.target.closest("[data-delete-exam]");
    if (delExamBtn) {
      const id = delExamBtn.getAttribute("data-delete-exam");
      store.exams = store.exams.filter((x) => x.id !== id);
      await saveTenantStoreAsync(store);
      await renderAll();
      showToast("Paket ujian dihapus.");
      return;
    }
    const editQBtn = e.target.closest("[data-edit-q]");
    if (editQBtn) {
      openQuestionModal(editQBtn.getAttribute("data-edit-q"));
      return;
    }
    const delQBtn = e.target.closest("[data-del-q]");
    if (delQBtn) {
      const ex = store.exams.find((x) => x.id === activeBankExamId);
      if (ex) {
        ex.questions = (ex.questions || []).filter((q) => q.id !== delQBtn.getAttribute("data-del-q"));
        await saveTenantStoreAsync(store);
        await renderAll();
        showToast("Soal dihapus.");
      }
      return;
    }

    const delRekapBtn = e.target.closest("[data-del-rekap]");
    if (delRekapBtn) {
      const key = delRekapBtn.getAttribute("data-del-rekap");
      const target = store?.submissions.find((item, idx) => getSubmissionRowKey(item, idx) === key);
      if (target) {
        pendingDeleteRekapKeys = new Set([key]);
        document.getElementById("rekap-del-title").textContent = "Hapus 1 Peserta dari Rekap";
        document.getElementById("rekap-del-desc").textContent =
          `Hapus hasil ujian atas nama "${target.participantName}" (${target.participantCode}) secara permanen?`;
        document.getElementById("rekap-delete-modal").classList.remove("hidden");
      }
      return;
    }

    const specBtn = e.target.closest("[data-spectate-id]");
    if (specBtn) {
      activeSpectateSessionId = specBtn.getAttribute("data-spectate-id");
      renderSpectateModalContent(activeSpectateSessionId);
      document.getElementById("spectate-modal").classList.remove("hidden");
    }
  });

  // Live Monitor & Spectate controls
  document.getElementById("f-live-status").addEventListener("change", pollLiveMonitor);
  document.getElementById("btn-refresh-live").addEventListener("click", () => {
    pollLiveMonitor();
    showToast("Data live monitor diperbarui.");
  });
  document.getElementById("btn-clear-live-finished").addEventListener("click", async () => {
    await clearLiveSessionsAsync(store.branding.slug, "finished");
    await pollLiveMonitor();
    showToast("Sesi yang sudah selesai/offline dibersihkan.");
  });
  document.getElementById("btn-close-spectate").addEventListener("click", () => {
    activeSpectateSessionId = null;
    document.getElementById("spectate-modal").classList.add("hidden");
  });
  document.getElementById("btn-spec-unlock").addEventListener("click", async () => {
    if (!activeSpectateSessionId) return;
    await sendAdminLiveCommandAsync(store.branding.slug, activeSpectateSessionId, "unlock");
    await pollLiveMonitor();
    showToast("Perintah buka kunci layar dikirim ke perangkat siswa.");
  });
  document.getElementById("btn-spec-reset-viol").addEventListener("click", async () => {
    if (!activeSpectateSessionId) return;
    await sendAdminLiveCommandAsync(store.branding.slug, activeSpectateSessionId, "reset_violations");
    await pollLiveMonitor();
    showToast("Perintah reset pelanggaran (0/3) dikirim ke perangkat siswa.");
  });
  document.getElementById("btn-spec-force-submit").addEventListener("click", async () => {
    if (!activeSpectateSessionId) return;
    await sendAdminLiveCommandAsync(store.branding.slug, activeSpectateSessionId, "force_submit");
    await pollLiveMonitor();
    showToast("Perintah Paksa Kumpulkan dikirim! Ujian siswa segera terkumpul otomatis.");
  });

  document.getElementById("btn-open-sidebar").addEventListener("click", () => setSidebarOpen(true));
  document.getElementById("btn-close-sidebar").addEventListener("click", () => setSidebarOpen(false));
  document.getElementById("sidebar-backdrop").addEventListener("click", () => setSidebarOpen(false));

  document.getElementById("btn-topbar-create-exam").addEventListener("click", () => openCreateExamModal());
  document.getElementById("btn-dash-create-exam").addEventListener("click", () => openCreateExamModal());
  document.getElementById("btn-open-exam-modal").addEventListener("click", () => openCreateExamModal());
  document.getElementById("btn-gen-token").addEventListener("click", () => {
    document.getElementById("ce-token").value = generateShortToken("CH");
  });

  ["ce-pts-correct", "ce-pts-wrong", "ce-pts-empty"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateScoreCalcHint);
  });

  document.getElementById("ce-soal-file").addEventListener("change", previewExamDocxUpload);
  document.getElementById("ce-kj-file").addEventListener("change", previewExamDocxUpload);
  document.getElementById("ce-default-cat").addEventListener("change", previewExamDocxUpload);

  document.getElementById("create-exam-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("ce-edit-id").value;
    const title = document.getElementById("ce-title").value.trim();
    const token = document.getElementById("ce-token").value.trim().toUpperCase();
    const durationMinutes = Number(document.getElementById("ce-duration").value) || 60;
    const maxViolations = Number(document.getElementById("ce-max-viol").value) || 3;
    const scoring = {
      pointsCorrect: Number(document.getElementById("ce-pts-correct").value) || 5,
      pointsWrong: Number(document.getElementById("ce-pts-wrong").value) || 0,
      pointsEmpty: Number(document.getElementById("ce-pts-empty").value) || 0
    };
    const passingGrade = Number(document.getElementById("ce-passing").value) || 0;
    const shuffleQuestions = document.getElementById("ce-shuffle-q").checked;
    const shuffleOptions = document.getElementById("ce-shuffle-opt").checked;
    const strictMode = document.getElementById("ce-strict-mode").checked;

    if (!title || !token) return;

    if (editId) {
      const target = store.exams.find((x) => x.id === editId);
      if (target) {
        target.title = title;
        target.token = token;
        target.durationMinutes = durationMinutes;
        target.maxViolations = maxViolations;
        target.scoring = scoring;
        target.passingGrade = passingGrade;
        target.shuffleQuestions = shuffleQuestions;
        target.shuffleOptions = shuffleOptions;
        target.strictMode = strictMode;
        if (parsedCreateQuestions) {
          target.questions = parsedCreateQuestions.questions;
        }
      }
      showToast(`Ujian "${title}" diperbarui!`);
    } else {
      const newId = `ujian-${Date.now()}`;
      store.exams.unshift({
        id: newId,
        title,
        token,
        durationMinutes,
        maxViolations,
        scoring,
        passingGrade,
        shuffleQuestions,
        shuffleOptions,
        strictMode,
        isOpen: true,
        questions: parsedCreateQuestions ? parsedCreateQuestions.questions : []
      });
      activeBankExamId = newId;
      const qCount = parsedCreateQuestions ? parsedCreateQuestions.questions.length : 0;
      showToast(`Ujian "${title}" dibuat (${qCount} soal, Token: ${token})!`);
    }

    parsedCreateQuestions = null;
    await saveTenantStoreAsync(store);
    document.getElementById("create-exam-modal").classList.add("hidden");
    await renderAll();
  });

  document.getElementById("q-exam-select").addEventListener("change", (e) => {
    activeBankExamId = e.target.value;
    renderQuestionsView();
  });
  document.getElementById("q-filter-cat").addEventListener("change", renderQuestionsView);
  document.getElementById("q-search").addEventListener("input", renderQuestionsView);
  document.getElementById("btn-reset-q-search").addEventListener("click", () => {
    document.getElementById("q-search").value = "";
    document.getElementById("q-filter-cat").value = "all";
    renderQuestionsView();
  });

  document.getElementById("btn-open-q-modal").addEventListener("click", () => {
    openQuestionModal(null);
  });

  document.getElementById("question-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ex = store.exams.find((x) => x.id === activeBankExamId);
    if (!ex) return;

    const editId = document.getElementById("q-edit-id").value.trim();
    const opts = [
      document.getElementById("q-o0").value.trim(),
      document.getElementById("q-o1").value.trim(),
      document.getElementById("q-o2").value.trim(),
      document.getElementById("q-o3").value.trim(),
      document.getElementById("q-o4").value.trim()
    ].filter(Boolean);
    if (opts.length < 2) {
      showToast("Minimal harus ada 2 pilihan jawaban.");
      return;
    }
    const ansIdx = Math.max(0, Math.min(Number(document.getElementById("q-ans").value) || 0, opts.length - 1));
    const category = document.getElementById("q-cat").value.trim() || "TIU";
    const questionText = document.getElementById("q-text").value.trim();
    const groupIdVal = document.getElementById("q-group-id").value.trim() || null;
    const explanation = document.getElementById("q-exp").value.trim();

    ex.questions = ex.questions || [];
    if (editId) {
      const idx = ex.questions.findIndex((q) => q.id === editId);
      if (idx >= 0) {
        const prev = ex.questions[idx];
        ex.questions[idx] = {
          ...prev,
          category,
          question: questionText,
          options: opts,
          answerIndex: ansIdx,
          groupId: groupIdVal,
          groupLabel: groupIdVal ? (prev.groupId === groupIdVal ? prev.groupLabel : groupIdVal) : null,
          groupOrder: groupIdVal ? (prev.groupOrder ?? idx + 1) : null,
          explanation
        };
        await saveTenantStoreAsync(store);
        document.getElementById("question-modal").classList.add("hidden");
        e.target.reset();
        await renderAll();
        showToast(`Perubahan Soal #${idx + 1} berhasil disimpan!`);
        return;
      }
    }

    ex.questions.unshift({
      id: `q-${Date.now()}`,
      category,
      question: questionText,
      options: opts,
      answerIndex: ansIdx,
      groupId: groupIdVal,
      groupLabel: groupIdVal,
      groupOrder: groupIdVal ? ex.questions.length + 1 : null,
      explanation,
      imageDataUrl: null,
      isImageOnlyOptions: false,
      tableRows: null
    });
    await saveTenantStoreAsync(store);
    document.getElementById("question-modal").classList.add("hidden");
    e.target.reset();
    await renderAll();
    showToast("Soal ditambahkan ke ujian!");
  });

  document.getElementById("btn-clear-exam-q").addEventListener("click", async () => {
    const ex = store.exams.find((x) => x.id === activeBankExamId);
    if (!ex) return;
    ex.questions = [];
    await saveTenantStoreAsync(store);
    await renderAll();
    showToast(`Seluruh soal pada "${ex.title}" dikosongkan.`);
  });

  document.getElementById("branding-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    store.branding.name = document.getElementById("set-name").value.trim() || store.branding.name;
    store.branding.subtitle = document.getElementById("set-sub").value.trim() || store.branding.subtitle;
    store.branding.primaryColor = document.getElementById("set-primary").value;
    store.branding.navyColor = document.getElementById("set-navy").value;
    const newPass = document.getElementById("set-pass").value.trim();
    if (newPass) store.branding.adminPassword = newPass;
    await saveTenantStoreAsync(store);
    document.getElementById("set-pass").value = "";
    await renderAll();
    showToast("Pengaturan branding disimpan!");
  });

  document.getElementById("btn-reset-clean-tenant").addEventListener("click", async () => {
    store = await resetTenantStoreClean(resolveTenantPreset());
    activeBankExamId = "";
    selectedRekapKeys.clear();
    rekapPage = 1;
    await renderAll();
    showToast("Seluruh data Bimbel Cakra Henta dibersihkan (0 ujian, 0 soal, 0 rekap).");
  });

  // Filter & Sort listeners Rekap Nilai
  ["f-rekap-search", "f-rekap-exam", "f-rekap-status", "f-rekap-integrity", "f-rekap-sort"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(id === "f-rekap-search" ? "input" : "change", () => {
      rekapPage = 1;
      renderRekapTable();
    });
  });

  document.getElementById("btn-reset-rekap-filter").addEventListener("click", () => {
    document.getElementById("f-rekap-search").value = "";
    document.getElementById("f-rekap-exam").value = "all";
    document.getElementById("f-rekap-status").value = "all";
    document.getElementById("f-rekap-integrity").value = "all";
    document.getElementById("f-rekap-sort").value = "score_desc";
    rekapPage = 1;
    renderRekapTable();
  });

  // View per halaman (20 / 50 / 100 / 200) & Paginasi Rekap
  document.getElementById("f-rekap-page-size").addEventListener("change", (e) => {
    rekapPageSize = Number(e.target.value) || 20;
    rekapPage = 1;
    renderRekapTable();
  });

  document.getElementById("btn-rekap-prev").addEventListener("click", () => {
    if (rekapPage > 1) {
      rekapPage -= 1;
      renderRekapTable();
    }
  });

  document.getElementById("btn-rekap-next").addEventListener("click", () => {
    rekapPage += 1;
    renderRekapTable();
  });

  // Select All lintas seluruh halaman (mis. 300 siswa walau view 20/50/100/200)
  function toggleSelectAllFiltered() {
    if (!store) return;
    const rows = filterAndSortSubmissions(store.submissions, getActiveRekapFilters());
    if (!rows.length) return;
    const allSelected = rows.every((r) => selectedRekapKeys.has(r._rowKey));
    if (allSelected) {
      rows.forEach((r) => selectedRekapKeys.delete(r._rowKey));
      showToast("Seluruh pilihan peserta dibatalkan.");
    } else {
      rows.forEach((r) => selectedRekapKeys.add(r._rowKey));
      showToast(`Semua ${rows.length} peserta berhasil dipilih (lintas halaman).`);
    }
    renderRekapTable();
  }

  document.getElementById("btn-rekap-select-all").addEventListener("click", toggleSelectAllFiltered);
  document.getElementById("rekap-check-all").addEventListener("change", toggleSelectAllFiltered);

  document.getElementById("btn-rekap-clear-sel").addEventListener("click", () => {
    selectedRekapKeys.clear();
    renderRekapTable();
  });

  document.getElementById("results-tbody").addEventListener("change", (e) => {
    const cb = e.target.closest("[data-rekap-select]");
    if (!cb) return;
    const key = cb.getAttribute("data-rekap-select");
    if (cb.checked) selectedRekapKeys.add(key);
    else selectedRekapKeys.delete(key);
    renderRekapTable();
  });

  document.getElementById("btn-delete-selected-results").addEventListener("click", () => {
    if (!store || selectedRekapKeys.size === 0) return;
    const rows = filterAndSortSubmissions(store.submissions, getActiveRekapFilters());
    const toDelete = new Set(rows.filter((r) => selectedRekapKeys.has(r._rowKey)).map((r) => r._rowKey));
    if (toDelete.size === 0) return;
    pendingDeleteRekapKeys = toDelete;
    document.getElementById("rekap-del-title").textContent = `Hapus ${toDelete.size} Peserta Terpilih`;
    document.getElementById("rekap-del-desc").textContent =
      `Anda akan menghapus ${toDelete.size} data rekap peserta yang dipilih secara permanen (tidak dapat dibatalkan). Lanjutkan?`;
    document.getElementById("rekap-delete-modal").classList.remove("hidden");
  });

  document.getElementById("btn-confirm-rekap-delete").addEventListener("click", async () => {
    if (!store || !pendingDeleteRekapKeys || pendingDeleteRekapKeys.size === 0) return;
    const deletedCount = pendingDeleteRekapKeys.size;
    store.submissions = removeSubmissionsByKeys(store.submissions, pendingDeleteRekapKeys);
    pendingDeleteRekapKeys.forEach((k) => selectedRekapKeys.delete(k));
    pendingDeleteRekapKeys = null;
    document.getElementById("rekap-delete-modal").classList.add("hidden");
    await saveTenantStoreAsync(store);
    await renderAll();
    showToast(`${deletedCount} data peserta berhasil dihapus dari rekap.`);
  });

  // Export Excel Profesional (.xls) — otomatis memakai data terpilih jika ada selection
  document.getElementById("btn-export-excel").addEventListener("click", () => {
    if (!store) return;
    const filters = getActiveRekapFilters();
    const filteredRows = filterAndSortSubmissions(store.submissions, filters);
    const rows = resolveExportRows(filteredRows, selectedRekapKeys);
    const hasSelection = selectedRekapKeys.size > 0 && filteredRows.some((r) => selectedRekapKeys.has(r._rowKey));
    const html = buildStyledExcelWorkbook(rows, store.branding, filters);
    const filename = `Rekap-Nilai-CAT-${store.branding.slug}-${new Date().toISOString().slice(0, 10)}.xls`;
    triggerFileDownload(html, "application/vnd.ms-excel;charset=utf-8;", filename);
    showToast(
      rows.length
        ? `Laporan Excel (${rows.length} peserta${hasSelection ? " terpilih" : ""}) berhasil diunduh!`
        : "Data masih kosong (0 peserta) — template laporan Excel tetap diunduh."
    );
  });

  // Export / Cetak PDF Resmi (A4 Landscape) via hidden iframe (anti popup-blocker)
  document.getElementById("btn-export-pdf").addEventListener("click", () => {
    if (!store) return;
    const filters = getActiveRekapFilters();
    const filteredRows = filterAndSortSubmissions(store.submissions, filters);
    const rows = resolveExportRows(filteredRows, selectedRekapKeys);
    const hasSelection = selectedRekapKeys.size > 0 && filteredRows.some((r) => selectedRekapKeys.has(r._rowKey));
    const html = buildPrintablePdfHtml(rows, store.branding, filters);
    printHtmlViaIframe(html);
    showToast(
      rows.length
        ? `Dialog Cetak / Simpan PDF (${rows.length} peserta${hasSelection ? " terpilih" : ""}) dibuka — pilih Save as PDF.`
        : "Data masih kosong (0 peserta) — pratinjau cetak PDF template tetap dibuka."
    );
  });

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    if (!store) return;
    const filters = getActiveRekapFilters();
    const filteredRows = filterAndSortSubmissions(store.submissions, filters);
    const rows = resolveExportRows(filteredRows, selectedRekapKeys);
    const hasSelection = selectedRekapKeys.size > 0 && filteredRows.some((r) => selectedRekapKeys.has(r._rowKey));
    const csv = buildClientResultsCsv(rows);
    triggerFileDownload(csv, "text/csv;charset=utf-8;", `rekap-nilai-${store.branding.slug}.csv`);
    showToast(
      rows.length
        ? `CSV Rekap Nilai (${rows.length} peserta${hasSelection ? " terpilih" : ""}) diunduh!`
        : "Data masih kosong (0 peserta) — header CSV tetap diunduh."
    );
  });

  document.getElementById("btn-clear-results").addEventListener("click", async () => {
    store.submissions = [];
    selectedRekapKeys.clear();
    rekapPage = 1;
    await saveTenantStoreAsync(store);
    await renderAll();
    showToast("Rekap hasil dikosongkan.");
  });

  subscribeTenantSync(() => {
    if (sessionStorage.getItem(AUTH_SESSION_KEY) === "1") {
      renderAll();
    }
  });
}

init();

import {
  resolveTenantPreset,
  loadTenantStoreAsync,
  saveTenantStoreAsync,
  subscribeTenantSync,
  buildClientResultsCsv
} from "../sharedStore.js";
import { importDocxPair } from "../docxImporter.js";

const AUTH_SESSION_KEY = "wadiweb_client_admin_auth_v1";
const LETTERS = ["A", "B", "C", "D", "E"];
let store = null;
let pendingImportResult = null;
let toastTimer = null;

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

function renderMiniTableHtml(tableRows) {
  if (!Array.isArray(tableRows) || tableRows.length === 0) return "";
  return `
    <div class="q-mini-table-wrap">
      <table class="q-mini-table">
        <tbody>
          ${tableRows
            .map(
              (row) =>
                `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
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
  document.getElementById("topbar-plan-badge").textContent = b.planBadge;

  document.getElementById("set-name").value = b.name;
  document.getElementById("set-sub").value = b.subtitle;
  document.getElementById("set-primary").value = b.primaryColor;
  document.getElementById("set-navy").value = b.navyColor;
}

function switchView(viewId) {
  const titles = {
    dashboard: `Dashboard ${store?.branding?.name || "Bimbel"}`,
    exams: "Jadwal & Token Ujian CAT",
    questions: "Bank Soal Bimbel",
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
}

function setSidebarOpen(open) {
  document.getElementById("admin-sidebar").classList.toggle("open", open);
  document.getElementById("sidebar-backdrop").classList.toggle("hidden", !open);
}

async function renderAll() {
  store = await loadTenantStoreAsync(resolveTenantPreset());
  applyBranding();

  const totalQ = store.questions.length;
  const totalRes = store.submissions.length;
  const openExams = store.exams.filter((e) => e.isOpen).length;
  const avgScore =
    totalRes > 0
      ? Math.round(store.submissions.reduce((sum, s) => sum + Number(s.score100 || 0), 0) / totalRes)
      : 0;

  document.getElementById("nav-q-count").textContent = String(totalQ);
  document.getElementById("nav-res-count").textContent = String(totalRes);

  const clearAllBtn = document.getElementById("btn-clear-all-q");
  if (clearAllBtn) clearAllBtn.classList.toggle("hidden", totalQ === 0);

  // KPI
  document.getElementById("kpi-grid").innerHTML = `
    <article class="kpi-card"><small>Sesi Ujian Terbuka</small><strong>${openExams} / ${store.exams.length}</strong><span>Siap diakses siswa</span></article>
    <article class="kpi-card"><small>Total Bank Soal</small><strong>${totalQ} Soal</strong><span>${totalQ === 0 ? "Siap import Word (.docx)" : "Sinkron ke ruang CAT"}</span></article>
    <article class="kpi-card"><small>Peserta Selesai</small><strong>${totalRes} / 40</strong><span>Target uji coba batch 1</span></article>
    <article class="kpi-card"><small>Rata-rata Skor</small><strong>${avgScore}</strong><span>Dari seluruh peserta masuk</span></article>
  `;

  // Dashboard active exam
  const mainEx = store.exams[0];
  document.getElementById("dash-active-exam").innerHTML = mainEx
    ? `
      <div class="exam-card">
        <div class="panel-head" style="margin-bottom:0;">
          <strong>${escapeHtml(mainEx.title)}</strong>
          <span class="status-badge ${mainEx.isOpen ? "ok" : "err"}">${mainEx.isOpen ? "Dibuka" : "Ditutup"}</span>
        </div>
        <div class="token-box">
          <span>Token Masuk Siswa</span>
          <strong>${escapeHtml(mainEx.token)}</strong>
        </div>
        <small style="color:var(--text-muted)">Durasi ${mainEx.durationMinutes} menit • Ambang lulus ${mainEx.passingGrade} • Strict Mode ${mainEx.maxViolations}x lock</small>
      </div>
    `
    : `<div class="empty-state">Belum ada sesi ujian.</div>`;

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
                  <span class="status-badge ${s.passed ? "ok" : "err"}">Skor ${s.score100}</span>
                </div>
                <small style="color:var(--text-muted)">${escapeHtml(s.finishedAt)} • Pelanggaran: ${s.violations}/${s.maxViolations}</small>
              </div>
            `
          )
          .join("")
      : `<div class="empty-state">Belum ada peserta selesai. Import bank soal via <strong>Bank Soal → Import Word (.docx + KJ)</strong> lalu uji di Portal Siswa.</div>`;

  // Exams list
  document.getElementById("exams-grid").innerHTML = store.exams
    .map(
      (ex) => `
        <article class="exam-card">
          <div class="panel-head" style="margin-bottom:0;">
            <div>
              <strong>${escapeHtml(ex.title)}</strong>
              <small style="display:block;color:var(--text-muted)">${escapeHtml(ex.category || "CAT Terpadu")}</small>
            </div>
            <span class="status-badge ${ex.isOpen ? "ok" : "err"}">${ex.isOpen ? "Terbuka" : "Ditutup"}</span>
          </div>
          <div class="token-box">
            <span>Token Akses</span>
            <strong>${escapeHtml(ex.token)}</strong>
          </div>
          <small style="color:var(--text-muted)">Durasi: ${ex.durationMinutes} mnt • Lulus: ${ex.passingGrade} • Strict Lock: ${ex.maxViolations}x</small>
          <div class="toolbar-row">
            <button type="button" class="btn btn-outline btn-sm" data-copy="${escapeHtml(ex.token)}">Salin Token</button>
            <button type="button" class="btn btn-primary btn-sm" data-toggle-exam="${ex.id}">
              ${ex.isOpen ? "Tutup Sesi" : "Buka Sesi"}
            </button>
          </div>
        </article>
      `
    )
    .join("");

  // Dynamic category filter options
  const catFilterEl = document.getElementById("q-filter-cat");
  const prevCat = catFilterEl.value || "all";
  const uniqueCats = [...new Set(store.questions.map((q) => q.category).filter(Boolean))];
  catFilterEl.innerHTML =
    `<option value="all">Semua Kategori (${totalQ})</option>` +
    uniqueCats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  catFilterEl.value = uniqueCats.includes(prevCat) ? prevCat : "all";

  renderQuestionsListOnly();

  // Results table
  document.getElementById("results-tbody").innerHTML = store.submissions.length
    ? store.submissions
        .map(
          (s) => `
            <tr>
              <td>${escapeHtml(s.finishedAt)}</td>
              <td><strong>${escapeHtml(s.participantName)}</strong><br/><small>${escapeHtml(s.participantCode)}</small></td>
              <td>${escapeHtml(s.examTitle)}</td>
              <td>${s.correct} / ${s.wrong} / ${s.unanswered}</td>
              <td><strong>${s.score100}</strong></td>
              <td><span class="status-badge ${s.violations >= s.maxViolations ? "err" : s.violations > 0 ? "trial" : "ok"}">${s.violations}/${s.maxViolations}</span></td>
              <td><span class="status-badge ${s.passed ? "ok" : "err"}">${escapeHtml(s.statusLabel)}</span></td>
            </tr>
          `
        )
        .join("")
    : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Belum ada data hasil ujian peserta.</td></tr>`;
}

function renderQuestionsListOnly() {
  if (!store) return;
  const catFilter = document.getElementById("q-filter-cat").value;
  const filteredQ = store.questions.filter((q) => catFilter === "all" || q.category === catFilter);

  const listEl = document.getElementById("questions-list");
  if (store.questions.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <strong style="display:block;font-size:0.96rem;color:var(--navy);margin-bottom:0.35rem;">Bank Soal Masih Kosong (0 Soal)</strong>
        <p style="margin-bottom:0.85rem;">Silakan import file Word Soal + Kunci Jawaban (<code>.docx</code>) milik Bimbel Cakra Henta atau tambahkan soal manual.</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-empty-open-import">📥 Import Bank Soal (.docx + KJ)</button>
      </div>
    `;
    document.getElementById("btn-empty-open-import")?.addEventListener("click", openImportModal);
    return;
  }

  listEl.innerHTML = filteredQ.length
    ? filteredQ
        .map(
          (q, idx) => `
            <article class="q-card">
              <div class="panel-head" style="margin-bottom:0;">
                <div>
                  <span class="status-badge trial">${escapeHtml(q.category)}</span>
                  <strong>Soal #${idx + 1}</strong>
                  ${q.imageDataUrl ? `<span class="status-badge ok" style="margin-left:0.35rem;">Bergambar</span>` : ""}
                </div>
                <button type="button" class="btn btn-danger-soft btn-sm" data-del-q="${q.id}">Hapus</button>
              </div>
              <p style="white-space:pre-line;">${escapeHtml(q.question)}</p>
              ${renderMiniTableHtml(q.tableRows)}
              ${q.imageDataUrl ? `<img src="${q.imageDataUrl}" alt="Gambar Soal #${idx + 1}" class="q-media-img" loading="lazy" />` : ""}
              <div class="q-opts">
                ${q.options
                  .map(
                    (o, i) => `<div class="q-opt ${i === q.answerIndex ? "correct" : ""}">${LETTERS[i]}. ${escapeHtml(o)}</div>`
                  )
                  .join("")}
              </div>
              ${q.explanation ? `<small style="color:var(--text-muted)"><strong>Pembahasan:</strong> ${escapeHtml(q.explanation)}</small>` : ""}
            </article>
          `
        )
        .join("")
    : `<div class="empty-state">Tidak ada soal untuk kategori ini.</div>`;
}

/* =========================================================
   DOCX IMPORTER WORKFLOW
   ========================================================= */
function openImportModal() {
  pendingImportResult = null;
  document.getElementById("import-docx-form").reset();
  document.getElementById("imp-error-box").classList.add("hidden");
  document.getElementById("imp-preview-panel").classList.add("hidden");
  document.getElementById("btn-confirm-import").disabled = true;
  document.getElementById("import-docx-modal").classList.remove("hidden");
}

async function runImportPreview() {
  const soalInput = document.getElementById("imp-soal-file");
  const kjInput = document.getElementById("imp-kj-file");
  const errBox = document.getElementById("imp-error-box");
  const previewPanel = document.getElementById("imp-preview-panel");
  const confirmBtn = document.getElementById("btn-confirm-import");

  const soalFile = soalInput.files?.[0];
  if (!soalFile) {
    pendingImportResult = null;
    previewPanel.classList.add("hidden");
    confirmBtn.disabled = true;
    return;
  }

  errBox.classList.add("hidden");
  confirmBtn.disabled = true;

  try {
    const soalBuf = await soalFile.arrayBuffer();
    const kjFile = kjInput.files?.[0];
    const kjBuf = kjFile ? await kjFile.arrayBuffer() : null;
    const defaultCat = document.getElementById("imp-default-cat").value.trim() || "TIU";

    const result = await importDocxPair(soalBuf, kjBuf, { defaultCategory: defaultCat });
    if (result.questions.length === 0) {
      throw new Error("Tidak ada soal bernomor (1., 2., ...) dengan opsi A–E yang terdeteksi di file Soal.");
    }

    pendingImportResult = result;
    const st = result.stats;
    const keyMismatch = kjFile && st.matchedKeys !== st.totalQuestions;

    document.getElementById("imp-stats-bar").innerHTML = `
      <span class="import-stat-chip ok">✓ ${st.totalQuestions} Soal Terdeteksi</span>
      <span class="import-stat-chip ${kjFile ? (keyMismatch ? "warn" : "ok") : "warn"}">
        ${kjFile ? `Kunci Cocok: ${st.matchedKeys}/${st.totalQuestions}` : "Tanpa File KJ (Default Kunci A)"}
      </span>
      <span class="import-stat-chip">${st.categories.length} Sub-Materi</span>
      ${st.imageQuestions > 0 ? `<span class="import-stat-chip ok">${st.imageQuestions} Soal Gambar</span>` : ""}
      ${st.tableQuestions > 0 ? `<span class="import-stat-chip ok">${st.tableQuestions} Tabel Data</span>` : ""}
    `;

    document.getElementById("imp-preview-list").innerHTML = result.questions
      .slice(0, 4)
      .map(
        (q, i) => `
          <div class="import-preview-item">
            <div><strong>#${i + 1} [${escapeHtml(q.category)}]</strong> • Kunci: <strong>${LETTERS[q.answerIndex]}</strong> ${q.imageDataUrl ? "• [Gambar]" : ""}</div>
            <div style="margin-top:0.2rem;color:var(--text-muted)">${escapeHtml(q.question.slice(0, 120))}${q.question.length > 120 ? "..." : ""}</div>
            ${q.explanation ? `<div style="margin-top:0.15rem;color:#15803d;">Pembahasan: ${escapeHtml(q.explanation.slice(0, 100))}</div>` : ""}
          </div>
        `
      )
      .join("");

    previewPanel.classList.remove("hidden");
    confirmBtn.disabled = false;
  } catch (err) {
    pendingImportResult = null;
    previewPanel.classList.add("hidden");
    errBox.textContent = `Gagal membaca file .docx: ${err.message}`;
    errBox.classList.remove("hidden");
  }
}

async function setLoggedIn(isAuth) {
  document.getElementById("admin-login-gate").classList.toggle("hidden", isAuth);
  document.getElementById("client-admin-app").classList.toggle("hidden", !isAuth);
  if (isAuth) await renderAll();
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
    const togBtn = e.target.closest("[data-toggle-exam]");
    if (togBtn) {
      const ex = store.exams.find((x) => x.id === togBtn.getAttribute("data-toggle-exam"));
      if (ex) {
        ex.isOpen = !ex.isOpen;
        await saveTenantStoreAsync(store);
        await renderAll();
        showToast(`Sesi ${ex.isOpen ? "dibuka" : "ditutup"}.`);
      }
      return;
    }
    const delBtn = e.target.closest("[data-del-q]");
    if (delBtn) {
      store.questions = store.questions.filter((q) => q.id !== delBtn.getAttribute("data-del-q"));
      await saveTenantStoreAsync(store);
      await renderAll();
      showToast("Soal dihapus.");
    }
  });

  document.getElementById("btn-open-sidebar").addEventListener("click", () => setSidebarOpen(true));
  document.getElementById("btn-close-sidebar").addEventListener("click", () => setSidebarOpen(false));
  document.getElementById("sidebar-backdrop").addEventListener("click", () => setSidebarOpen(false));
  document.getElementById("q-filter-cat").addEventListener("change", renderQuestionsListOnly);

  document.getElementById("btn-open-exam-modal").addEventListener("click", () => {
    document.getElementById("exam-modal").classList.remove("hidden");
  });
  document.getElementById("btn-open-q-modal").addEventListener("click", () => {
    document.getElementById("question-modal").classList.remove("hidden");
  });
  document.getElementById("btn-open-import-modal").addEventListener("click", openImportModal);

  document.getElementById("imp-soal-file").addEventListener("change", runImportPreview);
  document.getElementById("imp-kj-file").addEventListener("change", runImportPreview);
  document.getElementById("imp-default-cat").addEventListener("change", runImportPreview);

  document.getElementById("import-docx-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pendingImportResult || pendingImportResult.questions.length === 0) return;

    const mode = document.getElementById("imp-mode").value;
    if (mode === "replace") {
      store.questions = [...pendingImportResult.questions];
    } else {
      store.questions = [...store.questions, ...pendingImportResult.questions];
    }

    await saveTenantStoreAsync(store);
    document.getElementById("import-docx-modal").classList.add("hidden");
    const count = pendingImportResult.questions.length;
    pendingImportResult = null;
    await renderAll();
    showToast(`Berhasil import ${count} soal ke Bank Soal!`);
  });

  document.getElementById("btn-clear-all-q").addEventListener("click", async () => {
    store.questions = [];
    await saveTenantStoreAsync(store);
    await renderAll();
    showToast("Seluruh bank soal dikosongkan (0 soal).");
  });

  document.getElementById("exam-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    store.exams.unshift({
      id: `sesi-${Date.now()}`,
      title: document.getElementById("ex-title").value.trim(),
      category: "CAT Terpadu",
      token: document.getElementById("ex-token").value.trim().toUpperCase(),
      durationMinutes: Number(document.getElementById("ex-dur").value) || 60,
      passingGrade: Number(document.getElementById("ex-pass").value) || 65,
      strictMode: true,
      maxViolations: Number(document.getElementById("ex-viol").value) || 3,
      isOpen: true
    });
    await saveTenantStoreAsync(store);
    document.getElementById("exam-modal").classList.add("hidden");
    e.target.reset();
    await renderAll();
    showToast("Sesi ujian & token baru dibuat!");
  });

  document.getElementById("question-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    store.questions.unshift({
      id: `q-${Date.now()}`,
      category: document.getElementById("q-cat").value,
      question: document.getElementById("q-text").value.trim(),
      options: [
        document.getElementById("q-o0").value.trim(),
        document.getElementById("q-o1").value.trim(),
        document.getElementById("q-o2").value.trim(),
        document.getElementById("q-o3").value.trim()
      ],
      answerIndex: Number(document.getElementById("q-ans").value) || 0,
      explanation: document.getElementById("q-exp").value.trim(),
      imageDataUrl: null,
      tableRows: null
    });
    await saveTenantStoreAsync(store);
    document.getElementById("question-modal").classList.add("hidden");
    e.target.reset();
    await renderAll();
    showToast("Soal ditambahkan ke bank soal!");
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

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    if (!store.submissions.length) {
      showToast("Belum ada data untuk diekspor.");
      return;
    }
    const csv = buildClientResultsCsv(store.submissions);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-nilai-${store.branding.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV Rekap Nilai diunduh!");
  });

  document.getElementById("btn-clear-results").addEventListener("click", async () => {
    store.submissions = [];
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

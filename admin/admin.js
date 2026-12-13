import {
  INFRA_CONFIG,
  DEFAULT_THEME_CONFIG,
  PACKAGE_OPTIONS,
  INITIAL_CLIENTS,
  INITIAL_EXAMS,
  INITIAL_QUESTIONS,
  INITIAL_MONITORING,
  slugifySubdomain,
  buildClientSubdomain,
  formatRupiah,
  generateExamToken,
  computeDashboardMetrics,
  buildNginxConfig,
  buildMonitoringCsv
} from "./adminData.js";

const ADMIN_STORAGE_KEY = "wadiweb_cat_master_admin_v3";

const VIEW_META = {
  dashboard: {
    title: "Dashboard Base Mode CAT",
    subtitle: "Default Basic Template Multi-Klien — admin.cat.wadiweb.my.id"
  },
  clients: {
    title: "Manajemen Klien Bimbel",
    subtitle: "Deploy klien baru langsung dari Base Mode + subdomain otomatis"
  },
  exams: {
    title: "Jadwal & Token CAT",
    subtitle: "Kelola ruang simulasi, durasi, dan token masuk peserta"
  },
  questions: {
    title: "Bank Soal Klien",
    subtitle: "Manajemen naskah soal TWK, TIU, TKP, Psikologi & Akademik"
  },
  monitoring: {
    title: "Monitor Anti-Cheat Live",
    subtitle: "Pantau status pengerjaan, pelanggaran tab-switch & export CSV"
  },
  theme: {
    title: "Base Mode & Tema Default",
    subtitle: "Template basic standar yang dipakai ulang setiap ada klien baru"
  },
  infrastructure: {
    title: "Server, Subdomain & DNS",
    subtitle: "VPS Jakarta 02 (202.155.14.193) • Cloudflare DNS & Nginx Config"
  }
};

function loadAdminState() {
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.clients)) return parsed;
    }
  } catch {
    // fallback to seed
  }
  return {
    clients: structuredClone(INITIAL_CLIENTS),
    exams: structuredClone(INITIAL_EXAMS),
    questions: structuredClone(INITIAL_QUESTIONS),
    monitoring: structuredClone(INITIAL_MONITORING),
    theme: { ...DEFAULT_THEME_CONFIG }
  };
}

let adminState = loadAdminState();
let activeView = "dashboard";
let toastTimer = null;

function saveAdminState() {
  try {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(adminState));
  } catch {
    // ignore quota errors
  }
}

function showToast(msg) {
  const el = document.getElementById("admin-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function copyText(text, label = "Teks") {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(`${label} berhasil disalin!`));
  } else {
    showToast(`${label}: ${text}`);
  }
}

/* =========================================================
   NAVIGATION & MOBILE DRAWER
   ========================================================= */
function setSidebarOpen(open) {
  document.getElementById("admin-sidebar").classList.toggle("open", open);
  document.getElementById("sidebar-backdrop").classList.toggle("hidden", !open);
}

function switchView(viewId) {
  if (!VIEW_META[viewId]) viewId = "dashboard";
  activeView = viewId;

  document.querySelectorAll(".admin-view").forEach((sec) => {
    const match = sec.getAttribute("data-view-panel") === viewId;
    sec.classList.toggle("hidden", !match);
    sec.classList.toggle("active", match);
  });

  document.querySelectorAll("[data-view]").forEach((btn) => {
    if (btn.classList.contains("side-link") || btn.classList.contains("mob-nav-btn")) {
      btn.classList.toggle("active", btn.getAttribute("data-view") === viewId);
    }
  });

  document.getElementById("topbar-page-title").textContent = VIEW_META[viewId].title;
  document.getElementById("topbar-page-subtitle").textContent = VIEW_META[viewId].subtitle;

  setSidebarOpen(false);
  window.scrollTo({ top: 0, behavior: "instant" });
}

/* =========================================================
   THEME APPLICATION
   ========================================================= */
function applyThemeTokens() {
  const t = adminState.theme || DEFAULT_THEME_CONFIG;
  document.documentElement.style.setProperty("--primary", t.primaryColor);
  document.documentElement.style.setProperty("--navy", t.navyColor);
  document.documentElement.style.setProperty("--accent", t.accentColor);

  const brandInput = document.getElementById("theme-brand-name");
  if (brandInput) brandInput.value = t.brandName;
  const pInput = document.getElementById("theme-primary-color");
  if (pInput) pInput.value = t.primaryColor;
  const nInput = document.getElementById("theme-navy-color");
  if (nInput) nInput.value = t.navyColor;
  const aInput = document.getElementById("theme-accent-color");
  if (aInput) aInput.value = t.accentColor;
  const sCheck = document.getElementById("theme-strict-default");
  if (sCheck) sCheck.checked = Boolean(t.strictModeDefault);
  const vSel = document.getElementById("theme-max-violations");
  if (vSel) vSel.value = String(t.maxViolationsDefault || 3);

  // Sync preview card
  const prevTop = document.getElementById("preview-topbar");
  const prevBrand = document.getElementById("preview-brand-label");
  const prevBadge = document.getElementById("preview-strict-badge");
  const prevOpt = document.getElementById("preview-opt-active");
  const prevPri = document.getElementById("preview-btn-primary");
  const prevAcc = document.getElementById("preview-btn-accent");

  if (prevTop) prevTop.style.background = t.navyColor;
  if (prevBrand) prevBrand.textContent = t.brandName;
  if (prevBadge) {
    prevBadge.textContent = t.strictModeDefault
      ? `Strict Mode • ${t.maxViolationsDefault}x Lock`
      : "Mode Standar";
  }
  if (prevOpt) {
    prevOpt.style.borderColor = t.primaryColor;
    prevOpt.style.color = t.primaryColor;
  }
  if (prevPri) prevPri.style.background = t.primaryColor;
  if (prevAcc) prevAcc.style.background = t.accentColor;
}

/* =========================================================
   RENDER MODULES
   ========================================================= */
function statusBadgeClass(status) {
  if (status === "Aktif" || status === "Selesai" || status === "Siap Live") return "aktif";
  if (status === "Trial" || status === "Uji Coba" || status === "Siap / Standby") return "trial";
  return "danger";
}

function renderDashboard() {
  const m = computeDashboardMetrics(adminState.clients, adminState.exams, adminState.questions);
  document.getElementById("nav-client-count").textContent = String(m.totalClients);

  document.getElementById("dashboard-kpi-grid").innerHTML = `
    <article class="kpi-card">
      <div class="kpi-top"><span class="kpi-label">Klien Berjalan</span><span class="kpi-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg></span></div>
      <div class="kpi-value">${m.activeClients} / ${m.totalClients}</div>
      <div class="kpi-sub">${m.paidClients} Berbayar • ${m.trialClients} Trial (Base Mode)</div>
    </article>
    <article class="kpi-card">
      <div class="kpi-top"><span class="kpi-label">Peserta Aktif Terdaftar</span><span class="kpi-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span></div>
      <div class="kpi-value">${m.totalPlannedParticipants} <small style="font-size:0.75rem;color:#64748b">/ ${m.maxServerCapacity}</small></div>
      <div class="kpi-sub">Utilisasi kapasitas VPS ${m.serverUtilizationPct}%</div>
    </article>
    <article class="kpi-card">
      <div class="kpi-top"><span class="kpi-label">Sesi &amp; Bank Soal</span><span class="kpi-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg></span></div>
      <div class="kpi-value">${m.totalExams} Sesi</div>
      <div class="kpi-sub">${m.totalQuestions} soal demo &amp; template siap</div>
    </article>
    <article class="kpi-card">
      <div class="kpi-top"><span class="kpi-label">Omzet Berbayar Aktif</span><span class="kpi-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg></span></div>
      <div class="kpi-value">${formatRupiah(m.totalRevenueMonthly)}</div>
      <div class="kpi-sub">${m.trialClients > 0 && m.paidClients === 0 ? "Saat ini mode Trial klien pertama" : "Pendapatan langganan berjalan"}</div>
    </article>
  `;

  document.getElementById("capacity-meter-label").textContent =
    `${m.totalPlannedParticipants} / ${m.maxServerCapacity} Peserta (${m.serverUtilizationPct}%)`;
  document.getElementById("capacity-bar-fill").style.width = `${m.serverUtilizationPct}%`;

  const listEl = document.getElementById("dashboard-clients-list");
  listEl.innerHTML = adminState.clients.map((cli) => `
    <div class="tenant-card">
      <div class="tenant-card-top">
        <div>
          <h3>${cli.name}</h3>
          <span class="tenant-subdomain">${cli.subdomain}</span>
        </div>
        <span class="status-badge ${statusBadgeClass(cli.status)}">${cli.status}</span>
      </div>
      <div class="tenant-meta-row">
        <div><small>Paket Server</small><strong>${cli.packageLabel}</strong></div>
        <div><small>Kuota Tes</small><strong>${cli.plannedParticipants} / ${cli.maxCapacity} Aktif</strong></div>
        <div><small>Masa Aktif</small><strong>s.d. ${cli.endDate}</strong></div>
      </div>
      <div class="tenant-actions">
        <a href="https://${cli.subdomain}/" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Buka CAT Siswa ↗</a>
        <a href="https://${cli.subdomain}/admin/" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Admin Klien ↗</a>
        <button type="button" class="btn btn-outline btn-sm" data-edit-client="${cli.id}">Edit</button>
      </div>
    </div>
  `).join("");
}

function renderClients() {
  const query = (document.getElementById("client-search-input")?.value || "").trim().toLowerCase();
  const filtered = adminState.clients.filter(
    (c) =>
      c.name.toLowerCase().includes(query) ||
      c.subdomain.toLowerCase().includes(query) ||
      c.program.toLowerCase().includes(query)
  );

  const tbody = document.getElementById("clients-table-body");
  tbody.innerHTML = filtered.map((c) => `
    <tr>
      <td>
        <strong>${c.name}</strong>
        <span class="cell-sub">${c.program} • PIC: ${c.picName}</span>
      </td>
      <td>
        <code>${c.subdomain}</code>
        <span class="cell-sub">${c.strictMode ? "Web Strict Mode Aktif" : "Mode Standar"}</span>
      </td>
      <td>
        <strong>${c.packageLabel}</strong>
        <span class="cell-sub">${c.plannedParticipants} / ${c.maxCapacity} peserta • ${c.isTrial || c.status === "Trial" ? "Gratis (Trial)" : `${formatRupiah(c.priceNum)} (${c.tenor})`}</span>
      </td>
      <td>${c.startDate} → ${c.endDate}</td>
      <td><span class="status-badge ${statusBadgeClass(c.status)}">${c.status}</span></td>
      <td>
        <div class="quick-actions-row">
          <button type="button" class="btn btn-outline btn-sm" data-edit-client="${c.id}">Edit</button>
          <button type="button" class="btn btn-outline btn-sm" data-copy-text="https://${c.subdomain}" data-copy-label="Subdomain">Salin</button>
        </div>
      </td>
    </tr>
  `).join("");

  const mobList = document.getElementById("clients-mobile-cards");
  mobList.innerHTML = filtered.map((c) => `
    <div class="tenant-card">
      <div class="tenant-card-top">
        <div>
          <h3>${c.name}</h3>
          <span class="tenant-subdomain">${c.subdomain}</span>
        </div>
        <span class="status-badge ${statusBadgeClass(c.status)}">${c.status}</span>
      </div>
      <div class="tenant-meta-row">
        <div><small>Program</small><strong>${c.program}</strong></div>
        <div><small>Paket</small><strong>${c.packageLabel}</strong></div>
        <div><small>Kuota</small><strong>${c.plannedParticipants} / ${c.maxCapacity} Aktif</strong></div>
      </div>
      <div class="tenant-actions">
        <button type="button" class="btn btn-primary btn-sm" data-edit-client="${c.id}">Edit Klien</button>
        <button type="button" class="btn btn-outline btn-sm" data-copy-text="https://${c.subdomain}" data-copy-label="Subdomain">Salin URL</button>
      </div>
    </div>
  `).join("");
}

function renderExams() {
  const grid = document.getElementById("exams-cards-grid");
  grid.innerHTML = adminState.exams.map((ex) => `
    <article class="exam-card">
      <div class="tenant-card-top">
        <div>
          <span class="panel-eyebrow">${ex.clientName}</span>
          <h3>${ex.title}</h3>
          <small class="cell-sub">${ex.category} • ${ex.scheduleLabel}</small>
        </div>
        <span class="status-badge ${statusBadgeClass(ex.status)}">${ex.status}</span>
      </div>
      <div class="token-box">
        <div>
          <span>Token Masuk Peserta</span>
          <strong>${ex.token}</strong>
        </div>
        <button type="button" class="btn btn-sm btn-outline" data-copy-text="${ex.token}" data-copy-label="Token ${ex.token}">Salin Token</button>
      </div>
      <div class="tenant-meta-row">
        <div><small>Durasi</small><strong>${ex.durationMinutes} Menit</strong></div>
        <div><small>Peserta</small><strong>${ex.targetParticipants} Orang</strong></div>
        <div><small>Keamanan</small><strong>Strict (${ex.maxViolations}x Lock)</strong></div>
      </div>
      <div class="tenant-actions">
        <button type="button" class="btn btn-outline btn-sm" data-regen-token="${ex.id}">Acak Token Baru</button>
        <button type="button" class="btn btn-primary btn-sm" data-toggle-exam="${ex.id}">
          ${ex.status === "Siap Live" ? "Tutup Sesi" : "Aktifkan Sesi"}
        </button>
      </div>
    </article>
  `).join("");
}

function renderQuestions() {
  const filterEl = document.getElementById("question-client-filter");
  const prevVal = filterEl.value || "all";
  filterEl.innerHTML =
    `<option value="all">Semua Klien (${adminState.questions.length} Soal)</option>` +
    adminState.clients.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
  filterEl.value = prevVal;

  const selectedClient = filterEl.value;
  const rows = adminState.questions.filter((q) => selectedClient === "all" || q.clientId === selectedClient);
  const letters = ["A", "B", "C", "D", "E"];

  document.getElementById("questions-list").innerHTML = rows.map((q, idx) => {
    const cli = adminState.clients.find((c) => c.id === q.clientId);
    return `
      <article class="question-card">
        <div class="question-card-head">
          <div>
            <span class="q-cat-pill">${q.category}</span>
            <strong style="margin-left:0.4rem;">Soal #${idx + 1}</strong>
            <small class="cell-sub" style="display:inline;margin-left:0.4rem;">• ${cli ? cli.name : "Umum"}</small>
          </div>
          <button type="button" class="btn btn-danger-soft btn-sm" data-delete-question="${q.id}">Hapus</button>
        </div>
        <p>${q.question}</p>
        <div class="q-options-preview">
          ${q.options
            .map(
              (opt, oIdx) =>
                `<div class="q-opt-chip ${oIdx === q.answerIndex ? "correct" : ""}">${letters[oIdx]}. ${opt}</div>`
            )
            .join("")}
        </div>
      </article>
    `;
  }).join("");
}

function renderMonitoring() {
  const tbody = document.getElementById("monitoring-table-body");
  tbody.innerHTML = adminState.monitoring.map((m) => `
    <tr>
      <td>
        <strong>${m.name}</strong>
        <span class="cell-sub">Kode: ${m.participantCode}</span>
      </td>
      <td>${m.device}</td>
      <td><strong>${m.progress}%</strong> <span class="cell-sub">${m.progress} / ${m.totalQuestions} soal</span></td>
      <td>
        <span class="status-badge ${m.violations >= 3 ? "danger" : m.violations > 0 ? "trial" : "aktif"}">
          ${m.violations} / 3 Pelanggaran
        </span>
      </td>
      <td><span class="status-badge ${statusBadgeClass(m.status)}">${m.status}</span></td>
      <td><strong>${m.score ?? "-"}</strong></td>
      <td>
        <button type="button" class="btn btn-outline btn-sm" data-reset-monitor="${m.id}">Reset Sesi</button>
      </td>
    </tr>
  `).join("");
}

function renderInfrastructure() {
  const dnsTbody = document.getElementById("dns-records-tbody");
  const rows = [
    { name: "admin.cat", role: "Master Admin Panel Wadiweb CAT (admin.cat.wadiweb.my.id)" },
    { name: "cat", role: "Portal Utama / Landing Page (cat.wadiweb.my.id)" },
    ...adminState.clients.map((c) => ({
      name: `${c.slug}.cat`,
      role: `Portal Ujian Klien: ${c.name} (${c.subdomain})`
    })),
    { name: "*.cat", role: "Wildcard opsional — otomatis support semua subdomain klien baru" }
  ];

  dnsTbody.innerHTML = rows.map((r) => `
    <tr>
      <td><strong>A</strong></td>
      <td><code>${r.name}</code></td>
      <td><code>${INFRA_CONFIG.serverIp}</code></td>
      <td><span class="status-badge trial">DNS Only (atau Proxied)</span></td>
      <td>${r.role}</td>
    </tr>
  `).join("");

  document.getElementById("nginx-config-output").textContent = buildNginxConfig(adminState.clients);
}

function populateSelects() {
  const pkgSel = document.getElementById("client-package");
  if (pkgSel) {
    pkgSel.innerHTML = PACKAGE_OPTIONS.map(
      (p) => `<option value="${p.id}">${p.label}</option>`
    ).join("");
  }

  const clientOpts = adminState.clients.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
  const exCli = document.getElementById("exam-client");
  if (exCli) exCli.innerHTML = clientOpts;
  const qCli = document.getElementById("q-client");
  if (qCli) qCli.innerHTML = clientOpts;
}

function renderAll() {
  applyThemeTokens();
  populateSelects();
  renderDashboard();
  renderClients();
  renderExams();
  renderQuestions();
  renderMonitoring();
  renderInfrastructure();
}

/* =========================================================
   MODALS & EVENTS
   ========================================================= */
function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

function openClientModal(editClientId = null) {
  const titleEl = document.getElementById("client-modal-title");
  const form = document.getElementById("client-form");
  form.reset();

  if (editClientId) {
    const cli = adminState.clients.find((c) => c.id === editClientId);
    if (!cli) return;
    titleEl.textContent = `Edit Klien — ${cli.name}`;
    document.getElementById("client-id").value = cli.id;
    document.getElementById("client-name").value = cli.name;
    document.getElementById("client-subdomain").value = cli.subdomain;
    document.getElementById("client-pic").value = cli.picName;
    document.getElementById("client-wa").value = cli.whatsapp;
    document.getElementById("client-program").value = cli.program;
    document.getElementById("client-package").value = cli.packageId;
    document.getElementById("client-participants").value = cli.plannedParticipants;
    document.getElementById("client-tenor").value = cli.tenor;
    document.getElementById("client-status").value = cli.status;
  } else {
    titleEl.textContent = "Tambah Klien Bimbel Baru";
    document.getElementById("client-id").value = "";
  }
  openModal("client-modal");
}

function initEvents() {
  // Navigation clicks
  document.addEventListener("click", (e) => {
    const viewBtn = e.target.closest("[data-view]");
    if (viewBtn) {
      e.preventDefault();
      switchView(viewBtn.getAttribute("data-view"));
      return;
    }

    const closeBtn = e.target.closest("[data-close-modal]");
    if (closeBtn) {
      closeModal(closeBtn.getAttribute("data-close-modal"));
      return;
    }

    const copyBtn = e.target.closest("[data-copy-text]");
    if (copyBtn) {
      copyText(copyBtn.getAttribute("data-copy-text"), copyBtn.getAttribute("data-copy-label") || "Data");
      return;
    }

    const editBtn = e.target.closest("[data-edit-client]");
    if (editBtn) {
      openClientModal(editBtn.getAttribute("data-edit-client"));
      return;
    }

    const regenBtn = e.target.closest("[data-regen-token]");
    if (regenBtn) {
      const ex = adminState.exams.find((item) => item.id === regenBtn.getAttribute("data-regen-token"));
      if (ex) {
        ex.token = generateExamToken(ex.clientName.slice(0, 4));
        saveAdminState();
        renderExams();
        showToast(`Token baru dibuat: ${ex.token}`);
      }
      return;
    }

    const toggleExamBtn = e.target.closest("[data-toggle-exam]");
    if (toggleExamBtn) {
      const ex = adminState.exams.find((item) => item.id === toggleExamBtn.getAttribute("data-toggle-exam"));
      if (ex) {
        ex.status = ex.status === "Siap Live" ? "Ditutup" : "Siap Live";
        saveAdminState();
        renderExams();
        showToast(`Status ujian diubah ke ${ex.status}`);
      }
      return;
    }

    const delQBtn = e.target.closest("[data-delete-question]");
    if (delQBtn) {
      const qId = delQBtn.getAttribute("data-delete-question");
      adminState.questions = adminState.questions.filter((q) => q.id !== qId);
      saveAdminState();
      renderAll();
      showToast("Soal dihapus dari bank soal.");
      return;
    }

    const resetMonBtn = e.target.closest("[data-reset-monitor]");
    if (resetMonBtn) {
      const m = adminState.monitoring.find((item) => item.id === resetMonBtn.getAttribute("data-reset-monitor"));
      if (m) {
        m.violations = 0;
        m.progress = 0;
        m.status = "Siap / Standby";
        m.score = null;
        saveAdminState();
        renderMonitoring();
        showToast(`Sesi ${m.participantCode} direset.`);
      }
    }
  });

  // Mobile sidebar
  document.getElementById("btn-open-sidebar").addEventListener("click", () => setSidebarOpen(true));
  document.getElementById("btn-close-sidebar").addEventListener("click", () => setSidebarOpen(false));
  document.getElementById("sidebar-backdrop").addEventListener("click", () => setSidebarOpen(false));

  // Add buttons
  document.getElementById("btn-topbar-add-client").addEventListener("click", () => openClientModal());
  document.getElementById("btn-open-client-modal").addEventListener("click", () => openClientModal());
  document.getElementById("btn-open-exam-modal").addEventListener("click", () => openModal("exam-modal"));
  document.getElementById("btn-open-question-modal").addEventListener("click", () => openModal("question-modal"));

  // Auto-generate subdomain saat mengetik nama klien baru
  document.getElementById("client-name").addEventListener("input", (e) => {
    if (!document.getElementById("client-id").value) {
      document.getElementById("client-subdomain").value = buildClientSubdomain(e.target.value);
    }
  });

  // Search & filter
  document.getElementById("client-search-input").addEventListener("input", renderClients);
  document.getElementById("question-client-filter").addEventListener("change", renderQuestions);

  // Client form submit
  document.getElementById("client-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const editId = document.getElementById("client-id").value;
    const name = document.getElementById("client-name").value.trim();
    const subdomain = document.getElementById("client-subdomain").value.trim().toLowerCase();
    const pkgId = document.getElementById("client-package").value;
    const pkg = PACKAGE_OPTIONS.find((p) => p.id === pkgId) || PACKAGE_OPTIONS[0];
    const plannedParticipants = Number(document.getElementById("client-participants").value) || 40;
    const tenor = document.getElementById("client-tenor").value;
    const status = document.getElementById("client-status").value;
    const isTrial = status === "Trial" || tenor === "Trial";

    const payload = {
      id: editId || `cli-${Date.now()}`,
      name,
      slug: slugifySubdomain(name),
      subdomain: subdomain || buildClientSubdomain(name),
      picName: document.getElementById("client-pic").value.trim() || `Admin ${name}`,
      whatsapp: document.getElementById("client-wa").value.trim() || "6285133383215",
      program: document.getElementById("client-program").value.trim() || "TNI / Polri / Kedinasan",
      packageId: pkg.id,
      packageLabel: pkg.label.split(" (")[0],
      tenor: isTrial ? "Trial" : tenor,
      isTrial,
      priceNum: isTrial ? 0 : pkg.monthlyPrice,
      plannedParticipants,
      maxCapacity: pkg.maxActive,
      status,
      strictMode: Boolean(adminState.theme.strictModeDefault),
      themeAccent: adminState.theme.primaryColor,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "2027-01-11",
      notes: ""
    };

    if (editId) {
      adminState.clients = adminState.clients.map((c) => (c.id === editId ? { ...c, ...payload } : c));
      showToast(`Data ${name} diperbarui.`);
    } else {
      adminState.clients.unshift(payload);
      showToast(`Klien baru ${name} (${payload.subdomain}) ditambahkan!`);
    }

    saveAdminState();
    closeModal("client-modal");
    renderAll();
  });

  // Exam form submit
  document.getElementById("exam-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const clientId = document.getElementById("exam-client").value;
    const cli = adminState.clients.find((c) => c.id === clientId) || adminState.clients[0];
    const title = document.getElementById("exam-title").value.trim();

    adminState.exams.unshift({
      id: `exm-${Date.now()}`,
      clientId: cli.id,
      clientName: cli.name,
      title,
      category: cli.program,
      token: generateExamToken(cli.slug),
      durationMinutes: Number(document.getElementById("exam-duration").value) || 90,
      questionCount: 100,
      targetParticipants: Number(document.getElementById("exam-target").value) || 40,
      passingGrade: 65,
      strictMode: Boolean(adminState.theme.strictModeDefault),
      maxViolations: Number(adminState.theme.maxViolationsDefault) || 3,
      status: "Siap Live",
      scheduleLabel: "Jadwal Baru"
    });

    saveAdminState();
    closeModal("exam-modal");
    renderAll();
    showToast(`Sesi ujian "${title}" berhasil dibuat!`);
  });

  // Question form submit
  document.getElementById("question-form").addEventListener("submit", (e) => {
    e.preventDefault();
    adminState.questions.unshift({
      id: `q-${Date.now()}`,
      clientId: document.getElementById("q-client").value,
      category: document.getElementById("q-category").value,
      question: document.getElementById("q-text").value.trim(),
      options: [
        document.getElementById("q-opt-0").value.trim(),
        document.getElementById("q-opt-1").value.trim(),
        document.getElementById("q-opt-2").value.trim(),
        document.getElementById("q-opt-3").value.trim()
      ],
      answerIndex: Number(document.getElementById("q-answer").value) || 0
    });
    saveAdminState();
    closeModal("question-modal");
    e.target.reset();
    renderAll();
    showToast("Soal baru disimpan ke Bank Soal.");
  });

  // Theme form submit & reset
  document.getElementById("theme-settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    adminState.theme = {
      ...adminState.theme,
      brandName: document.getElementById("theme-brand-name").value.trim() || "Wadiweb CAT",
      primaryColor: document.getElementById("theme-primary-color").value,
      navyColor: document.getElementById("theme-navy-color").value,
      accentColor: document.getElementById("theme-accent-color").value,
      strictModeDefault: document.getElementById("theme-strict-default").checked,
      maxViolationsDefault: Number(document.getElementById("theme-max-violations").value) || 3
    };
    saveAdminState();
    applyThemeTokens();
    showToast("Tema Default Wadiweb CAT disimpan!");
  });

  document.getElementById("btn-reset-theme").addEventListener("click", () => {
    adminState.theme = { ...DEFAULT_THEME_CONFIG };
    saveAdminState();
    applyThemeTokens();
    showToast("Tema dikembalikan ke Default Resmi Wadiweb.");
  });

  // Copy Nginx config & Export CSV
  document.getElementById("btn-copy-nginx").addEventListener("click", () => {
    copyText(buildNginxConfig(adminState.clients), "Config Nginx");
  });

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    const csv = buildMonitoringCsv(adminState.monitoring);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rekap-monitoring-cakrahenta.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV Rekap Monitoring diunduh!");
  });
}

function init() {
  renderAll();
  initEvents();
  const initialHash = (window.location.hash || "").replace(/^#/, "").trim();
  switchView(VIEW_META[initialHash] ? initialHash : "dashboard");
}

init();

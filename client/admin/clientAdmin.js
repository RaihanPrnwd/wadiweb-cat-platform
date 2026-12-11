import {
  resolveTenantPreset,
  loadTenantStore,
  saveTenantStore,
  buildClientResultsCsv
} from "../sharedStore.js";

const AUTH_SESSION_KEY = "wadiweb_client_admin_auth_v1";
const LETTERS = ["A", "B", "C", "D", "E"];
let store = loadTenantStore(resolveTenantPreset());
let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById("admin-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2500);
}

function applyBranding() {
  const b = store.branding;
  document.title = `Admin ${b.name} — Panel Kontrol CAT`;
  document.documentElement.style.setProperty("--primary", b.primaryColor);
  document.documentElement.style.setProperty("--navy", b.navyColor);

  const mono = b.shortName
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
    dashboard: `Dashboard ${store.branding.name}`,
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

function renderAll() {
  store = loadTenantStore(resolveTenantPreset());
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

  // KPI
  document.getElementById("kpi-grid").innerHTML = `
    <article class="kpi-card"><small>Sesi Ujian Terbuka</small><strong>${openExams} / ${store.exams.length}</strong><span>Siap diakses siswa</span></article>
    <article class="kpi-card"><small>Total Bank Soal</small><strong>${totalQ} Soal</strong><span>Sinkron ke ruang CAT</span></article>
    <article class="kpi-card"><small>Peserta Selesai</small><strong>${totalRes} / 40</strong><span>Target uji coba batch 1</span></article>
    <article class="kpi-card"><small>Rata-rata Skor</small><strong>${avgScore}</strong><span>Dari seluruh peserta masuk</span></article>
  `;

  // Dashboard active exam
  const mainEx = store.exams[0];
  document.getElementById("dash-active-exam").innerHTML = mainEx
    ? `
      <div class="exam-card">
        <div class="panel-head" style="margin-bottom:0;">
          <strong>${mainEx.title}</strong>
          <span class="status-badge ${mainEx.isOpen ? "ok" : "err"}">${mainEx.isOpen ? "Dibuka" : "Ditutup"}</span>
        </div>
        <div class="token-box">
          <span>Token Masuk Siswa</span>
          <strong>${mainEx.token}</strong>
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
                  <div><strong>${s.participantName}</strong> <small>(${s.participantCode})</small></div>
                  <span class="status-badge ${s.passed ? "ok" : "err"}">Skor ${s.score100}</span>
                </div>
                <small style="color:var(--text-muted)">${s.finishedAt} • Pelanggaran: ${s.violations}/${s.maxViolations}</small>
              </div>
            `
          )
          .join("")
      : `<div class="empty-state">Belum ada peserta selesai. Coba kerjakan di <strong>Portal Siswa</strong>, hasilnya langsung muncul di sini!</div>`;

  // Exams list
  document.getElementById("exams-grid").innerHTML = store.exams
    .map(
      (ex) => `
        <article class="exam-card">
          <div class="panel-head" style="margin-bottom:0;">
            <div>
              <strong>${ex.title}</strong>
              <small style="display:block;color:var(--text-muted)">${ex.category || "CAT Terpadu"}</small>
            </div>
            <span class="status-badge ${ex.isOpen ? "ok" : "err"}">${ex.isOpen ? "Terbuka" : "Ditutup"}</span>
          </div>
          <div class="token-box">
            <span>Token Akses</span>
            <strong>${ex.token}</strong>
          </div>
          <small style="color:var(--text-muted)">Durasi: ${ex.durationMinutes} mnt • Lulus: ${ex.passingGrade} • Strict Lock: ${ex.maxViolations}x</small>
          <div class="toolbar-row">
            <button type="button" class="btn btn-outline btn-sm" data-copy="${ex.token}">Salin Token</button>
            <button type="button" class="btn btn-primary btn-sm" data-toggle-exam="${ex.id}">
              ${ex.isOpen ? "Tutup Sesi" : "Buka Sesi"}
            </button>
          </div>
        </article>
      `
    )
    .join("");

  // Questions list
  const catFilter = document.getElementById("q-filter-cat").value;
  const filteredQ = store.questions.filter((q) => catFilter === "all" || q.category === catFilter);
  document.getElementById("questions-list").innerHTML = filteredQ.length
    ? filteredQ
        .map(
          (q, idx) => `
            <article class="q-card">
              <div class="panel-head" style="margin-bottom:0;">
                <div><span class="status-badge trial">${q.category}</span> <strong>Soal #${idx + 1}</strong></div>
                <button type="button" class="btn btn-danger-soft btn-sm" data-del-q="${q.id}">Hapus</button>
              </div>
              <p>${q.question}</p>
              <div class="q-opts">
                ${q.options
                  .map(
                    (o, i) => `<div class="q-opt ${i === q.answerIndex ? "correct" : ""}">${LETTERS[i]}. ${o}</div>`
                  )
                  .join("")}
              </div>
            </article>
          `
        )
        .join("")
    : `<div class="empty-state">Tidak ada soal untuk kategori ini.</div>`;

  // Results table
  document.getElementById("results-tbody").innerHTML = store.submissions.length
    ? store.submissions
        .map(
          (s) => `
            <tr>
              <td>${s.finishedAt}</td>
              <td><strong>${s.participantName}</strong><br/><small>${s.participantCode}</small></td>
              <td>${s.examTitle}</td>
              <td>${s.correct} / ${s.wrong} / ${s.unanswered}</td>
              <td><strong>${s.score100}</strong></td>
              <td><span class="status-badge ${s.violations >= s.maxViolations ? "err" : s.violations > 0 ? "trial" : "ok"}">${s.violations}/${s.maxViolations}</span></td>
              <td><span class="status-badge ${s.passed ? "ok" : "err"}">${s.statusLabel}</span></td>
            </tr>
          `
        )
        .join("")
    : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Belum ada data hasil ujian peserta.</td></tr>`;
}

function setLoggedIn(isAuth) {
  document.getElementById("admin-login-gate").classList.toggle("hidden", isAuth);
  document.getElementById("client-admin-app").classList.toggle("hidden", !isAuth);
  if (isAuth) renderAll();
}

function init() {
  applyBranding();

  // Auth check
  const isAuthed = sessionStorage.getItem(AUTH_SESSION_KEY) === "1";
  setLoggedIn(isAuthed);

  document.getElementById("admin-login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const u = document.getElementById("login-user").value.trim();
    const p = document.getElementById("login-pass").value;
    const err = document.getElementById("gate-error");
    if (u === store.branding.adminUsername && p === store.branding.adminPassword) {
      err.classList.add("hidden");
      sessionStorage.setItem(AUTH_SESSION_KEY, "1");
      setLoggedIn(true);
    } else {
      err.textContent = "Username atau password salah. Gunakan akun trial: admin / cakra2026";
      err.classList.remove("hidden");
    }
  });

  document.getElementById("btn-logout-admin").addEventListener("click", () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    setLoggedIn(false);
  });

  // Global click handler
  document.addEventListener("click", (e) => {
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
        saveTenantStore(store);
        renderAll();
        showToast(`Sesi ${ex.isOpen ? "dibuka" : "ditutup"}.`);
      }
      return;
    }
    const delBtn = e.target.closest("[data-del-q]");
    if (delBtn) {
      store.questions = store.questions.filter((q) => q.id !== delBtn.getAttribute("data-del-q"));
      saveTenantStore(store);
      renderAll();
      showToast("Soal dihapus.");
    }
  });

  document.getElementById("btn-open-sidebar").addEventListener("click", () => setSidebarOpen(true));
  document.getElementById("btn-close-sidebar").addEventListener("click", () => setSidebarOpen(false));
  document.getElementById("sidebar-backdrop").addEventListener("click", () => setSidebarOpen(false));
  document.getElementById("q-filter-cat").addEventListener("change", renderAll);

  document.getElementById("btn-open-exam-modal").addEventListener("click", () => {
    document.getElementById("exam-modal").classList.remove("hidden");
  });
  document.getElementById("btn-open-q-modal").addEventListener("click", () => {
    document.getElementById("question-modal").classList.remove("hidden");
  });

  document.getElementById("exam-form").addEventListener("submit", (e) => {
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
    saveTenantStore(store);
    document.getElementById("exam-modal").classList.add("hidden");
    e.target.reset();
    renderAll();
    showToast("Sesi ujian & token baru dibuat!");
  });

  document.getElementById("question-form").addEventListener("submit", (e) => {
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
      explanation: document.getElementById("q-exp").value.trim()
    });
    saveTenantStore(store);
    document.getElementById("question-modal").classList.add("hidden");
    e.target.reset();
    renderAll();
    showToast("Soal ditambahkan ke bank soal!");
  });

  document.getElementById("branding-form").addEventListener("submit", (e) => {
    e.preventDefault();
    store.branding.name = document.getElementById("set-name").value.trim() || store.branding.name;
    store.branding.subtitle = document.getElementById("set-sub").value.trim() || store.branding.subtitle;
    store.branding.primaryColor = document.getElementById("set-primary").value;
    store.branding.navyColor = document.getElementById("set-navy").value;
    const newPass = document.getElementById("set-pass").value.trim();
    if (newPass) store.branding.adminPassword = newPass;
    saveTenantStore(store);
    document.getElementById("set-pass").value = "";
    renderAll();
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

  document.getElementById("btn-clear-results").addEventListener("click", () => {
    store.submissions = [];
    saveTenantStore(store);
    renderAll();
    showToast("Rekap hasil dikosongkan.");
  });

  // Live sync saat tab siswa menyelesaikan ujian
  window.addEventListener("storage", () => renderAll());
}

init();

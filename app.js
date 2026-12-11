import {
  BRAND_CONFIG,
  NAV_PAGES,
  FEATURES,
  DEPLOYMENT_STEPS,
  PACKAGE_CLASSES,
  ALL_PACKAGES,
  FAQS,
  DEMO_QUESTIONS,
  recommendPackageForParticipants,
  calculateExamScore,
  buildWhatsAppUrl
} from "./data.js";
import {
  ASSISTANT_INFO,
  INITIAL_QUICK_REPLIES,
  createInitialChatContext,
  getBotResponse,
  buildChatWhatsAppUrl
} from "./chatKnowledge.js";

const STORAGE_KEY = "wadiweb_cat_demo_state_v1";
const CHAT_STORAGE_KEY = "wadiweb_cat_derema_v3";
const OPTION_LETTERS = ["A", "B", "C", "D", "E"];
const VALID_PAGE_IDS = NAV_PAGES.map((p) => p.id);
const MAX_VIOLATIONS = BRAND_CONFIG.maxExamViolations || 3;

let activePageId = "beranda";
let currentClassId = "profesional"; // Default: Paket Profesional (Populer)
let currentRamKey = "4gb";          // Default: 4 GB RAM

// ponytail: client-side Web Strict Mode; upgrade ke Safe Exam Browser (SEB) / Exambro APK untuk hard-lock OS 100%
const state = {
  participantName: "PESERTA-DEMO-001 (Tamu Bimbel)",
  currentIndex: 0,
  answers: {},
  doubts: {},
  remainingSeconds: BRAND_CONFIG.demoDurationMinutes * 60,
  timerInterval: null,
  tabViolations: 0,
  lastViolationAt: 0,
  isExamActive: false,
  isLocked: false
};

/* =========================================================
   MULTI-PAGE VIEW ROUTER (PER NAVBAR PER HALAMAN)
   ========================================================= */
function resolvePageFromHash() {
  const raw = (window.location.hash || "").replace(/^#/, "").trim().toLowerCase();
  return VALID_PAGE_IDS.includes(raw) ? raw : "beranda";
}

function setMobileNavOpen(open) {
  const navLinks = document.getElementById("main-nav-links");
  const toggleBtn = document.getElementById("nav-mobile-toggle");
  const backdrop = document.getElementById("nav-backdrop");
  if (!navLinks || !toggleBtn || !backdrop) return;

  navLinks.classList.toggle("open", open);
  toggleBtn.classList.toggle("open", open);
  toggleBtn.setAttribute("aria-expanded", String(open));
  backdrop.classList.toggle("hidden", !open);
  document.body.classList.toggle("nav-drawer-open", open);
}

function navigateToPage(pageId, options = { updateHash: true }) {
  const targetId = VALID_PAGE_IDS.includes(pageId) ? pageId : "beranda";
  activePageId = targetId;

  // Tampilkan hanya halaman yang dipilih
  document.querySelectorAll(".page-view").forEach((view) => {
    const isMatch = view.getAttribute("data-page") === targetId;
    view.classList.toggle("hidden", !isMatch);
    view.classList.toggle("active", isMatch);
  });

  // Update active state di navbar
  document.querySelectorAll("[data-nav-page]").forEach((link) => {
    const isMatch = link.getAttribute("data-nav-page") === targetId;
    if (link.classList.contains("nav-item") || link.classList.contains("nav-cta")) {
      link.classList.toggle("active", isMatch);
      if (isMatch) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  });

  // Update judul tab browser
  const pageMeta = NAV_PAGES.find((p) => p.id === targetId);
  if (pageMeta) {
    document.title = pageMeta.title;
  }

  // Sinkronkan URL hash agar tombol Back/Forward dan deep-link bekerja
  if (options.updateHash && window.location.hash !== `#${targetId}`) {
    window.history.pushState(null, "", `#${targetId}`);
  }

  setMobileNavOpen(false);
  window.scrollTo({ top: 0, behavior: "instant" });
}

function initRouter() {
  document.addEventListener("click", (e) => {
    const navTrigger = e.target.closest("[data-nav-page]");
    if (!navTrigger) return;
    // Biarkan tautan bertarget _blank (seperti Demo CAT) terbuka alami di tab baru
    if (navTrigger.getAttribute("target") === "_blank") {
      setMobileNavOpen(false);
      return;
    }
    e.preventDefault();
    const targetPage = navTrigger.getAttribute("data-nav-page");
    const preselectClass = navTrigger.getAttribute("data-select-class");
    if (preselectClass) {
      currentClassId = preselectClass;
      renderPricingStudio();
    }
    navigateToPage(targetPage, { updateHash: true });
  });

  window.addEventListener("hashchange", () => {
    navigateToPage(resolvePageFromHash(), { updateHash: false });
  });

  const mobileToggle = document.getElementById("nav-mobile-toggle");
  const backdrop = document.getElementById("nav-backdrop");
  if (mobileToggle) {
    mobileToggle.addEventListener("click", () => {
      const isOpen = document.getElementById("main-nav-links").classList.contains("open");
      setMobileNavOpen(!isOpen);
    });
  }
  if (backdrop) {
    backdrop.addEventListener("click", () => setMobileNavOpen(false));
  }
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setMobileNavOpen(false);
  });

  navigateToPage(resolvePageFromHash(), { updateHash: false });
}

/* =========================================================
   SESSION STORAGE HELPERS (DEMO CAT)
   ========================================================= */
function saveSessionState() {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        participantName: state.participantName,
        currentIndex: state.currentIndex,
        answers: state.answers,
        doubts: state.doubts,
        remainingSeconds: state.remainingSeconds,
        tabViolations: state.tabViolations
      })
    );
  } catch {
    // Abaikan jika private mode memblokir storage
  }
}

function loadSessionState() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      state.participantName = parsed.participantName || state.participantName;
      state.currentIndex = Number.isInteger(parsed.currentIndex) ? parsed.currentIndex : 0;
      state.answers = parsed.answers || {};
      state.doubts = parsed.doubts || {};
      state.remainingSeconds =
        typeof parsed.remainingSeconds === "number" && parsed.remainingSeconds > 0
          ? parsed.remainingSeconds
          : BRAND_CONFIG.demoDurationMinutes * 60;
      state.tabViolations = Number.isInteger(parsed.tabViolations) ? parsed.tabViolations : 0;
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function clearSessionState() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // noop
  }
}

/* =========================================================
   RENDER HOME, KEUNGGULAN, PRICING STUDIO, FAQ & ORDER
   ========================================================= */
function renderHomeClassesPreview() {
  const container = document.getElementById("home-classes-grid");
  if (!container) return;

  container.innerHTML = PACKAGE_CLASSES.map((cls) => `
    <article class="home-class-card theme-${cls.accentTheme} ${cls.popular ? "is-popular" : ""}">
      <div>
        <div class="home-class-top">
          <span class="class-pill theme-${cls.accentTheme}">${cls.badge}</span>
          <span class="infra-tag">${cls.infraName}</span>
        </div>
        <h3>${cls.name}</h3>
        <p class="home-class-desc">${cls.tagline}</p>
        <div class="home-class-meta">
          <div>
            <small>Kapasitas Aktif</small>
            <strong>${cls.maxRangeLabel}</strong>
          </div>
          <div>
            <small>Mulai Dari</small>
            <strong class="home-class-price">${cls.startPrice}<span>/bln</span></strong>
          </div>
        </div>
        <ul class="home-class-specs-list">
          ${cls.specs.map((s) => `<li><strong>${s.shortLabel}</strong> (${s.cpu}) — Maks. <strong>${s.maxActive} aktif</strong></li>`).join("")}
        </ul>
      </div>
      <a
        href="#paket-harga"
        class="btn ${cls.popular ? "btn-primary" : "btn-outline"} btn-block"
        data-nav-page="paket-harga"
        data-select-class="${cls.id}"
      >
        Lihat Detail ${cls.shortName} →
      </a>
    </article>
  `).join("");
}

function selectPackageAndOpenOrder(pkgId) {
  const orderSelect = document.getElementById("order-package");
  if (orderSelect && ALL_PACKAGES.some((p) => p.id === pkgId)) {
    orderSelect.value = pkgId;
    updateOrderPreview();
  }
  navigateToPage("pesan", { updateHash: true });
  const nameInput = document.getElementById("order-name");
  if (nameInput) nameInput.focus();
}

function renderPricingStudio() {
  const activeClass = PACKAGE_CLASSES.find((c) => c.id === currentClassId) || PACKAGE_CLASSES[1];
  const activeSpec = activeClass.specs.find((s) => s.ramKey === currentRamKey) || activeClass.specs[1];
  currentClassId = activeClass.id;
  currentRamKey = activeSpec.ramKey;

  // 1. Render 3 Class Tabs (Kere Hore / Profesional / Exclusive)
  const classSwitcher = document.getElementById("class-tab-switcher");
  if (classSwitcher) {
    classSwitcher.innerHTML = PACKAGE_CLASSES.map((cls) => {
      const isSelected = cls.id === activeClass.id;
      return `
        <button
          type="button"
          class="class-tab-btn theme-${cls.accentTheme} ${isSelected ? "active" : ""} ${cls.popular ? "is-popular" : ""}"
          data-class-id="${cls.id}"
          role="tab"
          aria-selected="${isSelected}"
        >
          ${cls.popular ? `<span class="tab-badge">Paling Populer</span>` : `<span class="tab-badge subtle">${cls.badge}</span>`}
          <span class="class-tab-title">${cls.name}</span>
          <span class="class-tab-infra">${cls.infraName}</span>
          <span class="class-tab-meta">${cls.maxRangeLabel} • Mulai ${cls.startPrice}/bln</span>
        </button>
      `;
    }).join("");

    classSwitcher.querySelectorAll(".class-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentClassId = btn.getAttribute("data-class-id");
        renderPricingStudio();
      });
    });
  }

  // 2. Render 3 Spec RAM Tabs (2GB / 4GB / 8GB) untuk kelas aktif
  const specSwitcher = document.getElementById("spec-tab-switcher");
  if (specSwitcher) {
    specSwitcher.innerHTML = activeClass.specs.map((spec) => {
      const isSelected = spec.ramKey === activeSpec.ramKey;
      return `
        <button
          type="button"
          class="spec-tab-btn ${isSelected ? "active" : ""}"
          data-ram-key="${spec.ramKey}"
          role="tab"
          aria-selected="${isSelected}"
        >
          ${spec.popularSpec ? `<span class="tab-badge">Rekomendasi</span>` : ""}
          <span class="tab-title">${spec.shortLabel}</span>
          <span class="tab-subtitle">${spec.cpu} • ${spec.storage}</span>
          <span class="tab-limit">Maks. ${spec.maxActive} Peserta Aktif</span>
        </button>
      `;
    }).join("");

    specSwitcher.querySelectorAll(".spec-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentRamKey = btn.getAttribute("data-ram-key");
        renderPricingStudio();
      });
    });
  }

  // 3. Update Summary Banner
  const classBadgeEl = document.getElementById("tier-class-badge");
  const infraBadgeEl = document.getElementById("tier-infra-badge");
  const nameLabelEl = document.getElementById("tier-name-label");
  const limitLabelEl = document.getElementById("tier-limit-label");
  const allinNoteEl = document.getElementById("tier-allin-note");

  if (classBadgeEl) classBadgeEl.textContent = `${activeClass.name} (${activeClass.badge})`;
  if (infraBadgeEl) infraBadgeEl.textContent = `${activeClass.infraName} • ${activeClass.datacenter}`;
  if (nameLabelEl) nameLabelEl.textContent = `${activeSpec.name} — ${activeSpec.specs}`;
  if (limitLabelEl) {
    limitLabelEl.innerHTML = `Kapasitas aman: <strong>${activeSpec.limitLabel}</strong> (${activeSpec.extraLimit}) • ${activeClass.tagline}`;
  }
  if (allinNoteEl) {
    allinNoteEl.textContent = `${activeClass.infraName} + Lisensi CAT + Setup`;
  }

  // 4. Render 4 Tenor Cards (1 Bln, 3 Bln, 6 Bln, 1 Thn)
  const pricingGrid = document.getElementById("pricing-grid");
  if (pricingGrid) {
    pricingGrid.innerHTML = activeSpec.durations.map((dur) => `
      <article class="price-card ${dur.popular ? "popular" : ""} theme-${activeClass.accentTheme}">
        <div>
          <div class="price-badge-row">
            <span class="price-badge">${dur.popular ? "Paling Laris" : `Tenor ${dur.duration}`}</span>
            ${dur.savingsBadge ? `<span class="savings-chip">${dur.savingsBadge}</span>` : ""}
          </div>
          <h3>${activeClass.shortName} ${activeSpec.shortLabel} — ${dur.duration}</h3>
          <p class="price-target">${activeSpec.limitLabel}</p>

          <div class="price-strike-wrap">
            <span class="text-strike">${dur.originalPrice}</span>
          </div>
          <div class="price-value">
            ${dur.price}
            <small>/ ${dur.duration.toLowerCase()} (setara ${dur.perMonth}/bln)</small>
          </div>

          <div class="savings-desc-box">
            ✓ ${dur.savingsDesc}
          </div>

          <div class="price-spec-pill">
            <strong>${activeClass.infraName}:</strong> ${activeSpec.shortSpec}
          </div>

          <ul class="price-features">
            ${dur.features.map((feat) => `<li>✓ ${feat}</li>`).join("")}
          </ul>
        </div>

        <button
          type="button"
          class="btn ${dur.popular ? "btn-primary" : "btn-outline"} btn-block btn-select-pkg"
          data-pkg-id="${dur.id}"
        >
          Pilih Paket ${dur.duration} →
        </button>
      </article>
    `).join("");

    pricingGrid.querySelectorAll(".btn-select-pkg").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectPackageAndOpenOrder(btn.getAttribute("data-pkg-id"));
      });
    });
  }
}

function renderFullMatrixTable() {
  const tbody = document.getElementById("matrix-table-body");
  if (!tbody) return;

  tbody.innerHTML = PACKAGE_CLASSES.flatMap((cls) =>
    cls.specs.map((spec) => {
      const d1 = spec.durations.find((d) => d.durKey === "1bln");
      const d3 = spec.durations.find((d) => d.durKey === "3bln");
      const d6 = spec.durations.find((d) => d.durKey === "6bln");
      const d1y = spec.durations.find((d) => d.durKey === "1thn");
      return `
        <tr class="${cls.popular ? "row-popular" : ""}">
          <td>
            <strong>${cls.shortName}</strong> ${cls.popular ? `<span class="badge-mini">Populer</span>` : ""}
            <small class="table-sub-infra">${cls.infraName}</small>
          </td>
          <td>
            <strong>${spec.shortLabel}</strong>
            <small class="table-sub-infra">${spec.cpu} • ${spec.storage}</small>
          </td>
          <td><span class="spec-tag ${cls.popular ? "popular" : ""}">Maks. ${spec.maxActive} Aktif</span></td>
          <td><strong>${d1.price}</strong></td>
          <td><strong>${d3.price}</strong></td>
          <td><strong>${d6.price}</strong></td>
          <td><strong>${d1y.price}</strong><small class="savings-text"> ${d1y.savingsBadge}</small></td>
          <td>
            <button type="button" class="btn btn-sm btn-outline btn-matrix-pick" data-pkg-id="${d1.id}">
              Pilih
            </button>
          </td>
        </tr>
      `;
    })
  ).join("");

  tbody.querySelectorAll(".btn-matrix-pick").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectPackageAndOpenOrder(btn.getAttribute("data-pkg-id"));
    });
  });
}

function renderStaticContent() {
  renderHomeClassesPreview();

  const featuresGrid = document.getElementById("features-grid");
  if (featuresGrid) {
    featuresGrid.innerHTML = FEATURES.map(
      (f) => `
        <article class="feature-card">
          <div class="feature-card-top">
            <span class="feature-icon" aria-hidden="true">${f.icon}</span>
            <span class="feature-badge">${f.badge}</span>
          </div>
          <h3>${f.title}</h3>
          <p>${f.desc}</p>
        </article>
      `
    ).join("");
  }

  const stepsGrid = document.getElementById("deployment-steps-grid");
  if (stepsGrid) {
    stepsGrid.innerHTML = DEPLOYMENT_STEPS.map(
      (s) => `
        <article class="step-card">
          <span class="step-card-num">${s.step}</span>
          <h3>${s.title}</h3>
          <p>${s.desc}</p>
        </article>
      `
    ).join("");
  }

  renderPricingStudio();
  renderFullMatrixTable();

  const faqList = document.getElementById("faq-list");
  if (faqList) {
    faqList.innerHTML = FAQS.map(
      (item, idx) => `
        <details class="faq-item" ${idx === 0 ? "open" : ""}>
          <summary>${item.q}</summary>
          <p>${item.a}</p>
        </details>
      `
    ).join("");
  }

  // Grouped select options per kelas paket
  const orderSelect = document.getElementById("order-package");
  if (orderSelect) {
    orderSelect.innerHTML = PACKAGE_CLASSES.map(
      (cls) => `
        <optgroup label="${cls.name} — ${cls.infraName}${cls.popular ? " (Populer)" : ""}">
          ${cls.specs
            .flatMap((spec) =>
              spec.durations.map(
                (dur) =>
                  `<option value="${dur.id}" ${dur.id === "profesional-2gb-1bln" ? "selected" : ""}>${cls.shortName} ${spec.shortLabel} (${dur.duration}) — ${dur.price} [${spec.limitLabel}]</option>`
              )
            )
            .join("")}
        </optgroup>
      `
    ).join("");
  }
}

/* =========================================================
   SIMULATOR CAT LOGIC
   ========================================================= */
function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function syncTimerDisplays() {
  const formatted = formatTime(state.remainingSeconds);
  const timerEl = document.getElementById("cat-timer");
  if (timerEl) timerEl.textContent = formatted;
  const lockTimerEl = document.getElementById("lock-overlay-timer");
  if (lockTimerEl) lockTimerEl.textContent = formatted;
}

function startTimer() {
  stopTimer();
  syncTimerDisplays();

  state.timerInterval = setInterval(() => {
    state.remainingSeconds -= 1;
    saveSessionState();
    if (state.remainingSeconds <= 0) {
      state.remainingSeconds = 0;
      syncTimerDisplays();
      finishExam(true, "timeout");
      return;
    }
    syncTimerDisplays();
  }, 1000);
}

function stopTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function renderQuestion() {
  const q = DEMO_QUESTIONS[state.currentIndex];
  if (!q) return;

  document.getElementById("cat-q-number").textContent = `Soal No. ${state.currentIndex + 1} dari ${DEMO_QUESTIONS.length}`;
  document.getElementById("cat-q-category").textContent = q.category;
  document.getElementById("cat-q-text").textContent = q.question;

  const selectedIdx = state.answers[q.id];
  const optionsContainer = document.getElementById("cat-options-list");
  optionsContainer.innerHTML = q.options
    .map((optText, idx) => {
      const isSelected = selectedIdx === idx;
      return `
        <button type="button" class="cat-option-btn ${isSelected ? "selected" : ""}" data-opt-idx="${idx}" role="radio" aria-checked="${isSelected}">
          <span class="opt-letter">${OPTION_LETTERS[idx] || idx + 1}</span>
          <span>${optText}</span>
        </button>
      `;
    })
    .join("");

  optionsContainer.querySelectorAll(".cat-option-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = Number(btn.getAttribute("data-opt-idx"));
      state.answers[q.id] = chosen;
      saveSessionState();
      renderQuestion();
      renderNavGrid();
    });
  });

  const doubtCheckbox = document.getElementById("chk-doubt");
  doubtCheckbox.checked = Boolean(state.doubts[q.id]);

  document.getElementById("btn-prev-q").disabled = state.currentIndex === 0;
  const nextBtn = document.getElementById("btn-next-q");
  nextBtn.textContent = state.currentIndex === DEMO_QUESTIONS.length - 1 ? "Ke Soal Awal ↺" : "Selanjutnya →";
}

function renderNavGrid() {
  const navGrid = document.getElementById("cat-nav-grid");
  let answeredCount = 0;

  navGrid.innerHTML = DEMO_QUESTIONS.map((q, idx) => {
    const hasAnswer = typeof state.answers[q.id] === "number";
    if (hasAnswer) answeredCount += 1;
    const isDoubt = Boolean(state.doubts[q.id]);
    const isActive = idx === state.currentIndex;

    let statusClass = "";
    if (isDoubt) statusClass = "doubt";
    else if (hasAnswer) statusClass = "answered";

    return `
      <button type="button" class="nav-num-btn ${statusClass} ${isActive ? "active" : ""}" data-q-idx="${idx}">
        ${idx + 1}
      </button>
    `;
  }).join("");

  navGrid.querySelectorAll(".nav-num-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.currentIndex = Number(btn.getAttribute("data-q-idx"));
      saveSessionState();
      renderQuestion();
      renderNavGrid();
    });
  });

  document.getElementById("cat-progress-summary").textContent = `Terjawab: ${answeredCount} / ${DEMO_QUESTIONS.length} soal`;
}

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

async function enterExamFullscreen() {
  const root = document.documentElement;
  try {
    if (isFullscreenActive()) return true;
    if (root.requestFullscreen) {
      await root.requestFullscreen();
      return true;
    }
    if (root.webkitRequestFullscreen) {
      root.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Beberapa browser mobile (iOS Safari) tidak mendukung Fullscreen API penuh
  }
  return false;
}

function exitExamFullscreen() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  } catch {
    // noop
  }
}

function setExamLocked(locked, reasonText = "") {
  state.isLocked = locked;
  const overlay = document.getElementById("exam-lock-overlay");
  const workspace = document.querySelector(".cat-workspace");
  if (overlay) overlay.classList.toggle("hidden", !locked);
  if (workspace) workspace.classList.toggle("exam-blurred", locked);

  if (locked) {
    const pill = document.getElementById("lock-violation-pill");
    if (pill) pill.textContent = `PELANGGARAN ${state.tabViolations} / ${MAX_VIOLATIONS}`;
    const reasonEl = document.getElementById("lock-overlay-reason");
    if (reasonEl && reasonText) reasonEl.textContent = reasonText;
    syncTimerDisplays();
  }
}

function recordViolation(reasonText = "Anda terdeteksi berpindah tab atau keluar dari jendela ujian.") {
  if (!state.isExamActive || activePageId !== "demo-cat") return;
  // Cegah double-count saat event fullscreenchange + blur + visibilitychange terpicu bersamaan
  const now = Date.now();
  if (now - state.lastViolationAt < 800) return;
  state.lastViolationAt = now;

  state.tabViolations += 1;
  saveSessionState();

  const indicator = document.getElementById("cat-security-indicator");
  if (indicator) indicator.classList.add("violated");
  const badge = document.getElementById("violation-count-badge");
  if (badge) badge.textContent = `${state.tabViolations} / ${MAX_VIOLATIONS} Pelanggaran`;
  const alertCount = document.getElementById("alert-violation-count");
  if (alertCount) alertCount.textContent = String(state.tabViolations);
  const alertBanner = document.getElementById("exam-violation-alert");
  if (alertBanner) alertBanner.classList.remove("hidden");

  if (state.tabViolations >= MAX_VIOLATIONS) {
    setExamLocked(false);
    finishExam(true, "violation_limit");
    return;
  }

  setExamLocked(true, reasonText);
}

function attachSecurityListeners() {
  const zone = document.getElementById("cat-exam-selectable-zone");
  if (zone) zone.classList.add("anti-cheat-locked");
  document.body.classList.add("exam-strict-mode");

  window.addEventListener("blur", onWindowBlur);
  document.addEventListener("visibilitychange", onVisibilityChange);
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  window.addEventListener("beforeunload", onBeforeUnload);
  window.addEventListener("contextmenu", onPreventDefault);
  window.addEventListener("copy", onPreventDefault);
  window.addEventListener("cut", onPreventDefault);
  window.addEventListener("paste", onPreventDefault);
  window.addEventListener("keydown", onExamKeydown);
}

function detachSecurityListeners() {
  const zone = document.getElementById("cat-exam-selectable-zone");
  if (zone) zone.classList.remove("anti-cheat-locked");
  document.body.classList.remove("exam-strict-mode");

  window.removeEventListener("blur", onWindowBlur);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  document.removeEventListener("fullscreenchange", onFullscreenChange);
  document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
  window.removeEventListener("beforeunload", onBeforeUnload);
  window.removeEventListener("contextmenu", onPreventDefault);
  window.removeEventListener("copy", onPreventDefault);
  window.removeEventListener("cut", onPreventDefault);
  window.removeEventListener("paste", onPreventDefault);
  window.removeEventListener("keydown", onExamKeydown);
}

function onBeforeUnload(e) {
  if (state.isExamActive) {
    e.preventDefault();
    e.returnValue = "";
  }
}

function onFullscreenChange() {
  if (state.isExamActive && activePageId === "demo-cat" && !isFullscreenActive()) {
    recordViolation("Anda keluar dari mode Fullscreen (Esc / Minimize). Kembali ke Fullscreen untuk membuka soal.");
  }
}

function onPreventDefault(e) {
  if (state.isExamActive && activePageId === "demo-cat") {
    e.preventDefault();
  }
}

function onExamKeydown(e) {
  if (!state.isExamActive || activePageId !== "demo-cat") return;
  const key = e.key || "";
  if (
    (e.ctrlKey && ["c", "C", "v", "V", "x", "X", "u", "U", "p", "P", "s", "S"].includes(key)) ||
    key === "F12" ||
    key === "F11" ||
    key === "PrintScreen" ||
    (e.ctrlKey && e.shiftKey && ["I", "i", "J", "j", "C", "c"].includes(key))
  ) {
    e.preventDefault();
  }
}

function onWindowBlur() {
  if (state.isExamActive && activePageId === "demo-cat") {
    recordViolation("Jendela ujian kehilangan fokus (Alt+Tab / pindah aplikasi / minimize).");
  }
}

function onVisibilityChange() {
  if (state.isExamActive && activePageId === "demo-cat" && document.hidden) {
    recordViolation("Anda berpindah ke tab browser lain saat sesi ujian berlangsung.");
  }
}

function startExam(reset = true) {
  if (reset) {
    const customName = document.getElementById("demo-name-input").value.trim();
    state.participantName = customName || "PESERTA-DEMO-001 (Tamu Bimbel)";
    state.currentIndex = 0;
    state.answers = {};
    state.doubts = {};
    state.remainingSeconds = BRAND_CONFIG.demoDurationMinutes * 60;
    state.tabViolations = 0;
    state.lastViolationAt = 0;
    saveSessionState();
  }

  state.isExamActive = true;
  setExamLocked(false);
  attachSecurityListeners();
  enterExamFullscreen();

  const indicator = document.getElementById("cat-security-indicator");
  if (indicator) indicator.classList.toggle("violated", state.tabViolations > 0);
  const badge = document.getElementById("violation-count-badge");
  if (badge) badge.textContent = `${state.tabViolations} / ${MAX_VIOLATIONS} Pelanggaran`;
  const alertBanner = document.getElementById("exam-violation-alert");
  if (alertBanner) alertBanner.classList.add("hidden");

  document.getElementById("cat-active-user").textContent = `Peserta: ${state.participantName}`;
  document.getElementById("cat-screen-intro").classList.add("hidden");
  document.getElementById("cat-screen-result").classList.add("hidden");
  document.getElementById("cat-screen-exam").classList.remove("hidden");

  renderQuestion();
  renderNavGrid();
  startTimer();
}

function openSubmitConfirmModal() {
  const modal = document.getElementById("exam-submit-modal");
  if (!modal) {
    finishExam(true, "manual");
    return;
  }

  const answeredCount = Object.keys(state.answers).length;
  const doubtCount = Object.values(state.doubts).filter(Boolean).length;
  const unanswered = DEMO_QUESTIONS.length - answeredCount;

  const ansEl = document.getElementById("submit-count-answered");
  const doubtEl = document.getElementById("submit-count-doubt");
  const emptyEl = document.getElementById("submit-count-empty");
  const descEl = document.getElementById("submit-modal-desc");

  if (ansEl) ansEl.textContent = `${answeredCount} / ${DEMO_QUESTIONS.length}`;
  if (doubtEl) doubtEl.textContent = String(doubtCount);
  if (emptyEl) emptyEl.textContent = String(unanswered);
  if (descEl) {
    descEl.textContent =
      unanswered > 0
        ? `Masih ada ${unanswered} soal yang belum dijawab. Yakin ingin mengakhiri simulasi dan melihat skor sekarang?`
        : "Semua soal sudah dijawab. Yakin ingin mengumpulkan jawaban dan melihat skor hasil simulasi?";
  }

  modal.classList.remove("hidden");
}

function closeSubmitConfirmModal() {
  const modal = document.getElementById("exam-submit-modal");
  if (modal) modal.classList.add("hidden");
}

function finishExam(autoSubmitted = false, reason = "manual") {
  if (!autoSubmitted) {
    openSubmitConfirmModal();
    return;
  }

  closeSubmitConfirmModal();
  state.isExamActive = false;
  setExamLocked(false);
  detachSecurityListeners();
  exitExamFullscreen();
  stopTimer();
  clearSessionState();

  const report = calculateExamScore(DEMO_QUESTIONS, state.answers);

  document.getElementById("cat-screen-exam").classList.add("hidden");
  document.getElementById("cat-screen-result").classList.remove("hidden");

  const finishLabel =
    reason === "violation_limit"
      ? `AUTO-SUBMIT PAKSA (Batas ${MAX_VIOLATIONS}x Pelanggaran Tercapai)`
      : autoSubmitted
        ? "Otomatis (Waktu Habis)"
        : "Tepat Waktu";

  document.getElementById("result-subtitle").textContent = `Peserta: ${state.participantName} • Selesai: ${finishLabel}`;
  document.getElementById("result-score-value").textContent = report.score100;

  const badgeEl = document.getElementById("result-pass-badge");
  if (reason === "violation_limit") {
    badgeEl.textContent = "AUTO-SUBMIT PELANGGARAN";
    badgeEl.className = "pass-badge fail";
  } else {
    badgeEl.textContent = report.passed ? "MEMENUHI AMBANG LULUS" : "BELUM MEMENUHI AMBANG";
    badgeEl.className = `pass-badge ${report.passed ? "pass" : "fail"}`;
  }

  document.getElementById("stat-total").textContent = report.total;
  document.getElementById("stat-correct").textContent = report.correct;
  document.getElementById("stat-wrong").textContent = report.wrong;
  document.getElementById("stat-empty").textContent = report.unanswered;

  const statViolations = document.getElementById("stat-violations");
  if (statViolations) {
    statViolations.textContent = `${state.tabViolations} kali`;
  }

  const reviewList = document.getElementById("result-review-list");
  reviewList.innerHTML = DEMO_QUESTIONS.map((q, idx) => {
    const userAns = state.answers[q.id];
    const isAnswered = typeof userAns === "number";
    const isCorrect = isAnswered && userAns === q.answerIndex;
    const userLabel = isAnswered ? `${OPTION_LETTERS[userAns]}. ${q.options[userAns]}` : "Tidak dijawab";
    const correctLabel = `${OPTION_LETTERS[q.answerIndex]}. ${q.options[q.answerIndex]}`;

    return `
      <article class="review-item">
        <div class="review-item-head">
          <strong>Soal ${idx + 1} (${q.category})</strong>
          <span class="review-status ${isCorrect ? "ok" : "err"}">${isCorrect ? "✓ Benar" : "✗ Salah / Kosong"}</span>
        </div>
        <p>${q.question}</p>
        <div class="review-exp">
          <div><strong>Jawaban Anda:</strong> ${userLabel}</div>
          <div><strong>Kunci Jawaban:</strong> ${correctLabel}</div>
          <div><strong>Pembahasan:</strong> ${q.explanation}</div>
        </div>
      </article>
    `;
  }).join("");
}

/* =========================================================
   ORDER FORM + LIVE PARTICIPANT RECOMMENDER
   ========================================================= */
function updateOrderPreview() {
  const pkgId = document.getElementById("order-package").value;
  const pkg = ALL_PACKAGES.find((p) => p.id === pkgId) || ALL_PACKAGES[0];
  const name = document.getElementById("order-name").value.trim() || "(Nama Bimbel / Sekolah)";
  const countStr = document.getElementById("order-participants").value.trim();
  const count = countStr || "-";

  const previewEl = document.getElementById("order-summary-preview");
  previewEl.innerHTML = `
    <strong>Ringkasan Pesanan:</strong> ${pkg.fullName} (${pkg.infraName} • ${pkg.limitLabel}) untuk <strong>${name}</strong> • Estimasi <strong>${count} siswa aktif</strong>.
  `;

  // Auto-recommend helper bila angka peserta diisi
  const recBox = document.getElementById("order-auto-recommend");
  if (!recBox) return;
  const rec = recommendPackageForParticipants(Number(countStr));
  if (!rec) {
    recBox.classList.add("hidden");
    return;
  }

  const proPkg = rec.recommended.durations[0];
  const budgetPkg = rec.budget.durations[0];
  recBox.classList.remove("hidden");
  recBox.innerHTML = `
    <div class="rec-header">Rekomendasi untuk <strong>${countStr} peserta aktif</strong>:</div>
    <div class="rec-chips">
      <button type="button" class="rec-chip primary" data-rec-pkg="${proPkg.id}">
        ⭐ ${rec.recommended.className.replace("Paket ", "")} ${rec.recommended.shortLabel} (${proPkg.price}/bln • Maks. ${rec.recommended.maxActive})
      </button>
      <button type="button" class="rec-chip" data-rec-pkg="${budgetPkg.id}">
        Hemat: ${rec.budget.className.replace("Paket ", "")} ${rec.budget.shortLabel} (${budgetPkg.price}/bln • Maks. ${rec.budget.maxActive})
      </button>
    </div>
  `;

  recBox.querySelectorAll("[data-rec-pkg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("order-package").value = btn.getAttribute("data-rec-pkg");
      updateOrderPreview();
    });
  });
}

function initEvents() {
  document.getElementById("btn-start-cat").addEventListener("click", () => startExam(true));

  document.getElementById("btn-prev-q").addEventListener("click", () => {
    if (state.currentIndex > 0) {
      state.currentIndex -= 1;
      saveSessionState();
      renderQuestion();
      renderNavGrid();
    }
  });

  document.getElementById("btn-next-q").addEventListener("click", () => {
    state.currentIndex = (state.currentIndex + 1) % DEMO_QUESTIONS.length;
    saveSessionState();
    renderQuestion();
    renderNavGrid();
  });

  document.getElementById("chk-doubt").addEventListener("change", (e) => {
    const q = DEMO_QUESTIONS[state.currentIndex];
    state.doubts[q.id] = e.target.checked;
    saveSessionState();
    renderNavGrid();
  });

  document.getElementById("btn-reset-answer").addEventListener("click", () => {
    const q = DEMO_QUESTIONS[state.currentIndex];
    delete state.answers[q.id];
    delete state.doubts[q.id];
    saveSessionState();
    renderQuestion();
    renderNavGrid();
  });

  document.getElementById("btn-finish-cat").addEventListener("click", () => openSubmitConfirmModal());

  const cancelSubmitBtn = document.getElementById("btn-cancel-submit");
  if (cancelSubmitBtn) {
    cancelSubmitBtn.addEventListener("click", () => closeSubmitConfirmModal());
  }
  const confirmSubmitBtn = document.getElementById("btn-confirm-submit");
  if (confirmSubmitBtn) {
    confirmSubmitBtn.addEventListener("click", () => finishExam(true, "manual"));
  }

  const dismissAlertBtn = document.getElementById("btn-dismiss-alert");
  if (dismissAlertBtn) {
    dismissAlertBtn.addEventListener("click", () => {
      const alertBanner = document.getElementById("exam-violation-alert");
      if (alertBanner) alertBanner.classList.add("hidden");
    });
  }

  const resumeFsBtn = document.getElementById("btn-resume-fullscreen");
  if (resumeFsBtn) {
    resumeFsBtn.addEventListener("click", async () => {
      await enterExamFullscreen();
      setExamLocked(false);
    });
  }

  document.getElementById("btn-retry-cat").addEventListener("click", () => {
    state.isExamActive = false;
    detachSecurityListeners();
    clearSessionState();
    document.getElementById("cat-screen-result").classList.add("hidden");
    document.getElementById("cat-screen-intro").classList.remove("hidden");
  });

  ["order-package", "order-name", "order-participants", "order-notes"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateOrderPreview);
  });

  document.getElementById("order-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const pkgId = document.getElementById("order-package").value;
    const pkg = ALL_PACKAGES.find((p) => p.id === pkgId) || ALL_PACKAGES[0];
    const clientName = document.getElementById("order-name").value.trim();
    const participants = document.getElementById("order-participants").value.trim();
    const notes = document.getElementById("order-notes").value.trim();

    if (!clientName || !participants) {
      alert("Mohon lengkapi Nama Anda/Bimbel dan Estimasi Jumlah Peserta.");
      return;
    }

    const url = buildWhatsAppUrl(BRAND_CONFIG.whatsappNumber, {
      packageName: `${pkg.fullName} (${pkg.infraName} • ${pkg.limitLabel})`,
      clientName,
      participants,
      notes
    });

    window.open(url, "_blank", "noopener");
  });
}

/* =========================================================
   FLOATING SMART CHAT ASSISTANT "DEREMA"
   ========================================================= */
const WELCOME_MESSAGE =
  "Halo, saya **Derema** dari tim Wadiweb CAT. 👋\n" +
  "Siap membantu pemilihan kelas **Kere Hore (VPS Lite)**, **Profesional (Cloud Cirrus)**, atau **Exclusive (VPS Turbo)** di `cat.wadiweb.my.id`.\n\n" +
  "Silakan pilih topik cepat di bawah atau tulis jumlah peserta aktif bimbel Anda:";

function getTimestamp() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

const chatState = {
  isOpen: false,
  messages: [],
  quickReplies: [...INITIAL_QUICK_REPLIES],
  context: createInitialChatContext(),
  highlightWa: false
};

function saveChatState() {
  try {
    localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify({
        messages: chatState.messages,
        quickReplies: chatState.quickReplies,
        context: chatState.context,
        highlightWa: chatState.highlightWa
      })
    );
  } catch {
    // Abaikan jika storage penuh / diblokir
  }
}

function loadChatState() {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.messages) && parsed.messages.length > 0) {
      chatState.messages = parsed.messages;
      chatState.quickReplies = parsed.quickReplies || [...INITIAL_QUICK_REPLIES];
      chatState.context = parsed.context || createInitialChatContext();
      chatState.highlightWa = Boolean(parsed.highlightWa);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function formatChatMarkdown(text) {
  const escaped = String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>");
}

function renderChatUI() {
  const messagesEl = document.getElementById("chat-messages");
  messagesEl.innerHTML = chatState.messages
    .map((m) => {
      const isBot = m.sender === "bot";
      const timeStr = m.time || getTimestamp();

      const avatarMarkup = isBot
        ? `<img
             src="${ASSISTANT_INFO.avatarUrl}"
             alt="Derema"
             class="chat-msg-avatar"
             loading="lazy"
             onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-flex';"
           />
           <span class="chat-msg-avatar-fallback hidden">D</span>`
        : "";

      return `
        <div class="chat-msg-row ${isBot ? "bot" : "user"}">
          ${avatarMarkup}
          <div class="chat-bubble-wrap">
            <div class="chat-bubble">
              ${formatChatMarkdown(m.text)}
            </div>
            <span class="chat-msg-meta">${isBot ? "Derema • " : ""}${timeStr}</span>
          </div>
        </div>
      `;
    })
    .join("");
  messagesEl.scrollTop = messagesEl.scrollHeight;

  const quickRepliesEl = document.getElementById("chat-quick-replies");
  quickRepliesEl.innerHTML = (chatState.quickReplies || [])
    .map(
      (label) =>
        `<button type="button" class="quick-reply-chip" data-reply="${label}">${label}</button>`
    )
    .join("");

  quickRepliesEl.querySelectorAll(".quick-reply-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      handleUserChatMessage(chip.getAttribute("data-reply"));
    });
  });

  const ctx = chatState.context;
  const summaryParts = [];
  if (ctx.selectedPackage) summaryParts.push(`Paket: ${ctx.selectedPackage}`);
  if (ctx.bimbelName) summaryParts.push(`Bimbel: ${ctx.bimbelName}`);
  if (ctx.participants) summaryParts.push(`Kuota: ${ctx.participants}`);

  const summaryTextEl = document.getElementById("chat-summary-text");
  summaryTextEl.textContent =
    summaryParts.length > 0
      ? `Rangkuman Derema: ${summaryParts.join(" • ")}`
      : "Rangkuman obrolan Derema siap diteruskan ke WhatsApp.";

  const summaryBarEl = document.getElementById("chat-summary-bar");
  summaryBarEl.classList.toggle("highlight", Boolean(chatState.highlightWa));

  const waBtn = document.getElementById("chat-wa-btn");
  waBtn.href = buildChatWhatsAppUrl(BRAND_CONFIG.whatsappNumber, ctx);
}

function resetChatSession() {
  chatState.messages = [{ sender: "bot", text: WELCOME_MESSAGE, time: getTimestamp() }];
  chatState.quickReplies = [...INITIAL_QUICK_REPLIES];
  chatState.context = createInitialChatContext();
  chatState.highlightWa = false;
  saveChatState();
  renderChatUI();
}

function handleUserChatMessage(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return;

  chatState.messages.push({ sender: "user", text, time: getTimestamp() });
  renderChatUI();

  const typingEl = document.getElementById("chat-typing");
  typingEl.classList.remove("hidden");

  setTimeout(() => {
    const result = getBotResponse(text, chatState.context);
    typingEl.classList.add("hidden");

    chatState.context = result.updatedContext;
    chatState.quickReplies = result.quickReplies;
    chatState.highlightWa = Boolean(result.showWaCta);
    chatState.messages.push({ sender: "bot", text: result.reply, time: getTimestamp() });

    saveChatState();
    renderChatUI();

    if (result.action === "open_demo") {
      window.open("./#demo-cat", "_blank", "noopener");
    } else if (result.action === "open_pricing") {
      navigateToPage("paket-harga", { updateHash: true });
    } else if (result.action === "open_order") {
      navigateToPage("pesan", { updateHash: true });
    }
  }, 420);
}

function initChatWidget() {
  if (!loadChatState()) {
    resetChatSession();
  } else {
    renderChatUI();
  }

  const toggleBtn = document.getElementById("chat-toggle-btn");
  const closeBtn = document.getElementById("chat-close-btn");
  const resetBtn = document.getElementById("chat-reset-btn");
  const panelEl = document.getElementById("chat-panel");
  const badgeEl = document.getElementById("chat-notif-badge");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");

  function setChatOpen(open) {
    chatState.isOpen = open;
    panelEl.classList.toggle("hidden", !open);
    toggleBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      badgeEl.classList.add("hidden");
      renderChatUI();
      chatInput.focus();
    }
  }

  toggleBtn.addEventListener("click", () => setChatOpen(!chatState.isOpen));
  closeBtn.addEventListener("click", () => setChatOpen(false));
  resetBtn.addEventListener("click", () => resetChatSession());

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = chatInput.value.trim();
    if (!val) return;
    chatInput.value = "";
    handleUserChatMessage(val);
  });
}

function init() {
  renderStaticContent();
  document.getElementById("demo-total-q").textContent = `${DEMO_QUESTIONS.length} Soal Pilihan Ganda`;
  document.getElementById("demo-duration-label").textContent = `${BRAND_CONFIG.demoDurationMinutes} Menit`;
  initEvents();
  initChatWidget();
  updateOrderPreview();
  initRouter();

  if (loadSessionState() && Object.keys(state.answers).length > 0) {
    startExam(false);
  }
}

init();

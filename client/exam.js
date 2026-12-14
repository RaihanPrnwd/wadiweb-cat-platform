import {
  resolveTenantPreset,
  loadTenantStoreAsync,
  saveTenantStoreAsync,
  submitExamResultAsync,
  sendLiveHeartbeatAsync,
  subscribeTenantSync,
  prepareExamQuestions,
  scoreClientExam,
  validateExamAccessToken,
  DEFAULT_SCORING_CONFIG
} from "./sharedStore.js";

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];
let store = null;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildTableHtml(tableRows) {
  if (!Array.isArray(tableRows) || tableRows.length === 0) return "";
  return `<table class="q-data-table"><tbody>${tableRows
    .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

function formatPts(n) {
  const v = Number(n || 0);
  return v > 0 ? `+${v}` : String(v);
}

function detectDeviceLabel() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS X/i.test(ua)
          ? "macOS"
          : "Linux";
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua)
      ? "Chrome"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Safari\//i.test(ua)
          ? "Safari"
          : "Browser";
  return `${os} • ${browser}`;
}

const examState = {
  sessionId: "",
  activeExam: null,
  questions: [], // Soal yang sudah diacak urutan + opsi per peserta
  participantName: "",
  participantCode: "",
  deviceLabel: detectDeviceLabel(),
  currentIndex: 0,
  answers: {},
  doubts: {},
  remainingSeconds: 0,
  timerInterval: null,
  heartbeatInterval: null,
  violations: 0,
  violationLogs: [],
  isLocked: false,
  lastViolationAt: 0,
  isExamActive: false
};

function applyBranding() {
  if (!store) return;
  const b = store.branding;
  document.title = `${b.name} — Portal Ujian CAT Resmi`;
  document.documentElement.style.setProperty("--primary", b.primaryColor);
  document.documentElement.style.setProperty("--navy", b.navyColor);
  document.documentElement.style.setProperty("--accent", b.accentColor);

  const initials =
    b.shortName
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "CH";

  document.getElementById("brand-monogram").textContent = initials;
  document.getElementById("portal-brand-name").textContent = b.name;
  document.getElementById("portal-brand-sub").textContent = b.subtitle;
  document.getElementById("login-hero-title").textContent = `Ruang Ujian CAT ${b.name}`;
  document.getElementById("exam-topbar-brand").textContent = `${b.name.toUpperCase()} — CAT`;
  document.getElementById("res-title").textContent = `Hasil Ujian CAT ${b.name}`;
  document.getElementById("footer-brand-copy").innerHTML =
    `© 2026 ${b.name} — Powered by <a href="https://cat.wadiweb.my.id" target="_blank" rel="noopener">Wadiweb CAT</a>`;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function syncTimers() {
  const txt = formatTime(examState.remainingSeconds);
  document.getElementById("exam-timer").textContent = txt;
  document.getElementById("lock-overlay-timer").textContent = txt;
}

function stopTimer() {
  if (examState.timerInterval) {
    clearInterval(examState.timerInterval);
    examState.timerInterval = null;
  }
}

function startTimer() {
  stopTimer();
  syncTimers();
  examState.timerInterval = setInterval(() => {
    examState.remainingSeconds -= 1;
    if (examState.remainingSeconds <= 0) {
      examState.remainingSeconds = 0;
      syncTimers();
      finishExam("timeout");
      return;
    }
    syncTimers();
  }, 1000);
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

async function enterFullscreen() {
  try {
    if (isFullscreen()) return true;
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    }
    if (document.documentElement.webkitRequestFullscreen) {
      document.documentElement.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // fallback browser mobile
  }
  return false;
}

function exitFullscreen() {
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

function stopHeartbeat() {
  if (examState.heartbeatInterval) {
    clearInterval(examState.heartbeatInterval);
    examState.heartbeatInterval = null;
  }
}

function buildTelemetrySnapshot(overrideStatus = null) {
  const exam = examState.activeExam;
  const qs = examState.questions || [];
  const sc = exam?.scoring || DEFAULT_SCORING_CONFIG;
  const report = scoreClientExam(qs, examState.answers, sc, exam?.passingGrade ?? 0);
  const curQ = qs[examState.currentIndex] || null;
  const doubtCount = Object.values(examState.doubts).filter(Boolean).length;

  const questionStates = qs.map((q, idx) => {
    const ans = examState.answers[q.id];
    const hasAns = typeof ans === "number";
    const isDoubt = Boolean(examState.doubts[q.id]);
    return {
      num: idx + 1,
      state: isDoubt ? "doubt" : hasAns ? "answered" : "empty",
      isCurrent: idx === examState.currentIndex,
      isCorrect: hasAns ? ans === q.answerIndex : null
    };
  });

  return {
    sessionId: examState.sessionId,
    examId: exam?.id || "",
    examTitle: exam?.title || "Ujian CAT",
    participantName: examState.participantName,
    participantCode: examState.participantCode,
    device: examState.deviceLabel,
    status:
      overrideStatus ||
      (examState.isLocked ? "Terkunci (Pelanggaran)" : "Aktif Mengerjakan"),
    isLocked: examState.isLocked,
    currentIndex: examState.currentIndex,
    currentNumber: examState.currentIndex + 1,
    totalQuestions: qs.length,
    answeredCount: report.answered,
    doubtCount,
    emptyCount: report.unanswered,
    progressPct: qs.length > 0 ? Math.round((report.answered / qs.length) * 100) : 0,
    remainingSeconds: examState.remainingSeconds,
    violations: examState.violations,
    maxViolations: exam?.maxViolations || 3,
    violationLogs: examState.violationLogs.slice(-10),
    liveScore: report.totalScore,
    maxScore: report.maxScore,
    liveCorrect: report.correct,
    liveWrong: report.wrong,
    liveAccuracy: report.score100,
    questionStates,
    currentQuestion: curQ
      ? {
          number: examState.currentIndex + 1,
          category: curQ.category,
          text: String(curQ.question || "").slice(0, 320),
          options: (curQ.options || []).slice(0, 5),
          selectedIndex: typeof examState.answers[curQ.id] === "number" ? examState.answers[curQ.id] : null,
          answerIndex: curQ.answerIndex,
          hasImage: Boolean(curQ.imageDataUrl)
        }
      : null
  };
}

async function pushLiveHeartbeat(overrideStatus = null) {
  if (!examState.sessionId) return;
  const slug = store?.branding?.slug || resolveTenantPreset().slug;
  const resp = await sendLiveHeartbeatAsync(slug, buildTelemetrySnapshot(overrideStatus));
  if (!examState.isExamActive || !resp?.command) return;

  if (resp.command === "force_submit") {
    await finishExam("admin_force_submit");
  } else if (resp.command === "reset_violations") {
    examState.violations = 0;
    examState.violationLogs = [];
    document.getElementById("proctor-chip").classList.remove("violated");
    document.getElementById("proctor-count-badge").textContent = `0 / ${examState.activeExam?.maxViolations || 3}`;
    setExamLocked(false);
    pushLiveHeartbeat();
  } else if (resp.command === "unlock") {
    setExamLocked(false);
    pushLiveHeartbeat();
  }
}

function startHeartbeat() {
  stopHeartbeat();
  pushLiveHeartbeat();
  examState.heartbeatInterval = setInterval(() => {
    if (examState.isExamActive) pushLiveHeartbeat();
  }, 3000);
}

function setExamLocked(locked, reason = "") {
  examState.isLocked = locked;
  const overlay = document.getElementById("exam-lock-overlay");
  const ws = document.getElementById("exam-workspace");
  overlay.classList.toggle("hidden", !locked);
  ws.classList.toggle("exam-blurred", locked);
  if (locked) {
    const maxV = examState.activeExam?.maxViolations || 3;
    document.getElementById("lock-violation-pill").textContent = `PELANGGARAN ${examState.violations} / ${maxV}`;
    if (reason) document.getElementById("lock-reason").textContent = reason;
    syncTimers();
  }
}

function recordViolation(reason) {
  if (!examState.isExamActive || !examState.activeExam?.strictMode) return;
  const now = Date.now();
  if (now - examState.lastViolationAt < 800) return;
  examState.lastViolationAt = now;

  examState.violations += 1;
  examState.violationLogs.push({
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    reason
  });

  const maxV = examState.activeExam.maxViolations || 3;
  document.getElementById("proctor-chip").classList.add("violated");
  document.getElementById("proctor-count-badge").textContent = `${examState.violations} / ${maxV}`;

  if (examState.violations >= maxV) {
    setExamLocked(false);
    finishExam("violation_limit");
    return;
  }
  setExamLocked(true, reason);
  pushLiveHeartbeat("Terkunci (Pelanggaran)");
}

function onFullscreenChange() {
  if (examState.isExamActive && !isFullscreen()) {
    recordViolation("Anda keluar dari mode Fullscreen (Esc / Minimize). Kembali ke Fullscreen untuk melanjutkan.");
  }
}
function onBlur() {
  if (examState.isExamActive) recordViolation("Jendela ujian kehilangan fokus (Alt+Tab / pindah aplikasi).");
}
function onVisibility() {
  if (examState.isExamActive && document.hidden) recordViolation("Anda berpindah ke tab browser lain saat ujian berlangsung.");
}
function onPrevent(e) {
  if (examState.isExamActive) e.preventDefault();
}
function onKeydown(e) {
  if (!examState.isExamActive) return;
  const k = e.key || "";
  if (
    (e.ctrlKey && ["c", "C", "v", "V", "x", "X", "u", "U", "p", "P", "s", "S"].includes(k)) ||
    k === "F11" || k === "F12" || k === "PrintScreen" ||
    (e.ctrlKey && e.shiftKey && ["I", "i", "J", "j", "C", "c"].includes(k))
  ) {
    e.preventDefault();
  }
}
function onBeforeUnload(e) {
  if (examState.isExamActive) {
    e.preventDefault();
    e.returnValue = "";
  }
}

function attachStrictListeners() {
  document.body.classList.add("exam-strict-mode");
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("contextmenu", onPrevent);
  window.addEventListener("copy", onPrevent);
  window.addEventListener("cut", onPrevent);
  window.addEventListener("paste", onPrevent);
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("beforeunload", onBeforeUnload);
}

function detachStrictListeners() {
  document.body.classList.remove("exam-strict-mode");
  document.removeEventListener("fullscreenchange", onFullscreenChange);
  document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
  window.removeEventListener("blur", onBlur);
  document.removeEventListener("visibilitychange", onVisibility);
  window.removeEventListener("contextmenu", onPrevent);
  window.removeEventListener("copy", onPrevent);
  window.removeEventListener("cut", onPrevent);
  window.removeEventListener("paste", onPrevent);
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("beforeunload", onBeforeUnload);
}

function renderQuestion() {
  const qs = examState.questions;
  const q = qs[examState.currentIndex];
  if (!q) return;

  document.getElementById("q-number").textContent = `Soal No. ${examState.currentIndex + 1} dari ${qs.length}`;
  document.getElementById("q-category").textContent =
    q._groupTotal > 1
      ? `${q.category} • Grup No. ${q._groupStartNum}–${q._groupEndNum} (${q._groupPosition}/${q._groupTotal})`
      : q.category;

  const groupNoticeEl = document.getElementById("q-group-notice");
  if (groupNoticeEl) {
    if (q._groupTotal > 1) {
      groupNoticeEl.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
        <div>
          <strong>Pemberitahuan Soal Satu Bacaan (No. ${q._groupStartNum} – ${q._groupEndNum}):</strong>
          Soal nomor <strong>${q._groupStartNum} sampai ${q._groupEndNum}</strong> menggunakan satu wacana/pertanyaan dasar yang sama, hanya berbeda soal (<strong>Bagian ${q._groupPosition} dari ${q._groupTotal}</strong>).
        </div>
      `;
      groupNoticeEl.classList.remove("hidden");
    } else {
      groupNoticeEl.innerHTML = "";
      groupNoticeEl.classList.add("hidden");
    }
  }

  document.getElementById("q-text").textContent = q.question;

  const tableSlot = document.getElementById("q-table-slot");
  if (q.tableRows && q.tableRows.length > 0) {
    tableSlot.innerHTML = buildTableHtml(q.tableRows);
    tableSlot.classList.remove("hidden");
  } else {
    tableSlot.innerHTML = "";
    tableSlot.classList.add("hidden");
  }

  const imgSlot = document.getElementById("q-image-slot");
  if (q.imageDataUrl) {
    imgSlot.innerHTML = `<img src="${q.imageDataUrl}" alt="Gambar Soal No. ${examState.currentIndex + 1}" class="q-image" draggable="false" />`;
    imgSlot.classList.remove("hidden");
  } else {
    imgSlot.innerHTML = "";
    imgSlot.classList.add("hidden");
  }

  const chosen = examState.answers[q.id];
  const optList = document.getElementById("q-options");
  optList.innerHTML = q.options
    .map(
      (text, idx) => `
        <button type="button" class="opt-btn ${chosen === idx ? "selected" : ""}" data-opt="${idx}" role="radio" aria-checked="${chosen === idx}">
          <span class="opt-letter">${OPTION_LETTERS[idx] || idx + 1}</span>
          <span>${escapeHtml(text)}</span>
        </button>
      `
    )
    .join("");

  optList.querySelectorAll(".opt-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      examState.answers[q.id] = Number(btn.getAttribute("data-opt"));
      renderQuestion();
      renderNavGrid();
      pushLiveHeartbeat();
    });
  });

  document.getElementById("chk-doubt").checked = Boolean(examState.doubts[q.id]);
  document.getElementById("btn-prev").disabled = examState.currentIndex === 0;
  document.getElementById("btn-next").textContent =
    examState.currentIndex === qs.length - 1 ? "Ke Soal Awal ↺" : "Selanjutnya →";
}

function renderNavGrid() {
  const qs = examState.questions;
  let answeredCount = 0;
  const grid = document.getElementById("nav-num-grid");
  grid.innerHTML = qs
    .map((q, idx) => {
      const hasAns = typeof examState.answers[q.id] === "number";
      if (hasAns) answeredCount += 1;
      const isDoubt = Boolean(examState.doubts[q.id]);
      const cls = isDoubt ? "doubt" : hasAns ? "answered" : "";
      return `<button type="button" class="nav-num-btn ${cls} ${idx === examState.currentIndex ? "active" : ""}" data-idx="${idx}">${idx + 1}</button>`;
    })
    .join("");

  grid.querySelectorAll(".nav-num-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      examState.currentIndex = Number(btn.getAttribute("data-idx"));
      renderQuestion();
      renderNavGrid();
      pushLiveHeartbeat();
    });
  });

  document.getElementById("progress-summary").textContent = `Terjawab: ${answeredCount} / ${qs.length} soal`;
}

function openSubmitModal() {
  const total = examState.questions.length;
  const answered = Object.keys(examState.answers).length;
  const doubt = Object.values(examState.doubts).filter(Boolean).length;
  const empty = total - answered;

  document.getElementById("submit-count-answered").textContent = `${answered} / ${total}`;
  document.getElementById("submit-count-doubt").textContent = String(doubt);
  document.getElementById("submit-count-empty").textContent = String(empty);
  document.getElementById("submit-modal-desc").textContent =
    empty > 0
      ? `Masih ada ${empty} soal belum dijawab. Yakin ingin mengumpulkan ujian sekarang?`
      : "Semua soal sudah dijawab. Yakin ingin mengumpulkan ujian dan melihat hasil?";
  document.getElementById("exam-submit-modal").classList.remove("hidden");
}

function closeSubmitModal() {
  document.getElementById("exam-submit-modal").classList.add("hidden");
}

async function startExamSession(exam, name, code) {
  examState.sessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  examState.activeExam = exam;
  // Acak urutan soal + acak pilihan ganda otomatis sesuai setting ujian
  examState.questions = prepareExamQuestions(exam.questions || [], {
    shuffleQuestions: exam.shuffleQuestions !== false,
    shuffleOptions: exam.shuffleOptions !== false
  });
  examState.participantName = name;
  examState.participantCode = code;
  examState.currentIndex = 0;
  examState.answers = {};
  examState.doubts = {};
  examState.remainingSeconds = (exam.durationMinutes || 60) * 60;
  examState.violations = 0;
  examState.violationLogs = [];
  examState.isLocked = false;
  examState.lastViolationAt = 0;
  examState.isExamActive = true;

  document.getElementById("exam-active-user").textContent = `${name} (${code}) • ${exam.title}`;
  document.getElementById("proctor-chip").classList.remove("violated");
  document.getElementById("proctor-count-badge").textContent = `0 / ${exam.maxViolations || 3}`;

  document.getElementById("screen-login").classList.add("hidden");
  document.getElementById("screen-result").classList.add("hidden");
  document.getElementById("screen-exam").classList.remove("hidden");

  attachStrictListeners();
  if (exam.strictMode !== false) enterFullscreen();
  renderQuestion();
  renderNavGrid();
  startTimer();
  startHeartbeat();
}

async function finishExam(reason = "manual") {
  closeSubmitModal();
  examState.isExamActive = false;
  setExamLocked(false);
  detachStrictListeners();
  exitFullscreen();
  stopTimer();
  stopHeartbeat();

  const exam = examState.activeExam;
  const sc = exam?.scoring || DEFAULT_SCORING_CONFIG;
  const report = scoreClientExam(examState.questions, examState.answers, sc, exam?.passingGrade ?? 0);
  const statusLabel =
    reason === "violation_limit"
      ? "Auto-Submit (Pelanggaran)"
      : reason === "admin_force_submit"
        ? "Dikumpulkan Pengawas"
        : report.passed
          ? "Lulus Ambang"
          : "Belum Lulus";

  const submissionPayload = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    examId: exam?.id || "ujian",
    examTitle: exam?.title || "Ujian CAT",
    participantName: examState.participantName,
    participantCode: examState.participantCode,
    totalScore: report.totalScore,
    maxScore: report.maxScore,
    score100: report.score100,
    correct: report.correct,
    wrong: report.wrong,
    unanswered: report.unanswered,
    total: report.total,
    passed: report.passed && reason !== "violation_limit",
    statusLabel,
    violations: examState.violations,
    maxViolations: exam?.maxViolations || 3,
    finishedAt: new Date().toLocaleString("id-ID")
  };

  const slug = store?.branding?.slug || resolveTenantPreset().slug;
  const postedApi = await submitExamResultAsync(slug, submissionPayload, examState.sessionId);
  if (!postedApi) {
    store = await loadTenantStoreAsync(resolveTenantPreset());
    store.submissions.unshift(submissionPayload);
    await saveTenantStoreAsync(store);
  }
  await pushLiveHeartbeat("Selesai");

  document.getElementById("screen-exam").classList.add("hidden");
  document.getElementById("screen-result").classList.remove("hidden");

  document.getElementById("res-subtitle").textContent =
    `${examState.participantName} (${examState.participantCode}) • ${exam?.title || ""} • Skala Benar ${formatPts(sc.pointsCorrect)}, Salah ${formatPts(sc.pointsWrong)}, Kosong ${formatPts(sc.pointsEmpty)}`;
  document.getElementById("res-score").textContent = report.totalScore;
  document.getElementById("res-max-score").textContent = `Maks: ${report.maxScore} • Akurasi ${report.score100}% (Lulus ≥ ${report.passingGrade})`;

  const badge = document.getElementById("res-badge");
  badge.textContent = statusLabel.toUpperCase();
  badge.className = `pass-badge ${report.passed && reason !== "violation_limit" ? "pass" : "fail"}`;

  document.getElementById("st-total").textContent = report.total;
  document.getElementById("st-correct").textContent = `${report.correct} (${formatPts(report.correct * sc.pointsCorrect)})`;
  document.getElementById("st-wrong").textContent = `${report.wrong} (${formatPts(report.wrong * sc.pointsWrong)})`;
  document.getElementById("st-empty").textContent = `${report.unanswered} (${formatPts(report.unanswered * sc.pointsEmpty)})`;
  document.getElementById("st-viol").textContent = `${examState.violations}x`;

  document.getElementById("res-review-list").innerHTML = examState.questions
    .map((q, idx) => {
      const u = examState.answers[q.id];
      const ok = typeof u === "number" && u === q.answerIndex;
      const uTxt = typeof u === "number" ? `${OPTION_LETTERS[u]}. ${q.options[u]}` : "Tidak dijawab";
      const kTxt = `${OPTION_LETTERS[q.answerIndex]}. ${q.options[q.answerIndex]}`;
      return `
        <article class="review-item">
          <div class="review-head">
            <strong>Soal ${idx + 1} (${escapeHtml(q.category)})</strong>
            <span class="pass-badge ${ok ? "pass" : "fail"}">${ok ? "✓ Benar" : "✗ Salah / Kosong"}</span>
          </div>
          <p style="white-space:pre-line;">${escapeHtml(q.question)}</p>
          ${q.tableRows ? `<div class="q-table-slot">${buildTableHtml(q.tableRows)}</div>` : ""}
          ${q.imageDataUrl ? `<img src="${q.imageDataUrl}" alt="Gambar Soal ${idx + 1}" class="q-image" style="max-height:220px;margin:0.5rem 0;" loading="lazy" />` : ""}
          <div class="review-exp">
            <div><strong>Jawaban Anda:</strong> ${escapeHtml(uTxt)}</div>
            <div><strong>Kunci:</strong> ${escapeHtml(kTxt)}</div>
            ${q.explanation ? `<div><strong>Pembahasan:</strong> ${escapeHtml(q.explanation)}</div>` : ""}
          </div>
        </article>
      `;
    })
    .join("");
}

async function init() {
  store = await loadTenantStoreAsync(resolveTenantPreset());
  applyBranding();

  subscribeTenantSync(async () => {
    if (!examState.isExamActive) {
      store = await loadTenantStoreAsync(resolveTenantPreset());
      applyBranding();
    }
  });

  document.getElementById("participant-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    store = await loadTenantStoreAsync(resolveTenantPreset());
    const name = document.getElementById("input-participant-name").value.trim();
    const code = document.getElementById("input-participant-code").value.trim();
    const token = document.getElementById("input-exam-token").value.trim();
    const errBox = document.getElementById("login-error-box");

    if (!name || !code) {
      errBox.textContent = "Mohon lengkapi Nama Lengkap dan Nomor Peserta.";
      errBox.classList.remove("hidden");
      return;
    }

    const check = validateExamAccessToken(store.exams, token);
    if (!check.ok) {
      errBox.textContent = check.error;
      errBox.classList.remove("hidden");
      return;
    }

    if (!check.exam.questions || check.exam.questions.length === 0) {
      errBox.textContent = `Ujian "${check.exam.title}" belum memiliki soal. Admin perlu mengunggah file Word Soal + KJ (.docx) terlebih dahulu.`;
      errBox.classList.remove("hidden");
      return;
    }

    errBox.classList.add("hidden");
    await startExamSession(check.exam, name, code);
  });

  document.getElementById("btn-prev").addEventListener("click", () => {
    if (examState.currentIndex > 0) {
      examState.currentIndex -= 1;
      renderQuestion();
      renderNavGrid();
      pushLiveHeartbeat();
    }
  });

  document.getElementById("btn-next").addEventListener("click", () => {
    examState.currentIndex = (examState.currentIndex + 1) % examState.questions.length;
    renderQuestion();
    renderNavGrid();
    pushLiveHeartbeat();
  });

  document.getElementById("chk-doubt").addEventListener("change", (e) => {
    const q = examState.questions[examState.currentIndex];
    if (q) {
      examState.doubts[q.id] = e.target.checked;
      renderNavGrid();
      pushLiveHeartbeat();
    }
  });

  document.getElementById("btn-reset-ans").addEventListener("click", () => {
    const q = examState.questions[examState.currentIndex];
    if (q) {
      delete examState.answers[q.id];
      delete examState.doubts[q.id];
      renderQuestion();
      renderNavGrid();
      pushLiveHeartbeat();
    }
  });

  document.getElementById("btn-finish-exam").addEventListener("click", () => openSubmitModal());
  document.getElementById("btn-cancel-submit").addEventListener("click", () => closeSubmitModal());
  document.getElementById("btn-confirm-submit").addEventListener("click", () => finishExam("manual"));
  document.getElementById("btn-resume-fullscreen").addEventListener("click", async () => {
    await enterFullscreen();
    setExamLocked(false);
    pushLiveHeartbeat("Aktif Mengerjakan");
  });
  document.getElementById("btn-back-login").addEventListener("click", async () => {
    document.getElementById("screen-result").classList.add("hidden");
    document.getElementById("screen-login").classList.remove("hidden");
    store = await loadTenantStoreAsync(resolveTenantPreset());
    applyBranding();
  });
}

init();

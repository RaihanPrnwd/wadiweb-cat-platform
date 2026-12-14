// Zero-dependency Executive Report Engine: Filter, Ranking, Stats, Styled Excel (.xls) & Printable A4 PDF

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function getSubmissionRowKey(item, fallbackIdx = 0) {
  if (item && item.id) return String(item.id);
  return `${item?.participantCode || "row"}|${item?.examTitle || ""}|${item?.finishedAt || ""}|${fallbackIdx}`;
}

export function paginateRows(rows = [], page = 1, pageSize = 20) {
  const safeSize = Math.max(1, Number(pageSize) || 20);
  const totalItems = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const startIdx = (safePage - 1) * safeSize;
  const pageItems = rows.slice(startIdx, startIdx + safeSize);
  return {
    pageItems,
    page: safePage,
    pageSize: safeSize,
    totalItems,
    totalPages,
    startIndex: totalItems === 0 ? 0 : startIdx + 1,
    endIndex: Math.min(totalItems, startIdx + pageItems.length)
  };
}

export function resolveExportRows(filteredRows = [], selectedKeys = new Set()) {
  if (!selectedKeys || selectedKeys.size === 0) return filteredRows;
  const picked = filteredRows.filter((r) => selectedKeys.has(r._rowKey || getSubmissionRowKey(r)));
  return picked.length > 0 ? picked : filteredRows;
}

export function removeSubmissionsByKeys(submissions = [], keysToDelete = new Set()) {
  if (!keysToDelete || keysToDelete.size === 0) return [...(submissions || [])];
  return (submissions || []).filter((item, idx) => !keysToDelete.has(getSubmissionRowKey(item, idx)));
}

/**
 * Filter & cari Bank Soal berdasarkan kategori + kata kunci (nomor soal #N, teks soal, opsi A-E, pembahasan, tabel).
 * Mengembalikan array objek { question, originalNumber } agar nomor urut asli soal tetap akurat saat dicari.
 */
export function filterExamQuestions(questions = [], { search = "", category = "all" } = {}) {
  const rawQuery = String(search || "").trim().toLowerCase();
  const numQueryMatch = rawQuery.match(/^#?(\d+)$/);
  const exactNum = numQueryMatch ? Number(numQueryMatch[1]) : null;

  return (questions || [])
    .map((q, idx) => ({ question: q, originalNumber: idx + 1 }))
    .filter(({ question: q, originalNumber }) => {
      if (category !== "all" && q.category !== category) return false;
      if (!rawQuery) return true;
      if (exactNum !== null && originalNumber === exactNum) return true;

      const optText = Array.isArray(q.options) ? q.options.join(" ") : "";
      const tblText = Array.isArray(q.tableRows)
        ? q.tableRows.map((row) => (Array.isArray(row) ? row.join(" ") : "")).join(" ")
        : "";
      const hay = `#${originalNumber} ${q.category || ""} ${q.question || ""} ${optText} ${q.explanation || ""} ${tblText}`.toLowerCase();
      return hay.includes(rawQuery);
    });
}

/**
 * Filter & urutkan data rekap nilai peserta berdasarkan kriteria lengkap.
 * Sekaligus menghitung peringkat (rank) berdasarkan skor tertinggi lalu akurasi.
 */
export function filterAndSortSubmissions(submissions = [], filters = {}) {
  const search = String(filters.search || "").trim().toLowerCase();
  const examTitle = String(filters.exam || "all");
  const status = String(filters.status || "all");       // all | passed | failed | violation_auto
  const integrity = String(filters.integrity || "all"); // all | clean | warned
  const sortBy = String(filters.sortBy || "score_desc"); // score_desc | score_asc | newest | name_asc

  // Pasang kunci baris deterministik agar selection lintas halaman & ranking selalu konsisten
  const keyed = (submissions || []).map((item, idx) => ({
    ...item,
    _rowKey: getSubmissionRowKey(item, idx)
  }));

  // Hitung peringkat global dalam dataset yang cocok dengan filter
  const filtered = keyed.filter((s) => {
    if (search) {
      const hay = `${s.participantName || ""} ${s.participantCode || ""} ${s.examTitle || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (examTitle !== "all" && s.examTitle !== examTitle) return false;

    const isAutoViolation = String(s.statusLabel || "").toLowerCase().includes("pelanggaran");
    if (status === "passed" && !s.passed) return false;
    if (status === "failed" && s.passed) return false;
    if (status === "violation_auto" && !isAutoViolation) return false;

    const viol = Number(s.violations || 0);
    if (integrity === "clean" && viol > 0) return false;
    if (integrity === "warned" && viol === 0) return false;

    return true;
  });

  // Hitung ranking berdasarkan skor tertinggi -> akurasi -> pelanggaran tersedikit
  const rankOrder = [...filtered].sort((a, b) => {
    const scDiff = Number(b.totalScore ?? b.score100 ?? 0) - Number(a.totalScore ?? a.score100 ?? 0);
    if (scDiff !== 0) return scDiff;
    const accDiff = Number(b.score100 || 0) - Number(a.score100 || 0);
    if (accDiff !== 0) return accDiff;
    return Number(a.violations || 0) - Number(b.violations || 0);
  });

  const rankMap = new Map();
  rankOrder.forEach((item, idx) => rankMap.set(item._rowKey, idx + 1));

  const enriched = filtered.map((item, idx) => ({
    ...item,
    rank: rankMap.get(item._rowKey) || idx + 1
  }));

  if (sortBy === "score_desc") {
    enriched.sort((a, b) => a.rank - b.rank);
  } else if (sortBy === "score_asc") {
    enriched.sort((a, b) => Number(a.totalScore ?? a.score100 ?? 0) - Number(b.totalScore ?? b.score100 ?? 0));
  } else if (sortBy === "name_asc") {
    enriched.sort((a, b) => String(a.participantName || "").localeCompare(String(b.participantName || ""), "id"));
  }
  // sortBy === "newest" mempertahankan urutan kronologis terbaru (unshift)

  return enriched;
}

export function computeRekapStats(rows = []) {
  const total = rows.length;
  if (total === 0) {
    return {
      total: 0,
      passedCount: 0,
      failedCount: 0,
      passRate: 0,
      avgScore: 0,
      avgAccuracy: 0,
      highestScore: 0,
      lowestScore: 0,
      cleanCount: 0,
      warnedCount: 0
    };
  }

  let passedCount = 0;
  let scoreSum = 0;
  let accSum = 0;
  let highestScore = -Infinity;
  let lowestScore = Infinity;
  let warnedCount = 0;

  for (const r of rows) {
    if (r.passed) passedCount += 1;
    const sc = Number(r.totalScore ?? r.score100 ?? 0);
    scoreSum += sc;
    accSum += Number(r.score100 || 0);
    if (sc > highestScore) highestScore = sc;
    if (sc < lowestScore) lowestScore = sc;
    if (Number(r.violations || 0) > 0) warnedCount += 1;
  }

  return {
    total,
    passedCount,
    failedCount: total - passedCount,
    passRate: Math.round((passedCount / total) * 100),
    avgScore: Math.round((scoreSum / total) * 10) / 10,
    avgAccuracy: Math.round(accSum / total),
    highestScore,
    lowestScore,
    cleanCount: total - warnedCount,
    warnedCount
  };
}

function describeActiveFilters(filters = {}) {
  const parts = [];
  if (filters.exam && filters.exam !== "all") parts.push(`Ujian: ${filters.exam}`);
  else parts.push("Ujian: Semua Paket");

  const statusMap = {
    all: "Semua Status",
    passed: "Hanya Lulus",
    failed: "Hanya Belum Lulus",
    violation_auto: "Auto-Submit Pelanggaran"
  };
  parts.push(`Status: ${statusMap[filters.status] || "Semua Status"}`);

  const intMap = {
    all: "Semua Integritas",
    clean: "Bersih (0 Pelanggaran)",
    warned: "Ada Pelanggaran (>= 1x)"
  };
  parts.push(`Integritas: ${intMap[filters.integrity] || "Semua"}`);

  if (filters.search) parts.push(`Kata Kunci: "${filters.search}"`);
  return parts.join("  |  ");
}

/**
 * Menghasilkan workbook Excel (.xls HTML SpreadsheetML) bertema profesional
 * lengkap dengan kop lembaga, kartu ringkasan statistik, warna status, dan blok pengesahan.
 */
export function buildStyledExcelWorkbook(rows, branding = {}, filters = {}) {
  const stats = computeRekapStats(rows);
  const brandName = branding.name || "Bimbel Cakra Henta";
  const subtitle = branding.subtitle || "Portal Resmi Simulasi CAT";
  const navy = branding.navyColor || "#0f172a";
  const primary = branding.primaryColor || "#1d4ed8";
  const printedAt = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  const filterDesc = describeActiveFilters(filters);

  const tableRowsHtml = rows
    .map((r, idx) => {
      const bg = idx % 2 === 1 ? "#f8fafc" : "#ffffff";
      const statusBg = r.passed ? "#dcfce7" : "#fee2e2";
      const statusColor = r.passed ? "#15803d" : "#b91c1c";
      const viol = Number(r.violations || 0);
      const maxV = Number(r.maxViolations || 3);
      const violBg = viol >= maxV ? "#fee2e2" : viol > 0 ? "#fef9c3" : "#dcfce7";
      const violColor = viol >= maxV ? "#b91c1c" : viol > 0 ? "#854d0e" : "#15803d";

      return `
        <tr style="background:${bg};">
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;font-weight:bold;color:${navy};">#${r.rank}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;mso-number-format:'\\@';">${esc(r.participantCode)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:bold;color:#0f172a;">${esc(r.participantName)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(r.examTitle)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;color:#15803d;font-weight:bold;">${r.correct}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;color:#b91c1c;">${r.wrong}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;color:#64748b;">${r.unanswered}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;font-weight:bold;font-size:11pt;color:${primary};">${r.totalScore ?? r.score100}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;color:#475569;">${r.maxScore ?? 100}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;font-weight:bold;">${r.score100}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;background:${violBg};color:${violColor};font-weight:bold;">${viol}/${maxV}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;background:${statusBg};color:${statusColor};font-weight:bold;">${esc(r.statusLabel)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;font-size:9pt;color:#475569;">${esc(r.finishedAt)}</td>
        </tr>
      `;
    })
    .join("");

  return `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <!--[if gte mso 9]><xml>
    <x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
      <x:Name>Rekap Nilai CAT</x:Name>
      <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
    </x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook>
  </xml><![endif]-->
  <style>
    body { font-family: Calibri, "Segoe UI", Arial, sans-serif; font-size: 10pt; color: #0f172a; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  <table style="width:100%;">
    <tr>
      <td colspan="13" style="background:${navy};color:#ffffff;padding:14px 16px;font-size:15pt;font-weight:bold;letter-spacing:0.5px;">
        ${esc(brandName.toUpperCase())} — LAPORAN REKAPITULASI NILAI UJIAN CAT
      </td>
    </tr>
    <tr>
      <td colspan="13" style="background:#1e293b;color:#cbd5e1;padding:6px 16px;font-size:9.5pt;">
        ${esc(subtitle)}  •  Dicetak pada: ${esc(printedAt)} WIB
      </td>
    </tr>
    <tr>
      <td colspan="13" style="background:#eff6ff;color:#1e3a8a;padding:6px 16px;font-size:9pt;border:1px solid #bfdbfe;">
        <strong>Filter Laporan:</strong> ${esc(filterDesc)}
      </td>
    </tr>
    <tr><td colspan="13" style="height:10px;"></td></tr>
    <tr>
      <td colspan="2" style="background:#f1f5f9;border:1px solid #cbd5e1;padding:8px;font-weight:bold;">Total Peserta</td>
      <td style="background:#ffffff;border:1px solid #cbd5e1;padding:8px;font-weight:bold;font-size:11pt;text-align:center;">${stats.total}</td>
      <td colspan="2" style="background:#dcfce7;border:1px solid #86efac;padding:8px;font-weight:bold;color:#15803d;">Lulus Ambang</td>
      <td style="background:#ffffff;border:1px solid #86efac;padding:8px;font-weight:bold;font-size:11pt;color:#15803d;text-align:center;">${stats.passedCount} (${stats.passRate}%)</td>
      <td colspan="2" style="background:#eff6ff;border:1px solid #bfdbfe;padding:8px;font-weight:bold;color:${primary};">Rata-rata Skor</td>
      <td style="background:#ffffff;border:1px solid #bfdbfe;padding:8px;font-weight:bold;font-size:11pt;color:${primary};text-align:center;">${stats.avgScore}</td>
      <td colspan="2" style="background:#fef9c3;border:1px solid #fde047;padding:8px;font-weight:bold;color:#854d0e;">Tertinggi / Terendah</td>
      <td colspan="2" style="background:#ffffff;border:1px solid #fde047;padding:8px;font-weight:bold;text-align:center;">${stats.highestScore} / ${stats.lowestScore}</td>
    </tr>
    <tr><td colspan="13" style="height:12px;"></td></tr>
    <thead>
      <tr style="background:${navy};color:#ffffff;font-weight:bold;text-align:center;">
        <th style="border:1px solid #334155;padding:9px 8px;">Rank</th>
        <th style="border:1px solid #334155;padding:9px 8px;">No. Peserta</th>
        <th style="border:1px solid #334155;padding:9px 10px;text-align:left;">Nama Lengkap Peserta</th>
        <th style="border:1px solid #334155;padding:9px 10px;text-align:left;">Paket Ujian</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Benar</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Salah</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Kosong</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Skor Total</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Skor Maks</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Akurasi</th>
        <th style="border:1px solid #334155;padding:9px 8px;">Pelanggaran</th>
        <th style="border:1px solid #334155;padding:9px 10px;">Status</th>
        <th style="border:1px solid #334155;padding:9px 10px;">Waktu Selesai</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml || `<tr><td colspan="13" style="border:1px solid #cbd5e1;padding:14px;text-align:center;color:#64748b;">Belum ada data peserta pada filter ini.</td></tr>`}
    </tbody>
    <tr><td colspan="13" style="height:18px;"></td></tr>
    <tr>
      <td colspan="9" style="font-size:8.5pt;color:#64748b;">Dokumen dihasilkan otomatis oleh Sistem Ujian ${esc(brandName)} • Powered by Wadiweb CAT (${esc(branding.subdomain || "cat.wadiweb.my.id")})</td>
      <td colspan="4" style="text-align:center;font-weight:bold;color:#0f172a;">Mengetahui, Koordinator / Pengawas Ujian</td>
    </tr>
    <tr><td colspan="13" style="height:36px;"></td></tr>
    <tr>
      <td colspan="9"></td>
      <td colspan="4" style="text-align:center;border-top:1px solid #0f172a;font-weight:bold;">Admin ${esc(brandName)}</td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Menghasilkan dokumen HTML siap cetak / Simpan sebagai PDF (A4 Landscape)
 * bertema akademi / korporat resmi lengkap dengan kop, kartu KPI, medali ranking, dan blok tanda tangan.
 */
export function buildPrintablePdfHtml(rows, branding = {}, filters = {}) {
  const stats = computeRekapStats(rows);
  const brandName = branding.name || "Bimbel Cakra Henta";
  const shortName = branding.shortName || "CH";
  const mono = shortName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  const subtitle = branding.subtitle || "Portal Resmi Simulasi CAT";
  const navy = branding.navyColor || "#0f172a";
  const primary = branding.primaryColor || "#1d4ed8";
  const accent = branding.accentColor || "#d97706";
  const printedAt = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  const docCode = `RKP-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${rows.length}`;
  const filterDesc = describeActiveFilters(filters);

  const bodyRows = rows
    .map((r) => {
      const rankBadge =
        r.rank === 1
          ? `<span class="rank-medal gold">#1</span>`
          : r.rank === 2
            ? `<span class="rank-medal silver">#2</span>`
            : r.rank === 3
              ? `<span class="rank-medal bronze">#3</span>`
              : `<span class="rank-plain">#${r.rank}</span>`;
      const viol = Number(r.violations || 0);
      const maxV = Number(r.maxViolations || 3);
      const violCls = viol >= maxV ? "err" : viol > 0 ? "warn" : "ok";
      const stCls = r.passed ? "ok" : "err";

      return `
        <tr>
          <td class="tc">${rankBadge}</td>
          <td class="mono">${esc(r.participantCode)}</td>
          <td><strong>${esc(r.participantName)}</strong></td>
          <td>${esc(r.examTitle)}</td>
          <td class="tc"><span class="ok-txt">${r.correct}</span> / <span class="err-txt">${r.wrong}</span> / ${r.unanswered}</td>
          <td class="tc"><strong>${r.totalScore ?? r.score100}</strong> <small class="muted">/ ${r.maxScore ?? 100}</small></td>
          <td class="tc"><strong>${r.score100}%</strong></td>
          <td class="tc"><span class="pill ${violCls}">${viol}/${maxV}</span></td>
          <td class="tc"><span class="pill ${stCls}">${esc(r.statusLabel)}</span></td>
          <td class="muted sm">${esc(r.finishedAt)}</td>
        </tr>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Rekap Nilai CAT — ${esc(brandName)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #e2e8f0; line-height: 1.45; }
    .toolbar {
      position: sticky; top: 0; z-index: 10; background: #0f172a; color: #fff;
      padding: 10px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px;
    }
    .toolbar button {
      background: ${primary}; color: #fff; border: none; border-radius: 8px;
      padding: 9px 18px; font-weight: 700; font-size: 13px; cursor: pointer;
    }
    .sheet {
      max-width: 1120px; margin: 18px auto; background: #fff;
      border-radius: 12px; overflow: hidden; box-shadow: 0 12px 35px rgba(15, 23, 42, 0.16);
    }
    .doc-header {
      background: linear-gradient(135deg, ${navy} 0%, #1e293b 100%); color: #fff;
      padding: 20px 26px; display: flex; justify-content: space-between; align-items: center; gap: 16px;
      border-bottom: 4px solid ${accent};
    }
    .brand-left { display: flex; align-items: center; gap: 14px; }
    .mono-badge {
      width: 52px; height: 52px; border-radius: 12px; background: rgba(251, 191, 36, 0.16);
      border: 2px solid #fbbf24; color: #fbbf24; font-weight: 900; font-size: 20px;
      display: flex; align-items: center; justify-content: center;
    }
    .brand-left h1 { font-size: 19px; letter-spacing: 0.02em; }
    .brand-left p { font-size: 12px; color: #cbd5e1; margin-top: 2px; }
    .doc-meta { text-align: right; font-size: 11.5px; color: #cbd5e1; }
    .doc-meta strong { display: block; color: #fbbf24; font-size: 13px; margin-bottom: 2px; }
    .body-wrap { padding: 20px 26px 26px; }
    .filter-strip {
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a;
      border-radius: 8px; padding: 8px 12px; font-size: 11.5px; margin-bottom: 16px;
    }
    .kpi-row {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px;
    }
    .kpi {
      background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid ${primary};
      border-radius: 8px; padding: 10px 12px;
    }
    .kpi.ok { border-left-color: #15803d; }
    .kpi.gold { border-left-color: ${accent}; }
    .kpi.navy { border-left-color: ${navy}; }
    .kpi small { display: block; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; font-weight: 700; }
    .kpi strong { display: block; font-size: 20px; color: #0f172a; margin: 2px 0; }
    .kpi span { font-size: 11px; color: #475569; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    thead th {
      background: ${navy}; color: #fff; padding: 9px 8px; text-align: left;
      font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.03em;
    }
    tbody td { padding: 8px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .tc { text-align: center; }
    .mono { font-family: ui-monospace, Menlo, monospace; font-size: 11px; }
    .muted { color: #64748b; }
    .sm { font-size: 10.5px; }
    .ok-txt { color: #15803d; font-weight: 700; }
    .err-txt { color: #b91c1c; font-weight: 700; }
    .pill {
      display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
    }
    .pill.ok { background: #dcfce7; color: #15803d; }
    .pill.warn { background: #fef9c3; color: #854d0e; }
    .pill.err { background: #fee2e2; color: #b91c1c; }
    .rank-medal {
      display: inline-block; min-width: 28px; padding: 2px 6px; border-radius: 6px; font-weight: 800; font-size: 11px;
    }
    .rank-medal.gold { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; }
    .rank-medal.silver { background: #f1f5f9; color: #334155; border: 1px solid #94a3b8; }
    .rank-medal.bronze { background: #ffedd5; color: #9a3412; border: 1px solid #fb923c; }
    .rank-plain { font-weight: 700; color: #475569; }
    .sign-row {
      margin-top: 28px; display: flex; justify-content: space-between; align-items: flex-end; gap: 20px;
      page-break-inside: avoid;
    }
    .doc-foot-note { font-size: 10.5px; color: #64748b; max-width: 520px; }
    .sign-box { text-align: center; min-width: 230px; font-size: 12px; }
    .sign-space { height: 54px; }
    .sign-line { border-top: 1.5px solid #0f172a; padding-top: 5px; font-weight: 700; }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .sheet { margin: 0; box-shadow: none; border-radius: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>Pratinjau Laporan PDF</strong> — Pilih <em>Save as PDF</em> pada dialog cetak (A4 Landscape)</span>
    <button type="button" onclick="window.print()">Cetak / Simpan sebagai PDF</button>
  </div>
  <div class="sheet">
    <header class="doc-header">
      <div class="brand-left">
        <div class="mono-badge">${esc(mono)}</div>
        <div>
          <h1>${esc(brandName.toUpperCase())}</h1>
          <p>LAPORAN REKAPITULASI NILAI &amp; INTEGRITAS UJIAN CAT • ${esc(subtitle)}</p>
        </div>
      </div>
      <div class="doc-meta">
        <strong>NO. DOK: ${esc(docCode)}</strong>
        <div>Dicetak: ${esc(printedAt)} WIB</div>
        <div>Portal: ${esc(branding.subdomain || "cat.wadiweb.my.id")}</div>
      </div>
    </header>

    <div class="body-wrap">
      <div class="filter-strip"><strong>Cakupan Laporan:</strong> ${esc(filterDesc)}</div>

      <div class="kpi-row">
        <div class="kpi navy">
          <small>Total Peserta</small>
          <strong>${stats.total} Siswa</strong>
          <span>Data terekap sesuai filter</span>
        </div>
        <div class="kpi ok">
          <small>Tingkat Kelulusan</small>
          <strong>${stats.passRate}%</strong>
          <span>${stats.passedCount} Lulus • ${stats.failedCount} Belum Lulus</span>
        </div>
        <div class="kpi">
          <small>Rata-rata Skor</small>
          <strong>${stats.avgScore}</strong>
          <span>Tertinggi: ${stats.highestScore} • Terendah: ${stats.lowestScore}</span>
        </div>
        <div class="kpi gold">
          <small>Integritas Anti-Cheat</small>
          <strong>${stats.cleanCount} / ${stats.total} Bersih</strong>
          <span>${stats.warnedCount} peserta tercatat pelanggaran</span>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th class="tc">Rank</th>
            <th>No. Peserta</th>
            <th>Nama Peserta</th>
            <th>Paket Ujian</th>
            <th class="tc">B / S / K</th>
            <th class="tc">Skor Total</th>
            <th class="tc">Akurasi</th>
            <th class="tc">Pelanggaran</th>
            <th class="tc">Status</th>
            <th>Waktu Selesai</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRows || `<tr><td colspan="10" class="tc muted" style="padding:20px;">Belum ada data peserta pada filter ini.</td></tr>`}
        </tbody>
      </table>

      <div class="sign-row">
        <div class="doc-foot-note">
          <strong>Catatan Sistem:</strong> Skor dihitung otomatis berdasarkan bobot Benar/Salah/Kosong tiap paket ujian.
          Kolom Pelanggaran mencatat total aktivitas pindah tab/keluar layar penuh selama Web Strict Mode aktif.
        </div>
        <div class="sign-box">
          <div>Mengetahui,<br/>Koordinator / Pengawas Ujian</div>
          <div class="sign-space"></div>
          <div class="sign-line">Admin ${esc(brandName)}</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

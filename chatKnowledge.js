// ponytail: rule-based keyword & intent matcher di client; upgrade ke RAG/LLM hanya jika butuh percakapan bebas tak terstruktur

import { BRAND_CONFIG, PACKAGE_CLASSES } from "./data.js";

export const ASSISTANT_INFO = {
  name: "Derema",
  title: "Derema • Konsultan Wadiweb CAT",
  role: "Konsultan B2B Sistem CAT TNI, Polri, Kedinasan & Akademik",
  status: "Online • Siap Bantu Bimbel & Sekolah",
  avatarUrl: "./public/images/derema-avatar.svg",
  avatarAlt: "Foto Profil Derema - Konsultan Wadiweb CAT"
};

export const INITIAL_QUICK_REPLIES = [
  "Lihat 3 Kelas Paket",
  "Paket Kere Hore (VPS Lite)",
  "Paket Profesional (Populer)",
  "Paket Exclusive (VPS Turbo)",
  "Fitur Anti-Cheat & Keamanan"
];

export function createInitialChatContext() {
  return {
    bimbelName: "",
    selectedPackage: "",
    participants: "",
    topicsAsked: [],
    lastQueries: []
  };
}

function buildClassPricingReply(classId) {
  const cls = PACKAGE_CLASSES.find((c) => c.id === classId) || PACKAGE_CLASSES[1];
  const specBlocks = cls.specs
    .map((spec) => {
      const d1 = spec.durations.find((d) => d.durKey === "1bln");
      const d3 = spec.durations.find((d) => d.durKey === "3bln");
      const d6 = spec.durations.find((d) => d.durKey === "6bln");
      const d1y = spec.durations.find((d) => d.durKey === "1thn");
      return (
        `• **${spec.name}** (${spec.limitLabel}):\n` +
        `  - 1 Bln: **${d1.price}** | 3 Bln: **${d3.price}**\n` +
        `  - 6 Bln: **${d6.price}** | 1 Thn: **${d1y.price}** (${d1y.savingsBadge})`
      );
    })
    .join("\n\n");

  return (
    `**${cls.name}** — *${cls.infraName}* (${cls.datacenter})\n` +
    `${cls.tagline}\n\n` +
    `${specBlocks}\n\n` +
    `Seluruh harga sudah all-in (server + sistem CAT + setup). Berapa peserta aktif bersamaan di bimbel Anda?`
  );
}

export const CHAT_INTENTS = [
  {
    id: "pricing_all",
    topicLabel: "Ringkasan 3 Kelas Paket",
    showWaCta: true,
    action: "open_pricing",
    keywords: [
      "lihat 3 kelas paket",
      "lihat daftar harga paket",
      "daftar harga",
      "harga",
      "biaya",
      "tarif",
      "paket",
      "berlangganan",
      "bayar",
      "pricelist"
    ],
    buildReply: () => {
      const summary = PACKAGE_CLASSES.map((cls) => {
        const tag = cls.popular ? " ⭐ Populer" : "";
        return (
          `• **${cls.name}${tag}** (${cls.infraName})\n` +
          `  Kapasitas: **${cls.maxRangeLabel}** | Mulai **${cls.startPrice}/bln**`
        );
      }).join("\n\n");

      return (
        `Ini 3 kelas paket resmi **Wadiweb CAT** (all-in server Jakarta + aplikasi CAT + setup):\n\n` +
        `${summary}\n\n` +
        `Tiap kelas tersedia pilihan **2 GB, 4 GB, dan 8 GB RAM** dengan tenor **1 Bln, 3 Bln, 6 Bln, hingga 1 Tahun**. Pilih kelas di bawah untuk detail per spek:`
      );
    },
    quickReplies: [
      "Paket Kere Hore (VPS Lite)",
      "Paket Profesional (Populer)",
      "Paket Exclusive (VPS Turbo)",
      "Konsultasi & Pesan Sekarang"
    ]
  },
  {
    id: "pricing_kere_hore",
    topicLabel: "Paket Kere Hore (Cloud VPS Lite)",
    packageTag: "Paket Kere Hore — Cloud VPS Lite",
    showWaCta: true,
    keywords: ["paket kere hore (vps lite)", "kere hore", "vps lite", "murah", "ekonomis", "hemat"],
    buildReply: () => buildClassPricingReply("kere-hore"),
    quickReplies: [
      "Paket Profesional (Populer)",
      "Paket Exclusive (VPS Turbo)",
      "Cara Coba Demo CAT",
      "Konsultasi & Pesan Sekarang"
    ]
  },
  {
    id: "pricing_profesional",
    topicLabel: "Paket Profesional (Cloud Hosting Cirrus)",
    packageTag: "Paket Profesional — Cloud Hosting Cirrus",
    showWaCta: true,
    keywords: [
      "paket profesional (populer)",
      "profesional",
      "cirrus",
      "cloud hosting",
      "populer",
      "paling populer",
      "terima beres"
    ],
    buildReply: () => buildClassPricingReply("profesional"),
    quickReplies: [
      "Paket Kere Hore (VPS Lite)",
      "Paket Exclusive (VPS Turbo)",
      "Fitur Anti-Cheat & Keamanan",
      "Konsultasi & Pesan Sekarang"
    ]
  },
  {
    id: "pricing_exclusive",
    topicLabel: "Paket Exclusive (Cloud VPS Turbo)",
    packageTag: "Paket Exclusive — Cloud VPS Turbo",
    showWaCta: true,
    keywords: [
      "paket exclusive (vps turbo)",
      "exclusive",
      "eksklusif",
      "vps turbo",
      "turbo",
      "epyc",
      "enterprise",
      "600 peserta",
      "tryout akbar"
    ],
    buildReply: () => buildClassPricingReply("exclusive"),
    quickReplies: [
      "Paket Profesional (Populer)",
      "Paket Kere Hore (VPS Lite)",
      "Konsultasi & Pesan Sekarang"
    ]
  },
  {
    id: "security_anti_cheat",
    topicLabel: "Fitur Anti-Cheat & Keamanan Ujian",
    showWaCta: true,
    keywords: [
      "fitur anti-cheat & keamanan",
      "anti cheat",
      "anticheat",
      "anti-cheat",
      "keamanan",
      "curang",
      "nyontek",
      "joki",
      "pindah tab",
      "copy paste",
      "klik kanan",
      "proctoring"
    ],
    buildReply: () =>
      `Sistem **Wadiweb CAT** dilengkapi **Anti-Cheat berlapis**:\n\n` +
      `1. **Deteksi Pindah Tab & Blur**: Memicu peringatan instan dan menghitung jumlah pelanggaran siswa.\n` +
      `2. **Proteksi Konten Soal**: Blokir klik kanan, blok teks, dan shortcut salin/inspeksi (\`Ctrl+C\`, \`Ctrl+U\`, \`F12\`).\n` +
      `3. **Autosave Lokal & Anti-Double Submit**: Jawaban aman jika koneksi putus atau halaman ter-refresh.\n` +
      `4. **Multi-Device Safe**: Nyaman di HP Android/iOS, tablet, laptop, maupun PC lab.`,
    quickReplies: ["Lihat 3 Kelas Paket", "Cara Coba Demo CAT", "Konsultasi & Pesan Sekarang"]
  },
  {
    id: "multipurpose_intent",
    topicLabel: "Kesesuaian TNI, Polri, Kedinasan & Akademik",
    showWaCta: true,
    keywords: [
      "tni",
      "akmil",
      "polri",
      "kedinasan",
      "ipdn",
      "stan",
      "stis",
      "cpns",
      "skd",
      "tiu",
      "twk",
      "tkp",
      "snbt",
      "ujian sekolah",
      "akademik"
    ],
    buildReply: () =>
      `**Bisa untuk semua jenis ujian!** Wadiweb CAT mendukung:\n\n` +
      `1. **TNI & Polri**: Akmil, Bintara, Tamtama, Akpol, Psikologi Kecermatan & Akademik.\n` +
      `2. **Kedinasan & CPNS**: SKD standar BKN (TWK, TIU, TKP bobot 1–5), TPA & Psikotes.\n` +
      `3. **Bimbel Akademik & Sekolah**: Tryout SNBT, Ujian Sekolah CBT, hingga olimpiade.`,
    quickReplies: ["Lihat 3 Kelas Paket", "Cara Coba Demo CAT", "Konsultasi & Pesan Sekarang"]
  },
  {
    id: "technical_usage",
    topicLabel: "Teknis Input Soal, Subdomain & Aktivasi",
    showWaCta: true,
    keywords: ["input soal", "upload soal", "bank soal", "excel", "word", "subdomain", "domain sendiri", "aktivasi", "setup"],
    buildReply: () =>
      `Teknis operasional di **${BRAND_CONFIG.targetDomain}** sangat praktis:\n` +
      `• **Upload Bank Soal**: Pakai template Excel/Word atau dibantu input tim kami.\n` +
      `• **Alamat Portal**: Subdomain \`cat.wadiweb.my.id\` atau domain bimbel sendiri.\n` +
      `• **Aktivasi Cepat**: Siap pakai dalam hitungan jam hingga maksimal 1x24 jam.`,
    quickReplies: ["Lihat 3 Kelas Paket", "Cara Coba Demo CAT", "Konsultasi & Pesan Sekarang"]
  },
  {
    id: "try_demo",
    topicLabel: "Panduan Coba Demo CAT",
    showWaCta: false,
    action: "open_demo",
    keywords: ["cara coba demo cat", "cara coba demo", "coba demo", "demo", "simulasi", "uji coba"],
    buildReply: () =>
      `Saya sudah membuka **Demo CAT di tab baru** agar Anda bisa langsung menguji deteksi Anti-Cheat!\n\n` +
      `1. Masukkan nama/bimbel Anda lalu klik **"Mulai Simulasi CAT Sekarang"**.\n` +
      `2. Coba pindah ke tab lain untuk melihat peringatan & hitungan pelanggaran **Tab-Switch**.\n` +
      `3. Klik **"Selesai & Kumpulkan"** untuk melihat skor otomatis & pembahasan.`,
    quickReplies: ["Lihat 3 Kelas Paket", "Paket Profesional (Populer)", "Konsultasi & Pesan Sekarang"]
  },
  {
    id: "office_location",
    topicLabel: "Alamat Kantor & Google Maps Wadiweb",
    showWaCta: true,
    action: "open_order",
    keywords: [
      "alamat",
      "lokasi",
      "kantor",
      "maps",
      "google maps",
      "map",
      "depok",
      "cimanggis",
      "brimob",
      "seruni",
      "amji attak",
      "dimana",
      "di mana"
    ],
    buildReply: () =>
      `Alamat resmi **Wadiweb**:\n\n` +
      `📍 **${BRAND_CONFIG.officeAddress.place}**\n` +
      `${BRAND_CONFIG.officeAddress.street}\n` +
      `${BRAND_CONFIG.officeAddress.region}\n` +
      `Kode Pos: **${BRAND_CONFIG.officeAddress.postalCode}**\n\n` +
      `Peta Google Maps interaktif sudah kami tampilkan di halaman **Pesan Sekarang**.`,
    quickReplies: ["Lihat 3 Kelas Paket", "Konsultasi & Pesan Sekarang", "Cara Coba Demo CAT"]
  },
  {
    id: "order_consult",
    topicLabel: "Konsultasi & Pemesanan Paket",
    showWaCta: true,
    action: "open_order",
    keywords: ["konsultasi & pesan sekarang", "pesan", "order", "beli", "daftar", "admin", "whatsapp", "wa", "hubungi"],
    buildReply: (ctx) => {
      const pkgInfo = ctx.selectedPackage ? ` (${ctx.selectedPackage})` : "";
      return (
        `Siap bantu aktivasi sistem CAT bimbel Anda${pkgInfo}!\n\n` +
        `Tuliskan **Nama Bimbel**, **Kelas Paket**, dan **Jumlah Peserta Aktif**, atau langsung klik **Lanjut ke WhatsApp** di bawah.`
      );
    },
    quickReplies: ["Paket Kere Hore (VPS Lite)", "Paket Profesional (Populer)", "Paket Exclusive (VPS Turbo)"]
  }
];

export function extractLeadContext(userText, currentContext = createInitialChatContext()) {
  const ctx = {
    ...currentContext,
    topicsAsked: [...(currentContext.topicsAsked || [])],
    lastQueries: [...(currentContext.lastQueries || [])]
  };

  const clean = String(userText || "").trim();
  if (!clean) return ctx;
  const lower = clean.toLowerCase();

  // Deteksi kelas paket + spek + durasi
  const ramMatch = lower.match(/\b(2|4|8)\s*gb\b/i);
  const ramText = ramMatch ? ` ${ramMatch[1]} GB` : "";
  const durText = /1\s*tahun|12\s*bln/i.test(lower)
    ? " (1 Tahun)"
    : /6\s*bulan|6\s*bln/i.test(lower)
      ? " (6 Bulan)"
      : /3\s*bulan|3\s*bln/i.test(lower)
        ? " (3 Bulan)"
        : /1\s*bulan|1\s*bln/i.test(lower)
          ? " (1 Bulan)"
          : "";

  if (/kere\s*hore|vps\s*lite/i.test(lower)) {
    ctx.selectedPackage = `Paket Kere Hore — Cloud VPS Lite${ramText}${durText}`;
  } else if (/profesional|cirrus|cloud\s*hosting/i.test(lower)) {
    ctx.selectedPackage = `Paket Profesional — Cloud Hosting Cirrus${ramText}${durText}`;
  } else if (/exclusive|eksklusif|vps\s*turbo|epyc/i.test(lower)) {
    ctx.selectedPackage = `Paket Exclusive — Cloud VPS Turbo${ramText}${durText}`;
  } else if (ramMatch) {
    ctx.selectedPackage = `Spek ${ramMatch[1]} GB RAM${durText}`;
  }

  // Deteksi jumlah peserta
  const participantMatch =
    clean.match(/(\d{1,5})\s*(?:siswa|peserta|casis|orang|anak)/i) ||
    clean.match(/(?:kuota|peserta|siswa)\s*[:=-]?\s*(\d{1,5})/i);
  if (participantMatch) {
    ctx.participants = `${participantMatch[1]} siswa`;
  }

  // Deteksi nama bimbel / lembaga
  const bimbelMatch =
    clean.match(/((?:bimbel|lbb|akademi|kursus|sekolah|yayasan)\s+[a-zA-Z0-9\s.'-]{2,35})/i) ||
    clean.match(/(?:nama\s+saya|saya)\s+([a-zA-Z0-9\s.'-]{2,35})/i);
  if (bimbelMatch) {
    const extractedName = bimbelMatch[1].replace(/[,.].*$/, "").trim();
    if (extractedName.length >= 3) {
      ctx.bimbelName = extractedName;
    }
  }

  if (!ctx.lastQueries.includes(clean)) {
    ctx.lastQueries = [...ctx.lastQueries.slice(-3), clean];
  }

  return ctx;
}

export function getBotResponse(userText, currentContext = createInitialChatContext()) {
  const updatedContext = extractLeadContext(userText, currentContext);
  const lower = String(userText || "").trim().toLowerCase();

  const hasNewLeadDetail =
    (/(\d{1,5})\s*(?:siswa|peserta|casis|orang)/i.test(lower) || /(?:bimbel|sekolah|yayasan)\s+\w+/i.test(lower)) &&
    !/harga|cara|fitur|demo|spek|server|tni|kedinasan|kere\s*hore|profesional|exclusive|cirrus|turbo|lite/i.test(lower);

  if (hasNewLeadDetail) {
    if (!updatedContext.topicsAsked.includes("Data Kualifikasi Bimbel")) {
      updatedContext.topicsAsked.push("Data Kualifikasi Bimbel");
    }
    const summaryParts = [
      updatedContext.bimbelName ? `Lembaga: **${updatedContext.bimbelName}**` : null,
      updatedContext.participants ? `Kuota: **${updatedContext.participants}**` : null,
      updatedContext.selectedPackage ? `Paket: **${updatedContext.selectedPackage}**` : null
    ].filter(Boolean);

    return {
      reply:
        `Data bimbel sudah saya catat ke rangkuman pesanan:\n` +
        `• ${summaryParts.join("\n• ")}\n\n` +
        `Klik **Lanjut ke WhatsApp** di bawah untuk langsung terhubung dengan Admin Wadiweb.`,
      quickReplies: ["Paket Profesional (Populer)", "Paket Kere Hore (VPS Lite)", "Konsultasi & Pesan Sekarang"],
      showWaCta: true,
      updatedContext,
      action: null
    };
  }

  let bestIntent = null;
  let bestScore = 0;

  for (const intent of CHAT_INTENTS) {
    let score = 0;
    for (const kw of intent.keywords) {
      if (lower === kw) score += 5;
      else if (lower.includes(kw)) score += kw.includes(" ") ? 3 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  if (bestIntent && bestScore > 0) {
    if (bestIntent.packageTag && !updatedContext.selectedPackage) {
      updatedContext.selectedPackage = bestIntent.packageTag;
    }
    if (!updatedContext.topicsAsked.includes(bestIntent.topicLabel)) {
      updatedContext.topicsAsked.push(bestIntent.topicLabel);
    }

    return {
      reply: bestIntent.buildReply(updatedContext),
      quickReplies: bestIntent.quickReplies || INITIAL_QUICK_REPLIES,
      showWaCta: Boolean(bestIntent.showWaCta || updatedContext.selectedPackage),
      updatedContext,
      action: bestIntent.action || null
    };
  }

  if (!updatedContext.topicsAsked.includes("Pertanyaan Kustom")) {
    updatedContext.topicsAsked.push("Pertanyaan Kustom");
  }

  return {
    reply:
      `Terima kasih atas pertanyaannya terkait **"${String(userText).slice(0, 50)}"**. ` +
      `Wadiweb CAT menyediakan 3 kelas: **Kere Hore** (VPS Lite, maks 75–450 aktif), **Profesional** (Cloud Cirrus, maks 60–300 aktif), dan **Exclusive** (VPS Turbo EPYC, maks 100–600 aktif). Pilih topik di bawah atau langsung chat WhatsApp kami.`,
    quickReplies: INITIAL_QUICK_REPLIES,
    showWaCta: true,
    updatedContext,
    action: null
  };
}

export function buildChatWhatsAppUrl(phone = BRAND_CONFIG.whatsappNumber, context = createInitialChatContext()) {
  const cleanPhone = String(phone).replace(/\D/g, "");
  const packageInterest = context.selectedPackage || "Belum dipilih (Ingin rekomendasi kelas & spek server)";

  const needsParts = [];
  if (context.bimbelName) needsParts.push(`Bimbel/Lembaga: ${context.bimbelName}`);
  if (context.participants) needsParts.push(`Estimasi: ${context.participants}`);
  if (context.topicsAsked && context.topicsAsked.length > 0) {
    needsParts.push(`Topik: ${context.topicsAsked.join(", ")}`);
  }
  if (context.lastQueries && context.lastQueries.length > 0) {
    needsParts.push(`Pertanyaan: "${context.lastQueries.join(" | ")}"`);
  }

  const needsSummary = needsParts.length > 0 ? needsParts.join(" • ") : "Konsultasi paket kelas server & sistem CAT Bimbel";

  const lines = [
    `Halo Tim Wadiweb CAT, saya baru saja berkonsultasi dengan Derema di website terkait sistem CAT Bimbel & Ujian (TNI / Polri / Kedinasan / Akademik).`,
    ``,
    `*Rangkuman Konsultasi Bersama Derema:*`,
    `- Minat Kelas / Paket: ${packageInterest}`,
    `- Kebutuhan / Pertanyaan: ${needsSummary}`,
    `- Asal Portal: ${BRAND_CONFIG.targetDomain}`,
    ``,
    `Mohon dibantu info aktivasi dan penawaran terbaiknya. Terima kasih!`
  ];

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
}

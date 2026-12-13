// ponytail: static config module; upgrade ke REST API / JSON endpoint saat butuh CMS admin terpusat

export const BRAND_CONFIG = {
  name: "Wadiweb CAT",
  parentDomain: "wadiweb.my.id",
  targetDomain: "cat.wadiweb.my.id",
  whatsappNumber: "6285133383215",
  tagline: "Platform Simulasi CAT Serbaguna untuk Bimbel TNI, Polri, Sekolah Kedinasan & Akademik Umum",
  demoDurationMinutes: 15,
  maxExamViolations: 3,
  officeAddress: {
    place: "Kesatrian Amji Attak Korps Brimob Polri",
    street: "Jalan Seruni III No D.2",
    region: "Pasir Gn. Sel., Kec. Cimanggis, Kota Depok, Jawa Barat",
    postalCode: "16451",
    full: "Kesatrian Amji Attak Korps Brimob Polri, Jalan Seruni III No D.2, Pasir Gn. Sel., Kec. Cimanggis, Kota Depok, Jawa Barat 16451"
  },
  googleMapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Kesatrian+Amji+Attak+Korps+Brimob+Polri+Jalan+Seruni+III+No+D.2+Pasir+Gunung+Selatan+Cimanggis+Depok+16451",
  googleMapsEmbedUrl:
    "https://maps.google.com/maps?q=Kesatrian%20Amji%20Attak%20Korps%20Brimob%20Polri%2C%20Jalan%20Seruni%20III%20No%20D.2%2C%20Pasir%20Gunung%20Selatan%2C%20Cimanggis%2C%20Depok%2016451&t=&z=16&ie=UTF8&iwloc=&output=embed"
};

export const NAV_PAGES = [
  { id: "beranda", label: "Beranda", title: "Wadiweb CAT — Sistem Simulasi CAT Profesional" },
  { id: "keunggulan", label: "Keunggulan", title: "Keunggulan & Keamanan Anti-Cheat — Wadiweb CAT" },
  { id: "demo-cat", label: "Demo CAT", title: "Demo Interaktif Simulator Ujian — Wadiweb CAT" },
  { id: "paket-harga", label: "Paket Harga", title: "Paket Harga Kere Hore, Profesional & Exclusive — Wadiweb CAT" },
  { id: "faq", label: "FAQ", title: "Pertanyaan Umum (FAQ) — Wadiweb CAT" },
  { id: "pesan", label: "Pesan Sekarang", title: "Pemesanan & Konsultasi — Wadiweb CAT" }
];

export const FEATURES = [
  {
    icon: `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`,
    badge: "Standar BKN & TNI/Polri",
    title: "Tampilan Mirip Ujian CAT Resmi",
    desc: "Navigasi nomor soal real-time (hijau terjawab, kuning ragu-ragu, abu kosong) dan countdown timer presisi standar BKN, TNI, Polri & Kedinasan."
  },
  {
    icon: `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    badge: "Active Proctoring",
    title: "Proteksi Anti-Cheat Berlapis",
    desc: "Deteksi pindah tab/jendela otomatis, blokir klik kanan & copy-paste naskah soal, validasi sesi anti-submit ganda, serta log pelanggaran pengawas."
  },
  {
    icon: `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    badge: "Zero Data Loss",
    title: "Autosave Jawaban Instan",
    desc: "Jawaban peserta tersimpan otomatis di perangkat tiap klik. Aman dari refresh tidak sengaja atau koneksi internet peserta yang tidak stabil."
  },
  {
    icon: `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>`,
    badge: "Multi-Modul",
    title: "Penilaian Otomatis & Analitik",
    desc: "Mendukung SKD (TWK, TIU, TKP bobot 1-5), TPA, Psikologi/Kecermatan, hingga ujian akademik sekolah dengan export rekap Excel/CSV."
  },
  {
    icon: `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>`,
    badge: "PC hingga Smartphone",
    title: "Responsif Penuh Multi-Device",
    desc: "Antarmuka ergonomis ramah layar sentuh. Berjalan mulus di HP Android/iOS, tablet, laptop, maupun PC laboratorium sekolah/bimbel."
  },
  {
    icon: `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>`,
    badge: "Siap Branding",
    title: "Custom Logo & Domain Bimbel",
    desc: "Tampilkan logo, warna, dan identitas lembaga Anda sendiri di subdomain cat.wadiweb.my.id atau domain pribadi bimbel (white-label)."
  }
];

export const SECURITY_FEATURES = [
  {
    id: "tab-switch",
    title: "Deteksi Pindah Tab & Jendela Browser",
    badge: "Active Proctoring",
    desc: "Sistem mendeteksi saat peserta beralih tab, meminimalkan browser, atau membuka aplikasi lain, memicu peringatan otomatis & pencatatan log pelanggaran."
  },
  {
    id: "copy-paste",
    title: "Blokir Klik Kanan & Salin Teks Soal",
    badge: "Content Shield",
    desc: "Mencegah klik kanan (context menu), drag seleksi teks, shortcut salin/tempel (Ctrl+C/Ctrl+V), dan shortcut inspeksi umum selama ujian aktif."
  },
  {
    id: "session-lock",
    title: "Autosave Lokal & Anti-Submit Ganda",
    badge: "Data Integrity",
    desc: "Jawaban peserta disimpan otomatis tiap detik. Jika tab ter-refresh, posisi & jawaban tetap utuh serta dilindungi token submit sekali pakai."
  },
  {
    id: "cross-device",
    title: "Responsif Multi-Device & Mobile Safe",
    badge: "Cross-Platform",
    desc: "Dukungan penuh untuk smartphone, tablet, laptop, hingga PC lab sekolah dengan antarmuka ergonomis tanpa mengorbankan proteksi keamanan."
  }
];

export const DEPLOYMENT_STEPS = [
  {
    step: "01",
    title: "Pilih Kelas & Spek Server",
    desc: "Sesuaikan kelas infrastruktur (Kere Hore, Profesional, atau Exclusive) dengan jumlah peserta aktif bersamaan di bimbel Anda."
  },
  {
    step: "02",
    title: "Setup Server & Branding",
    desc: "Tim Wadiweb memasang engine CAT, konfigurasi performa & anti-cheat, serta memasang logo dan nama lembaga Anda dalam 1x24 jam."
  },
  {
    step: "03",
    title: "Upload Bank Soal & Ujian Live",
    desc: "Impor bank soal via template Excel/Word, bagikan tautan ujian ke peserta, dan pantau skor hasil tryout secara instan."
  }
];

function formatRupiah(num) {
  return `Rp ${Number(num).toLocaleString("id-ID")}`;
}

function buildDurations(classMeta, specMeta, pricingRows) {
  const monthlyPrice = pricingRows[0].priceNum;
  return pricingRows.map((row) => {
    const months = row.months;
    const perMonth = Math.round(row.priceNum / months);
    const compareBase = months === 1 ? row.originalPriceNum : monthlyPrice * months;
    const savingsNum = Math.max(0, compareBase - row.priceNum);
    const savingsBadge = savingsNum > 0 ? `Hemat ${formatRupiah(savingsNum)}` : "";
    const savingsDesc =
      months === 1
        ? `Hemat ${formatRupiah(savingsNum)} dari harga normal ${formatRupiah(compareBase)}`
        : `Setara ${formatRupiah(perMonth)}/bln • Hemat ${formatRupiah(savingsNum)} vs bayar bulanan`;

    return {
      id: `${classMeta.id}-${specMeta.ramKey}-${row.durKey}`,
      durKey: row.durKey,
      months,
      duration: row.duration,
      priceNum: row.priceNum,
      price: formatRupiah(row.priceNum),
      perMonthNum: perMonth,
      perMonth: formatRupiah(perMonth),
      originalPriceNum: compareBase,
      originalPrice: formatRupiah(compareBase),
      savingsNum,
      savingsBadge,
      savingsDesc,
      popular: Boolean(row.popular),
      features: [
        `Maks. ${specMeta.maxActive} peserta online/aktif bersamaan`,
        `Infrastruktur: ${classMeta.infraLabel}`,
        `Spek: ${specMeta.specs}`,
        ...classMeta.classPerks,
        ...row.extraFeatures
      ]
    };
  });
}

// 3 Kelas Utama: Kere Hore (Cloud VPS Lite), Profesional (Cloud Hosting Cirrus), Exclusive (Cloud VPS Turbo)
// Setiap kelas memiliki 3 spek (2 GB, 4 GB, 8 GB) dan 4 tenor (1 Bulan, 3 Bulan, 6 Bulan, 1 Tahun).
const RAW_CLASSES = [
  {
    id: "kere-hore",
    name: "Paket Kere Hore",
    shortName: "Kere Hore",
    badge: "Hemat & Ekonomis",
    popular: false,
    accentTheme: "emerald",
    infraName: "Cloud VPS Lite",
    infraLabel: "Cloud VPS Lite (Intel Xeon, KVM, SSD NVMe RAID10)",
    datacenter: "Jakarta, Indonesia",
    tagline: "Solusi paling ekonomis untuk bimbel rintisan, uji coba tryout perdana, hingga event terfokus dengan resource VPS dedicated.",
    idealFor: "Bimbel rintisan, tes coba 30–75 siswa, hingga tryout berkala hemat anggaran",
    maxRangeLabel: "75 – 450 peserta aktif",
    startPrice: "Rp 299.000",
    classPerks: [
      "Server Jakarta low-latency (<30 ms)",
      "Anti-Cheat Tab-Switch & Autosave Lokal",
      "All-in Setup & Lisensi Sistem CAT"
    ],
    specs: [
      {
        id: "kere-hore-2gb",
        ramKey: "2gb",
        name: "VPS Lite 2 GB RAM",
        shortLabel: "2 GB RAM",
        specs: "2 Core CPU | 2 GB RAM | 30 GB NVMe",
        shortSpec: "2 Core • 2 GB RAM • 30 GB NVMe",
        cpu: "2 Core",
        ram: "2 GB",
        storage: "30 GB NVMe",
        extraLimit: "Dedicated KVM",
        maxActive: 75,
        limitLabel: "Maks. 75 peserta aktif bersamaan",
        badge: "Hemat & Ideal untuk 40–75 Peserta",
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 299000, originalPriceNum: 350000, popular: false, extraFeatures: ["Setup cepat 1x24 jam di subdomain", "Export rekap nilai Excel/CSV"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 799000, originalPriceNum: 897000, popular: true, extraFeatures: ["Branding logo & nama bimbel", "Upload soal mandiri via template Excel"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 1499000, originalPriceNum: 1794000, popular: false, extraFeatures: ["Bantuan migrasi bank soal awal", "Custom subdomain khusus bimbel"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 2699000, originalPriceNum: 3588000, popular: false, extraFeatures: ["Bank soal & sesi ujian unlimited", "Pemeliharaan rutin penuh 1 tahun"] }
        ]
      },
      {
        id: "kere-hore-4gb",
        ramKey: "4gb",
        name: "VPS Lite 4 GB RAM",
        shortLabel: "4 GB RAM",
        specs: "3 Core CPU | 4 GB RAM | 60 GB NVMe",
        shortSpec: "3 Core • 4 GB RAM • 60 GB NVMe",
        cpu: "3 Core",
        ram: "4 GB",
        storage: "60 GB NVMe",
        extraLimit: "Dedicated KVM",
        maxActive: 180,
        limitLabel: "Maks. 180 peserta aktif bersamaan",
        badge: "Terlaris Kelas Kere Hore",
        popularSpec: true,
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 549000, originalPriceNum: 650000, popular: false, extraFeatures: ["Stabil untuk tryout 100–180 siswa", "Export rekap nilai & ranking instan"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 1499000, originalPriceNum: 1647000, popular: true, extraFeatures: ["Branding logo & warna bimbel", "Modul SKD, TPA, Psikologi & Akademik"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 2799000, originalPriceNum: 3294000, popular: false, extraFeatures: ["Analitik kelemahan materi siswa", "Custom subdomain khusus bimbel"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 5199000, originalPriceNum: 6588000, popular: false, extraFeatures: ["Dukungan teknis prioritas 1 tahun", "Gratis setup ulang antar-gelombang"] }
        ]
      },
      {
        id: "kere-hore-8gb",
        ramKey: "8gb",
        name: "VPS Lite 8 GB RAM",
        shortLabel: "8 GB RAM",
        specs: "4 Core CPU | 8 GB RAM | 100 GB NVMe",
        shortSpec: "4 Core • 8 GB RAM • 100 GB NVMe",
        cpu: "4 Core",
        ram: "8 GB",
        storage: "100 GB NVMe",
        extraLimit: "Dedicated KVM",
        maxActive: 450,
        limitLabel: "Maks. 450 peserta aktif bersamaan",
        badge: "Skala Besar Hemat",
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 1099000, originalPriceNum: 1299000, popular: false, extraFeatures: ["Siap tryout akbar hingga 450 aktif", "Export laporan lengkap Excel/CSV"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 3099000, originalPriceNum: 3297000, popular: true, extraFeatures: ["Custom passing grade & bobot nilai", "Branding penuh portal ujian"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 5899000, originalPriceNum: 6594000, popular: false, extraFeatures: ["Multi-kelas & multi-cabang bimbel", "Cetak rapor evaluasi PDF siswa"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 10999000, originalPriceNum: 13188000, popular: false, extraFeatures: ["White-label domain milik bimbel", "Pendampingan teknis hari-H tryout"] }
        ]
      }
    ]
  },
  {
    id: "profesional",
    name: "Paket Profesional",
    shortName: "Profesional",
    badge: "Paling Populer",
    popular: true,
    accentTheme: "blue",
    infraName: "Cloud Hosting Cirrus",
    infraLabel: "Cloud Hosting Cirrus (Semi-Dedicated, Speed Booster & Remote Backup)",
    datacenter: "Jakarta, Indonesia",
    tagline: "Pilihan favorit pemilik bimbel aktif. Infrastruktur semi-dedicated dengan Speed Booster, 100% MySQL CPU, dan backup otomatis harian.",
    idealFor: "Bimbel aktif TNI/Polri/Kedinasan yang butuh stabilitas tinggi, backup otomatis & terima beres",
    maxRangeLabel: "60 – 300 peserta aktif",
    startPrice: "Rp 449.000",
    classPerks: [
      "Speed Booster + 100% MySQL CPU & Remote Backup",
      "Anti-Cheat Active Proctoring + Log Pengawas",
      "Managed Terima Beres + Aktivasi Cepat"
    ],
    specs: [
      {
        id: "profesional-2gb",
        ramKey: "2gb",
        name: "Cirrus 2 GB RAM",
        shortLabel: "2 GB RAM",
        specs: "2 Core CPU | 2 GB RAM | 40 GB Cloud NVMe",
        shortSpec: "2 Core • 2 GB RAM • 40 GB NVMe • EP 50",
        cpu: "2 Core",
        ram: "2 GB",
        storage: "40 GB Cloud NVMe",
        extraLimit: "Entry Process 50",
        maxActive: 60,
        limitLabel: "Maks. 60 peserta aktif bersamaan",
        badge: "Cepat Tayang & Stabil (40–60 Peserta)",
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 449000, originalPriceNum: 520000, popular: false, extraFeatures: ["Tayang kilat & bebas repot maintenance", "Backup remote otomatis & SSL aktif"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 1249000, originalPriceNum: 1347000, popular: true, extraFeatures: ["Branding logo & identitas bimbel", "Export rekap nilai & pembahasan"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 2349000, originalPriceNum: 2694000, popular: false, extraFeatures: ["Custom subdomain + bantu input soal", "Grafik perkembangan skor siswa"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 3299000, originalPriceNum: 5388000, popular: false, extraFeatures: ["Diskon tahunan super hemat", "Gratis domain .cloud + support VIP"] }
        ]
      },
      {
        id: "profesional-4gb",
        ramKey: "4gb",
        name: "Cirrus 4 GB RAM",
        shortLabel: "4 GB RAM",
        specs: "3 Core CPU | 4 GB RAM | 80 GB Cloud NVMe",
        shortSpec: "3 Core • 4 GB RAM • 80 GB NVMe • EP 75",
        cpu: "3 Core",
        ram: "4 GB",
        storage: "80 GB Cloud NVMe",
        extraLimit: "Entry Process 75",
        maxActive: 150,
        limitLabel: "Maks. 150 peserta aktif bersamaan",
        badge: "Rekomendasi Utama Bimbel",
        popularSpec: true,
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 649000, originalPriceNum: 750000, popular: false, extraFeatures: ["Lancar untuk kelas intensif 100–150 siswa", "Speed Booster & 100% MySQL CPU"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 1799000, originalPriceNum: 1947000, popular: true, extraFeatures: ["Pilihan terlaris program 3 bulan", "Branding portal + analitik butir soal"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 3399000, originalPriceNum: 3894000, popular: false, extraFeatures: ["Custom subdomain / domain bimbel", "Pendampingan teknis prioritas"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 5299000, originalPriceNum: 7788000, popular: false, extraFeatures: ["Hemat Rp 2,48 juta dibanding bulanan", "Gratis domain .cloud + full managed"] }
        ]
      },
      {
        id: "profesional-8gb",
        ramKey: "8gb",
        name: "Cirrus 8 GB RAM",
        shortLabel: "8 GB RAM",
        specs: "4 Core CPU | 8 GB RAM | 160 GB Cloud NVMe",
        shortSpec: "4 Core • 8 GB RAM • 160 GB NVMe • EP 75",
        cpu: "4 Core",
        ram: "8 GB",
        storage: "160 GB Cloud NVMe",
        extraLimit: "Entry Process 75",
        maxActive: 300,
        limitLabel: "Maks. 300 peserta aktif bersamaan",
        badge: "Kapasitas Besar Managed",
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 1099000, originalPriceNum: 1299000, popular: false, extraFeatures: ["Storage lega 160 GB untuk bank soal gambar", "Managed cPanel & backup remote"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 3099000, originalPriceNum: 3297000, popular: true, extraFeatures: ["Multi-modul SKD, Psikologi & Akademik", "Rekap ranking & rapor evaluasi PDF"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 5999000, originalPriceNum: 6594000, popular: false, extraFeatures: ["White-label domain milik lembaga", "Priority WhatsApp technical support"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 9299000, originalPriceNum: 13188000, popular: false, extraFeatures: ["Hemat Rp 3,88 juta dibanding bulanan", "Gratis domain .cloud + SLA monitoring"] }
        ]
      }
    ]
  },
  {
    id: "exclusive",
    name: "Paket Exclusive",
    shortName: "Exclusive",
    badge: "Performa Enterprise",
    popular: false,
    accentTheme: "violet",
    infraName: "Cloud VPS Turbo",
    infraLabel: "Cloud VPS Turbo (AMD EPYC Genoa, HA NVMe Replicated, 40GbE & Auto Snapshot)",
    datacenter: "Jakarta, Indonesia",
    tagline: "Kelas performa tertinggi dengan prosesor AMD EPYC Genoa dan storage High-Availability terdistribusi untuk tryout akbar tanpa kompromi.",
    idealFor: "Bimbel besar, multi-cabang, sekolah kedinasan & event tryout nasional berkapasitas tinggi",
    maxRangeLabel: "100 – 600 peserta aktif",
    startPrice: "Rp 649.000",
    classPerks: [
      "AMD EPYC Genoa + HA NVMe & Auto Snapshot",
      "Jaringan Internal 40GbE Anti-Bottleneck",
      "Dedicated White-Label + VIP Standby Hari-H"
    ],
    specs: [
      {
        id: "exclusive-2gb",
        ramKey: "2gb",
        name: "VPS Turbo 2 GB RAM",
        shortLabel: "2 GB RAM",
        specs: "2 Core AMD EPYC | 2 GB RAM | 40 GB HA NVMe",
        shortSpec: "2 Core EPYC • 2 GB RAM • 40 GB HA NVMe",
        cpu: "2 Core EPYC",
        ram: "2 GB",
        storage: "40 GB HA NVMe",
        extraLimit: "HA Cluster + Snapshot",
        maxActive: 100,
        limitLabel: "Maks. 100 peserta aktif bersamaan",
        badge: "Entry Enterprise EPYC",
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 649000, originalPriceNum: 750000, popular: false, extraFeatures: ["Respon klik soal ultra cepat (<50 ms)", "Snapshot otomatis sebelum hari ujian"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 1799000, originalPriceNum: 1947000, popular: true, extraFeatures: ["Branding penuh & custom bobot nilai", "Tuning Nginx/PHP-FPM/DB dedicated"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 3399000, originalPriceNum: 3894000, popular: false, extraFeatures: ["Custom domain pribadi lembaga", "Laporan analitik PDF & Excel lengkap"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 6299000, originalPriceNum: 7788000, popular: false, extraFeatures: ["Prioritas SLA & monitoring 24/7", "Pendampingan teknis hari-H ujian"] }
        ]
      },
      {
        id: "exclusive-4gb",
        ramKey: "4gb",
        name: "VPS Turbo 4 GB RAM",
        shortLabel: "4 GB RAM",
        specs: "3 Core AMD EPYC | 4 GB RAM | 80 GB HA NVMe",
        shortSpec: "3 Core EPYC • 4 GB RAM • 80 GB HA NVMe",
        cpu: "3 Core EPYC",
        ram: "4 GB",
        storage: "80 GB HA NVMe",
        extraLimit: "HA Cluster + Snapshot",
        maxActive: 250,
        limitLabel: "Maks. 250 peserta aktif bersamaan",
        badge: "Favorit Kelas Exclusive",
        popularSpec: true,
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 1199000, originalPriceNum: 1399000, popular: false, extraFeatures: ["Tahan spike login 250 siswa serentak", "Auto Snapshot & HA storage failover"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 3399000, originalPriceNum: 3597000, popular: true, extraFeatures: ["White-label penuh domain bimbel", "Kustomisasi modul psikotes & kecermatan"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 6399000, originalPriceNum: 7194000, popular: false, extraFeatures: ["Dukungan multi-admin & multi-cabang", "Bantu migrasi seluruh bank soal"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 11799000, originalPriceNum: 14388000, popular: false, extraFeatures: ["VIP Engineer standby saat tryout akbar", "Hemat Rp 2,58 juta per tahun"] }
        ]
      },
      {
        id: "exclusive-8gb",
        ramKey: "8gb",
        name: "VPS Turbo 8 GB RAM",
        shortLabel: "8 GB RAM",
        specs: "4 Core AMD EPYC | 8 GB RAM | 160 GB HA NVMe",
        shortSpec: "4 Core EPYC • 8 GB RAM • 160 GB HA NVMe",
        cpu: "4 Core EPYC",
        ram: "8 GB",
        storage: "160 GB HA NVMe",
        extraLimit: "HA Cluster + Snapshot",
        maxActive: 600,
        limitLabel: "Maks. 600 peserta aktif bersamaan",
        badge: "Flagship Tryout Akbar",
        pricing: [
          { durKey: "1bln", months: 1, duration: "1 Bulan", priceNum: 2149000, originalPriceNum: 2499000, popular: false, extraFeatures: ["High concurrency 600 peserta serentak", "Dedicated tuning & load test sebelum acara"] },
          { durKey: "3bln", months: 3, duration: "3 Bulan", priceNum: 5999000, originalPriceNum: 6447000, popular: true, extraFeatures: ["White-label enterprise + multi-cabang", "Rapor PDF otomatis & analitik grafik"] },
          { durKey: "6bln", months: 6, duration: "6 Bulan", priceNum: 11499000, originalPriceNum: 12894000, popular: false, extraFeatures: ["Backup snapshot berlapis & isolasi penuh", "Dedicated account & engineer support"] },
          { durKey: "1thn", months: 12, duration: "1 Tahun", priceNum: 21499000, originalPriceNum: 25788000, popular: false, extraFeatures: ["Solusi tahunan skala nasional/instansi", "Hemat Rp 4,28 juta + full VIP SLA"] }
        ]
      }
    ]
  }
];

export const PACKAGE_CLASSES = RAW_CLASSES.map((cls) => ({
  ...cls,
  specs: cls.specs.map((spec) => ({
    ...spec,
    classId: cls.id,
    className: cls.name,
    infraName: cls.infraName,
    infraLabel: cls.infraLabel,
    durations: buildDurations(cls, spec, spec.pricing)
  }))
}));

// Flat list seluruh spek (9 spek = 3 kelas x 3 spek RAM)
export const ALL_SPECS = PACKAGE_CLASSES.flatMap((cls) => cls.specs);

// Flat list seluruh kombinasi paket (36 paket = 3 kelas x 3 spek x 4 tenor)
export const ALL_PACKAGES = ALL_SPECS.flatMap((spec) =>
  spec.durations.map((dur) => ({
    id: dur.id,
    classId: spec.classId,
    className: spec.className,
    infraName: spec.infraName,
    specId: spec.id,
    specName: spec.name,
    ramKey: spec.ramKey,
    specs: spec.specs,
    shortSpec: spec.shortSpec,
    maxActive: spec.maxActive,
    limitLabel: spec.limitLabel,
    durKey: dur.durKey,
    months: dur.months,
    duration: dur.duration,
    fullName: `${spec.className} — ${spec.name} (${dur.duration}) — ${dur.price}`,
    price: dur.price,
    priceNum: dur.priceNum,
    perMonth: dur.perMonth,
    originalPrice: dur.originalPrice,
    savingsBadge: dur.savingsBadge,
    savingsDesc: dur.savingsDesc,
    popular: dur.popular,
    features: dur.features
  }))
);

// Helper rekomendasi paket berdasarkan jumlah peserta aktif
export function recommendPackageForParticipants(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return null;
  // Prioritaskan Paket Profesional (Populer) bila masuk kapasitas, lalu Kere Hore / Exclusive
  const proMatch = PACKAGE_CLASSES.find((c) => c.id === "profesional").specs.find((s) => s.maxActive >= n);
  const budgetMatch = PACKAGE_CLASSES.find((c) => c.id === "kere-hore").specs.find((s) => s.maxActive >= n);
  const excMatch = PACKAGE_CLASSES.find((c) => c.id === "exclusive").specs.find((s) => s.maxActive >= n);
  return {
    recommended: proMatch || excMatch || PACKAGE_CLASSES[2].specs[2],
    budget: budgetMatch || PACKAGE_CLASSES[0].specs[2],
    exclusive: excMatch || PACKAGE_CLASSES[2].specs[2]
  };
}

export const FAQS = [
  {
    q: "Apa bedanya Paket Kere Hore, Paket Profesional, dan Paket Exclusive?",
    a: "Perbedaan utamanya ada pada kelas infrastruktur server Jakarta: Kere Hore memakai Cloud VPS Lite (paling hemat & fleksibel, 75–450 aktif), Profesional (Populer) memakai Cloud Hosting Cirrus semi-dedicated lengkap dengan Speed Booster & Remote Backup (60–300 aktif, cepat tayang & terima beres), sedangkan Exclusive memakai Cloud VPS Turbo berprosesor AMD EPYC Genoa + HA NVMe & Auto Snapshot untuk performa enterprise hingga 600 peserta aktif serentak."
  },
  {
    q: "Apa maksud batas peserta online / aktif bersamaan pada tiap spek?",
    a: "Batas peserta aktif bersamaan (concurrency) adalah jumlah siswa yang login dan mengerjakan ujian pada jam yang sama tanpa lag atau error. Contohnya, untuk tes 40–60 siswa serentak Anda sudah sangat aman memakai Profesional Cirrus 2 GB (maks. 60 aktif) atau Kere Hore VPS Lite 2 GB (maks. 75 aktif)."
  },
  {
    q: "Apakah harga di tiap paket sudah all-in (server + aplikasi CAT + setup)?",
    a: "Ya, seluruh harga yang tercantum sudah all-in mencakup biaya cloud server/hosting, lisensi platform Wadiweb CAT, instalasi & konfigurasi keamanan Anti-Cheat, serta pemeliharaan dasar sesuai durasi berlangganan."
  },
  {
    q: "Mengapa memilih tenor 3 Bulan, 6 Bulan, atau 1 Tahun jauh lebih hemat?",
    a: "Tenor jangka panjang menghilangkan biaya setup ulang bulanan dan mendapat subsidi efisiensi infrastruktur, sehingga Anda bisa menghemat ratusan ribu hingga lebih dari Rp 4 juta per tahun dibanding memperpanjang bulanan."
  },
  {
    q: "Apakah sistem CAT ini bisa dipakai untuk TNI, Polri, Kedinasan, CPNS & Ujian Sekolah?",
    a: "Bisa untuk semua jenis ujian. Mendukung seleksi TNI (Akmil/Bintara/Tamtama), Polri, Sekolah Kedinasan (IPDN, STAN, STIS, Poltekip), CPNS/SKD standar BKN (bobot TKP 1–5), Psikologi/Kecermatan, SNBT, hingga ujian sekolah dengan passing grade kustom."
  },
  {
    q: "Bagaimana cara memasukkan bank soal milik bimbel kami?",
    a: "Anda cukup mengisi template Excel/Word sederhana yang kami sediakan, lalu unggah dari panel admin atau kirimkan naskah soal ke tim Wadiweb untuk dibantu proses input awalnya."
  },
  {
    q: "Berapa lama waktu aktivasi jika saya butuh tes cepat hari ini?",
    a: "Untuk aktivasi cepat (misalnya tes uji coba bimbel hari ini), Paket Profesional (Cloud Hosting Cirrus) maupun Kere Hore (VPS Lite) dapat kami siapkan dalam hitungan jam hingga maksimal 1x24 jam setelah konfirmasi via WhatsApp."
  }
];

export const DEMO_QUESTIONS = [
  {
    id: 1,
    category: "Wawasan Kebangsaan (TWK) — TNI/Polri/Kedinasan",
    question: "Sumpah Pemuda 28 Oktober 1928 merupakan tonggak persatuan bangsa. Makna utama persatuan dalam konteks pertahanan dan keamanan negara bagi calon aparatur/abdi negara adalah...",
    options: [
      "Mengutamakan kepentingan daerah asal di atas kepentingan nasional",
      "Mewujudkan kesadaran bela negara dan kesetiaan mutlak kepada keutuhan NKRI",
      "Membatasi kerja sama antar institusi pemerintah",
      "Memprioritaskan kelompok tertentu dalam penegakan hukum",
      "Menyerahkan seluruh tanggung jawab kedaulatan kepada pihak asing"
    ],
    answerIndex: 1,
    explanation: "Nilai luhur Sumpah Pemuda menegaskan satu tanah air, satu bangsa, dan satu bahasa persatuan sebagai fondasi utama kesadaran bela negara dan keutuhan NKRI."
  },
  {
    id: 2,
    category: "Pengetahuan Umum & Ketatanegaraan",
    question: "Berdasarkan UUD 1945 pasal 30 ayat (2), usaha pertahanan dan keamanan negara dilaksanakan melalui sistem pertahanan dan keamanan rakyat semesta (Sishankamrata) dengan komponen utama yaitu...",
    options: [
      "Kepolisian Negara RI dan Satuan Pengamanan Swakarsa",
      "Tentara Nasional Indonesia dan Kepolisian Negara Republik Indonesia",
      "Lembaga Peradilan dan Kementerian Pertahanan",
      "Organisasi kemasyarakatan dan seluruh partai politik",
      "Pemerintah Daerah dan Satpol PP"
    ],
    answerIndex: 1,
    explanation: "Pasal 30 ayat (2) UUD 1945 menyatakan TNI dan Polri merupakan kekuatan utama dalam sistem pertahanan dan keamanan rakyat semesta, sedangkan rakyat sebagai kekuatan pendukung."
  },
  {
    id: 3,
    category: "Numerik / Intelegensia Umum (TIU)",
    question: "Dalam sebuah tes kesamaptaan fisik, seorang peserta berlari 12 menit menempuh jarak 2.800 meter. Jika kecepatannya konstan, berapa meter jarak yang ditempuh dalam 18 menit?",
    options: [
      "3.600 meter",
      "3.900 meter",
      "4.000 meter",
      "4.200 meter",
      "4.500 meter"
    ],
    answerIndex: 3,
    explanation: "Kecepatan = 2.800 m / 12 menit = 233,33 m/menit. Jarak dalam 18 menit = (18 / 12) × 2.800 = 1,5 × 2.800 = 4.200 meter."
  },
  {
    id: 4,
    category: "Deret Angka / Logika Kuantitatif",
    question: "Perhatikan pola deret angka berikut: 4, 9, 19, 39, 79, ... Angka selanjutnya adalah:",
    options: [
      "149",
      "158",
      "159",
      "161",
      "169"
    ],
    answerIndex: 2,
    explanation: "Pola deret adalah dikali 2 lalu ditambah 1 (Un = 2 × Un-1 + 1). Maka 79 × 2 + 1 = 159."
  },
  {
    id: 5,
    category: "Penalaran Logis (Silogisme)",
    question: "Semua calon aparatur abdi negara (TNI/Polri/Kedinasan) wajib lulus tes kesehatan dan psikologi. Budi adalah peserta yang lulus tes kesehatan tetapi tidak lulus tes psikologi. Kesimpulan yang tepat adalah...",
    options: [
      "Budi tetap dinyatakan lulus karena sehat jasmani",
      "Budi tidak memenuhi syarat kelulusan seleksi",
      "Budi hanya perlu mengulang tes akademik saja",
      "Budi otomatis diikutsertakan tahap pantukhir",
      "Tidak dapat ditarik kesimpulan"
    ],
    answerIndex: 1,
    explanation: "Syarat wajib menggunakan konjungsi (kesehatan DAN psikologi). Gagal pada salah satu syarat berarti gugur dari persyaratan kelulusan seleksi."
  },
  {
    id: 6,
    category: "Kemampuan Verbal (Analogi Kata)",
    question: "Pilihlah pasangan kata yang memiliki hubungan paling setara dengan: KOMPAS : ARAH",
    options: [
      "Termometer : Suhu",
      "Kamera : Foto",
      "Buku : Perpustakaan",
      "Jam : Tangan",
      "Pena : Kertas"
    ],
    answerIndex: 0,
    explanation: "Kompas adalah alat untuk mengukur/menunjukkan Arah, sebagaimana Termometer adalah alat untuk mengukur Suhu."
  },
  {
    id: 7,
    category: "Wawasan Kebangsaan (Pancasila)",
    question: "Sila keempat Pancasila menekankan musyawarah mufakat. Sikap yang mencerminkan pengamalan sila ini dalam lingkungan kepemimpinan aparatur negara adalah...",
    options: [
      "Mengutamakan musyawarah dan menghargai masukan bersama demi kepentingan publik",
      "Mengambil keputusan secara sepihak tanpa mendengar pertimbangan teknis",
      "Mendahulukan kepentingan kelompok sendiri di atas kepentingan bangsa",
      "Memaksakan kehendak pribadi kepada bawahan secara mutlak",
      "Menghindari tanggung jawab tugas saat terjadi kendala operasional"
    ],
    answerIndex: 0,
    explanation: "Sila keempat mengajarkan musyawarah untuk mufakat yang diliputi oleh semangat kekeluargaan dan hikmat kebijaksanaan."
  },
  {
    id: 8,
    category: "Aritmetika Sosial & Logika Matematika",
    question: "Sebuah bimbel kedinasan memberikan diskon pendaftaran 20% untuk paket reguler seharga Rp 1.250.000. Berapa biaya yang harus dibayar peserta setelah diskon?",
    options: [
      "Rp 950.000",
      "Rp 1.000.000",
      "Rp 1.050.000",
      "Rp 1.100.000",
      "Rp 1.150.000"
    ],
    answerIndex: 1,
    explanation: "Diskon 20% dari Rp 1.250.000 = Rp 250.000. Biaya setelah diskon = Rp 1.250.000 - Rp 250.000 = Rp 1.000.000."
  }
];

export function calculateExamScore(questions, answersMap) {
  let correct = 0;
  let answered = 0;
  const details = questions.map((q) => {
    const selected = answersMap[q.id];
    const isAnswered = typeof selected === "number";
    const isCorrect = isAnswered && selected === q.answerIndex;
    if (isAnswered) answered += 1;
    if (isCorrect) correct += 1;
    return {
      id: q.id,
      category: q.category,
      selectedIndex: isAnswered ? selected : null,
      correctIndex: q.answerIndex,
      isCorrect
    };
  });

  const total = questions.length;
  const score100 = total > 0 ? Math.round((correct / total) * 100) : 0;
  const passed = score100 >= 65;

  return {
    total,
    answered,
    unanswered: total - answered,
    correct,
    wrong: answered - correct,
    score100,
    passed,
    details
  };
}

export function buildWhatsAppUrl(phone, orderData) {
  const cleanPhone = String(phone).replace(/\D/g, "");
  const lines = [
    `Halo Admin *Wadiweb CAT* (cat.wadiweb.my.id),`,
    `Saya ingin memesan / konsultasi layanan sistem CAT Ujian & Bimbel:`,
    ``,
    `- *Paket Pilihan*: ${orderData.packageName || "-"}`,
    `- *Nama / Lembaga*: ${orderData.clientName || "-"}`,
    `- *Program*: ${orderData.programCategory || "TNI / Polri / Kedinasan / Akademik"}`,
    `- *Estimasi Peserta*: ${orderData.participants || "-"} siswa`,
    `- *Catatan*: ${orderData.notes || "-"}`,
    ``,
    `Mohon info langkah aktivasi selanjutnya. Terima kasih.`
  ];
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
}

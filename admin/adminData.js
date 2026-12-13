// ponytail: localStorage-backed multi-tenant admin data; upgrade ke REST API + PostgreSQL/MySQL di VPS saat backend aktif

export const INFRA_CONFIG = {
  adminDomain: "admin.cat.wadiweb.my.id",
  rootPortalDomain: "cat.wadiweb.my.id",
  parentDomain: "wadiweb.my.id",
  serverName: "Cloud VPS Lite 2GB (DomaiNesia)",
  serverIp: "202.155.14.193",
  serverIpv6: "2001:df7:5300:18::647",
  datacenter: "Jakarta 02, Indonesia",
  os: "Ubuntu 26.04 LTS",
  specs: "2 Core CPU • 2 GB RAM • 30 GB NVMe",
  maxServerCapacity: 75,
  nameservers: ["aida.ns.cloudflare.com", "shane.ns.cloudflare.com"],
  dnsProvider: "Cloudflare"
};

export const DEFAULT_THEME_CONFIG = {
  brandName: "Wadiweb CAT",
  panelTitle: "Wadiweb CAT — Base Mode Admin",
  primaryColor: "#1d4ed8",
  navyColor: "#0f172a",
  accentColor: "#d97706",
  strictModeDefault: true,
  maxViolationsDefault: 3,
  autoFullscreenDefault: true
};

export const PACKAGE_OPTIONS = [
  { id: "kere-hore-2gb", label: "Kere Hore — VPS Lite 2 GB (Maks. 75 Aktif)", classId: "kere-hore", maxActive: 75, monthlyPrice: 299000 },
  { id: "kere-hore-4gb", label: "Kere Hore — VPS Lite 4 GB (Maks. 180 Aktif)", classId: "kere-hore", maxActive: 180, monthlyPrice: 549000 },
  { id: "kere-hore-8gb", label: "Kere Hore — VPS Lite 8 GB (Maks. 450 Aktif)", classId: "kere-hore", maxActive: 450, monthlyPrice: 1099000 },
  { id: "profesional-2gb", label: "Profesional — Cirrus 2 GB (Maks. 60 Aktif)", classId: "profesional", maxActive: 60, monthlyPrice: 449000 },
  { id: "profesional-4gb", label: "Profesional — Cirrus 4 GB (Maks. 150 Aktif)", classId: "profesional", maxActive: 150, monthlyPrice: 649000 },
  { id: "profesional-8gb", label: "Profesional — Cirrus 8 GB (Maks. 300 Aktif)", classId: "profesional", maxActive: 300, monthlyPrice: 1099000 },
  { id: "exclusive-2gb", label: "Exclusive — VPS Turbo 2 GB (Maks. 100 Aktif)", classId: "exclusive", maxActive: 100, monthlyPrice: 649000 },
  { id: "exclusive-4gb", label: "Exclusive — VPS Turbo 4 GB (Maks. 250 Aktif)", classId: "exclusive", maxActive: 250, monthlyPrice: 1199000 },
  { id: "exclusive-8gb", label: "Exclusive — VPS Turbo 8 GB (Maks. 600 Aktif)", classId: "exclusive", maxActive: 600, monthlyPrice: 2149000 }
];

// Seed awal: 1 klien pertama (Bimbel Cakra Henta — status Trial gratis uji coba)
export const INITIAL_CLIENTS = [
  {
    id: "cli-cakra-henta",
    name: "Bimbel Cakra Henta",
    slug: "cakrahenta",
    subdomain: "cakrahenta.cat.wadiweb.my.id",
    picName: "Admin Bimbel Cakra Henta",
    whatsapp: "6285133383215",
    program: "TNI / Polri & Sekolah Kedinasan",
    packageId: "kere-hore-2gb",
    packageLabel: "Kere Hore — VPS Lite 2 GB (Base Mode)",
    tenor: "Trial",
    isTrial: true,
    priceNum: 0,
    plannedParticipants: 40,
    maxCapacity: 75,
    status: "Trial",
    strictMode: true,
    themeAccent: "#1d4ed8",
    startDate: "2026-12-11",
    endDate: "2026-12-18",
    notes: "Klien pertama Wadiweb CAT — akun Trial uji coba 40 peserta aktif bersamaan."
  }
];

// Data jadwal, soal, dan monitoring awal dibiarkan bersih (clean) — terisi saat operasional live
export const INITIAL_EXAMS = [];
export const INITIAL_QUESTIONS = [];
export const INITIAL_MONITORING = [];

export function slugifySubdomain(name) {
  const cleaned = String(name || "")
    .toLowerCase()
    .replace(/^bimbel\s+/i, "")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
  return cleaned || "klien";
}

export function buildClientSubdomain(nameOrSlug) {
  const slug = slugifySubdomain(nameOrSlug);
  return `${slug}.${INFRA_CONFIG.rootPortalDomain}`;
}

export function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export function generateExamToken(prefix = "CAT") {
  const cleanPrefix = String(prefix).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || "CAT";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${cleanPrefix}-${suffix}`;
}

export function computeDashboardMetrics(clients, exams, questions) {
  const paidClients = clients.filter((c) => c.status === "Aktif").length;
  const trialClients = clients.filter((c) => c.status === "Trial" || c.isTrial).length;
  const runningClients = clients.filter((c) => c.status === "Aktif" || c.status === "Trial").length;
  const totalPlannedParticipants = clients.reduce((sum, c) => sum + Number(c.plannedParticipants || 0), 0);
  const totalRevenueMonthly = clients.reduce((sum, c) => sum + Number(c.isTrial || c.status === "Trial" ? 0 : c.priceNum || 0), 0);
  const serverUtilizationPct = Math.min(
    100,
    Math.round((totalPlannedParticipants / INFRA_CONFIG.maxServerCapacity) * 100)
  );
  return {
    totalClients: clients.length,
    activeClients: runningClients,
    paidClients,
    trialClients,
    totalPlannedParticipants,
    maxServerCapacity: INFRA_CONFIG.maxServerCapacity,
    serverUtilizationPct,
    totalExams: exams.length,
    totalQuestions: questions.length,
    totalRevenueMonthly
  };
}

export function buildNginxConfig(clients = INITIAL_CLIENTS) {
  const clientServerNames = clients.map((c) => c.subdomain).join(" ");
  return `# Nginx Config — Wadiweb CAT Multi-Tenant (${INFRA_CONFIG.serverIp})
# 1. Master Admin Panel: ${INFRA_CONFIG.adminDomain}
server {
    listen 80;
    server_name ${INFRA_CONFIG.adminDomain};

    root /var/www/wadiweb-cat/admin;
    index index.html;

    location /assets/ {
        alias /var/www/wadiweb-cat/assets/;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}

# 2. Portal Klien Aktif — CAT Siswa (/) + Admin Klien (/admin/)
server {
    listen 80;
    server_name ${clientServerNames || "*.cat.wadiweb.my.id"};

    root /var/www/wadiweb-cat/client;
    index index.html;

    location /assets/ {
        alias /var/www/wadiweb-cat/assets/;
    }

    location /admin/ {
        try_files $uri $uri/ /admin/index.html;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}

# Aktifkan SSL HTTPS otomatis setelah DNS Cloudflare diarahkan ke ${INFRA_CONFIG.serverIp}:
# sudo certbot --nginx -d ${INFRA_CONFIG.adminDomain}${clients.map((c) => ` -d ${c.subdomain}`).join("")}`;
}

export function buildMonitoringCsv(rows) {
  const header = ["Kode Peserta", "Nama Peserta", "Perangkat", "Progress (%)", "Pelanggaran", "Status", "Skor"];
  const body = rows.map((r) => [
    r.participantCode,
    `"${String(r.name || "").replace(/"/g, '""')}"`,
    `"${String(r.device || "").replace(/"/g, '""')}"`,
    r.progress,
    `${r.violations}/3`,
    `"${r.status}"`,
    r.score ?? "-"
  ]);
  return [header.join(","), ...body.map((b) => b.join(","))].join("\n");
}

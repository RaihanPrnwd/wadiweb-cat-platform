#!/usr/bin/env node
// Zero-dependency Native Node.js API Server untuk Wadiweb CAT Multi-Tenant
// Menyimpan data paket ujian/soal/rekap secara persisten per klien (JSON atomik)
// serta menyediakan endpoint Live Telemetry & Spectate real-time untuk 40-500 siswa serentak.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.CAT_API_PORT || 4100);
const HOST = process.env.CAT_API_HOST || "127.0.0.1";
const DATA_DIR = process.env.CAT_DATA_DIR || "/var/lib/wadiweb-cat/data";
const MAX_BODY_BYTES = 35 * 1024 * 1024; // 35 MB (muat ratusan soal + gambar figural)
const OFFLINE_THRESHOLD_MS = 20_000;
const STALE_PRUNE_MS = 6 * 60 * 60 * 1000;

fs.mkdirSync(DATA_DIR, { recursive: true });

// In-memory live telemetry & remote proctor command queues per tenant slug
// Map<slug, Map<sessionId, sessionObj>>
const liveByTenant = new Map();
// Map<slug, Map<sessionId, string>>
const commandsByTenant = new Map();

function sanitizeSlug(raw) {
  const clean = String(raw || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return clean || "cakrahenta";
}

function getTenantFile(slug) {
  return path.join(DATA_DIR, `${sanitizeSlug(slug)}.json`);
}

function getTenantLiveMap(slug) {
  const s = sanitizeSlug(slug);
  if (!liveByTenant.has(s)) liveByTenant.set(s, new Map());
  return liveByTenant.get(s);
}

function getTenantCmdMap(slug) {
  const s = sanitizeSlug(slug);
  if (!commandsByTenant.has(s)) commandsByTenant.set(s, new Map());
  return commandsByTenant.get(s);
}

function readTenantDisk(slug) {
  const file = getTenantFile(slug);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function writeTenantDiskAtomic(slug, payload) {
  const file = getTenantFile(slug);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload), "utf8");
  fs.renameSync(tmp, file);
}

function sendJson(res, statusCode, body) {
  const raw = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(raw);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Payload melebihi batas maksimal 35 MB."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("Format JSON tidak valid."));
      }
    });
    req.on("error", reject);
  });
}

function buildLiveList(slug) {
  const map = getTenantLiveMap(slug);
  const now = Date.now();
  const list = [];

  for (const [sessionId, item] of map.entries()) {
    const ageMs = now - (item.lastSeenAt || 0);
    if (ageMs > STALE_PRUNE_MS) {
      map.delete(sessionId);
      continue;
    }
    let computedStatus = item.status || "Aktif Mengerjakan";
    if (computedStatus !== "Selesai" && ageMs > OFFLINE_THRESHOLD_MS) {
      computedStatus = "Terputus / Offline";
    }
    list.push({
      ...item,
      status: computedStatus,
      isOnline: computedStatus !== "Selesai" && ageMs <= OFFLINE_THRESHOLD_MS,
      secondsSinceSeen: Math.max(0, Math.round(ageMs / 1000))
    });
  }

  // Urutkan: Terkunci dulu -> Online aktif -> Terputus -> Selesai
  const weight = (s) => {
    if (s.status.includes("Terkunci")) return 0;
    if (s.isOnline) return 1;
    if (s.status.includes("Terputus")) return 2;
    return 3;
  };
  list.sort((a, b) => weight(a) - weight(b) || (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
  return list;
}

export function createCatApiServer() {
  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      sendJson(res, 204, {});
      return;
    }

    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = urlObj.pathname;

    try {
      // Health check
      if (req.method === "GET" && pathname === "/api/health") {
        sendJson(res, 200, {
          ok: true,
          service: "wadiweb-cat-api",
          uptimeSec: Math.round(process.uptime()),
          activeTenants: liveByTenant.size
        });
        return;
      }

      // Match /api/tenant/:slug/...
      const m = pathname.match(/^\/api\/tenant\/([a-zA-Z0-9_-]+)\/(.+)$/);
      if (!m) {
        sendJson(res, 404, { ok: false, error: "Endpoint tidak ditemukan." });
        return;
      }

      const slug = sanitizeSlug(m[1]);
      const subPath = m[2];

      // 1. GET/PUT tenant state (branding, exams, questions, submissions)
      if (subPath === "state" && req.method === "GET") {
        const data = readTenantDisk(slug);
        sendJson(res, 200, { ok: true, found: Boolean(data), data });
        return;
      }

      if (subPath === "state" && req.method === "PUT") {
        const body = await readJsonBody(req);
        if (!body || typeof body !== "object") {
          sendJson(res, 400, { ok: false, error: "Body state tidak valid." });
          return;
        }
        writeTenantDiskAtomic(slug, body);
        sendJson(res, 200, { ok: true, savedAt: Date.now() });
        return;
      }

      // 2. POST student exam submission (atomik append agar 40 siswa submit bareng aman!)
      if (subPath === "submissions" && req.method === "POST") {
        const body = await readJsonBody(req);
        const { submission, sessionId } = body;
        if (!submission || typeof submission !== "object") {
          sendJson(res, 400, { ok: false, error: "Data submission tidak valid." });
          return;
        }
        const existing = readTenantDisk(slug) || { branding: { slug }, exams: [], questions: [], submissions: [] };
        existing.submissions = Array.isArray(existing.submissions) ? existing.submissions : [];
        // Hindari duplikasi ID submit
        if (!existing.submissions.some((s) => s.id === submission.id)) {
          existing.submissions.unshift(submission);
          writeTenantDiskAtomic(slug, existing);
        }

        // Tandai sesi live siswa sudah selesai
        if (sessionId) {
          const liveMap = getTenantLiveMap(slug);
          const prev = liveMap.get(sessionId);
          if (prev) {
            liveMap.set(sessionId, {
              ...prev,
              status: "Selesai",
              isLocked: false,
              liveScore: submission.totalScore ?? submission.score100,
              maxScore: submission.maxScore ?? 100,
              liveAccuracy: submission.score100,
              violations: submission.violations ?? prev.violations,
              progressPct: 100,
              lastSeenAt: Date.now()
            });
          }
        }

        sendJson(res, 200, { ok: true, totalSubmissions: existing.submissions.length });
        return;
      }

      // 3. POST live student telemetry heartbeat (tiap 3 detik & tiap klik)
      if (subPath === "live/heartbeat" && req.method === "POST") {
        const body = await readJsonBody(req);
        const sessionId = String(body.sessionId || "").trim();
        if (!sessionId) {
          sendJson(res, 400, { ok: false, error: "sessionId wajib diisi." });
          return;
        }

        const liveMap = getTenantLiveMap(slug);
        liveMap.set(sessionId, {
          ...body,
          sessionId,
          lastSeenAt: Date.now()
        });

        // Ambil & hapus command admin jika ada (force_submit / reset_violations / unlock)
        const cmdMap = getTenantCmdMap(slug);
        const pendingCmd = cmdMap.get(sessionId) || null;
        if (pendingCmd) cmdMap.delete(sessionId);

        sendJson(res, 200, { ok: true, command: pendingCmd, serverTime: Date.now() });
        return;
      }

      // 4. GET live monitoring list untuk Admin
      if (subPath === "live" && req.method === "GET") {
        sendJson(res, 200, {
          ok: true,
          sessions: buildLiveList(slug),
          serverTime: Date.now()
        });
        return;
      }

      // 5. DELETE finished/offline sessions dari papan monitor
      if (subPath === "live" && req.method === "DELETE") {
        const map = getTenantLiveMap(slug);
        const mode = urlObj.searchParams.get("mode") || "finished";
        const now = Date.now();
        for (const [sid, item] of map.entries()) {
          const isFinishedOrOffline = item.status === "Selesai" || now - (item.lastSeenAt || 0) > OFFLINE_THRESHOLD_MS;
          if (mode === "all" || isFinishedOrOffline) {
            map.delete(sid);
          }
        }
        sendJson(res, 200, { ok: true, remaining: map.size });
        return;
      }

      // 6. POST remote command dari Admin Spectate (force_submit / reset_violations / unlock / remove)
      const cmdMatch = subPath.match(/^live\/([^/]+)\/command$/);
      if (cmdMatch && req.method === "POST") {
        const sessionId = decodeURIComponent(cmdMatch[1]);
        const body = await readJsonBody(req);
        const command = String(body.command || "").trim();
        const allowed = ["force_submit", "reset_violations", "unlock", "remove"];
        if (!allowed.includes(command)) {
          sendJson(res, 400, { ok: false, error: "Command tidak dikenali." });
          return;
        }

        if (command === "remove") {
          getTenantLiveMap(slug).delete(sessionId);
          getTenantCmdMap(slug).delete(sessionId);
        } else {
          getTenantCmdMap(slug).set(sessionId, command);
          // Perbarui status optimistik pada liveMap
          const liveMap = getTenantLiveMap(slug);
          const cur = liveMap.get(sessionId);
          if (cur && command === "reset_violations") {
            cur.violations = 0;
            cur.isLocked = false;
            cur.status = "Aktif Mengerjakan";
          } else if (cur && command === "unlock") {
            cur.isLocked = false;
            cur.status = "Aktif Mengerjakan";
          }
        }
        sendJson(res, 200, { ok: true, queued: command });
        return;
      }

      sendJson(res, 404, { ok: false, error: "Route tidak ditemukan." });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || "Internal server error" });
    }
  });
}

// Jalankan langsung bila dieksekusi via CLI (`node server/catApiServer.mjs`)
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isDirectRun) {
  const server = createCatApiServer();
  server.listen(PORT, HOST, () => {
    console.log(`Wadiweb CAT Live API listening on http://${HOST}:${PORT} (data: ${DATA_DIR})`);
  });
}

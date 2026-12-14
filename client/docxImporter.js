// Zero-dependency DOCX (.docx) Soal & Kunci Jawaban (KJ) Parser
// Mendukung format Word Bimbel Cakra Henta:
// 1. Soal bernomor 1..N (satu sesi atau multi sub-materi dengan nomor reset 1..)
// 2. Opsi A..E per baris maupun inline dalam 1 paragraf (A. ...B. ...C. ...D. ...E. ...)
// 3. Soal bergambar figural (ekstrak word/media/* menjadi Data URL) & tabel data dalam soal
// 4. File KJ berupa tabel 3 kolom (No | Kunci/Jawaban | Pembahasan), multi-tabel per sub-materi,
//    tabel ringkasan multi-kolom (1. A | 11. D), maupun paragraf "1. [...] — Kunci: A. ..."

/* =========================================================
   1. PURE-JS ZIP READER (BROWSER DecompressionStream + NODE zlib)
   ========================================================= */
async function inflateRawBytes(compressed) {
  if (typeof DecompressionStream !== "undefined") {
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(compressed);
    writer.close();
    const chunks = [];
    const reader = ds.readable.getReader();
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }
  // Fallback Node.js environment untuk unit test / CLI
  const zlib = await import("node:zlib");
  return new Uint8Array(zlib.inflateRawSync(compressed));
}

export async function readZipEntries(arrayBuffer) {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Cari End of Central Directory (EOCD: 0x06054b50) dari belakang
  let eocdOffset = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Berkas bukan arsip .docx / ZIP yang valid.");

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const decoder = new TextDecoder("utf-8");
  const entries = new Map();
  let ptr = cdOffset;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/")) continue;

    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    let fileBytes;
    if (method === 0) {
      fileBytes = rawSlice;
    } else if (method === 8) {
      fileBytes = await inflateRawBytes(rawSlice);
    } else {
      continue;
    }
    entries.set(name, fileBytes);
  }

  return entries;
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function mimeFromPath(path) {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

/* =========================================================
   2. LIGHTWEIGHT DOCX BODY EXTRACTOR (PARAGRAPHS + TABLES + IMAGES)
   ========================================================= */
function extractRelsMap(relsXml) {
  const map = new Map();
  if (!relsXml) return map;
  const re = /<Relationship\b[^>]*>/g;
  let m;
  while ((m = re.exec(relsXml))) {
    const tag = m[0];
    const idMatch = tag.match(/\bId="([^"]+)"/);
    const targetMatch = tag.match(/\bTarget="([^"]+)"/);
    if (idMatch && targetMatch) {
      map.set(idMatch[1], targetMatch[1]);
    }
  }
  return map;
}

function extractTextFromXmlFragment(xml) {
  // Hapus blok properti paragraf (<w:pPr>) agar definisi tab-stop tidak ikut dianggap karakter tab,
  // lalu pertahankan teks biasa (<w:t>), teks rumus Word Math (<m:t>), <w:tab/>, <w:br/>, <w:cr/>, dan <w:noBreakHyphen/>.
  const cleaned = String(xml || "").replace(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/g, "");
  const parts = [];
  const tokenRe =
    /<(?:w|m):t(?:\s+[^>]*)?>([\s\S]*?)<\/(?:w|m):t>|<w:tab\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>|<w:noBreakHyphen\b[^>]*\/>/g;
  let m;
  while ((m = tokenRe.exec(cleaned))) {
    if (m[1] !== undefined) {
      parts.push(decodeXmlEntities(m[1]));
    } else if (m[0].startsWith("<w:tab")) {
      parts.push("\t");
    } else if (m[0].startsWith("<w:noBreakHyphen")) {
      parts.push("-");
    } else {
      parts.push("\n");
    }
  }
  return parts.join("");
}

function extractImageRelIds(xml) {
  const ids = [];
  const re = /\br:embed="([^"]+)"/g;
  let m;
  while ((m = re.exec(xml))) {
    ids.push(m[1]);
  }
  return ids;
}

function extractTopLevelBlocks(docXml, relsMap, entries) {
  const bodyMatch = docXml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  if (!bodyMatch) return [];
  const body = bodyMatch[1];

  // Scan top-level <w:p ...>...</w:p> and <w:tbl ...>...</w:tbl> respecting nesting depth
  const blocks = [];
  let pos = 0;
  const len = body.length;

  while (pos < len) {
    const nextP = body.indexOf("<w:p", pos);
    const nextTbl = body.indexOf("<w:tbl", pos);
    let start = -1;
    let kind = "";

    if (nextP !== -1 && (nextTbl === -1 || nextP < nextTbl)) {
      const ch = body[nextP + 4];
      if (ch === ">" || ch === " " || ch === "/") {
        start = nextP;
        kind = "p";
      } else {
        pos = nextP + 4;
        continue;
      }
    } else if (nextTbl !== -1) {
      const ch = body[nextTbl + 6];
      if (ch === ">" || ch === " " || ch === "/") {
        start = nextTbl;
        kind = "tbl";
      } else {
        pos = nextTbl + 6;
        continue;
      }
    } else {
      break;
    }

    const openTag = kind === "p" ? "<w:p" : "<w:tbl";
    const closeTag = kind === "p" ? "</w:p>" : "</w:tbl>";
    const tagEnd = body.indexOf(">", start);
    if (tagEnd === -1) break;

    if (body[tagEnd - 1] === "/") {
      pos = tagEnd + 1;
      continue;
    }

    let depth = 1;
    let cursor = tagEnd + 1;
    while (depth > 0 && cursor < len) {
      const oIdx = body.indexOf(openTag, cursor);
      const cIdx = body.indexOf(closeTag, cursor);
      if (cIdx === -1) break;
      if (oIdx !== -1 && oIdx < cIdx) {
        const afterChar = body[oIdx + openTag.length];
        if (afterChar === ">" || afterChar === " ") {
          depth += 1;
        }
        cursor = oIdx + openTag.length;
      } else {
        depth -= 1;
        cursor = cIdx + closeTag.length;
      }
    }

    const fragment = body.slice(start, cursor);
    pos = cursor;

    if (kind === "p") {
      const text = extractTextFromXmlFragment(fragment).trim();
      const relIds = extractImageRelIds(fragment);
      const images = [];
      for (const rId of relIds) {
        const target = relsMap.get(rId);
        if (!target) continue;
        const normalized = target.startsWith("word/") ? target : `word/${target.replace(/^\/+/, "")}`;
        const imgBytes = entries.get(normalized);
        if (imgBytes) {
          images.push({
            path: normalized,
            dataUrl: `data:${mimeFromPath(normalized)};base64,${bytesToBase64(imgBytes)}`
          });
        }
      }
      if (text || images.length > 0) {
        blocks.push({ type: "p", text, images });
      }
    } else {
      const rows = [];
      const rowRe = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
      let rm;
      while ((rm = rowRe.exec(fragment))) {
        const cells = [];
        const cellRe = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
        let cm;
        while ((cm = cellRe.exec(rm[1]))) {
          // Gabungkan paragraf di dalam sel dengan newline
          const pParts = [];
          const pRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
          let pm;
          while ((pm = pRe.exec(cm[1]))) {
            const t = extractTextFromXmlFragment(pm[1]).trim();
            if (t) pParts.push(t);
          }
          cells.push(pParts.join("\n").trim());
        }
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length > 0) {
        blocks.push({ type: "tbl", rows });
      }
    }
  }

  return blocks;
}

async function parseDocxBlocks(arrayBuffer) {
  const entries = await readZipEntries(arrayBuffer);
  const decoder = new TextDecoder("utf-8");
  const docBytes = entries.get("word/document.xml");
  if (!docBytes) throw new Error("word/document.xml tidak ditemukan di dalam file .docx.");
  const docXml = decoder.decode(docBytes);
  const relsBytes = entries.get("word/_rels/document.xml.rels");
  const relsMap = extractRelsMap(relsBytes ? decoder.decode(relsBytes) : "");
  return extractTopLevelBlocks(docXml, relsMap, entries);
}

/* =========================================================
   3. PARSER FILE SOAL (.DOCX)
   ========================================================= */
function cleanSectionLabel(text) {
  return String(text || "")
    .replace(/^(?:SUB\s*MATERI|MATERI|TEST|BAGIAN\s+[IVX0-9]+\s*[:–-]?)\s*/i, "")
    .replace(/\s+\d+\s*SOAL.*$/i, "")
    .replace(/\s*[–—-]\s*\d+[.,]?\d*\s*MENIT.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isSectionHeading(text) {
  const upper = String(text || "").trim().toUpperCase();
  if (!upper || /^\d+\./.test(upper) || /^[A-E]\./.test(upper)) return false;
  return (
    upper.startsWith("SUB MATERI ") ||
    upper.startsWith("TEST ") ||
    upper.startsWith("MATERI ") ||
    upper.startsWith("BAGIAN ") ||
    /^KEMAMPUAN\s+(VERBAL|NUMERIK|FIGURAL)/.test(upper)
  );
}

function isDocumentMetaLine(text) {
  const upper = String(text || "").trim().toUpperCase();
  return (
    upper.startsWith("SOAL TRYOUT") ||
    upper.startsWith("SOAL TRY OUT") ||
    upper.startsWith("MATA PELAJARAN") ||
    upper.startsWith("KELAS:") ||
    upper.startsWith("KELAS\t") ||
    upper.startsWith("HARI/TANGGAL") ||
    upper.startsWith("WAKTU:") ||
    upper.startsWith("WAKTU\t") ||
    upper.startsWith("JUMLAH SOAL") ||
    upper.startsWith("KETERANGAN :") ||
    upper.startsWith("MATERI:") ||
    upper === "(TES INTELEGENSI UMUM)"
  );
}

export function parseSharedPassageHeader(line) {
  const txt = String(line || "").trim();
  const patterns = [
    /^(?:Teks|Bacaan|Wacana|Informasi|Cerita|Tabel|Grafik|Gambar|Stimulus|Kasus)\b[\s\S]{0,40}?\b(?:untuk\s+)?(?:menjawab\s+)?soal\s+(?:nomor|no\.?)\s*(\d{1,3})\s*(?:sampai(?:\s+dengan)?|s\.?d\.?|hingga|[-–—])\s*(?:(?:nomor|no\.?)\s*)?(\d{1,3})/i,
    /^(?:Untuk\s+(?:menjawab\s+)?)?soal\s+(?:nomor|no\.?)\s*(\d{1,3})\s*(?:sampai(?:\s+dengan)?|s\.?d\.?|hingga|[-–—])\s*(?:(?:nomor|no\.?)\s*)?(\d{1,3})\b/i
  ];
  for (const re of patterns) {
    const m = txt.match(re);
    if (m) {
      const startNum = Number(m[1]);
      const endNum = Number(m[2]);
      if (Number.isFinite(startNum) && Number.isFinite(endNum) && endNum > startNum && endNum - startNum <= 30) {
        return { startNum, endNum };
      }
    }
  }
  return null;
}

// Memecah opsi inline seperti "A.  GanjilB.  UmumC.  Langka", "A. 10B. 20C. 30", atau "C. Integrasi  D. Sentimen"
// tanpa salah memotong singkatan nama/gelar seperti "Dr. B. Habibie".
export function parseOptionsLine(rawLine) {
  const line = String(rawLine || "").trim();
  const leadMatch = line.match(/^([A-E])\.[\s\t]*/);
  if (!leadMatch) return null;

  const letters = ["A", "B", "C", "D", "E"];
  const startLetterIdx = letters.indexOf(leadMatch[1]);
  const markers = [{ letter: leadMatch[1], index: 0, contentStart: leadMatch[0].length }];
  let searchFrom = leadMatch[0].length;
  const abbrevGuardRe = /(?:^|[\s(])(?:Dr|Ir|Prof|Mr|Mrs|Ms|No|PT|CV|KH|K\.H|Hj|H|St|S|M|B|J|P|R)\.$/i;

  for (let i = startLetterIdx + 1; i < letters.length; i += 1) {
    const letter = letters[i];
    // Cocokkan penanda huruf berikutnya setelah tab, >=2 spasi, menempel langsung (GanjilB. / 10B.),
    // atau 1 spasi selama bukan singkatan gelar/inisial nama.
    const re = new RegExp(`(\\t| {2,}|\\S| )(${letter}\\.[\\s\\t]+)`, "g");
    re.lastIndex = searchFrom;
    let found = null;
    let m;
    while ((m = re.exec(line))) {
      const sep = m[1];
      const letterPos = m.index + sep.length;
      const contentStart = m.index + m[0].length;
      const before = line.slice(0, letterPos).trimEnd();
      const after = line.slice(contentStart);

      if (sep === " ") {
        // Hindari memotong frasa seperti "Dr. B. Habibie" atau "K.H. B. Wahid" atau "B. J. Habibie"
        if (abbrevGuardRe.test(before)) continue;
        if (/^[A-Z]\.\s/.test(after)) continue;
      } else if (sep !== "\t" && !/^ {2,}$/.test(sep)) {
        // Karakter menempel langsung (misal "GanjilB.  Umum" atau "10B. 20"):
        // hindari akronim seperti "M.B.A." (huruf sebelum sep adalah titik)
        if (before.endsWith(`.${sep}`) || /^[A-Z]\.$/.test(before.slice(-2))) continue;
      }

      found = { letter, index: letterPos, contentStart };
      break;
    }
    if (!found) break;
    markers.push(found);
    searchFrom = found.contentStart;
  }

  if (markers.length >= 2) {
    return markers.map((mk, idx) => {
      const end = idx + 1 < markers.length ? markers[idx + 1].index : line.length;
      return {
        letter: mk.letter,
        text: line.slice(mk.contentStart, end).replace(/\s+/g, " ").trim()
      };
    });
  }

  // Opsi tunggal di awal baris: "A.\tTeks opsi" atau "A. Teks opsi"
  return [{ letter: leadMatch[1], text: line.slice(leadMatch[0].length).replace(/\s+/g, " ").trim() }];
}

export async function parseSoalDocx(arrayBuffer, defaultCategory = "TIU") {
  const blocks = await parseDocxBlocks(arrayBuffer);
  const questions = [];
  let currentCategory = defaultCategory;
  let currentQ = null;
  let seenFirstQuestion = false;
  let activePassage = null; // { id, label, startNum, endNum, category, lines: [], tableRows: null, collecting: boolean, seq: 0 }
  let passageCounter = 0;

  const pushCurrent = () => {
    if (!currentQ) return;
    // Jika soal bergambar tanpa teks opsi (misal soal figural A-E di dalam gambar), sediakan opsi A-E otomatis
    if (currentQ.options.length === 0 && currentQ.imageDataUrl) {
      currentQ.options = ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Pilihan E"];
      currentQ.isImageOnlyOptions = true;
    }
    if (!currentQ.question && currentQ.imageDataUrl) {
      currentQ.question = `Perhatikan gambar ${currentQ.category} berikut, lalu pilih jawaban yang paling tepat (A–E).`;
    }
    if (currentQ.options.length >= 2) {
      questions.push(currentQ);
    }
    currentQ = null;
  };

  for (const blk of blocks) {
    if (blk.type === "tbl") {
      if (activePassage && activePassage.collecting) {
        activePassage.tableRows = activePassage.tableRows ? [...activePassage.tableRows, ...blk.rows] : blk.rows;
      } else if (currentQ) {
        currentQ.tableRows = currentQ.tableRows ? [...currentQ.tableRows, ...blk.rows] : blk.rows;
      }
      continue;
    }

    const rawText = blk.text || "";
    const lines = rawText
      ? rawText.split(/\n+/).map((l) => l.trim()).filter(Boolean)
      : [];

    // Paragraf khusus gambar (biasanya kop logo sebelum soal #1, atau gambar soal figural setelah nomor soal)
    if (lines.length === 0 && blk.images.length > 0) {
      if (seenFirstQuestion && currentQ) {
        currentQ.imageDataUrl = currentQ.imageDataUrl || blk.images[0].dataUrl;
      }
      continue;
    }

    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];

      if (isSectionHeading(line)) {
        pushCurrent();
        activePassage = null;
        const cleaned = cleanSectionLabel(line);
        if (cleaned && !/^KEMAMPUAN\s+/i.test(line)) {
          currentCategory = cleaned;
        } else if (cleaned && !seenFirstQuestion) {
          currentCategory = cleaned;
        }
        continue;
      }

      if (!seenFirstQuestion && isDocumentMetaLine(line)) {
        continue;
      }

      // Deteksi wacana/teks bersama: "Teks untuk menjawab soal nomor 6 sampai dengan nomor 8."
      const passageHdr = parseSharedPassageHeader(line);
      if (passageHdr) {
        pushCurrent();
        passageCounter += 1;
        activePassage = {
          id: `grp-${passageCounter}`,
          label: `Grup Soal ${passageHdr.startNum}–${passageHdr.endNum}`,
          startNum: passageHdr.startNum,
          endNum: passageHdr.endNum,
          category: currentCategory || defaultCategory,
          lines: [line],
          tableRows: null,
          collecting: true,
          seq: 0
        };
        continue;
      }

      // Cek apakah baris memulai soal baru: "1.\tTeks", "1. Teks", "1.LAZIM", atau "1." saja (figural)
      const qMatch = line.match(/^(\d{1,3})\.[\s\t]*(.*)$/);
      if (qMatch) {
        const num = Number(qMatch[1]);
        const bodyText = qMatch[2].trim();
        // Cegah false positive daftar pernyataan bernomor di dalam batang soal
        // (misal soal #12 berisi "Perhatikan pernyataan berikut:\n1. ...\n2. ..." sebelum opsi A-E muncul)
        const isEmbeddedNumberedItem =
          currentQ &&
          currentQ.options.length === 0 &&
          !currentQ.imageDataUrl &&
          num !== currentQ.sourceNumber + 1 &&
          (num === 1 || /(?::|berikut\.?|pernyataan\.?)$/i.test(currentQ.question) || /\n\d+\.\s/.test(currentQ.question));

        if (!isEmbeddedNumberedItem && num >= 1 && num <= 250) {
          pushCurrent();
          seenFirstQuestion = true;
          if (activePassage) {
            activePassage.collecting = false;
            if (num > activePassage.endNum || (currentCategory || defaultCategory) !== activePassage.category) {
              activePassage = null;
            }
          }
          const inPassage = activePassage && num >= activePassage.startNum && num <= activePassage.endNum;
          if (inPassage) activePassage.seq += 1;
          const passagePrefix = inPassage ? `${activePassage.lines.join("\n")}\n\n` : "";
          currentQ = {
            sourceNumber: num,
            category: currentCategory || defaultCategory,
            question: `${passagePrefix}${bodyText}`.trim(),
            options: [],
            imageDataUrl: blk.images[0]?.dataUrl || null,
            tableRows: inPassage && activePassage.tableRows ? activePassage.tableRows : null,
            groupId: inPassage ? activePassage.id : null,
            groupOrder: inPassage ? activePassage.seq : null,
            groupLabel: inPassage ? activePassage.label : null,
            answerIndex: 0,
            explanation: ""
          };
          continue;
        }
      }

      // Kumpulkan seluruh isi wacana bersama (termasuk poin A./B./C. atau bullet • di dalam teks bacaan)
      if (activePassage && activePassage.collecting) {
        activePassage.lines.push(line);
        continue;
      }

      // Cek apakah baris adalah opsi A..E
      if (currentQ) {
        const parsedOpts = parseOptionsLine(line);
        if (parsedOpts) {
          for (const opt of parsedOpts) {
            const expectedIdx = opt.letter.charCodeAt(0) - 65;
            if (expectedIdx === currentQ.options.length) {
              currentQ.options.push(opt.text);
            } else if (expectedIdx >= 0 && expectedIdx < 5 && currentQ.options.length <= expectedIdx) {
              while (currentQ.options.length < expectedIdx) currentQ.options.push("-");
              currentQ.options.push(opt.text);
            }
          }
          continue;
        }

        // Baris lanjutan teks soal (sebelum opsi muncul) atau lanjutan teks opsi multi-baris
        if (currentQ.options.length === 0) {
          currentQ.question = currentQ.question ? `${currentQ.question}\n${line}` : line;
          if (!currentQ.imageDataUrl && blk.images[0]?.dataUrl) {
            currentQ.imageDataUrl = blk.images[0].dataUrl;
          }
        } else if (!isDocumentMetaLine(line)) {
          const lastIdx = currentQ.options.length - 1;
          currentQ.options[lastIdx] = `${currentQ.options[lastIdx]}\n${line}`.trim();
        }
      }
    }
  }

  pushCurrent();
  return questions;
}

/* =========================================================
   4. PARSER FILE KUNCI JAWABAN / KJ (.DOCX)
   ========================================================= */
function extractLetterIndex(str) {
  const m = String(str || "").trim().match(/^([A-E])(?:\b|\.|[\s)–-]|$)/i);
  if (!m) return -1;
  return m[1].toUpperCase().charCodeAt(0) - 65;
}

export async function parseKunciDocx(arrayBuffer) {
  const blocks = await parseDocxBlocks(arrayBuffer);

  // Strategi 1: Tabel detail 3 kolom (No | Kunci/Jawaban | Pembahasan) — dipakai di Kedinasan, Bintara, Akpol
  const detailTableKeys = [];
  for (const blk of blocks) {
    if (blk.type !== "tbl" || blk.rows.length < 2) continue;
    const head = blk.rows[0].map((c) => c.toLowerCase().trim());
    const isDetailTable =
      head.length >= 2 &&
      /^no\.?$/.test(head[0]) &&
      /(kunci|jawaban)/.test(head[1]);

    if (!isDetailTable) continue;

    for (let r = 1; r < blk.rows.length; r += 1) {
      const row = blk.rows[r];
      const num = parseInt(row[0], 10);
      const ansIdx = extractLetterIndex(row[1]);
      if (Number.isFinite(num) && ansIdx >= 0) {
        detailTableKeys.push({
          sourceNumber: num,
          answerIndex: ansIdx,
          explanation: (row[2] || "").replace(/\s+/g, " ").trim()
        });
      }
    }
  }
  if (detailTableKeys.length > 0) return detailTableKeys;

  // Strategi 2: Paragraf "1. [Kategori] — Kunci: A. 3,5" + baris pembahasan berikutnya — dipakai di Numerik
  const paraKeys = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const blk = blocks[i];
    if (blk.type !== "p") continue;
    const m = blk.text.match(/^(\d{1,3})\.\s*(?:\[([^\]]+)\]\s*)?[—–-]\s*Kunci\s*:\s*([A-E])\b/i);
    if (m) {
      const num = Number(m[1]);
      const ansIdx = m[3].toUpperCase().charCodeAt(0) - 65;
      let explanation = "";
      if (blocks[i + 1] && blocks[i + 1].type === "p" && !/^\d{1,3}\.\s*(?:\[|—|–|-)/.test(blocks[i + 1].text)) {
        explanation = blocks[i + 1].text.replace(/\s+/g, " ").trim();
      }
      paraKeys.push({
        sourceNumber: num,
        categoryHint: m[2] ? m[2].trim() : "",
        answerIndex: ansIdx,
        explanation
      });
    }
  }
  if (paraKeys.length > 0) return paraKeys;

  // Strategi 3: Fallback tabel ringkasan multi-kolom ("1. A" | "11. D" atau "1-C 2-B ...")
  const summaryMap = new Map();
  for (const blk of blocks) {
    if (blk.type !== "tbl") continue;
    for (const row of blk.rows) {
      for (const cell of row) {
        const re = /\b(\d{1,3})\s*[.\-:]\s*([A-E])\b/gi;
        let m;
        while ((m = re.exec(cell))) {
          const num = Number(m[1]);
          if (!summaryMap.has(num)) {
            summaryMap.set(num, {
              sourceNumber: num,
              answerIndex: m[2].toUpperCase().charCodeAt(0) - 65,
              explanation: ""
            });
          }
        }
      }
    }
  }
  return [...summaryMap.values()].sort((a, b) => a.sourceNumber - b.sourceNumber);
}

/* =========================================================
   5. MERGE SOAL + KUNCI JAWABAN MENJADI SIAP SIMPAN BANK SOAL
   ========================================================= */
export async function importDocxPair(soalBuffer, kjBuffer = null, options = {}) {
  const defaultCategory = options.defaultCategory || "TIU";
  const soalList = await parseSoalDocx(soalBuffer, defaultCategory);
  const kjList = kjBuffer ? await parseKunciDocx(kjBuffer) : [];

  let matchedCount = 0;
  let imageCount = 0;
  let tableCount = 0;

  // Jika jumlah KJ cocok secara sekuensial (atau multi-submateri reset 1..), padankan berdasarkan indeks urut;
  // jika soal bernomor unik 1..N dan KJ sebagian, padankan berdasarkan sourceNumber.
  const hasUniqueNumbers = new Set(soalList.map((q) => q.sourceNumber)).size === soalList.length;
  const kjByNumber = new Map(kjList.map((k) => [k.sourceNumber, k]));

  const merged = soalList.map((q, idx) => {
    let kj = null;
    if (kjList.length > 0) {
      if (kjList.length === soalList.length || !hasUniqueNumbers) {
        kj = kjList[idx] || null;
      } else {
        kj = kjByNumber.get(q.sourceNumber) || kjList[idx] || null;
      }
    }

    if (kj && kj.answerIndex >= 0 && kj.answerIndex < q.options.length) {
      matchedCount += 1;
    }
    if (q.imageDataUrl) imageCount += 1;
    if (q.tableRows && q.tableRows.length > 0) tableCount += 1;

    return {
      id: `imp-${Date.now()}-${idx + 1}`,
      category: q.category || kj?.categoryHint || defaultCategory,
      question: q.question,
      options: q.options,
      answerIndex: kj && kj.answerIndex >= 0 && kj.answerIndex < q.options.length ? kj.answerIndex : 0,
      explanation: kj?.explanation || "",
      imageDataUrl: q.imageDataUrl || null,
      isImageOnlyOptions: Boolean(q.isImageOnlyOptions),
      tableRows: q.tableRows || null,
      groupId: q.groupId || null,
      groupOrder: q.groupOrder ?? null,
      groupLabel: q.groupLabel || null
    };
  });

  const groupIds = new Set(merged.map((q) => q.groupId).filter(Boolean));

  return {
    questions: merged,
    stats: {
      totalQuestions: merged.length,
      totalKeys: kjList.length,
      matchedKeys: matchedCount,
      imageQuestions: imageCount,
      tableQuestions: tableCount,
      groupCount: groupIds.size,
      categories: [...new Set(merged.map((q) => q.category))]
    }
  };
}

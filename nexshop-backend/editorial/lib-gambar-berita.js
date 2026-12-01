const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

function decodeUrl(value) {
    return String(value || "")
        .replace(/&#0*38;/g, "&")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, "\"")
        .replace(/&#0*39;/g, "'")
        .trim();
}

async function fetchBuffer(url, opsi = {}) {
    const alamat = decodeUrl(url);
    const target = new URL(alamat).toString();
    const timeout = opsi.timeout || 30000;
    const retries = opsi.retries || 2;
    let lastError;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
            const response = await fetch(target, {
                redirect: "follow",
                signal: AbortSignal.timeout(timeout),
                headers: {
                    "User-Agent": USER_AGENT,
                    Accept: opsi.accept || "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                    Referer: opsi.referer || target
                }
            });
            if (!response.ok) {
                if (response.status === 429 && attempt < retries) {
                    await new Promise(resolve => setTimeout(resolve, 1200 * (attempt + 1)));
                    continue;
                }
                throw new Error("HTTP " + response.status);
            }
            const type = String(response.headers.get("content-type") || "");
            if (opsi.imageOnly && !type.startsWith("image/")) {
                throw new Error("bukan gambar (" + type + ")");
            }
            const buffer = Buffer.from(await response.arrayBuffer());
            if (buffer.length < 4096) throw new Error("berkas terlalu kecil");
            return buffer;
        } catch (error) {
            lastError = error;
            if (attempt < retries) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
        }
    }
    throw lastError;
}

function hashBuffer(buffer) {
    return crypto.createHash("sha1").update(buffer).digest("hex");
}

function collectImageHashes(folder) {
    const hashes = new Map();
    if (!fs.existsSync(folder)) return hashes;
    for (const name of fs.readdirSync(folder)) {
        if (!/\.(jpe?g|png|webp|avif)$/i.test(name)) continue;
        try {
            const file = path.join(folder, name);
            if (fs.statSync(file).size < 12000) continue;
            hashes.set(hashBuffer(fs.readFileSync(file)), name);
        } catch (_) {}
    }
    return hashes;
}

async function normalizePhoto(buffer) {
    const image = sharp(buffer).rotate();
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height || metadata.width < 480 || metadata.height < 270) {
        throw new Error("resolusi foto terlalu kecil");
    }
    const output = await sharp(buffer)
        .rotate()
        .resize(1600, 900, {
            fit: "contain",
            background: "#111827",
            withoutEnlargement: false
        })
        .flatten({ background: "#111827" })
        .jpeg({ quality: 86, mozjpeg: true })
        .toBuffer();
    return { output, width: metadata.width, height: metadata.height };
}

async function savePhoto(url, outputPath, hashes) {
    const source = await fetchBuffer(url, { imageOnly: true });
    const sourceHash = hashBuffer(source);
    if (hashes.has(sourceHash)) {
        return { ok: false, duplicate: hashes.get(sourceHash), sourceHash };
    }
    const normalized = await normalizePhoto(source);
    const outputHash = hashBuffer(normalized.output);
    if (hashes.has(outputHash)) {
        return { ok: false, duplicate: hashes.get(outputHash), sourceHash };
    }
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, normalized.output);
    hashes.set(outputHash, path.basename(outputPath));
    return {
        ok: true,
        sourceHash,
        outputHash,
        width: normalized.width,
        height: normalized.height,
        bytes: normalized.output.length
    };
}

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

module.exports = {
    decodeUrl,
    fetchBuffer,
    hashBuffer,
    collectImageHashes,
    normalizePhoto,
    savePhoto,
    escapeHtml
};

#!/usr/bin/env node
"use strict";
/** Admin API importer. Default is read-only dry run. Never publishes automatically.
 * Usage: NEXSHOP_NEWS_TOKEN=<admin JWT> node editorial/import-mlbb-drafts.js
 *        NEXSHOP_NEWS_TOKEN=<admin JWT> node editorial/import-mlbb-drafts.js --apply-drafts
 * Optional: --base-url=https://nexshop.cloud/api (HTTPS required; localhost HTTP allowed for tests).
 * Only approved_entry_numbers are candidates; all other drafts remain held.
 */
const fs = require("node:fs");
const path = require("node:path");
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "mlbb-news-2026-09-27.json"), "utf8"));
const slug = title => String(title).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
const titleKey = title => String(title).normalize("NFKC").trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
function candidateEntries(data = manifest) {
    if (!Array.isArray(data.entries) || !Array.isArray(data.approved_entry_numbers)) throw Error("Manifest approval tidak valid");
    const indices = data.approved_entry_numbers;
    if (new Set(indices).size !== indices.length || indices.some(i => !Number.isInteger(i) || i < 1 || i > data.entries.length)) throw Error("Nomor approval tidak valid/berulang");
    const candidates = indices.map(i => ({ number: i, ...data.entries[i - 1] }));
    if (new Set(candidates.map(x => slug(x.article.title))).size !== candidates.length) throw Error("Slug kandidat berulang");
    for (const x of candidates) {
        if (!x.article.title || !x.article.content || !x.sources?.length || !slug(x.article.title)) throw Error(`Kandidat #${x.number} tidak lengkap`);
        for (const s of x.sources) {
            const url = new URL(s.source_url);
            if (url.protocol !== "https:" || url.username || url.password || !s.source_name || !s.source_published_at || Number.isNaN(Date.parse(s.source_published_at))) throw Error(`Sumber #${x.number} tidak valid`);
        }
    }
    return candidates;
}
function makeClient({ baseUrl, token, fetchImpl = fetch }) {
    const base = new URL(baseUrl);
    if (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname))) throw Error("Base URL harus HTTPS (kecuali localhost)");
    if (base.username || base.password || base.search || base.hash) throw Error("Base URL tidak valid");
    if (!token) throw Error("NEXSHOP_NEWS_TOKEN wajib untuk preflight semua status");
    async function request(method, route, payload) {
        const response = await fetchImpl(`${base.href.replace(/\/$/, "")}/news/admin/articles${route}`, {
            method, headers: { Authorization: `Bearer ${token}`, ...(payload ? { "Content-Type": "application/json" } : {}) },
            ...(payload ? { body: JSON.stringify(payload) } : {}), redirect: "error"
        });
        const body = await response.json();
        if (!response.ok || body.success !== true) throw Error(`${method} ${route}: HTTP ${response.status} ${body.message || "API gagal"}`);
        return body;
    }
    return { request };
}
async function listAll(client) {
    const rows = [];
    for (let page = 1; ; page++) {
        const body = await client.request("GET", `?page=${page}&limit=50`);
        if (!Array.isArray(body.data) || !Number.isInteger(body.meta?.total) || !Number.isInteger(body.meta?.total_pages)) throw Error("Respons pagination tidak valid");
        rows.push(...body.data);
        if (page >= body.meta.total_pages) {
            if (rows.length !== body.meta.total) throw Error(`Pagination berubah/tidak lengkap: ${rows.length}/${body.meta.total}`);
            return rows;
        }
        if (page > 10000) throw Error("Pagination tak berujung");
    }
}
async function importDrafts({ client, apply = false, data = manifest, log = console.log }) {
    const candidates = candidateEntries(data);
    const rows = await listAll(client);
    const matched = new Map();
    for (const item of candidates) {
        const key = slug(item.article.title);
        // A suffixed slug or changed title may be an existing copy. Fail closed instead of minting another slug.
        const collisions = rows.filter(row => row.slug === key || row.slug?.startsWith(`${key}-`) || titleKey(row.title) === titleKey(item.article.title));
        if (collisions.length > 1 || (collisions.length === 1 && (collisions[0].slug !== key || titleKey(collisions[0].title) !== titleKey(item.article.title)))) {
            throw Error(`Konflik #${item.number}: slug/judul serupa; tinjau manual`);
        }
        if (collisions.length === 1 && collisions[0].status !== "draft") throw Error(`Konflik #${item.number}: status sudah ${collisions[0].status}; tidak diubah`);
        matched.set(item.number, collisions[0] || null);
    }
    // Fetch sources for pre-existing drafts even on dry run; fail before any mutation if unavailable.
    for (const item of candidates) {
        const row = matched.get(item.number);
        if (row) {
            const sources = await client.request("GET", `/${row.id}/sources`);
            if (!Array.isArray(sources.data)) throw Error(`Sumber #${item.number} tidak dapat dibaca`);
            row.existingSources = sources.data;
        }
    }
    const summary = { candidates: candidates.length, held: data.entries.length - candidates.length, created: 0, existing: 0, sourcesAdded: 0, dryRun: !apply };
    for (const item of candidates) {
        const desiredSlug = slug(item.article.title);
        let row = matched.get(item.number);
        if (!row) {
            if (apply) {
                const created = await client.request("POST", "", { ...item.article, slug: desiredSlug });
                row = created.data;
                if (!row?.id || row.status !== "draft" || row.slug !== desiredSlug) throw Error(`Create #${item.number} tidak sesuai; periksa admin manual`);
                row.existingSources = [];
            }
            summary.created++;
        } else summary.existing++;
        const existingSources = new Set((row?.existingSources || []).map(s => s.source_url));
        for (const source of item.sources) {
            if (existingSources.has(source.source_url)) continue;
            if (apply) {
                const added = await client.request("POST", `/${row.id}/sources`, source);
                if (added.data?.article_id !== row.id || added.data?.source_url !== source.source_url) throw Error(`Sumber #${item.number} tidak sesuai; periksa admin manual`);
            }
            summary.sourcesAdded++;
        }
        if (apply) {
            const readback = await client.request("GET", `/${row.id}`);
            if (readback.data?.status !== "draft" || readback.data?.slug !== desiredSlug || titleKey(readback.data?.title) !== titleKey(item.article.title)) throw Error(`Readback artikel #${item.number} gagal`);
            const sourceReadback = await client.request("GET", `/${row.id}/sources`);
            const urls = new Set((sourceReadback.data || []).map(s => s.source_url));
            if (!item.sources.every(s => urls.has(s.source_url))) throw Error(`Readback sumber #${item.number} gagal`);
        }
        log(`#${item.number}: ${row ? "draft ada" : "draft baru"}; sumber kurang ${item.sources.filter(s => !existingSources.has(s.source_url)).length}`);
    }
    return summary;
}
async function main() {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== "--apply-drafts" && !arg.startsWith("--base-url=")) || args.filter(a => a === "--apply-drafts").length > 1) throw Error("Argumen tidak dikenal");
    const baseArg = args.find(a => a.startsWith("--base-url="));
    const baseUrl = baseArg ? baseArg.slice("--base-url=".length) : "https://nexshop.cloud/api";
    const client = makeClient({ baseUrl, token: process.env.NEXSHOP_NEWS_TOKEN });
    const result = await importDrafts({ client, apply: args.includes("--apply-drafts") });
    console.log(JSON.stringify(result));
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { candidateEntries, makeClient, listAll, importDrafts, slug };

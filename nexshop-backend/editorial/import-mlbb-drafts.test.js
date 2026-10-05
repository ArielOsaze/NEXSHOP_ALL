"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { candidateEntries, importDrafts, listAll, makeClient } = require("./import-mlbb-drafts");
const manifest = require("./mlbb-news-2026-09-27.json");
const candidates = candidateEntries();
const response = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
function fakeApi(initial = [], { badPages = false, failSourceOnce = false } = {}) {
    const rows = [...initial];
    const sources = new Map();
    let writes = 0, sourceFailure = failSourceOnce;
    const fetchImpl = async (url, options) => {
        const route = new URL(url).pathname.split("/news/admin/articles")[1];
        const { method } = options;
        if (method === "GET" && route === "") {
            const page = Number(new URL(url).searchParams.get("page"));
            return response({ success: true, data: rows.slice((page - 1) * 50, page * 50), meta: { total: badPages ? rows.length + 1 : rows.length, total_pages: Math.max(1, Math.ceil(rows.length / 50)) } });
        }
        if (method === "GET" && /\/\d+\/sources$/.test(route)) return response({ success: true, data: sources.get(Number(route.split("/")[1])) || [] });
        if (method === "GET" && /^\/\d+$/.test(route)) return response({ success: true, data: rows.find(row => row.id === Number(route.slice(1))) });
        if (method === "POST" && route === "") {
            writes++;
            const row = { ...JSON.parse(options.body), id: rows.length + 1, status: "draft" };
            rows.push(row);
            return response({ success: true, data: row }, 201);
        }
        if (method === "POST" && /\/\d+\/sources$/.test(route)) {
            if (sourceFailure) { sourceFailure = false; return response({ success: false, message: "temporary" }, 500); }
            writes++;
            const id = Number(route.split("/")[1]);
            const row = { ...JSON.parse(options.body), article_id: id };
            sources.set(id, [...(sources.get(id) || []), row]);
            return response({ success: true, data: row }, 201);
        }
        throw Error(`Unexpected ${method} ${route}`);
    };
    return { client: makeClient({ baseUrl: "https://example.com/api", token: "fake-test", fetchImpl }), rows, sources, get writes() { return writes; } };
}
test("manifest contains 20 entries but only five approved sourced candidates", () => {
    assert.equal(manifest.entries.length, 20);
    assert.deepEqual(candidates.map(x => x.number), [1, 3, 4, 5, 6]);
    assert.throws(() => candidateEntries({ ...manifest, approved_entry_numbers: [1, 1] }), /berulang/);
});
test("dry run makes no writes; apply drafts with sources, rerun is idempotent", async () => {
    const api = fakeApi();
    assert.deepEqual(await importDrafts({ client: api.client, log() {} }), { candidates: 5, held: 15, created: 5, existing: 0, sourcesAdded: 8, dryRun: true });
    assert.equal(api.writes, 0);
    assert.equal((await importDrafts({ client: api.client, apply: true, log() {} })).created, 5);
    assert.equal(api.rows.length, 5);
    assert.equal((await importDrafts({ client: api.client, apply: true, log() {} })).sourcesAdded, 0);
    assert.equal(api.writes, 13);
    assert.ok(api.rows.every(row => row.status === "draft" && !row.published_at && !row.image_url));
});
test("failed source insert resumes on rerun without duplicate article", async () => {
    const api = fakeApi([], { failSourceOnce: true });
    await assert.rejects(importDrafts({ client: api.client, apply: true, log() {} }), /HTTP 500/);
    assert.equal(api.rows.length, 1);
    assert.equal((await importDrafts({ client: api.client, apply: true, log() {} })).created, 4);
    assert.equal(api.rows.length, 5);
});
test("conflicting suffix or published row blocks entire batch before writes", async () => {
    for (const row of [{ id: 1, slug: candidates[0].article.title.toLowerCase().replaceAll(" ", "-") + "-2", title: candidates[0].article.title, status: "draft" }, { id: 1, slug: require("./import-mlbb-drafts").slug(candidates[0].article.title), title: candidates[0].article.title, status: "published" }]) {
        const api = fakeApi([row]);
        await assert.rejects(importDrafts({ client: api.client, apply: true, log() {} }), /Konflik/);
        assert.equal(api.writes, 0);
    }
});
test("pagination must be complete and admin token required", async () => {
    const api = fakeApi([], { badPages: true });
    await assert.rejects(listAll(api.client), /Pagination berubah/);
    assert.throws(() => makeClient({ baseUrl: "https://example.com/api", token: "" }), /TOKEN wajib/);
    assert.throws(() => makeClient({ baseUrl: "http://example.com/api", token: "x" }), /HTTPS/);
});

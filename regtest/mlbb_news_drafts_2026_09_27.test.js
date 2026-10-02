"use strict";
// Read-only contract check for local editorial drafts. No API writes or DB imports.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const file = path.resolve(__dirname, "../nexshop-backend/editorial/mlbb-news-2026-09-27.json");
const { entries, status } = JSON.parse(fs.readFileSync(file, "utf8"));
assert.equal(status, "local_drafts_only");
assert.equal(entries.length, 20, "Exactly 20 editorial drafts required");
const titles = new Set();
const canonicalUrls = new Set();
for (const { article, sources } of entries) {
    assert.deepEqual(Object.keys(article).sort(), ["category", "content", "excerpt", "tags", "title"].sort());
    assert(article.title && article.title.length <= 255);
    assert(article.excerpt && article.excerpt.length <= 500);
    assert(article.content && article.content.length <= 200000);
    assert(/^(Esports|Mobile Legends|Update Game)$/.test(article.category));
    assert(article.tags.length > 0 && article.tags.length <= 10);
    assert(/<p>[^<]+<\/p><p>[^<]+<\/p>/.test(article.content), "Readable two-paragraph article required");
    assert(!/<(?:img|script|iframe)\b/i.test(article.content));
    assert(!titles.has(article.title.toLowerCase()), "Duplicate title");
    titles.add(article.title.toLowerCase());
    assert(Array.isArray(sources) && sources.length > 0);
    for (const source of sources) {
        assert.equal(new URL(source.source_url).protocol, "https:");
        assert(source.source_name && source.source_title && source.notes);
        assert(Number.isFinite(Date.parse(source.source_published_at)));
        assert(Date.parse(source.source_published_at) <= Date.parse("2026-09-27T23:59:59+07:00"));
        canonicalUrls.add(source.source_url);
    }
}
console.log(JSON.stringify({ drafts: entries.length, uniqueSourceUrls: canonicalUrls.size, totalCitations: entries.reduce((n, e) => n + e.sources.length, 0), status }));

"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const { plan, importDrafts, publishDrafts } = require('./import-reviewed-news');
const one = (title, url = 'https://example.com/source') => ({
  article: { title, excerpt: 'Ringkasan asli', content: '<p>Berita pertandingan yang diverifikasi.</p>', category: 'Esports', tags: ['MLBB'] },
  sources: [{ source_name: 'Reporter', source_title: 'Laporan', source_url: url, source_published_at: '2026-09-27' }]
});
function db(existing = []) {
  const articles = existing.map(x => ({ ...x })), sources = [];
  let next = 1 + Math.max(0, ...articles.map(x => x.id));
  return { articles, sources, client: {
    async list() { return articles.map(x => ({ ...x })); },
    async create(a) { const row = { ...a, id: next++, status: 'draft', published_at: null }; articles.push(row); return row; },
    async addSource(article_id, source) { const row = { ...source, article_id }; sources.push(row); return row; },
    async get(id) { return articles.find(x => x.id === id); },
    async sources(id) { return sources.filter(x => x.article_id === id); },
    async publish(id) { const row = articles.find(x => x.id === id); row.status = 'published'; row.published_at = new Date().toISOString(); return row; }
  }};
}
test('invalid or same-title batch is rejected before any writes', async () => {
  assert.throws(() => plan([one('Satu'), one('Satu')], []), /duplikat/i);
  assert.throws(() => plan([one('Satu')], [{id:2,title:'Satu',slug:'satu-2',status:'published'}]), /konflik/i);
  assert.throws(() => plan([one('Satu','http://example.com')], []), /https/i);
  assert.throws(() => plan([one('Satu')], [{id:2,title:'Lain',slug:'satu',status:'draft'}]), /konflik/i);
});
test('unsafe HTML and unapproved DB fields fail before any draft is written', async () => {
  const bad = [
    { content: '<p>Aman</p><script>alert(1)</script>' },
    { content: '<p onclick="alert(1)">Tidak aman</p>' },
    { content: '<a href="javascript:alert(1)">Baca</a>' },
    { content: '<img src="//example.com/p.png">' },
    { content: '<p>Aman</p><!-- hidden -->' },
    { status: 'published' },
    { published_at: '2026-09-28T00:00:00Z' },
    { slug: 'overridden' },
    { unknown_column: 'bad' },
    { image_url: 'http://example.com/image.png' },
    { image_url: '//example.com/image.png' },
    { image_url: 'https://user:pass@example.com/image.png' }
  ];
  for (const fields of bad) {
    const d = db(); const entry = one('Satu'); Object.assign(entry.article, fields);
    await assert.rejects(importDrafts(d.client, [entry], {apply:true}), /tidak|html|image_url|https|field|kolom|status/i, JSON.stringify(fields));
    assert.equal(d.articles.length, 0);
  }
  const d = db(); const batch = [one('Satu'), one('Dua')];
  batch[1].article.content = '<svg onload="alert(1)"></svg>';
  await assert.rejects(importDrafts(d.client, batch, {apply:true}), /html/i);
  assert.equal(d.articles.length, 0);
});
test('duplicate topic and later invalid source fail before writes', async () => {
  const d = db();
  await assert.rejects(importDrafts(d.client, [one('Satu'), one('SATU!')], {apply:true}), /duplikat/i);
  assert.equal(d.articles.length, 0);
  await assert.rejects(importDrafts(d.client, [one('Baru'), one('Lama', 'http://example.com')], {apply:true}), /https/i);
  assert.equal(d.articles.length, 0);
});
test('conflicting published status in later item stops whole batch', async () => {
  const d = db([{ id: 1, slug: 'lama', title: 'Lama', status: 'published' }]);
  await assert.rejects(importDrafts(d.client, [one('Baru'), one('Lama')], {apply:true}), /konflik/i);
  assert.equal(d.articles.length, 1);
});
test('all preexisting source lists preflight before first write', async () => {
  const d = db(); const existing = one('Lama');
  await importDrafts(d.client, [existing], {apply:true});
  const original = d.client.sources;
  d.client.sources = async id => { if (id === d.articles[0].id) throw Error('source list unavailable'); return original(id); };
  await assert.rejects(importDrafts(d.client, [one('Baru'), existing], {apply:true}), /source list unavailable/);
  assert.equal(d.articles.length, 1);
  assert.equal(d.sources.length, 1);
});
test('draft readback rejects changed body after create', async () => {
  const d = db(); const get = d.client.get;
  d.client.get = async id => ({ ...await get(id), content: '<p>Wrong body</p>' });
  await assert.rejects(importDrafts(d.client, [one('Satu')], {apply:true}), /readback/i);
});
test('valid allowlisted HTML and HTTPS image persist without extra DB fields', async () => {
  const d = db(); const entry = one('Satu');
  entry.article.content = '<p>Berita <strong>aman</strong> <a href="https://example.com/laporan">sumber</a>.</p>';
  entry.article.image_url = 'https://example.com/image.png';
  await importDrafts(d.client, [entry], {apply:true});
  assert.equal(d.articles[0].content, entry.article.content);
  assert.equal(d.articles[0].image_url, entry.article.image_url);
  assert.equal(d.articles[0].status, 'draft');
});
test('dry run changes nothing; apply only creates drafts and sources, then is idempotent', async () => {
  const d = db(); const batch = [one('Satu'), one('Dua')];
  assert.deepEqual((await importDrafts(d.client, batch)).created, 2);
  assert.equal(d.articles.length, 0);
  assert.deepEqual((await importDrafts(d.client, batch, {apply:true})).created, 2);
  assert.equal(d.articles.length, 2);
  assert.ok(d.articles.every(x => x.status === 'draft' && !x.published_at));
  assert.equal(d.sources.length, 2);
  assert.deepEqual((await importDrafts(d.client, batch, {apply:true})).created, 0);
  assert.equal(d.articles.length, 2); assert.equal(d.sources.length, 2);
});
test('existing draft with changed body is not silently reused on import', async () => {
  const d = db(); const batch = [one('Satu')];
  await importDrafts(d.client, batch, {apply:true});
  d.articles[0].content = '<p>Konten lama berbeda</p>';
  await assert.rejects(importDrafts(d.client, batch, {apply:true}), /berubah/i);
  assert.equal(d.articles.length, 1);
  assert.equal(d.sources.length, 1);
});
test('publish rejects missing sources and changed content before any publish', async () => {
  const d = db(); const batch = [one('Satu'), one('Dua')];
  await importDrafts(d.client, batch, {apply:true});
  d.articles[1].content = '<p>Diubah orang lain</p>';
  await assert.rejects(publishDrafts(d.client,batch,{apply:true}), /berubah/i);
  assert.ok(d.articles.every(x=>x.status==='draft'));
  d.articles[1].content = batch[1].article.content;
  d.sources.pop();
  await assert.rejects(publishDrafts(d.client,batch,{apply:true}), /sumber/i);
  assert.ok(d.articles.every(x=>x.status==='draft'));
});
test('publish rejects changed later status before any publication', async () => {
  const d = db(); const batch = [one('Satu'), one('Dua')];
  await importDrafts(d.client, batch, {apply:true});
  d.articles[1].status = 'scheduled';
  await assert.rejects(publishDrafts(d.client, batch, {apply:true}), /konflik|status/i);
  assert.equal(d.articles[0].status, 'draft');
});
test('publish read-back exact IDs and dates; repeated publish no-op', async () => {
  const d = db(); const batch = [one('Satu')]; await importDrafts(d.client,batch,{apply:true});
  assert.equal((await publishDrafts(d.client,batch)).published,1);
  assert.equal(d.articles[0].status,'draft');
  assert.equal((await publishDrafts(d.client,batch,{apply:true})).published,1);
  assert.ok(d.articles[0].published_at);
  assert.equal((await publishDrafts(d.client,batch,{apply:true})).published,0);
});

#!/usr/bin/env node
"use strict";
// Editorial-only CLI. Default: read-only; publish is always a separate explicit action.
const fs = require('node:fs');
const cheerio = require('cheerio');
const slug = title => String(title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
const key = text => String(text || '').normalize('NFKC').trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');
const ARTICLE_FIELDS = new Set(['title', 'excerpt', 'content', 'category', 'tags', 'keywords', 'seo_title', 'seo_description', 'image_url', 'image_alt', 'image_credit', 'image_source_url', 'is_featured', 'is_pinned']);
const HTML_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'blockquote', 'ol', 'ul', 'li', 'a', 'img', 'br', 'figure', 'figcaption', 'span', 'code', 'pre', 'div']);
function https(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}
function safeHtml(content) {
  if (typeof content !== 'string' || !content.trim()) return false;
  const $ = cheerio.load(content, null, false);
  let safe = true;
  function inspect(nodes) {
    for (const node of nodes) {
      if (node.type === 'text') continue;
      if (node.type !== 'tag' || !HTML_TAGS.has(node.name)) { safe = false; continue; }
      const allowed = node.name === 'a' ? ['href'] : node.name === 'img' ? ['src', 'alt', 'loading'] : [];
      for (const [name, value] of Object.entries(node.attribs || {})) {
        if (!allowed.includes(name) || (['href', 'src'].includes(name) && !https(value)) || (name === 'loading' && !['lazy', 'eager'].includes(value))) safe = false;
      }
      if (node.name === 'a' && !node.attribs.href || node.name === 'img' && !node.attribs.src) safe = false;
      inspect(node.children || []);
    }
  }
  inspect($.root()[0].children);
  return safe && $.root().html() === content;
}
function plan(entries, rows) {
  if (!Array.isArray(entries) || entries.length === 0 || !Array.isArray(rows)) throw Error('Daftar artikel tidak valid');
  const seen = new Set();
  return entries.map((entry, index) => {
    const a = entry.article || {};
    if (Object.keys(a).some(field => !ARTICLE_FIELDS.has(field))) throw Error(`Kolom artikel #${index + 1} tidak diizinkan`);
    if (!safeHtml(a.content)) throw Error(`HTML artikel #${index + 1} tidak aman`);
    if (a.image_url != null && a.image_url !== '' && !https(a.image_url)) throw Error(`image_url #${index + 1} harus HTTPS`);
    if (a.image_source_url != null && a.image_source_url !== '' && !https(a.image_source_url)) throw Error(`image_source_url #${index + 1} harus HTTPS`);
    const s = slug(a.title);
    if (!s || typeof a.title !== 'string' || typeof a.excerpt !== 'string' || !a.excerpt.trim() || a.category !== 'Esports' || !Array.isArray(a.tags) || !a.tags.includes('MLBB')) throw Error(`Artikel #${index + 1} tidak lengkap`);
    if (seen.has(s)) throw Error(`Judul duplikat #${index + 1}`);
    seen.add(s);
    if (!Array.isArray(entry.sources) || entry.sources.length === 0) throw Error(`Sumber #${index + 1} tidak lengkap`);
    if (!entry.sources.some(x => x.source_published_at && !Number.isNaN(Date.parse(x.source_published_at)))) throw Error(`Sumber bertanggal #${index + 1} wajib`);
    for (const source of entry.sources) {
      let u;
      try { u = new URL(source.source_url); } catch { throw Error(`URL sumber #${index + 1} tidak valid`); }
      if (u.protocol !== 'https:' || u.username || u.password || !source.source_name || !source.source_title || (source.source_published_at && Number.isNaN(Date.parse(source.source_published_at)))) throw Error(`Sumber harus https dan valid #${index + 1}`);
    }
    const match = rows.filter(x => x.slug === s || x.slug?.startsWith(`${s}-`) || key(x.title) === key(a.title));
    if (match.length > 1 || (match.length === 1 && (match[0].slug !== s || key(match[0].title) !== key(a.title)))) throw Error(`Konflik judul/slug #${index + 1}`);
    if (match.length === 1 && !['draft', 'published'].includes(match[0].status)) throw Error(`Konflik status #${index + 1}`);
    return { article: a, sources: entry.sources, slug: s, existing: match[0] || null };
  });
}
async function preflight(client, entries) { return plan(entries, await client.list()); }
async function importDrafts(client, entries, { apply = false, log = () => {} } = {}) {
  const items = await preflight(client, entries);
  if (items.some(x => x.existing?.status === 'published')) throw Error('Konflik: artikel sudah published; impor tidak mengubahnya');
  const existingSourcesById = new Map();
  for (const item of items.filter(x => x.existing)) {
    const saved = await client.get(item.existing.id);
    if (!saved || saved.status !== 'draft' || saved.slug !== item.slug || key(saved.title) !== key(item.article.title) || saved.content !== item.article.content || saved.excerpt !== item.article.excerpt) {
      throw Error(`Draft berubah: ${item.slug}`);
    }
    const sources = await client.sources(item.existing.id);
    if (!Array.isArray(sources)) throw Error(`Sumber tidak dapat dibaca: ${item.slug}`);
    existingSourcesById.set(item.existing.id, sources);
  }
  let created = 0, sourcesAdded = 0;
  for (const item of items) {
    let row = item.existing;
    if (!row) {
      created++;
      if (apply) row = await client.create({ ...item.article, slug: item.slug });
    }
    if (apply && (!row?.id || row.slug !== item.slug || row.status !== 'draft')) throw Error('Hasil pembuatan draft tidak sesuai');
    const existingSources = item.existing ? existingSourcesById.get(item.existing.id) : [];
    const urls = new Set(existingSources.map(x => x.source_url));
    for (const source of item.sources) {
      if (urls.has(source.source_url)) continue;
      sourcesAdded++;
      if (apply) {
        const added = await client.addSource(row.id, source);
        if (added.article_id !== row.id || added.source_url !== source.source_url) throw Error('Readback sumber tidak sesuai');
      }
    }
    if (apply) {
      const saved = await client.get(row.id);
      const readSources = await client.sources(row.id);
      if (saved?.status !== 'draft' || saved.slug !== item.slug || key(saved.title) !== key(item.article.title) || saved.content !== item.article.content || saved.excerpt !== item.article.excerpt || !item.sources.every(x => readSources.some(s => s.source_url === x.source_url))) throw Error(`Readback draft gagal: ${item.slug}`);
    }
    log(item.slug);
  }
  return { candidates: items.length, created, sourcesAdded, dryRun: !apply };
}
async function publishDrafts(client, entries, { apply = false, log = () => {} } = {}) {
  const items = await preflight(client, entries);
  const toPublish = [];
  // Full-batch preflight avoids publishing some articles before detecting an old edit.
  for (const item of items) {
    if (!item.existing) throw Error(`Draft belum dibuat: ${item.slug}`);
    const row = await client.get(item.existing.id);
    if (!row || row.slug !== item.slug || key(row.title) !== key(item.article.title) || row.content !== item.article.content || row.excerpt !== item.article.excerpt) throw Error(`Artikel berubah: ${item.slug}`);
    const sources = await client.sources(row.id);
    if (!item.sources.every(x => sources.some(s => s.source_url === x.source_url))) throw Error(`Sumber belum lengkap: ${item.slug}`);
    if (row.status === 'published') {
      if (!row.published_at) throw Error(`Tanggal terbit hilang: ${item.slug}`);
    } else if (row.status === 'draft') toPublish.push(row);
    else throw Error(`Status berubah: ${item.slug}`);
  }
  for (const row of toPublish) {
    if (!apply) continue;
    const updated = await client.publish(row.id);
    const saved = await client.get(row.id);
    if (updated.status !== 'published' || saved?.status !== 'published' || !saved.published_at || saved.slug !== row.slug) throw Error(`Readback publikasi gagal: ${row.slug}`);
    log(row.slug);
  }
  return { candidates: items.length, published: toPublish.length, dryRun: !apply };
}
function dbClient(supabase) {
  async function checked(query, label) {
    const { data, error } = await query;
    if (error) throw Error(`${label}: ${error.code || error.message}`);
    return data;
  }
  return {
    async list() {
      const rows = [];
      for (let i = 0; ; i += 500) {
        const batch = await checked(supabase.from('news_articles').select('id,slug,title,status').order('id').range(i,i+499), 'list');
        rows.push(...batch);
        if (batch.length < 500) break;
      }
      return rows;
    },
    create: async a => checked(supabase.from('news_articles').insert({ ...a, status:'draft', author:'NexShop Editorial', word_count:a.content.replace(/<[^>]*>/g,' ').trim().split(/\s+/).length }).select('id,slug,title,status').single(), 'create'),
    addSource: async (id, source) => checked(supabase.from('news_sources').insert({ article_id:id, source_name:source.source_name, source_title:source.source_title, source_url:source.source_url, source_published_at:source.source_published_at || null, notes:source.notes || null }).select('article_id,source_url').single(), 'source'),
    get: async id => checked(supabase.from('news_articles').select('id,slug,title,excerpt,content,status,published_at').eq('id',id).single(), 'get'),
    sources: async id => checked(supabase.from('news_sources').select('source_url').eq('article_id',id), 'sources'),
    publish: async id => checked(supabase.from('news_articles').update({status:'published',published_at:new Date().toISOString(),scheduled_at:null,updated_at:new Date().toISOString()}).eq('id',id).eq('status','draft').select('id,status,published_at').single(), 'publish')
  };
}
async function main() {
  const [manifestPath, action] = process.argv.slice(2);
  if (!manifestPath || !['--dry-run', '--apply-drafts', '--check-publish', '--publish'].includes(action) || process.argv.length !== 4) throw Error('Usage: node editorial/import-reviewed-news.js <manifest.json> --dry-run|--apply-drafts|--check-publish|--publish');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) throw Error('DB credentials missing');
  const payload = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (payload.status !== 'editorial_approved' || !Array.isArray(payload.entries)) throw Error('Manifest belum disetujui untuk produksi');
  const { createClient } = require('@supabase/supabase-js');
  const client = dbClient(createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY));
  const result = action === '--check-publish' || action === '--publish'
    ? await publishDrafts(client, payload.entries, { apply: action === '--publish' })
    : await importDrafts(client, payload.entries, { apply: action === '--apply-drafts' });
  console.log(JSON.stringify(result));
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { plan, importDrafts, publishDrafts, dbClient };

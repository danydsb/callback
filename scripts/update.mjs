// Met à jour data/specials.json depuis TMDB. Usage : TMDB_TOKEN=... node scripts/update.mjs
import { readFile, writeFile } from 'node:fs/promises';
const T = process.env.TMDB_TOKEN;
if (!T) throw new Error('TMDB_TOKEN manquant');
const root = new URL('../', import.meta.url);
const read = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, root), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const STANDUP = 9716; // mot-clé TMDB « stand-up comedy »
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(path, q = {}) {
  const u = new URL('https://api.themoviedb.org/3/' + path);
  for (const k in q) u.searchParams.set(k, q[k]);
  for (let i = 0; ; i++) {
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + T }, signal: AbortSignal.timeout(20000) }).catch((e) => ({ ok: false, status: 0, e }));
    if (r.ok) return r.json();
    if (i >= 3 || [401, 403, 404].includes(r.status)) throw new Error(`TMDB ${r.status} ${path}`);
    await sleep(1500 * (i + 1));
  }
}
const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const day = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const today = day(new Date());
const people = await read('data/comedians.json', []);
const links = await read('data/links.json', {});
const old = await read('data/specials.json', { items: [] });
const before = new Map(old.items.map((s) => [s.id, s]));
const found = new Map();
for (const p of people) {
  if (!p.tmdb) {
    const r = await api('search/person', { query: p.name });
    const c = r.results.filter((x) => norm(x.name) === norm(p.name));
    p.tmdb = (c.find((x) => x.known_for.some((k) => (k.genre_ids || []).includes(35))) || c[0])?.id ?? null;
  }
  if (!p.tmdb) console.log('sans fiche personne :', p.name);
  const r = !p.tmdb ? { results: [] } : await api('discover/movie', { with_cast: p.tmdb, with_keywords: STANDUP, sort_by: 'primary_release_date.desc' });
  for (const m of r.results) found.set(m.id, { who: p.name, sure: norm(m.title).includes(norm(p.name)) || found.get(m.id)?.sure });
  if (p.tmdb) p.photo = (await api('person/' + p.tmdb)).profile_path;
  // titres « Nom: ... » que TMDB n'a pas étiquetés stand-up
  const t = await api('search/movie', { query: p.name });
  for (const m of t.results) if (!found.has(m.id) && m.genre_ids.includes(35) && /^(.+?)(:| [-–] )/.test(m.title) && norm(m.title.split(/:| [-–] /)[0]) === norm(p.name)) found.set(m.id, { who: p.name, solo: true });
}
// annonces à venir, même hors de la liste des comédiens
for (let page = 1; page <= 3; page++) {
  const r = await api('discover/movie', { with_keywords: STANDUP, with_original_language: 'en', 'primary_release_date.gte': today, sort_by: 'primary_release_date.asc', page });
  for (const m of r.results) if (!found.has(m.id)) found.set(m.id, { who: null });
  if (page >= r.total_pages) break;
}
// liens Netflix directs, lus dans la liste publique du site
const nf = new Map();
for (const g of [11559, 81599617, 2867892]) {
  try {
    const h = await (await fetch('https://www.netflix.com/browse/genre/' + g, { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', 'Accept-Language': 'en-US' }, signal: AbortSignal.timeout(30000) })).text();
    for (const x of h.matchAll(/"name":"((?:[^"\\]|\\.)*)","url":"https:\/\/www\.netflix\.com\/title\/(\d+)"/g)) nf.set(norm(JSON.parse('"' + x[1] + '"')), x[2]);
  } catch (e) { console.log('Netflix ignoré :', e.message); }
}
const items = [];
for (const [id, f] of found) {
  const m = await api('movie/' + id, { append_to_response: 'watch/providers,credits' });
  if (m.original_language !== 'en' || (m.runtime && m.runtime < 25)) continue;
  const cast = m.credits.cast, lead = cast[0]?.name;
  let who = f.who, title = m.title;
  const pre = title.match(/^(.{3,40}?)(?::| [-–] )\s*(.+)$/);
  if (f.solo) { who = f.who; title = title.replace(/^.+?(:| [-–] )\s*/, ''); }
  else if (pre && cast.some((c) => norm(c.name) === norm(pre[1]))) { who = pre[1]; title = pre[2]; }
  else if (pre && f.who && norm(pre[1]) === norm(f.who)) title = pre[2];
  else if (!who || (lead && norm(lead) !== norm(who))) { // plateau collectif : on ne garde que les vrais solos
    if (!lead || !norm(title).includes(norm(lead))) { if (cast.length > 2 || !lead) continue; }
    who = lead;
  }
  const fr = m['watch/providers'].results.FR || {};
  const prov = [...(fr.flatrate || []), ...(fr.free || []), ...(fr.ads || [])].map((p) => p.provider_name);
  const l = { ...links[id] };
  const n = nf.get(norm(who + title)) || nf.get(norm(m.title));
  if (!l.url && n) l.url = 'https://www.netflix.com/title/' + n;
  else if (!l.url && /^https:\/\/www\.(netflix\.com\/(\w\w(-\w\w)?\/)?title|youtube\.com\/watch|primevideo\.com\/detail|hbomax\.com)/.test(m.homepage || '')) l.url = m.homepage;
  items.push({ id, title, who, date: m.release_date || null, min: m.runtime || null, poster: m.poster_path, back: m.backdrop_path, text: m.overview || '',
    fr: [...new Set(prov)], pop: Math.round(m.popularity * 10) / 10, ...l, seen1: before.get(id)?.seen1 || today });
}
for (const x of await read('data/manual.json', [])) {
  const known = items.some((s) => norm(s.who) === norm(x.who) && (x.date ? norm(s.title) === norm(x.title) : s.date > today));
  if (!known) { const id = 'm-' + norm(x.who + x.title); items.push({ id, title: x.title, who: x.who, date: x.date, year: x.year, on: x.on, min: null, poster: null, back: null, text: '', fr: [], pop: 0, seen1: before.get(id)?.seen1 || today }); }
}
if (items.length < old.items.length * 0.7) throw new Error(`Réponse douteuse : ${items.length} specials contre ${old.items.length} hier, on garde les anciennes données.`);
items.sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'));
await writeFile(new URL('data/comedians.json', root), JSON.stringify(people, null, 1) + '\n');
await writeFile(new URL('data/specials.json', root), JSON.stringify({ updated: new Date().toISOString(), items }, null, 1) + '\n');
console.log(items.length, 'specials,', items.filter((s) => !s.date || s.date > today).length, 'à venir,', items.filter((s) => !before.has(s.id)).length, 'nouveaux');

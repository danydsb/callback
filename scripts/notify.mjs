// Envoie les notifications du jour. PUSH_CODE est le code copié depuis l'app.
import { readFile } from 'node:fs/promises';
import webpush from 'web-push';
if (!process.env.PUSH_CODE) { console.log('PUSH_CODE absent : notifications pas encore activées.'); process.exit(0); }
const { sub, pub, key } = JSON.parse(Buffer.from(process.env.PUSH_CODE.trim(), 'base64').toString());
const { items } = JSON.parse(await readFile(new URL('../data/specials.json', import.meta.url), 'utf8'));
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const fr = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const out = items.filter((s) => s.date === today).map((s) => ({ title: "C'est sorti !", body: `${s.who} : ${s.title}`, id: s.id }));
for (const s of items.filter((s) => s.seen1 === today && s.date !== today && (!s.date || s.date > today))) out.push({ title: 'Nouvelle annonce', body: `${s.who} : ${s.title}${s.date ? ', le ' + fr(s.date) : ''}`, id: s.id });
if (process.env.TEST) out.unshift({ title: 'Callback', body: 'Les notifications marchent.', id: '' });
webpush.setVapidDetails(process.env.SITE_URL || 'https://github.com', pub, key);
let failed = 0;
for (const n of out.slice(0, 4)) await webpush.sendNotification(sub, JSON.stringify(n), { TTL: 43200 }).then(() => console.log('envoyée')).catch((e) => { failed++; console.error('échec', e.statusCode || e.code); });
console.log(out.length, 'notification(s) prévue(s)');
if (failed) process.exit(1);

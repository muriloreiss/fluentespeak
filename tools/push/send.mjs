// Robô do lembrete diário (roda no GitHub Actions a cada 15 minutos, de graça).
// Entra no Google sem chave guardada (o GitHub prova quem é: "Workload Identity Federation"),
// lê as inscrições em Firestore push/{uid} e manda o aviso para quem passou do horário sem estudar.
// As chaves VAPID dos avisos são criadas na primeira execução e ficam no Firestore:
// config/vapid (privada, inacessível ao app) e config/vapidpub (pública, lida pelo app).
//   node send.mjs [--dry | --test]     (GOOGLE_TOKEN = token de acesso do Google)
import webpush from 'web-push';

const PROJECT = 'fluente-2027';
const APP = 'https://muriloreiss.github.io/fluentespeak/';
const LATE_MAX = 180; // não avisa se o robô atrasou mais de 3 horas
const DRY = process.argv.includes('--dry'), TEST = process.argv.includes('--test');
const TOKEN = process.env.GOOGLE_TOKEN;
if (!TOKEN) { console.error('GOOGLE_TOKEN ausente.'); process.exit(1); }
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const val = v => (!v ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : v.stringValue ?? null);

// Mesmo "dia de estudo" do app: o dia vira às 4h da manhã, no fuso da pessoa.
function local(tz, ts = Date.now()) {
  const parts = t => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(p => [p.type, p.value]));
  const n = parts(ts), d = parts(ts - 4 * 3600000);
  return { minutes: +n.hour * 60 + +n.minute, day: Math.floor(Date.UTC(+d.year, +d.month - 1, +d.day) / 86400000) };
}

async function vapidKeys(H) {
  const r = await fetch(`${DOCS}/config/vapid`, { headers: H });
  if (r.ok) { const f = (await r.json()).fields; return { pub: f.pub.stringValue, priv: f.priv.stringValue }; }
  if (r.status !== 404) throw new Error('Firestore config: ' + r.status);
  const k = webpush.generateVAPIDKeys();
  const put = (path, fields) => fetch(`${DOCS}/${path}?currentDocument.exists=false`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields }) });
  const a = await put('config/vapid', { pub: { stringValue: k.publicKey }, priv: { stringValue: k.privateKey } });
  if (!a.ok) return vapidKeys(H); // outra execução criou ao mesmo tempo
  await put('config/vapidpub', { key: { stringValue: k.publicKey } });
  console.log('chaves de aviso criadas');
  return { pub: k.publicKey, priv: k.privateKey };
}

async function main() {
  const H = { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' };
  const V = await vapidKeys(H);
  webpush.setVapidDetails(APP, V.pub, V.priv);
  let docs = [], page = '';
  do {
    const r = await fetch(`${DOCS}/push?pageSize=300${page ? '&pageToken=' + page : ''}`, { headers: H });
    const j = await r.json();
    if (!r.ok) throw new Error('Firestore: ' + JSON.stringify(j).slice(0, 200));
    docs = docs.concat(j.documents || []);
    page = j.nextPageToken || '';
  } while (page);
  let sent = 0, skipped = 0;
  for (const doc of docs) {
    const f = doc.fields || {}, uid = doc.name.split('/').pop();
    const subs = Object.keys(f).filter(k => k.startsWith('s_'));
    if (!subs.length) { skipped++; continue; }
    let tz = val(f.tz) || 'America/Sao_Paulo';
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'America/Sao_Paulo'; }
    const L = local(tz), at = (val(f.h) ?? 19) * 60 + (val(f.m) ?? 0);
    const lastDay = val(f.lastDay) || 0, streak = val(f.streak) || 0;
    const due = TEST || (lastDay !== L.day && val(f.sent) !== L.day && L.minutes >= at && L.minutes - at <= LATE_MAX);
    if (!due) { skipped++; continue; }
    const keep = streak > 1 && lastDay === L.day - 1;
    const payload = JSON.stringify(TEST
      ? { title: 'Fluente Speak', body: 'Teste do lembrete: os avisos no horário estão funcionando!', url: APP }
      : { title: keep ? `Sua sequência de ${streak} dias termina hoje` : 'Hora de estudar inglês', body: keep ? 'Faça a sessão do dia para não perder a sequência. Leva só alguns minutos!' : 'A sessão do dia leva só alguns minutos. Bora?', url: APP });
    const dead = [];
    for (const k of subs) {
      let sub;
      try { sub = JSON.parse(val(f[k])); } catch { dead.push(k); continue; }
      if (DRY) { console.log('enviaria para', uid.slice(0, 6), k); continue; }
      try { await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 4 * 3600, urgency: 'high' }); sent++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.push(k); else console.log('falha', uid.slice(0, 6), e.statusCode || e.message); }
    }
    if (DRY) continue;
    const mask = (TEST ? [] : ['sent']).concat(dead).map(k => 'updateMask.fieldPaths=' + k).join('&');
    if (mask) await fetch(`${DOCS}/push/${uid}?${mask}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: TEST ? {} : { sent: { integerValue: String(L.day) } } }) });
  }
  console.log(`inscrições: ${docs.length} · avisos enviados: ${sent} · fora do horário: ${skipped}`);
}
main().catch(e => { console.error(e.message || e); process.exit(1); });

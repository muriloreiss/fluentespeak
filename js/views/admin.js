// Painel do administrador: só abre para a conta cadastrada em admins/<uid> na nuvem.
// A proteção de verdade está no servidor: as regras do Firebase só deixam essa conta listar os
// alunos e mudar o aviso. Qualquer outra conta recebe "acesso negado", mesmo mexendo no código.
import { today } from '../state.js';
import { esc, nf, fmtDay, fmtDuration } from '../core/util.js';
import { userRow, summarize, withDays, toCSV, SEGS, SKILL_IDS, errorSummary } from '../core/admin.js';
import { icon } from '../ui/icons.js';
import { toast, confirmBox, modal } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { cloudUser, isAdmin, fsList, fsSet, fsDelete, myUid } from '../cloud.js';
import { getNotice, setNoticeCache } from '../news.js';
import { C } from '../content.js';

const TABS = [['geral', 'Visão geral'], ['alunos', 'Alunos'], ['erros', 'Erros do app'], ['aviso', 'Aviso'], ['acesso', 'Acesso']];
const LV_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', '—'];
const SEG_ORDER = ['hoje', 'ativo', 'risco', 'sumido', 'nunca'];
let cache = null; // { at, rows, ranked, push } — guardado enquanto o app está aberto

const ago = (day, d) => day == null ? '—' : day >= d ? 'hoje' : day === d - 1 ? 'ontem' : `há ${nf(d - day)} dias`;
const pctTxt = v => v == null ? '—' : v + '%';

async function load(d) {
  const docs = await fsList('users', ['data', 'email', 'updated']);
  const rows = [];
  for (const x of docs) {
    let data = {};
    try { data = JSON.parse((x.fields.data && x.fields.data.stringValue) || '{}') || {}; } catch { data = {}; }
    const upd = x.fields.updated && x.fields.updated.integerValue ? +x.fields.updated.integerValue : Date.parse(x.updateTime) || null;
    rows.push(withDays(userRow({ id: x.id, email: (x.fields.email && x.fields.email.stringValue) || '', updated: upd, created: Date.parse(x.createTime) || null, data }, d), data));
  }
  // Ranqueada da temporada (troféus de cada um) e quem tem avisos no celular: extras, sem travar o painel.
  const [ranked, push] = await Promise.all([loadRanked().catch(() => null), loadPush().catch(() => null)]);
  if (ranked) for (const r of rows) {
    const x = ranked.map[r.id];
    if (x) { r.rankT = x.t; r.rank = x.label; r.mpW = x.w; r.mpL = x.l; }
  }
  if (push) for (const r of rows) { const p = push[r.id]; r.push = p ? (p.rem || p.fr ? 'on' : 'off') : null; }
  return { at: Date.now(), rows, ranked, push: !!push };
}
async function loadRanked() {
  const [{ rtGet }, net, R] = await Promise.all([import('../rt.js'), import('../online/net.js'), import('../online/rank.js')]);
  if (!net.online()) return null;
  const ssn = net.season();
  const j = await rtGet(`ratings/${ssn}`);
  const map = {}, divs = {};
  let players = 0, games = 0;
  for (const [uid, v] of Object.entries(j || {})) {
    const s = v && v.solo, du = v && v.duo;
    const best = [s, du].filter(x => x && (x.n || 0) > 0).sort((a, b) => (b.t || 0) - (a.t || 0))[0];
    if (!best) continue;
    players++; games += (s ? s.n || 0 : 0) + (du ? du.n || 0 : 0);
    const dv = R.division(best.t || 0);
    divs[dv.name] = (divs[dv.name] || 0) + 1;
    map[uid] = { t: best.t || 0, label: dv.label, w: (s ? s.w || 0 : 0) + (du ? du.w || 0 : 0), l: (s ? s.l || 0 : 0) + (du ? du.l || 0 : 0) };
  }
  return { season: ssn, players, games, divs: R.DIVS.map(x => [x.name, divs[x.name] || 0, x.c]), map };
}
async function loadPush() {
  const docs = await fsList('push', ['rem', 'fr']);
  const out = {};
  for (const x of docs) out[x.id] = { rem: !!(x.fields.rem && x.fields.rem.booleanValue), fr: !!(x.fields.fr && x.fields.fr.booleanValue) };
  return out;
}

function chart(daily, label, color = '') {
  const max = Math.max(1, ...daily.map(x => x.n));
  const peak = daily.reduce((a, b) => (b.n > a.n ? b : a), daily[0]);
  return `<figure class="adm-chart" aria-label="${esc(label)} nos últimos 14 dias">
    <div class="adm-bars">${daily.map(x => `<div class="adm-col" tabindex="0" title="${esc(fmtDay(x.day, { day: 'numeric', month: 'short' }))}: ${x.n}"><span class="adm-v">${x === peak && x.n ? x.n : ''}</span><i style="height:${x.n ? Math.max(4, Math.round(x.n * 100 / max)) : 0}%${color ? `;background:${color}` : ''}"></i></div>`).join('')}</div>
    <div class="adm-x"><span>${esc(fmtDay(daily[0].day, { day: 'numeric', month: 'short' }))}</span><span>hoje</span></div>
    <table class="sr"><caption>${esc(label)}</caption><tr><th>Dia</th><th>Quantidade</th></tr>${daily.map(x => `<tr><td>${esc(fmtDay(x.day))}</td><td>${x.n}</td></tr>`).join('')}</table>
  </figure>`;
}
const bar = (lbl, v, max, extra = '') => `<div class="adm-hb"><span class="grow">${lbl}</span><b>${extra || nf(v)}</b><i style="--w:${max ? Math.round(v * 100 / max) : 0}%"></i></div>`;
function heat(days30) {
  return `<div class="adm-heat" aria-label="Minutos de estudo nos últimos 30 dias">${days30.map((s, i) => { const m = Math.round(s / 60); return `<i class="h${s <= 0 ? 0 : m < 5 ? 1 : m < 15 ? 2 : 3}" title="${30 - i - 1 === 0 ? 'hoje' : `há ${30 - i - 1} dias`}: ${s > 0 && m < 1 ? 'menos de 1' : m} min"></i>`; }).join('')}</div>`;
}
const lessonName = id => {
  const l = id && C.lessons[id];
  if (!l) return '—';
  const m = C.mods[l.mod];
  return `${l.level || ''} · ${m ? m.title + ' · ' : ''}${l.title || id}`;
};

export async function render(el, [sub]) {
  const d = today();
  if (!cloudUser() || !(await isAdmin())) {
    el.innerHTML = `<div class="empty stack" style="align-items:center"><div class="big-ic">${icon('lock')}</div><h2>Acesso restrito</h2><p class="muted">Esta área é só para o administrador do app.</p><a class="btn" href="#/home">Voltar ao início</a></div>`;
    return;
  }
  let tab = TABS.some(([k]) => k === sub) ? sub : 'geral';
  let q = '', sort = 'last', shown = 50, seg = 'all';

  el.innerHTML = `<div class="page-head"><div class="row between wrap" style="gap:10px"><h1>${icon('shield')} Painel do administrador</h1>
      <div class="row" style="gap:8px"><button class="btn sm" type="button" data-reload>${icon('refresh', 'sm')} Atualizar</button><button class="btn sm" type="button" data-csv>${icon('download', 'sm')} Planilha</button></div></div>
      <p id="adm-at">Carregando os dados das contas…</p></div>
    <div class="seg ptabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="adm" style="margin-top:12px"><div class="card"><p class="small muted">Carregando…</p></div></div>`;
  const box = el.querySelector('#adm'), atEl = el.querySelector('#adm-at');

  const drawGeral = () => {
    const S = summarize(cache.rows, d), rk = cache.ranked;
    const tile = (lbl, v, hint = '') => `<div class="stat-card"${hint ? ` title="${esc(hint)}"` : ''}><small>${lbl}</small><div class="big-num">${v}</div></div>`;
    const fMax = Math.max(1, S.funnel[0][1]);
    const segMax = Math.max(1, ...Object.values(S.segs));
    const intMax = Math.max(1, ...S.interests.map(x => x[1]));
    const who = r => `<button class="li click adm-user" type="button" data-user="${esc(r.id)}">${avatar({ name: r.name, photo: r.photo })}<div class="grow" style="min-width:0"><b>${esc(r.name)}</b><div class="tiny muted ellip">${esc(r.email || 'sem e-mail')}</div></div>`;
    box.innerHTML = `<div class="stat-grid">
        ${tile('Contas', nf(S.total))}${tile('Estudaram hoje', nf(S.today))}${tile('Ativos em 7 dias', nf(S.week))}${tile('Ativos em 30 dias', nf(S.month))}
        ${tile('Novos em 7 dias', nf(S.new7))}${tile('Voltaram na semana', pctTxt(S.retention), 'Das contas com mais de 7 dias, quantas estudaram nos últimos 7 dias')}${tile('Minutos em 7 dias', nf(S.min7))}${tile('Média por ativo (7 dias)', `${nf(S.avg7)} min`)}
        ${tile('Voltou no dia seguinte', pctTxt(S.d1), 'Retenção D1: das contas com 1 dia ou mais, quantas estudaram depois do 1º dia')}${tile('Voltou após 7 dias', pctTxt(S.d7), 'Retenção D7')}${tile('Voltou após 30 dias', pctTxt(S.d30), 'Retenção D30')}${tile('Acertos médios', pctTxt(S.acc), 'Média de acertos de quem já respondeu 20 exercícios ou mais')}
      </div>
      <div class="prog-cols" style="margin-top:6px">
        <div>
          <div class="sec-title"><h2>Pessoas que estudaram por dia</h2><span class="tiny muted">14 dias</span></div><div class="card">${chart(S.daily, 'Pessoas que estudaram por dia')}</div>
          <div class="sec-title"><h2>Cadastros por dia</h2><span class="tiny muted">14 dias</span></div><div class="card">${chart(S.signups, 'Cadastros por dia', 'var(--ok, #2bb673)')}</div>
          <div class="sec-title"><h2>Funil</h2><span class="tiny muted">do cadastro ao hábito</span></div>
          <div class="card tight">${S.funnel.map(([l, v]) => bar(esc(l), v, fMax, `${nf(v)} <small class="muted">${pctTxt(Math.round(v * 100 / fMax))}</small>`)).join('')}</div>
          <div class="sec-title"><h2>Em risco de desistir</h2><span class="tiny muted">3 a 13 dias sem estudar</span></div>
          <div class="list">${S.risk.length ? S.risk.map(r => `${who(r)}<div class="adm-meta"><span>${icon('clock', 'sm')} ${ago(r.last, d)}</span><span class="hide-sm">${icon('flame', 'sm')} maior ${r.best}</span></div>${icon('right', 'sm')}</button>`).join('') : '<div class="card"><p class="small muted">Ninguém em risco agora.</p></div>'}</div>
        </div>
        <div>
          <div class="sec-title"><h2>Situação dos alunos</h2></div>
          <div class="card tight">${SEG_ORDER.map(k => bar(`<button type="button" class="link" data-seg="${k}">${SEGS[k]}</button>`, S.segs[k] || 0, segMax)).join('')}</div>
          <div class="sec-title"><h2>Quem mais estudou na semana</h2></div>
          <div class="list">${S.top7.length ? S.top7.map(r => `${who(r)}<div class="adm-meta"><span>${icon('clock', 'sm')} ${fmtDuration(r.secs7)}</span></div>${icon('right', 'sm')}</button>`).join('') : '<div class="card"><p class="small muted">Ninguém estudou nos últimos 7 dias.</p></div>'}</div>
          <div class="sec-title"><h2>Níveis dos alunos</h2><span class="tiny muted">prova ou nivelamento</span></div>
          <div class="card tight">${LV_ORDER.map(L => `<div class="kv"><span>${L === '—' ? 'Sem prova nem nivelamento' : L}</span><b>${nf(S.levels[L] || 0)}</b></div>`).join('')}</div>
          <div class="sec-title"><h2>Acertos por habilidade</h2><span class="tiny muted">média dos alunos</span></div>
          <div class="card tight">${SKILL_IDS.map(([k, n]) => bar(n, S.skills[k] || 0, 100, pctTxt(S.skills[k]))).join('')}</div>
          ${rk ? `<div class="sec-title"><h2>Ranqueada</h2><span class="tiny muted">${esc(rk.season.replace('s', 'Temporada '))}</span></div>
          <div class="card tight"><div class="kv"><span>Jogadores na temporada</span><b>${nf(rk.players)}</b></div><div class="kv"><span>Partidas jogadas</span><b>${nf(Math.round(rk.games / 2))}</b></div>
            ${rk.divs.map(([n, v, c]) => `<div class="kv"><span><i class="adm-dot" style="background:${c}"></i>${esc(n)}</span><b>${nf(v)}</b></div>`).join('')}</div>` : ''}
          <div class="sec-title"><h2>Uso</h2></div>
          <div class="card tight"><div class="kv"><span>Horas de estudo (total)</span><b>${nf(S.hours)}</b></div><div class="kv"><span>No ranking de amigos</span><b>${nf(S.social)}</b></div><div class="kv"><span>Com lembrete diário ligado</span><b>${nf(S.notify)}</b></div>${cache.push ? `<div class="kv"><span>Com avisos no celular</span><b>${nf(cache.rows.filter(r => r.push === 'on').length)}</b></div>` : ''}
            ${S.goals.map(([g, n]) => `<div class="kv"><span>Meta de ${g} min por dia</span><b>${nf(n)}</b></div>`).join('')}</div>
          ${S.interests.length ? `<div class="sec-title"><h2>Interesses</h2></div><div class="card tight">${S.interests.map(([k, v]) => bar(esc(k), v, intMax)).join('')}</div>` : ''}
        </div>
      </div>`;
  };

  const sorted = () => {
    const t = q.trim().toLowerCase();
    const list = cache.rows.filter(r => (seg === 'all' || (seg === 'novo' ? r.createdDay != null && r.createdDay > d - 7 : r.seg === seg)) && (!t || r.name.toLowerCase().includes(t) || r.email.toLowerCase().includes(t)));
    const by = { last: r => r.last ?? -1, xp: r => r.xp, created: r => r.createdDay ?? -1, streak: r => r.streak, week: r => r.secs7, acc: r => r.acc ?? -1, rank: r => r.rankT ?? -1 };
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    else list.sort((a, b) => by[sort](b) - by[sort](a));
    return list;
  };
  const drawList = () => {
    const list = sorted(), res = el.querySelector('#adm-res');
    if (!res) return;
    res.innerHTML = list.length ? `<div class="list">${list.slice(0, shown).map(r => `<button class="li click adm-user" type="button" data-user="${esc(r.id)}">${avatar({ name: r.name, photo: r.photo })}<div class="grow" style="min-width:0"><b>${esc(r.name)} <span class="adm-seg s-${r.seg}">${SEGS[r.seg]}</span></b><div class="tiny muted ellip">${esc(r.email || 'sem e-mail')}</div></div>
        <div class="adm-meta"><span title="Último estudo">${icon('clock', 'sm')} ${ago(r.last, d)}</span><span title="Sequência" class="hide-sm">${icon('flame', 'sm')} ${r.streak}</span><span title="XP" class="hide-sm">${icon('star', 'sm')} ${nf(r.xp)}</span>${r.acc != null ? `<span title="Acertos" class="hide-sm">${icon('check', 'sm')} ${r.acc}%</span>` : ''}</div>${icon('right', 'sm')}</button>`).join('')}</div>
        ${list.length > shown ? `<button class="btn block" type="button" data-more style="margin-top:10px">Mostrar mais (${nf(list.length - shown)})</button>` : ''}`
      : `<div class="card"><p class="small muted">${cache.rows.length ? 'Ninguém encontrado com esse filtro.' : 'Ainda não há contas.'}</p></div>`;
    const c = el.querySelector('#adm-count'); if (c) c.textContent = `${nf(list.length)} ${list.length === 1 ? 'aluno' : 'alunos'}`;
    el.querySelectorAll('[data-fseg]').forEach(b => b.classList.toggle('on', b.dataset.fseg === seg));
  };
  const drawAlunos = () => {
    const chips = [['all', 'Todos'], ['novo', 'Novos (7 dias)'], ...SEG_ORDER.map(k => [k, SEGS[k]])];
    box.innerHTML = `<div class="row wrap adm-tools"><input class="input grow" id="adm-q" type="search" placeholder="Buscar por nome ou e-mail" value="${esc(q)}" autocomplete="off">
        <select class="input" id="adm-sort" aria-label="Ordenar">${[['last', 'Último estudo'], ['created', 'Cadastro mais recente'], ['week', 'Mais estudo na semana'], ['xp', 'Mais XP'], ['streak', 'Maior sequência'], ['acc', 'Mais acertos'], ['rank', 'Mais troféus'], ['name', 'Nome']].map(([k, l]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="adm-chips" role="group" aria-label="Filtrar">${chips.map(([k, l]) => `<button type="button" class="chip${k === seg ? ' on' : ''}" data-fseg="${k}">${l}</button>`).join('')}</div>
      <p class="tiny muted" id="adm-count" style="margin:8px 2px"></p><div id="adm-res"></div>`;
    drawList();
  };
  const drawAviso = async () => {
    box.innerHTML = `<div class="card"><p class="small muted">Carregando o aviso atual…</p></div>`;
    const cur = await getNotice(true);
    if (tab !== 'aviso') return;
    box.innerHTML = `<div class="card stack">
        <div><b>Aviso para todos os alunos</b><p class="small muted" style="margin-top:4px">Aparece no topo do Início de quem estiver com a conta conectada, até a pessoa fechar. Use para novidades, manutenção ou recados.</p></div>
        ${cur ? `<div class="notice info">${icon('info', 'sm')}<div class="grow"><div class="tiny muted">No ar agora</div><div style="white-space:pre-line">${esc(cur.text)}</div></div></div>` : '<p class="small muted">Nenhum aviso no ar.</p>'}
        <textarea class="input" id="adm-msg" maxlength="400" rows="4" placeholder="Ex.: Nova área de conversa com IA! Teste em Treinar › Conversar.">${esc(cur ? cur.text : '')}</textarea>
        <div class="row between wrap"><span class="tiny muted" id="adm-len">${(cur ? cur.text : '').length}/400</span>
          <div class="row" style="gap:8px">${cur ? `<button class="btn sm ghost" type="button" data-unpub>${icon('trash', 'sm')} Tirar do ar</button>` : ''}<button class="btn sm primary" type="button" data-pub>${icon('share', 'sm')} Publicar aviso</button></div></div>
      </div>`;
  };
  const drawErros = () => {
    const list = errorSummary(cache.rows, Date.now() - 30 * 86400000);
    box.innerHTML = `<p class="small muted" style="margin:0 2px 10px">Erros que aconteceram no aparelho dos alunos nos últimos 30 dias (o app guarda os 20 últimos de cada um). Ajuda a achar bugs que ninguém contou.</p>
      ${list.length ? `<div class="list">${list.map((x, i) => `<details class="card adm-err"><summary><b class="grow">${esc(x.m)}</b><span class="adm-meta"><span title="Vezes">${nf(x.n)}×</span><span title="Alunos">${icon('users', 'sm')} ${nf(x.users)}</span><span title="Última vez">${esc(new Date(x.last).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</span></span></summary><pre>${esc(x.stack)}</pre></details>`).join('')}</div>`
        : `<div class="card"><p class="small muted">Nenhum erro nos últimos 30 dias. ${icon('check', 'sm')}</p></div>`}`;
  };
  const drawAcesso = () => {
    const u = cloudUser();
    box.innerHTML = `<div class="card stack">
        <div class="row" style="gap:10px">${icon('shield')}<div><b>Só a sua conta abre este painel</b><div class="tiny muted">Conta administradora: ${esc((u && u.email) || '—')}</div></div></div>
        <div class="kv"><span>Quem pode ver a lista de alunos</span><b>Só você</b></div>
        <div class="kv"><span>Quem pode publicar o aviso</span><b>Só você</b></div>
        <div class="kv"><span>Quem pode virar administrador</span><b>Só pelo console do Firebase</b></div>
        <div class="kv"><span>O painel pode apagar ou mudar o progresso de alunos?</span><b>Não (só leitura)</b></div>
        <p class="small muted">A proteção fica no servidor do Firebase, não só no app: as regras de segurança conferem a conta em cada pedido. Qualquer outra pessoa que abrir este endereço vê "Acesso restrito" e, mesmo que mexa no código do app, o servidor recusa a lista de alunos.</p>
        <p class="tiny muted">Código interno da sua conta: <code>${esc(myUid() || '')}</code></p>
      </div>`;
  };
  const draw = () => {
    el.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (tab === 'aviso') return drawAviso();
    if (tab === 'acesso') return drawAcesso();
    if (!cache) return;
    if (tab === 'alunos') drawAlunos(); else if (tab === 'erros') drawErros(); else drawGeral();
  };
  const fetchAll = async (force = false) => {
    if (force || !cache || Date.now() - cache.at > 5 * 60 * 1000) {
      try { cache = await load(d); }
      catch (e) {
        if (!el.isConnected) return;
        atEl.textContent = '';
        if (tab !== 'aviso' && tab !== 'acesso') box.innerHTML = `<div class="notice">${icon('alert', 'sm')}<div>${e && e.offline ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : e && e.status === 403 ? 'A nuvem recusou a lista de alunos. Confira se as regras de segurança do Firebase foram atualizadas (arquivo tools/firestore.rules).' : 'Não foi possível carregar os dados agora. Tente de novo em instantes.'}</div></div>`;
        return;
      }
    }
    if (!el.isConnected) return;
    atEl.textContent = `${nf(cache.rows.length)} ${cache.rows.length === 1 ? 'conta' : 'contas'} · dados de ${new Date(cache.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    if (tab !== 'aviso' && tab !== 'acesso') draw();
  };

  const detail = r => {
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    const sk = SKILL_IDS.map(([k, n]) => r.skills[k] ? bar(n, r.skills[k].pct, 100, `${r.skills[k].pct}% <small class="muted">(${nf(r.skills[k].n)})</small>`) : '').join('');
    return modal({
      title: r.name,
      body: `<div class="row" style="gap:12px;margin-bottom:10px">${avatar({ name: r.name, photo: r.photo }, 'lg')}<div style="min-width:0"><div class="small ellip">${esc(r.email || 'sem e-mail')}</div><div class="tiny muted">Cadastro: ${r.createdDay != null ? esc(fmtDay(r.createdDay)) : '—'} · <span class="adm-seg s-${r.seg}">${SEGS[r.seg]}</span></div></div></div>
        <h4 class="adm-h">Últimos 30 dias</h4>${heat(r.days30)}
        <h4 class="adm-h">Estudo</h4>
        ${kv('Último estudo', r.last != null ? `${esc(fmtDay(r.last))} (${ago(r.last, d)})` : '—')}
        ${kv('Última gravação na nuvem', r.updated ? esc(new Date(r.updated).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) : '—')}
        ${kv('Tempo de estudo', `${fmtDuration(r.secs)} (7 dias: ${fmtDuration(r.secs7)})`)}
        ${kv('Dias com estudo', nf(r.activeTotal))}
        ${kv('Sequência', `${r.streak} (maior: ${r.best}${r.freezes ? ` · ${r.freezes} protetor${r.freezes > 1 ? 'es' : ''}` : ''})`)}
        ${kv('Meta diária', r.goal ? r.goal + ' min' : '—')}
        <h4 class="adm-h">Progresso</h4>
        ${kv('Nível de XP', `${r.level} · ${nf(r.xp)} XP (7 dias: ${nf(r.xp7)})`)}
        ${kv('Lições concluídas', `${nf(r.lessons)} · ${nf(r.bosses)} ${r.bosses === 1 ? 'módulo' : 'módulos'}`)}
        ${kv('Última lição', esc(lessonName(r.lastLesson)))}
        ${kv('Nível (prova / nivelamento)', esc(r.exam || r.placed || '—'))}
        ${r.exams.length ? kv('Provas', r.exams.map(e => `${esc(e.level || '?')}${e.pct != null ? ` (${Math.round(e.pct)}%)` : ''}`).join(' · ')) : ''}
        <h4 class="adm-h">Desempenho</h4>
        ${kv('Acertos', r.acc != null ? `${r.acc}% de ${nf(r.answers)} respostas` : '—')}
        ${kv('Pronúncia (média)', r.speak != null ? r.speak + '%' : '—')}
        ${kv('Frases na revisão · erros pendentes', `${nf(r.cards)} · ${nf(r.missOpen)}`)}
        ${sk ? `<div class="adm-sk">${sk}</div>` : ''}
        ${kv('Conversas · leituras · textos', `${nf(r.talks)} · ${nf(r.reads)} · ${nf(r.writes)}`)}
        ${kv('Minijogos · partidas online', `${nf(r.games)} · ${nf(r.mp)}`)}
        ${kv('Conquistas · palavras salvas', `${nf(r.ach)} · ${nf(r.saved)}`)}
        <h4 class="adm-h">Social</h4>
        ${kv('Ranking de amigos · ligas', `${r.social ? 'sim' : 'não'} · ${r.league ? 'sim' : 'não'}`)}
        ${kv('Amigos', nf(r.friends))}
        ${kv('Patente (temporada)', r.rank ? `${esc(r.rank)} · ${nf(r.rankT)} troféus · ${nf(r.mpW || 0)}V ${nf(r.mpL || 0)}D` : '—')}
        ${kv('Lembrete · avisos no celular', `${r.notify ? 'sim' : 'não'} · ${r.push === 'on' ? 'sim' : r.push === 'off' ? 'desligados' : cache.push ? 'não' : '—'}`)}
        ${r.interests.length ? kv('Interesses', esc(r.interests.join(', '))) : ''}`,
      actions: [{ label: 'Copiar e-mail', value: 'mail' }, { label: 'Fechar', kind: 'primary', value: true }]
    }).then(v => {
      if (v !== 'mail' || !r.email) return;
      navigator.clipboard.writeText(r.email).then(() => toast('E-mail copiado.', { kind: 'ok' }), () => toast(r.email));
    });
  };

  el.addEventListener('click', async e => {
    const t = e.target;
    const tb = t.closest('[data-tab]');
    if (tb) { tab = tb.dataset.tab; history.replaceState(null, '', '#/admin/' + tab); return draw(); }
    const sg = t.closest('[data-seg]');
    if (sg) { seg = sg.dataset.seg; tab = 'alunos'; history.replaceState(null, '', '#/admin/alunos'); return draw(); }
    const fs = t.closest('[data-fseg]');
    if (fs) { seg = fs.dataset.fseg; shown = 50; return drawList(); }
    if (t.closest('[data-reload]')) { atEl.textContent = 'Atualizando…'; return fetchAll(true); }
    if (t.closest('[data-csv]')) {
      if (!cache) return toast('Os dados ainda estão carregando.');
      const blob = new Blob([toCSV(sorted(), n => (n == null ? '' : fmtDay(n)))], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `alunos-fluente-speak-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return toast('Planilha baixada.', { kind: 'ok' });
    }
    if (t.closest('[data-more]')) { shown += 50; return drawList(); }
    const u = t.closest('[data-user]');
    if (u) { const r = cache && cache.rows.find(x => x.id === u.dataset.user); if (r) detail(r); return; }
    if (t.closest('[data-pub]')) {
      const txt = (el.querySelector('#adm-msg').value || '').trim();
      if (!txt) return toast('Escreva o aviso antes de publicar.', { kind: 'bad' });
      if (!(await confirmBox('Publicar aviso?', 'Todos os alunos com conta vão ver este aviso no Início.', 'Publicar'))) return;
      const n = { id: Date.now().toString(36), text: txt };
      try { await fsSet('config/notice', { ...n, at: Date.now() }); setNoticeCache(n); toast('Aviso publicado!', { kind: 'ok' }); }
      catch (err) { return toast(err && err.offline ? 'Sem internet agora.' : 'A nuvem recusou o aviso. Confira as regras de segurança do Firebase.', { kind: 'bad' }); }
      return drawAviso();
    }
    if (t.closest('[data-unpub]')) {
      if (!(await confirmBox('Tirar o aviso do ar?', 'Os alunos deixam de ver o aviso.', 'Tirar do ar'))) return;
      try { await fsDelete('config/notice'); setNoticeCache(null); toast('Aviso retirado.', { kind: 'ok' }); }
      catch (err) { return toast(err && err.offline ? 'Sem internet agora.' : 'Não consegui tirar o aviso agora.', { kind: 'bad' }); }
      return drawAviso();
    }
  });
  el.addEventListener('input', e => {
    if (e.target.id === 'adm-q') { q = e.target.value; shown = 50; drawList(); }
    if (e.target.id === 'adm-msg') { const l = el.querySelector('#adm-len'); if (l) l.textContent = `${e.target.value.length}/400`; }
  });
  el.addEventListener('change', e => { if (e.target.id === 'adm-sort') { sort = e.target.value; drawList(); } });

  if (tab === 'aviso') drawAviso();
  if (tab === 'acesso') drawAcesso();
  fetchAll();
}

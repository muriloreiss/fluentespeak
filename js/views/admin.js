// Painel do administrador: só abre para a conta cadastrada em admins/<uid> na nuvem
// (as regras do Firebase também só deixam essa conta listar os alunos e mudar o aviso).
import { today } from '../state.js';
import { esc, nf, fmtDay, fmtDuration } from '../core/util.js';
import { userRow, summarize, withDays, toCSV } from '../core/admin.js';
import { icon } from '../ui/icons.js';
import { toast, confirmBox, modal } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { cloudUser, isAdmin, fsList, fsSet, fsDelete } from '../cloud.js';
import { getNotice, setNoticeCache } from '../news.js';

const TABS = [['geral', 'Visão geral'], ['alunos', 'Alunos'], ['aviso', 'Aviso']];
const LV_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', '—'];
let cache = null; // { at, rows } — guardado enquanto o app está aberto

const ago = (day, d) => day == null ? '—' : day >= d ? 'hoje' : day === d - 1 ? 'ontem' : `há ${nf(d - day)} dias`;

async function load(d) {
  const docs = await fsList('users', ['data', 'email', 'updated']);
  const rows = [];
  for (const x of docs) {
    let data = {};
    try { data = JSON.parse((x.fields.data && x.fields.data.stringValue) || '{}') || {}; } catch { data = {}; }
    const upd = x.fields.updated && x.fields.updated.integerValue ? +x.fields.updated.integerValue : Date.parse(x.updateTime) || null;
    rows.push(withDays(userRow({ id: x.id, email: (x.fields.email && x.fields.email.stringValue) || '', updated: upd, created: Date.parse(x.createTime) || null, data }, d), data));
  }
  return { at: Date.now(), rows };
}

function chart(daily, d) {
  const max = Math.max(1, ...daily.map(x => x.n));
  const peak = daily.reduce((a, b) => (b.n > a.n ? b : a), daily[0]);
  return `<figure class="adm-chart" aria-label="Pessoas que estudaram por dia nos últimos 14 dias">
    <div class="adm-bars">${daily.map(x => `<div class="adm-col" tabindex="0" title="${esc(fmtDay(x.day, { day: 'numeric', month: 'short' }))}: ${x.n} ${x.n === 1 ? 'pessoa' : 'pessoas'}"><span class="adm-v">${x === peak && x.n ? x.n : ''}</span><i style="height:${x.n ? Math.max(4, Math.round(x.n * 100 / max)) : 0}%"></i></div>`).join('')}</div>
    <div class="adm-x"><span>${esc(fmtDay(daily[0].day, { day: 'numeric', month: 'short' }))}</span><span>hoje</span></div>
    <table class="sr"><caption>Pessoas que estudaram por dia</caption><tr><th>Dia</th><th>Pessoas</th></tr>${daily.map(x => `<tr><td>${esc(fmtDay(x.day))}</td><td>${x.n}</td></tr>`).join('')}</table>
  </figure>`;
}

export async function render(el, [sub]) {
  const d = today();
  if (!cloudUser() || !(await isAdmin())) {
    el.innerHTML = `<div class="empty stack" style="align-items:center"><div class="big-ic">${icon('lock')}</div><h2>Acesso restrito</h2><p class="muted">Esta área é só para o administrador do app.</p><a class="btn" href="#/home">Voltar ao início</a></div>`;
    return;
  }
  let tab = TABS.some(([k]) => k === sub) ? sub : 'geral';
  let q = '', sort = 'last', shown = 50;

  el.innerHTML = `<div class="page-head"><div class="row between wrap" style="gap:10px"><h1>${icon('shield')} Painel do administrador</h1>
      <div class="row" style="gap:8px"><button class="btn sm" type="button" data-reload>${icon('refresh', 'sm')} Atualizar</button><button class="btn sm" type="button" data-csv>${icon('download', 'sm')} Planilha</button></div></div>
      <p id="adm-at">Carregando os dados das contas…</p></div>
    <div class="seg ptabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="adm" style="margin-top:12px"><div class="card"><p class="small muted">Carregando…</p></div></div>`;
  const box = el.querySelector('#adm'), atEl = el.querySelector('#adm-at');

  const drawGeral = () => {
    const S = summarize(cache.rows, d);
    const tile = (lbl, v, hint = '') => `<div class="stat-card"${hint ? ` title="${esc(hint)}"` : ''}><small>${lbl}</small><div class="big-num">${v}</div></div>`;
    box.innerHTML = `<div class="stat-grid">
        ${tile('Contas', nf(S.total))}${tile('Estudaram hoje', nf(S.today))}${tile('Ativos em 7 dias', nf(S.week))}${tile('Ativos em 30 dias', nf(S.month))}
        ${tile('Novos em 7 dias', nf(S.new7))}${tile('Voltaram na semana', S.retention == null ? '—' : S.retention + '%', 'Das contas com mais de 7 dias, quantas estudaram nos últimos 7 dias')}${tile('Minutos em 7 dias', nf(S.min7))}${tile('Média por ativo (7 dias)', `${nf(S.avg7)} min`)}
      </div>
      <div class="prog-cols" style="margin-top:6px">
        <div><div class="sec-title"><h2>Pessoas que estudaram por dia</h2><span class="tiny muted">últimos 14 dias</span></div><div class="card">${chart(S.daily, d)}</div></div>
        <div><div class="sec-title"><h2>Níveis dos alunos</h2><span class="tiny muted">prova ou nivelamento</span></div>
          <div class="card tight">${LV_ORDER.map(L => `<div class="kv"><span>${L === '—' ? 'Sem prova nem nivelamento' : L}</span><b>${nf(S.levels[L] || 0)}</b></div>`).join('')}</div>
          <div class="sec-title"><h2>Uso</h2></div>
          <div class="card tight"><div class="kv"><span>Horas de estudo (total)</span><b>${nf(S.hours)}</b></div><div class="kv"><span>No ranking de amigos</span><b>${nf(S.social)}</b></div><div class="kv" style="border:0"><span>Com lembrete diário ligado</span><b>${nf(S.notify)}</b></div></div>
        </div>
      </div>`;
  };

  const sorted = () => {
    const t = q.trim().toLowerCase();
    const list = cache.rows.filter(r => !t || r.name.toLowerCase().includes(t) || r.email.toLowerCase().includes(t));
    const by = { last: r => r.last ?? -1, xp: r => r.xp, created: r => r.createdDay ?? -1, streak: r => r.streak };
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    else list.sort((a, b) => by[sort](b) - by[sort](a));
    return list;
  };
  const drawList = () => {
    const list = sorted(), res = el.querySelector('#adm-res');
    if (!res) return;
    res.innerHTML = list.length ? `<div class="list">${list.slice(0, shown).map(r => `<button class="li click adm-user" type="button" data-user="${esc(r.id)}">${avatar({ name: r.name, photo: r.photo })}<div class="grow" style="min-width:0"><b>${esc(r.name)}</b><div class="tiny muted ellip">${esc(r.email || 'sem e-mail')}</div></div>
        <div class="adm-meta"><span title="Último estudo">${icon('clock', 'sm')} ${ago(r.last, d)}</span><span title="Sequência" class="hide-sm">${icon('flame', 'sm')} ${r.streak}</span><span title="XP" class="hide-sm">${icon('star', 'sm')} ${nf(r.xp)}</span></div>${icon('right', 'sm')}</button>`).join('')}</div>
        ${list.length > shown ? `<button class="btn block" type="button" data-more style="margin-top:10px">Mostrar mais (${nf(list.length - shown)})</button>` : ''}`
      : `<div class="card"><p class="small muted">${cache.rows.length ? 'Ninguém encontrado com essa busca.' : 'Ainda não há contas.'}</p></div>`;
    const c = el.querySelector('#adm-count'); if (c) c.textContent = `${nf(list.length)} ${list.length === 1 ? 'aluno' : 'alunos'}`;
  };
  const drawAlunos = () => {
    box.innerHTML = `<div class="row wrap adm-tools"><input class="input grow" id="adm-q" type="search" placeholder="Buscar por nome ou e-mail" value="${esc(q)}" autocomplete="off">
        <select class="input" id="adm-sort" aria-label="Ordenar">${[['last', 'Último estudo'], ['created', 'Cadastro mais recente'], ['xp', 'Mais XP'], ['streak', 'Maior sequência'], ['name', 'Nome']].map(([k, l]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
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
        <textarea class="input" id="adm-msg" maxlength="400" rows="4" placeholder="Ex.: Nova área de conversa com IA! Teste em Praticar › Conversação.">${esc(cur ? cur.text : '')}</textarea>
        <div class="row between wrap"><span class="tiny muted" id="adm-len">${(cur ? cur.text : '').length}/400</span>
          <div class="row" style="gap:8px">${cur ? `<button class="btn sm ghost" type="button" data-unpub>${icon('trash', 'sm')} Tirar do ar</button>` : ''}<button class="btn sm primary" type="button" data-pub>${icon('share', 'sm')} Publicar aviso</button></div></div>
      </div>`;
  };
  const draw = () => {
    el.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (tab === 'aviso') return drawAviso();
    if (!cache) return;
    if (tab === 'alunos') drawAlunos(); else drawGeral();
  };
  const fetchAll = async (force = false) => {
    if (force || !cache || Date.now() - cache.at > 5 * 60 * 1000) {
      try { cache = await load(d); }
      catch (e) {
        if (!el.isConnected) return;
        atEl.textContent = '';
        if (tab !== 'aviso') box.innerHTML = `<div class="notice">${icon('alert', 'sm')}<div>${e && e.offline ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : e && e.status === 403 ? 'A nuvem recusou a lista de alunos. Confira se as regras de segurança do Firebase foram atualizadas (arquivo tools/firestore.rules).' : 'Não foi possível carregar os dados agora. Tente de novo em instantes.'}</div></div>`;
        return;
      }
    }
    if (!el.isConnected) return;
    atEl.textContent = `${nf(cache.rows.length)} ${cache.rows.length === 1 ? 'conta' : 'contas'} · dados de ${new Date(cache.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    if (tab !== 'aviso') draw();
  };

  const detail = r => modal({
    title: r.name,
    body: `<div class="row" style="gap:12px;margin-bottom:10px">${avatar({ name: r.name, photo: r.photo }, 'lg')}<div style="min-width:0"><div class="small ellip">${esc(r.email || 'sem e-mail')}</div><div class="tiny muted">Cadastro: ${r.createdDay != null ? esc(fmtDay(r.createdDay)) : '—'}</div></div></div>
      <div class="kv"><span>Último estudo</span><b>${r.last != null ? `${esc(fmtDay(r.last))} (${ago(r.last, d)})` : '—'}</b></div>
      <div class="kv"><span>Nível de XP</span><b>${r.level} · ${nf(r.xp)} XP</b></div>
      <div class="kv"><span>Sequência</span><b>${r.streak} (maior: ${r.best})</b></div>
      <div class="kv"><span>Lições concluídas</span><b>${nf(r.lessons)}</b></div>
      <div class="kv"><span>Tempo de estudo</span><b>${fmtDuration(r.secs)} (7 dias: ${fmtDuration(r.secs7)})</b></div>
      <div class="kv"><span>Nível (prova / nivelamento)</span><b>${esc(r.exam || r.placed || '—')}</b></div>
      <div class="kv"><span>Meta diária</span><b>${r.goal ? r.goal + ' min' : '—'}</b></div>
      <div class="kv" style="border:0"><span>Ranking · amigos · lembrete</span><b>${r.social ? 'sim' : 'não'} · ${r.friends} · ${r.notify ? 'sim' : 'não'}</b></div>`,
    actions: [{ label: 'Fechar', kind: 'primary', value: true }]
  });

  el.addEventListener('click', async e => {
    const t = e.target;
    const tb = t.closest('[data-tab]');
    if (tb) { tab = tb.dataset.tab; history.replaceState(null, '', '#/admin/' + tab); return draw(); }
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
  fetchAll();
}

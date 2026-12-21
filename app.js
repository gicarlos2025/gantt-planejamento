/* ===== Configuração (veja o README) ===== */
const CLIENT_ID = '632265557955-85g85aqpfgrsnf48hu04cn6tnp0s8uai.apps.googleusercontent.com';
const API_KEY = '';  // opcional: habilita o seletor de arquivos do Drive (Picker))
const APP_ID = '';   // opcional: número do projeto no Google Cloud (para o Picker)
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCOPE = DRIVE_SCOPE + ' openid profile email';
const DRIVE_PERMISSION_ERROR = 'Permissão do Google Drive não concedida. Entre novamente e autorize o acesso.';

/* ===== Utilidades ===== */
const $ = s => document.querySelector(s);
const D = s => Date.parse(s + 'T00:00:00Z') / 864e5;           // "2026-12-20" -> nº do dia
const S = n => new Date(n * 864e5).toISOString().slice(0, 10);  // nº do dia -> "2026-12-20"
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const n0 = new Date(), hoje = Date.UTC(n0.getFullYear(), n0.getMonth(), n0.getDate()) / 864e5;
const seg = n => n - ((new Date(n * 864e5).getUTCDay() + 6) % 7);  // segunda-feira da semana
const COR = /^#[0-9a-f]{6}$/i, DATA = /^\d{4}-\d\d-\d\d$/;

let proj, fileId = null, token = null, tc, pend, tm, dw = 28, m0 = 0, precisaConsentimento = false;

/* ===== Modelo ===== */
function exemplo() {
  const m = seg(hoje);
  const t = (id, nome, resp, a, b, pct, dep, cor) => ({ id, nome, resp, ini: S(m + a), fim: S(m + b), pct, dep, cor });
  return { nome: 'Meu projeto', tarefas: [
    t(1, 'Planejamento', 'Ana', 0, 4, 100, null, '#3B5BDB'),
    t(2, 'Design', 'Bruno', 5, 11, 60, 1, '#0CA678'),
    t(3, 'Desenvolvimento', 'Carla', 12, 25, 20, 2, '#F08C00'),
    t(4, 'Testes', 'Diego', 26, 32, 0, 3, '#AE3EC9'),
    t(5, 'Lançamento', 'Ana', 33, 33, 0, 4, '#E03131')
  ] };
}
function fix(p) {  // valida dados vindos do navegador ou do Drive
  p.nome = String(p.nome || 'Projeto');
  p.tarefas = p.tarefas.map((t, i) => {
    const a = DATA.test(t.ini) ? t.ini : S(hoje);
    const b = DATA.test(t.fim) && D(t.fim) >= D(a) ? t.fim : a;
    return { id: +t.id || i + 1, nome: String(t.nome || ''), resp: String(t.resp || ''), ini: a, fim: b,
      pct: Math.min(100, Math.max(0, Math.round(+t.pct) || 0)), dep: t.dep ?? null, cor: COR.test(t.cor) ? t.cor : '#3B5BDB' };
  });
  return p;
}
function carregarLocal() {
  try { const p = JSON.parse(ls('gantt-local')); if (p && Array.isArray(p.tarefas)) return fix(p); } catch (e) {}
  return exemplo();
}
function sched() {  // dependência fim-início: empurra a tarefa para depois do predecessor
  const T = proj.tarefas;
  for (let k = 0; k <= T.length; k++) {
    let ch = 0;
    T.forEach(t => {
      const p = T.find(x => x.id === t.dep);
      if (p && D(t.ini) <= D(p.fim)) { const d = D(p.fim) + 1 - D(t.ini); t.ini = S(D(t.ini) + d); t.fim = S(D(t.fim) + d); ch = 1; }
    });
    if (!ch) break;
  }
}
function apply(i, f, v) {
  const T = proj.tarefas, t = T[i];
  if (f === 'pct') t.pct = Math.min(100, Math.max(0, Math.round(+v) || 0));
  else if (f === 'ini' && v) { t.ini = v; if (D(t.fim) < D(v)) t.fim = v; }
  else if (f === 'fim' && v) { t.fim = v; if (D(v) < D(t.ini)) t.ini = v; }
  else if (f === 'dias') t.fim = S(D(t.ini) + Math.max(1, Math.round(+v) || 1) - 1);
  else if (f === 'dep') { const n = parseInt(v); t.dep = n >= 1 && n <= T.length && n - 1 !== i ? T[n - 1].id : null; }
  else if (f === 'nome' || f === 'resp') t[f] = v;
  else if (f === 'cor' && COR.test(v)) t.cor = v;
}

/* ===== Tabela (estilo planilha) ===== */
function buildLeft() {
  $('#rows').innerHTML = proj.tarefas.map((t, i) => `<div class="r" data-i="${i}"><b>${i + 1}</b>
    <input data-f="nome" class="nm" aria-label="Tarefa"><input data-f="resp" class="x w84" aria-label="Responsável">
    <input type="date" data-f="ini" class="x w124" aria-label="Início"><input type="date" data-f="fim" class="x w124" aria-label="Fim">
    <input type="number" min="1" data-f="dias" class="x w50" aria-label="Dias"><input type="number" min="0" max="100" data-f="pct" class="w54" aria-label="Percentual feito">
    <input type="number" min="1" data-f="dep" class="x w50" aria-label="Depende da linha"><input type="color" data-f="cor" class="x wc" aria-label="Cor">
    <span class="x ac"><button data-a="up" aria-label="Subir">↑</button><button data-a="down" aria-label="Descer">↓</button><button data-a="del" aria-label="Excluir">×</button></span></div>`).join('');
  sync();
}
function sync() {  // preenche os campos a partir dos dados, sem tirar o foco de quem está digitando
  const T = proj.tarefas;
  document.querySelectorAll('#rows .r').forEach(r => {
    const t = T[+r.dataset.i];
    r.querySelectorAll('[data-f]').forEach(el => {
      if (el === document.activeElement) return;
      const f = el.dataset.f;
      el.value = f === 'dias' ? D(t.fim) - D(t.ini) + 1 : f === 'dep' ? (t.dep ? T.findIndex(x => x.id === t.dep) + 1 || '' : '') : t[f] ?? '';
    });
  });
}

/* ===== Linha do tempo ===== */
function renderTL() {
  const T = proj.tarefas;
  const a = Math.min(...T.map(t => D(t.ini)), hoje), b = Math.max(...T.map(t => D(t.fim)), hoje);
  m0 = seg(a) - 7;
  const n = Math.max(84, Math.ceil((b + 21 - m0) / 7) * 7);
  let ms = '', ml = '', mc = 0, mk = -1, ds = '';
  for (let i = 0; i < n; i++) {
    const d = new Date((m0 + i) * 864e5), k = d.getUTCFullYear() * 12 + d.getUTCMonth();
    if (k !== mk) { if (mc) ms += `<i style="width:${mc * dw}px">${ml}</i>`; mk = k; mc = 0;
      ml = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); }
    mc++;
  }
  ms += `<i style="width:${mc * dw}px">${ml}</i>`;
  if (dw >= 20) for (let i = 0; i < n; i++) { const d = new Date((m0 + i) * 864e5); ds += `<i class="${d.getUTCDay() % 6 ? '' : 'we'}" style="width:${dw}px">${d.getUTCDate()}</i>`; }
  else for (let i = 0; i < n; i += 7) { const d = new Date((m0 + i) * 864e5); ds += `<i style="width:${7 * dw}px">${d.getUTCDate()}/${d.getUTCMonth() + 1}</i>`; }

  const rows = T.map(t => `<div class="tr"><div class="tb" data-id="${t.id}" style="left:${(D(t.ini) - m0) * dw}px;width:${(D(t.fim) - D(t.ini) + 1) * dw}px;background:${t.cor}" title="${esc(t.nome)}: ${t.pct}%"><u style="width:${t.pct}%"></u><span>${t.pct}%</span><s></s></div></div>`).join('');
  const lines = T.map((t, i) => {
    const j = T.findIndex(x => x.id === t.dep);
    if (j < 0) return '';
    const x1 = (D(T[j].fim) + 1 - m0) * dw, y1 = j * 34 + 17, x2 = (D(t.ini) - m0) * dw, y2 = i * 34 + 17;
    return `<path d="M${x1},${y1}h6V${y2}H${x2 - 1}" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M${x2},${y2}l-5,-3v6z" fill="currentColor"/>`;
  }).join('');
  $('#tl').style.width = n * dw + 'px';
  $('#tl').innerHTML = `<div class="th"><div class="mh">${ms}</div><div class="dh">${ds}</div></div>
    <div class="rt" style="--dw:${dw}px">${rows}<svg class="dep">${lines}</svg><div class="hoje" style="left:${(hoje - m0 + .5) * dw}px"></div></div>`;
}
function renderAll() { $('#nome').value = proj.nome; buildLeft(); renderTL(); }

/* Arrastar e redimensionar barras */
$('#tl').addEventListener('pointerdown', e => {
  const bar = e.target.closest('.tb');
  if (!bar) return;
  const t = proj.tarefas.find(x => x.id === +bar.dataset.id), rz = e.target.tagName === 'S';
  const x0 = e.clientX, i0 = D(t.ini), f0 = D(t.fim);
  let mov = 0;
  bar.setPointerCapture(e.pointerId);
  const mv = ev => {
    const d = Math.round((ev.clientX - x0) / dw);
    if (d) mov = 1;
    if (rz) t.fim = S(Math.max(i0, f0 + d)); else { t.ini = S(i0 + d); t.fim = S(f0 + d); }
    bar.style.left = (D(t.ini) - m0) * dw + 'px';
    bar.style.width = (D(t.fim) - D(t.ini) + 1) * dw + 'px';
  };
  const up = () => {
    bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up);
    if (!mov) return;
    sched(); sync(); renderTL(); dirty();
  };
  bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
});

/* ===== Eventos da tabela e da barra superior ===== */
$('#rows').addEventListener('input', e => {
  const f = e.target.dataset.f, r = e.target.closest('.r');
  if (r && ['nome', 'resp', 'pct', 'cor'].includes(f)) { apply(+r.dataset.i, f, e.target.value); renderTL(); dirty(); }
});
$('#rows').addEventListener('change', e => {
  const f = e.target.dataset.f, r = e.target.closest('.r');
  if (r && ['ini', 'fim', 'dias', 'dep'].includes(f)) { apply(+r.dataset.i, f, e.target.value); sched(); sync(); renderTL(); dirty(); }
});
$('#rows').addEventListener('click', e => {
  const a = e.target.dataset.a, r = e.target.closest('.r');
  if (!a || !r) return;
  const T = proj.tarefas, i = +r.dataset.i;
  if (a === 'del') { if (!confirm('Excluir esta tarefa?')) return; const id = T[i].id; T.splice(i, 1); T.forEach(t => { if (t.dep === id) t.dep = null; }); }
  else if (a === 'up' && i > 0) [T[i - 1], T[i]] = [T[i], T[i - 1]];
  else if (a === 'down' && i < T.length - 1) [T[i + 1], T[i]] = [T[i], T[i + 1]];
  else return;
  buildLeft(); renderTL(); dirty();
});
$('#add').onclick = () => {
  const T = proj.tarefas, ini = T.length ? D(T[T.length - 1].fim) + 1 : hoje;
  T.push({ id: Math.max(0, ...T.map(t => t.id)) + 1, nome: 'Nova tarefa', resp: '', ini: S(ini), fim: S(ini + 4), pct: 0, dep: null, cor: '#3B5BDB' });
  buildLeft(); renderTL(); dirty();
};
$('#nome').oninput = e => { proj.nome = e.target.value; dirty(); };
$('#zoom').onchange = e => { dw = +e.target.value; renderTL(); };
$('#cmp').onclick = () => { const c = document.body.classList.toggle('cmp'); $('#cmp').textContent = c ? 'Mostrar colunas' : 'Recolher colunas'; };
$('#novo').onclick = () => { if (!confirm('Começar um projeto novo? O atual continua salvo se já foi enviado ao Drive.')) return; proj = { nome: 'Novo projeto', tarefas: [] }; fileId = null; ls('gantt-file', ''); renderAll(); dirty(); };
$('#salvar').onclick = salvar;
$('#abrir').onclick = lista;
$('#login').onclick = login;
$('#entrar').onclick = login;
$('#lst').onclick = e => { const id = e.target.dataset.id; if (id) { $('#dlg').close(); abrir(id); } };
$('#pick').hidden = !API_KEY;
$('#pick').onclick = () => gapi.load('picker', () => {
  $('#dlg').close();
  new google.picker.PickerBuilder().addView(new google.picker.DocsView().setMimeTypes('application/json'))
    .setOAuthToken(token).setDeveloperKey(API_KEY).setAppId(APP_ID)
    .setCallback(d => { if (d.action === 'picked') abrir(d.docs[0].id); }).build().setVisible(true);
});

/* ===== Salvamento ===== */
const st = m => { $('#st').textContent = m; $('#login-status').textContent = m; };
function mostrarApp(autenticado) {
  $('#tela-login').hidden = autenticado;
  $('#app').hidden = !autenticado;
  $(autenticado ? '#nome' : '#entrar').focus();
}
function dirty() {
  ls('gantt-local', JSON.stringify(proj));
  st(token ? 'Alterações não salvas…' : 'Salvo neste navegador');
  clearTimeout(tm);
  if (token) tm = setTimeout(salvar, 1500);
}

/* ===== Login Google e Drive ===== */
function auth() {
  return new Promise((ok, no) => {
    pend = { ok: r => {
      if (r.error) return no(r);
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
        precisaConsentimento = true;
        token = null;
        $('#login').textContent = 'Entrar com Google';
        mostrarApp(false);
        return no(new Error(DRIVE_PERMISSION_ERROR));
      }
      precisaConsentimento = false;
      token = r.access_token;
      ok();
    }, no };
    tc.requestAccessToken({ prompt: precisaConsentimento ? 'consent' : '' });
  });
}
async function api(url, opt = {}, retry = true) {
  const r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + token } });
  if (r.status === 401 && retry) { await auth(); return api(url, opt, false); }  // token expirou
  if (!r.ok) throw new Error(await r.text());
  return r;
}
async function login() {
  if (token) {
    google.accounts.oauth2.revoke(token, () => {});
    clearTimeout(tm);
    token = null; fileId = null; $('#login').textContent = 'Entrar com Google'; st('Você saiu. Os dados continuam neste navegador.');
    mostrarApp(false);
    return;
  }
  if (CLIENT_ID.startsWith('COLE_') || !window.google?.accounts?.oauth2) { st('Configure o CLIENT_ID em app.js e confira sua conexão com o Google.'); return; }
  tc = tc || google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, callback: r => pend.ok(r), error_callback: e => pend.no(e) });
  $('#entrar').disabled = true;
  st('Conectando com o Google…');
  try {
    await auth();
    const u = await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json();
    $('#login').textContent = 'Sair (' + (u.name || u.email) + ')';
    st('Conectado.');
    const last = ls('gantt-file');
    if (last) await abrir(last, true);
    mostrarApp(true);
  } catch (e) {
    token = null; console.error(e);
    st(e.message === DRIVE_PERMISSION_ERROR ? e.message : 'Não foi possível entrar com o Google. Tente novamente.');
  } finally {
    $('#entrar').disabled = false;
    if (!$('#tela-login').hidden) $('#entrar').focus();
  }
}
async function salvar() {
  clearTimeout(tm);
  ls('gantt-local', JSON.stringify(proj));
  if (!token) { st('Salvo só neste navegador. Entre com o Google para salvar no Drive.'); return; }
  st('Salvando no Drive…');
  try {
    const meta = { name: (proj.nome || 'Projeto') + '.gantt.json', mimeType: 'application/json' };
    if (!fileId) meta.appProperties = { app: 'gantt' };
    const b = 'g' + Date.now();
    const body = `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(proj)}\r\n--${b}--`;
    const url = 'https://www.googleapis.com/upload/drive/v3/files' + (fileId ? '/' + fileId : '') + '?uploadType=multipart&fields=id';
    const r = await api(url, { method: fileId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
    fileId = (await r.json()).id;
    ls('gantt-file', fileId);
    st('Salvo no Drive às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) { console.error(e); st(e.message === DRIVE_PERMISSION_ERROR ? e.message : 'Erro ao salvar no Drive. Tente de novo.'); }
}
async function lista() {
  if (!token) await login();
  if (!token) return;
  try {
    const q = encodeURIComponent("appProperties has { key='app' and value='gantt' } and trashed=false");
    const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=50`);
    const f = (await r.json()).files;
    $('#lst').innerHTML = f.length
      ? f.map(x => `<li><button data-id="${esc(x.id)}">${esc(x.name.replace('.gantt.json', ''))}</button><small>${new Date(x.modifiedTime).toLocaleString('pt-BR')}</small></li>`).join('')
      : '<li>Nenhum projeto salvo no Drive ainda.</li>';
    $('#dlg').showModal();
  } catch (e) { st('Não foi possível listar os projetos.'); }
}
async function abrir(id, quieto) {
  st('Abrindo…');
  try {
    const p = await (await api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media')).json();
    if (!Array.isArray(p.tarefas)) throw 0;
    proj = fix(p); fileId = id; ls('gantt-file', id); sched(); renderAll(); st('Projeto aberto.');
  } catch (e) { st(quieto ? 'Conectado.' : 'Não foi possível abrir o arquivo.'); }
}

/* ===== Início ===== */
proj = carregarLocal();
sched();
renderAll();
st('');

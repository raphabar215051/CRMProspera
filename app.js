/* CRM Próspera — controle de cadastro de motoristas.
   Aplicação 100% front-end: os dados ficam no localStorage do navegador. */
'use strict';

const DIAS_PARADO = 3;

const ETAPAS = [
  { id: 'novo',       nome: 'Novo cadastro',          cor: '#64748b' },
  { id: 'contato',    nome: 'Primeiro contato',       cor: '#2563eb' },
  { id: 'documentos', nome: 'Documentação pendente',  cor: '#b45309' },
  { id: 'analise',    nome: 'Em análise',             cor: '#7c3aed' },
  { id: 'aprovado',   nome: 'Aprovado',               cor: '#0f766e' },
  { id: 'ativo',      nome: 'Ativo (rodando)',        cor: '#15803d' },
  { id: 'reprovado',  nome: 'Reprovado',              cor: '#b91c1c' },
  { id: 'desistiu',   nome: 'Desistiu',               cor: '#9ca3af' },
];
const ETAPAS_FINAIS = ['ativo', 'reprovado', 'desistiu'];
const ORIGENS = ['Indicação', 'Instagram', 'Facebook', 'WhatsApp', 'Google', 'Site Próspera', 'Panfleto / evento', 'Outro'];
const TIPOS = { motorista: 'Motorista', proprietario: 'Dono de carro' };
const DOCUMENTOS_POR_TIPO = {
  motorista: [
    { id: 'cnh',          nome: 'CNH (com EAR)' },
    { id: 'residencia',   nome: 'Comprovante de residência' },
    { id: 'crlv',         nome: 'CRLV do veículo' },
    { id: 'antecedentes', nome: 'Certidão de antecedentes criminais' },
    { id: 'foto',         nome: 'Foto de perfil' },
    { id: 'banco',        nome: 'Dados bancários / PIX' },
  ],
  proprietario: [
    { id: 'cnh',          nome: 'Documento com foto (CNH ou RG)' },
    { id: 'residencia',   nome: 'Comprovante de residência' },
    { id: 'crlv',         nome: 'CRLV do veículo' },
    { id: 'vistoria',     nome: 'Vistoria do veículo' },
    { id: 'contrato',     nome: 'Contrato assinado' },
    { id: 'banco',        nome: 'Dados bancários / PIX' },
  ],
};
const tipoDe = (m) => (m.tipo === 'proprietario' ? 'proprietario' : 'motorista');
const docsDe = (m) => DOCUMENTOS_POR_TIPO[tipoDe(m)];
const CAMPOS_CSV = ['id', 'tipo', 'nome', 'cpf', 'nascimento', 'telefone', 'email', 'cidade', 'uf', 'cnhNumero', 'cnhCategoria',
  'cnhValidade', 'cnhEar', 'veiculoTipo', 'veiculoModelo', 'veiculoAno', 'placa', 'renavam', 'status', 'origem', 'responsavel',
  'observacoes', 'criadoEm', 'atualizadoEm', 'statusDesde'];

/* ---------- utilitários ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoje = () => new Date().toISOString();
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => ((Math.random() * 16) | (c === 'x' ? 0 : 8) & (c === 'x' ? 15 : 11)).toString(16)));
const etapa = (id) => ETAPAS.find((e) => e.id === id) || ETAPAS[0];
const soDigitos = (s) => String(s || '').replace(/\D/g, '');
const fmtData = (iso) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR') : '—');
const fmtDataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const diasDesde = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
const diasAte = (isoDate) => Math.ceil((new Date(isoDate + 'T23:59:59').getTime() - Date.now()) / 86400000);

function fmtCPF(v) {
  const d = soDigitos(v).slice(0, 11);
  return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}
function fmtTel(v) {
  const d = soDigitos(v).slice(0, 11);
  if (d.length <= 10) return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}
function cpfValido(cpf) {
  const d = soDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += Number(d[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(d[t])) return false;
  }
  return true;
}
const placaValida = (p) => !p || /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/.test(p.toUpperCase());

/* ---------- dados ---------- */
let store = null;
let motoristas = [];
let ordem = { campo: 'atualizadoEm', dir: -1 };

/** Grava no armazenamento (local ou banco compartilhado) os registros alterados. */
async function salvar(alterados) {
  render();
  try { await store.salvar([].concat(alterados), motoristas); }
  catch (e) { await falhaAoGravar(e); }
}
async function remover(id, arquivos = []) {
  motoristas = motoristas.filter((x) => x.id !== id);
  render();
  try { await store.remover(id, motoristas, arquivos); }
  catch (e) { await falhaAoGravar(e); }
}
async function falhaAoGravar(e) {
  const msg = e?.code === '23505' ? 'Já existe um motorista com este CPF (talvez cadastrado agora por outra pessoa da equipe).'
    : (e?.message || String(e));
  alert('Não foi possível salvar: ' + msg + '\nOs dados serão recarregados.');
  try { motoristas = await store.iniciar(); } catch {}
  render();
}
/** Aplica uma mudança feita por outra pessoa da equipe (tempo real). */
function aplicarMudancaRemota({ tipo, id, registro }) {
  if (tipo === 'remover') {
    motoristas = motoristas.filter((x) => x.id !== id);
    if (drawerId === id) fecharDetalhe();
  } else {
    const atual = motoristas.find((x) => x.id === registro.id);
    if (atual) { Object.keys(atual).forEach((k) => delete atual[k]); Object.assign(atual, registro); } // mantém referências
    else motoristas.push(registro);
  }
  render();
}
function registrar(m, texto, tipo = 'sistema') {
  m.historico = m.historico || [];
  m.historico.unshift({ em: hoje(), texto, tipo, por: store?.usuario || undefined });
  m.atualizadoEm = hoje();
}
function mudarStatus(m, novo) {
  if (m.status === novo) return;
  registrar(m, `Status: ${etapa(m.status).nome} → ${etapa(novo).nome}`);
  m.status = novo;
  m.statusDesde = hoje();
}
function docsCompletos(m) {
  return docsDe(m).filter((d) => m.documentos?.[d.id]).length;
}
const nomeDoc = (m, id) => docsDe(m).find((d) => d.id === id)?.nome || id;
function alertas(m) {
  const a = [];
  if (m.cnhValidade) {
    const d = diasAte(m.cnhValidade);
    if (d < 0) a.push({ nivel: 'danger', txt: 'CNH vencida' });
    else if (d <= 30) a.push({ nivel: 'warn', txt: `CNH vence em ${d}d` });
  }
  if (!ETAPAS_FINAIS.includes(m.status) && diasDesde(m.statusDesde || m.criadoEm) >= DIAS_PARADO)
    a.push({ nivel: 'warn', txt: `Parado há ${diasDesde(m.statusDesde || m.criadoEm)}d` });
  if (m.status === 'documentos' && docsCompletos(m) === docsDe(m).length)
    a.push({ nivel: 'ok', txt: 'Docs completos' });
  return a;
}
const tagsHtml = (m) => alertas(m).map((a) => `<span class="tag ${a.nivel}">${esc(a.txt)}</span>`).join('');

function filtrados() {
  const q = $('#busca').value.trim().toLowerCase();
  const qd = soDigitos(q);
  const ft = $('#f-tipo').value, fs = $('#f-status').value, fc = $('#f-cidade').value, fo = $('#f-origem').value, fr = $('#f-resp').value;
  const parados = $('#f-parados').checked;
  return motoristas.filter((m) => {
    if (q) {
      const texto = [m.nome, m.email, m.cidade, m.placa, m.veiculoModelo, m.responsavel].join(' ').toLowerCase();
      const digitos = soDigitos(m.cpf) + ' ' + soDigitos(m.telefone);
      if (!texto.includes(q) && !(qd && digitos.includes(qd))) return false;
    }
    if (ft && tipoDe(m) !== ft) return false;
    if (fs && m.status !== fs) return false;
    if (fc && m.cidade !== fc) return false;
    if (fo && m.origem !== fo) return false;
    if (fr && m.responsavel !== fr) return false;
    if (parados && (ETAPAS_FINAIS.includes(m.status) || diasDesde(m.statusDesde || m.criadoEm) < DIAS_PARADO)) return false;
    return true;
  });
}
const unicos = (campo) => [...new Set(motoristas.map((m) => m[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/* ---------- render ---------- */
function render() {
  preencherFiltros();
  renderPainel();
  renderKanban();
  renderTabela();
  if (drawerId) abrirDetalhe(drawerId);
}

function preencherSelect(sel, valores, rotuloVazio) {
  const atual = sel.value;
  sel.innerHTML = `<option value="">${rotuloVazio}</option>` + valores.map((v) =>
    typeof v === 'string' ? `<option>${esc(v)}</option>` : `<option value="${v.id}">${esc(v.nome)}</option>`).join('');
  sel.value = atual;
}
function preencherFiltros() {
  preencherSelect($('#f-status'), ETAPAS, 'Todos os status');
  preencherSelect($('#f-cidade'), unicos('cidade'), 'Todas as cidades');
  preencherSelect($('#f-origem'), ORIGENS, 'Todas as origens');
  preencherSelect($('#f-resp'), unicos('responsavel'), 'Todos os responsáveis');
  $('#lista-cidades').innerHTML = unicos('cidade').map((c) => `<option value="${esc(c)}">`).join('');
  $('#lista-resp').innerHTML = unicos('responsavel').map((c) => `<option value="${esc(c)}">`).join('');
}

function barras(contagem, total) {
  const max = Math.max(1, ...contagem.map((c) => c[1]));
  if (!total) return '<p class="empty">Sem dados ainda.</p>';
  return contagem.map(([nome, n, cor]) => `
    <div class="bar-row"><span>${esc(nome)}</span>
      <div class="bar"><i style="width:${(n / max) * 100}%;${cor ? `background:${cor}` : ''}"></i></div>
      <span>${n}</span></div>`).join('');
}

function renderPainel() {
  const lista = filtrados();
  const total = lista.length;
  const por = (id) => lista.filter((m) => m.status === id).length;
  const emAndamento = lista.filter((m) => !ETAPAS_FINAIS.includes(m.status)).length;
  const ult7 = lista.filter((m) => diasDesde(m.criadoEm) < 7).length;
  const ult30 = lista.filter((m) => diasDesde(m.criadoEm) < 30).length;
  const decididos = por('ativo') + por('reprovado') + por('desistiu');
  const conversao = decididos ? Math.round((por('ativo') / decididos) * 100) : 0;
  const conclusoes = lista.filter((m) => m.ativadoEm).map((m) => (new Date(m.ativadoEm) - new Date(m.criadoEm)) / 86400000);
  const tempoMedio = conclusoes.length ? (conclusoes.reduce((a, b) => a + b, 0) / conclusoes.length).toFixed(1) : '—';

  const porCidade = Object.entries(lista.reduce((acc, m) => ((acc[m.cidade || '—'] = (acc[m.cidade || '—'] || 0) + 1), acc), {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 8);
  const porOrigem = Object.entries(lista.reduce((acc, m) => ((acc[m.origem || '—'] = (acc[m.origem || '—'] || 0) + 1), acc), {}))
    .sort((a, b) => b[1] - a[1]);

  const comAlerta = lista.filter((m) => alertas(m).some((a) => a.nivel !== 'ok'))
    .sort((a, b) => new Date(a.statusDesde || a.criadoEm) - new Date(b.statusDesde || b.criadoEm)).slice(0, 12);

  $('#view-painel').innerHTML = `
    <div class="kpis">
      <div class="kpi"><small>Total de cadastros</small><b>${total}</b></div>
      <div class="kpi"><small>Em andamento</small><b>${emAndamento}</b></div>
      <div class="kpi"><small>Ativos (rodando)</small><b>${por('ativo')}</b></div>
      <div class="kpi"><small>Novos — 7 / 30 dias</small><b>${ult7} / ${ult30}</b></div>
      <div class="kpi"><small>Conversão (ativos ÷ finalizados)</small><b>${decididos ? conversao + '%' : '—'}</b></div>
      <div class="kpi"><small>Tempo médio até ativar</small><b>${tempoMedio}${conclusoes.length ? ' dias' : ''}</b></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>Funil por etapa</h3>${barras(ETAPAS.map((e) => [e.nome, por(e.id), e.cor]), total)}</div>
      <div class="card"><h3>Precisam de atenção</h3>${comAlerta.length ? `<ul class="alert-list">${comAlerta.map((m) =>
        `<li data-id="${m.id}"><span>${esc(m.nome)} <small class="empty">· ${esc(etapa(m.status).nome)}</small></span><span>${tagsHtml(m)}</span></li>`).join('')}</ul>`
        : '<p class="empty">Nenhum cadastro parado ou com CNH vencendo. 👍</p>'}</div>
      <div class="card"><h3>Cadastros por cidade</h3>${barras(porCidade, total)}</div>
      <div class="card"><h3>Origem dos cadastros</h3>${barras(porOrigem, total)}</div>
    </div>`;
  $$('#view-painel [data-id]').forEach((li) => li.addEventListener('click', () => abrirDetalhe(li.dataset.id)));
}

function renderKanban() {
  const lista = filtrados();
  $('#kanban').innerHTML = ETAPAS.map((e) => {
    const itens = lista.filter((m) => m.status === e.id)
      .sort((a, b) => new Date(a.statusDesde || a.criadoEm) - new Date(b.statusDesde || b.criadoEm));
    return `<div class="col" data-status="${e.id}">
      <h4><span style="color:${e.cor}">● ${e.nome}</span><span>${itens.length}</span></h4>
      ${itens.map((m) => `<div class="cardm" draggable="true" data-id="${m.id}">
        <strong>${esc(m.nome)}</strong>${tipoDe(m) === 'proprietario' ? '<span class="tag dono">Dono de carro</span>' : ''}
        <small>${esc(m.cidade || '')}${m.uf ? '/' + esc(m.uf) : ''} · ${esc(fmtTel(m.telefone))}</small>
        <small>Docs ${docsCompletos(m)}/${docsDe(m).length}${m.responsavel ? ' · ' + esc(m.responsavel) : ''}</small>
        ${tagsHtml(m)}</div>`).join('')}
    </div>`;
  }).join('');

  $$('.cardm').forEach((c) => {
    c.addEventListener('click', () => abrirDetalhe(c.dataset.id));
    c.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('text/plain', c.dataset.id));
  });
  $$('.col').forEach((col) => {
    col.addEventListener('dragover', (ev) => { ev.preventDefault(); col.classList.add('over'); });
    col.addEventListener('dragleave', () => col.classList.remove('over'));
    col.addEventListener('drop', (ev) => {
      ev.preventDefault(); col.classList.remove('over');
      const m = motoristas.find((x) => x.id === ev.dataTransfer.getData('text/plain'));
      if (m && m.status !== col.dataset.status) { aplicarStatus(m, col.dataset.status); salvar(m); }
    });
  });
}

function aplicarStatus(m, novo) {
  if (m.status === novo) return;
  if (novo === 'ativo') m.ativadoEm = m.ativadoEm || hoje();
  mudarStatus(m, novo);
}

const COLUNAS = [
  ['nome', 'Nome'], ['cpf', 'CPF'], ['telefone', 'Telefone'], ['cidade', 'Cidade'], ['status', 'Status'],
  ['docs', 'Docs'], ['origem', 'Origem'], ['responsavel', 'Responsável'], ['criadoEm', 'Cadastro'], ['atualizadoEm', 'Atualizado'],
];
function renderTabela() {
  const val = (m, c) => (c === 'docs' ? docsCompletos(m) : c === 'status' ? ETAPAS.findIndex((e) => e.id === m.status) : (m[c] || ''));
  const lista = filtrados().sort((a, b) => {
    const va = val(a, ordem.campo), vb = val(b, ordem.campo);
    return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR')) * ordem.dir;
  });
  $('#tabela').innerHTML = `<thead><tr>${COLUNAS.map(([c, n]) =>
    `<th data-c="${c}">${n}${ordem.campo === c ? (ordem.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}<th>Alertas</th></tr></thead>
    <tbody>${lista.map((m) => `<tr data-id="${m.id}">
      <td><strong>${esc(m.nome)}</strong>${tipoDe(m) === 'proprietario' ? ' <span class="tag dono">Dono de carro</span>' : ''}</td><td>${esc(fmtCPF(m.cpf))}</td><td>${esc(fmtTel(m.telefone))}</td>
      <td>${esc(m.cidade || '')}${m.uf ? '/' + esc(m.uf) : ''}</td>
      <td><span class="pill" style="background:${etapa(m.status).cor}">${esc(etapa(m.status).nome)}</span></td>
      <td>${docsCompletos(m)}/${docsDe(m).length}</td><td>${esc(m.origem || '')}</td><td>${esc(m.responsavel || '')}</td>
      <td>${fmtData(m.criadoEm)}</td><td>${fmtData(m.atualizadoEm)}</td><td>${tagsHtml(m)}</td></tr>`).join('')
      || `<tr><td colspan="${COLUNAS.length + 1}" class="empty">Nenhum motorista encontrado.</td></tr>`}</tbody>`;
  $$('#tabela th[data-c]').forEach((th) => th.addEventListener('click', () => {
    ordem = { campo: th.dataset.c, dir: ordem.campo === th.dataset.c ? -ordem.dir : 1 };
    renderTabela();
  }));
  $$('#tabela tbody tr[data-id]').forEach((tr) => tr.addEventListener('click', () => abrirDetalhe(tr.dataset.id)));
}

/* ---------- detalhe ---------- */
let drawerId = null;
function abrirDetalhe(id) {
  const m = motoristas.find((x) => x.id === id);
  if (!m) return fecharDetalhe();
  const notaDigitada = drawerId === id ? ($('#d-nota')?.value || '') : '';
  const wa = soDigitos(m.telefone);
  const nDocs = docsCompletos(m);
  $('#drawer-body').innerHTML = `
    <div class="row" style="justify-content:space-between"><h2>${esc(m.nome)} <small class="tipo-t">${TIPOS[tipoDe(m)]}</small></h2><button class="btn ghost sm" data-a="fechar">✕</button></div>
    <div class="row" style="margin-top:8px">
      <select id="d-status">${ETAPAS.map((e) => `<option value="${e.id}" ${e.id === m.status ? 'selected' : ''}>${e.nome}</option>`).join('')}</select>
      ${wa ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/55${wa}">WhatsApp</a>` : ''}
      <button class="btn sm" data-a="editar">Editar</button>
      <button class="btn sm danger" data-a="excluir">Excluir</button>
    </div>
    <div>${tagsHtml(m)}</div>
    <dl class="dl">
      <dt>CPF</dt><dd>${esc(fmtCPF(m.cpf))}</dd>
      <dt>Nascimento</dt><dd>${fmtData(m.nascimento)}</dd>
      <dt>Telefone</dt><dd>${esc(fmtTel(m.telefone))}</dd>
      <dt>E-mail</dt><dd>${esc(m.email || '—')}</dd>
      <dt>Cidade</dt><dd>${esc(m.cidade || '—')}${m.uf ? '/' + esc(m.uf) : ''}</dd>
      <dt>CNH</dt><dd>${esc(m.cnhNumero || '—')} ${m.cnhCategoria ? '· cat. ' + esc(m.cnhCategoria) : ''} ${m.cnhEar ? '· EAR ✓' : '· sem EAR'}</dd>
      <dt>Validade CNH</dt><dd>${fmtData(m.cnhValidade)}</dd>
      <dt>Veículo</dt><dd>${m.veiculoTipo === 'nao' ? 'Não possui' : `${esc(m.veiculoModelo || '—')} ${esc(m.veiculoAno || '')} · ${esc((m.placa || '').toUpperCase() || 'sem placa')} (${m.veiculoTipo === 'alugado' ? 'alugado' : 'próprio'})`}</dd>
      ${m.renavam ? `<dt>Renavam</dt><dd>${esc(m.renavam)}</dd>` : ''}
      <dt>Origem</dt><dd>${esc(m.origem || '—')}</dd>
      ${m.aceitePrivacidade ? `<dt>Aceite privacidade</dt><dd>${fmtDataHora(m.aceitePrivacidade.em)}${m.aceitePrivacidade.versao ? ' · versão ' + esc(m.aceitePrivacidade.versao) : ''}</dd>` : ''}
      <dt>Responsável</dt><dd>${esc(m.responsavel || '—')}</dd>
      <dt>Cadastrado em</dt><dd>${fmtDataHora(m.criadoEm)}</dd>
      <dt>Na etapa desde</dt><dd>${fmtDataHora(m.statusDesde || m.criadoEm)} (${diasDesde(m.statusDesde || m.criadoEm)} dias)</dd>
      ${m.observacoes ? `<dt>Observações</dt><dd>${esc(m.observacoes)}</dd>` : ''}
    </dl>
    <div class="section-t">Documentos (${nDocs}/${docsDe(m).length})</div>
    <div class="progress"><i style="width:${(nDocs / docsDe(m).length) * 100}%"></i></div>
    <div class="docs">${docsDe(m).map((d) => `<label><input type="checkbox" data-doc="${d.id}" ${m.documentos?.[d.id] ? 'checked' : ''}/> ${d.nome}</label>`).join('')}</div>
    ${(m.arquivos || []).length ? `<div class="section-t">Arquivos enviados pelo site</div>
    <ul class="arquivos">${m.arquivos.map((a, i) => `<li><span>${esc(nomeDoc(m, a.doc))} <small>· ${fmtDataHora(a.em)} · ${(a.tamanho / 1024 / 1024).toFixed(1)} MB</small></span>
      <button class="btn sm" data-arquivo="${i}">Abrir</button></li>`).join('')}</ul>` : ''}
    <div class="section-t">Histórico e anotações</div>
    <div class="note-box"><textarea id="d-nota" rows="2" placeholder="Registrar ligação, mensagem, pendência…"></textarea><button class="btn primary sm" data-a="nota">Adicionar</button></div>
    <ul class="hist">${(m.historico || []).map((h) => `<li>${h.tipo === 'nota' ? '📝 ' : ''}${esc(h.texto)}<small>${fmtDataHora(h.em)}${h.por ? ' · ' + esc(h.por) : ''}</small></li>`).join('')}</ul>`;

  drawerId = id;
  $('#d-nota').value = notaDigitada;
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden', 'false');
  $('#d-status').addEventListener('change', (ev) => { aplicarStatus(m, ev.target.value); salvar(m); });
  $$('[data-doc]').forEach((cb) => cb.addEventListener('change', () => {
    m.documentos = m.documentos || {};
    m.documentos[cb.dataset.doc] = cb.checked;
    registrar(m, `${docsDe(m).find((d) => d.id === cb.dataset.doc).nome}: ${cb.checked ? 'recebido' : 'desmarcado'}`);
    salvar(m);
  }));
  $$('[data-arquivo]').forEach((b) => b.addEventListener('click', async () => {
    const janela = window.open('', '_blank'); // abre já no clique, para o navegador não bloquear
    try {
      const url = await store.urlArquivo(m.arquivos[Number(b.dataset.arquivo)].path);
      if (janela) janela.location = url; else location.href = url;
    } catch (e) { janela?.close(); alert('Não foi possível abrir o arquivo: ' + (e?.message || e)); }
  }));
  $('[data-a="fechar"]').addEventListener('click', fecharDetalhe);
  $('[data-a="editar"]').addEventListener('click', () => abrirForm(m));
  $('[data-a="excluir"]').addEventListener('click', () => {
    if (!confirm(`Excluir o cadastro de ${m.nome}${(m.arquivos || []).length ? ' e os documentos enviados' : ''}? Esta ação não pode ser desfeita.`)) return;
    fecharDetalhe(); remover(m.id, (m.arquivos || []).map((a) => a.path));
  });
  $('[data-a="nota"]').addEventListener('click', () => {
    const t = $('#d-nota').value.trim();
    if (!t) return;
    $('#d-nota').value = ''; registrar(m, t, 'nota'); salvar(m);
  });
}
function fecharDetalhe() {
  drawerId = null;
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden', 'true');
}

/* ---------- formulário ---------- */
let editandoId = null;
function abrirForm(m = null) {
  const f = $('#form-motorista');
  f.reset();
  $('#form-erro').textContent = '';
  editandoId = m?.id || null;
  $('#form-titulo').textContent = m ? `Editar — ${m.nome}` : 'Novo cadastro';
  $('#sel-status').innerHTML = ETAPAS.map((e) => `<option value="${e.id}">${e.nome}</option>`).join('');
  $('#sel-origem').innerHTML = '<option value=""></option>' + ORIGENS.map((o) => `<option>${o}</option>`).join('');
  f.tipo.value = 'motorista';
  if (m) {
    for (const el of f.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') el.checked = !!m[el.name];
      else el.value = m[el.name] ?? '';
    }
    f.tipo.value = tipoDe(m);
    f.cpf.value = fmtCPF(m.cpf); f.telefone.value = fmtTel(m.telefone);
  }
  $('#dlg-form').showModal();
}

function lerForm() {
  const f = $('#form-motorista');
  const d = {};
  for (const el of f.elements) {
    if (!el.name) continue;
    d[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  d.cpf = soDigitos(d.cpf); d.telefone = soDigitos(d.telefone);
  d.uf = d.uf.toUpperCase(); d.placa = d.placa.toUpperCase().replace('-', '');
  return d;
}
function validar(d) {
  if (!d.nome) return 'Informe o nome.';
  if (!cpfValido(d.cpf)) return 'CPF inválido.';
  if (motoristas.some((m) => m.cpf === d.cpf && tipoDe(m) === d.tipo && m.id !== editandoId)) return `Já existe um cadastro de ${TIPOS[d.tipo].toLowerCase()} com este CPF.`;
  if (d.telefone.length < 10) return 'Telefone inválido (inclua o DDD).';
  if (!d.cidade) return 'Informe a cidade.';
  if (!placaValida(d.placa)) return 'Placa inválida (use o formato ABC1D23 ou ABC1234).';
  return '';
}

$('#form-motorista').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const d = lerForm();
  const erro = validar(d);
  if (erro) { $('#form-erro').textContent = erro; return; }
  let m;
  if (editandoId) {
    m = motoristas.find((x) => x.id === editandoId);
    const novoStatus = d.status; delete d.status;
    Object.assign(m, d);
    aplicarStatus(m, novoStatus);
    registrar(m, 'Dados do cadastro atualizados');
  } else {
    m = { id: uid(), ...d, documentos: {}, historico: [], criadoEm: hoje(), statusDesde: hoje() };
    if (m.status === 'ativo') m.ativadoEm = hoje();
    registrar(m, `Cadastro criado em "${etapa(m.status).nome}"`);
    motoristas.push(m);
  }
  $('#dlg-form').close();
  salvar(m);
});
$('#btn-cancelar').addEventListener('click', () => $('#dlg-form').close());
$('#form-motorista').cpf.addEventListener('input', (e) => (e.target.value = fmtCPF(e.target.value)));
$('#form-motorista').telefone.addEventListener('input', (e) => (e.target.value = fmtTel(e.target.value)));

/* ---------- CSV / backup ---------- */
function baixar(nome, conteudo, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const dataArquivo = () => new Date().toISOString().slice(0, 10);

function paraCSV(lista) {
  const cel = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s; // evita injeção de fórmulas no Excel
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const linhas = lista.map((m) => CAMPOS_CSV.map((c) => cel(c === 'status' ? etapa(m.status).nome : c === 'tipo' ? TIPOS[tipoDe(m)] : m[c])).join(';'));
  return '﻿' + [CAMPOS_CSV.join(';'), ...linhas].join('\n');
}
function lerCSV(texto) {
  texto = texto.replace(/^﻿/, '');
  const sep = (texto.split('\n')[0].match(/;/g) || []).length >= (texto.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const linhas = []; let linha = [], campo = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); campo = ''; if (linha.some((x) => x !== '')) linhas.push(linha); linha = [];
    } else campo += c;
  }
  linha.push(campo); if (linha.some((x) => x !== '')) linhas.push(linha);
  const [cab, ...resto] = linhas;
  return resto.map((l) => Object.fromEntries(cab.map((h, i) => [h.trim(), (l[i] || '').trim()])));
}

$('#btn-export').addEventListener('click', () => baixar(`motoristas-prospera-${dataArquivo()}.csv`, paraCSV(filtrados()), 'text/csv;charset=utf-8'));
$('#btn-backup').addEventListener('click', () => baixar(`backup-crm-prospera-${dataArquivo()}.json`, JSON.stringify(motoristas, null, 2), 'application/json'));

$('#input-import').addEventListener('change', async (ev) => {
  const file = ev.target.files[0]; ev.target.value = '';
  if (!file) return;
  const regs = lerCSV(await file.text());
  let novos = 0, atualizados = 0, ignorados = 0;
  const alterados = [];
  for (const r of regs) {
    const cpf = soDigitos(r.cpf);
    if (!r.nome || !cpfValido(cpf)) { ignorados++; continue; }
    const st = ETAPAS.find((e) => e.id === r.status || e.nome.toLowerCase() === (r.status || '').toLowerCase())?.id || 'novo';
    const tipo = /dono|propriet/i.test(r.tipo || '') ? 'proprietario' : 'motorista';
    const dados = { ...r, tipo, cpf, telefone: soDigitos(r.telefone), cnhEar: /^(true|sim|1|x)$/i.test(r.cnhEar || ''), status: st };
    delete dados.id;
    const existente = motoristas.find((m) => m.cpf === cpf && tipoDe(m) === tipo);
    if (existente) {
      delete dados.status; delete dados.criadoEm;
      Object.assign(existente, Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== '' && v != null)));
      aplicarStatus(existente, st); registrar(existente, 'Atualizado via importação CSV'); alterados.push(existente); atualizados++;
    } else {
      const m = { id: uid(), veiculoTipo: 'proprio', ...dados, documentos: {}, historico: [], criadoEm: r.criadoEm || hoje(), statusDesde: hoje() };
      registrar(m, 'Importado via CSV'); motoristas.push(m); alterados.push(m); novos++;
    }
  }
  await salvar(alterados);
  alert(`Importação concluída: ${novos} novos, ${atualizados} atualizados, ${ignorados} ignorados (sem nome ou CPF inválido).`);
});
$('#input-restore').addEventListener('change', async (ev) => {
  const file = ev.target.files[0]; ev.target.value = '';
  if (!file) return;
  try {
    const dados = JSON.parse(await file.text());
    if (!Array.isArray(dados)) throw new Error();
    if (store.modo === 'local') {
      if (!confirm(`Restaurar backup com ${dados.length} cadastros? Os dados atuais serão substituídos.`)) return;
      motoristas = dados; await salvar([]);
    } else {
      if (!confirm(`Enviar ${dados.length} cadastros do backup para o banco compartilhado? Cadastros com o mesmo CPF serão substituídos pela versão do backup.`)) return;
      await salvar(mesclar(dados, true));
    }
  } catch { alert('Arquivo de backup inválido.'); }
});

/** Junta registros externos à lista atual, casando pelo CPF. Retorna os registros gravados. */
function mesclar(regs, substituir) {
  const gravados = [];
  for (const r of regs) {
    if (!r?.cpf || !r.nome) continue;
    const existente = motoristas.find((m) => m.cpf === r.cpf && tipoDe(m) === tipoDe(r));
    if (existente && !substituir) continue;
    if (existente) { const id = existente.id; Object.keys(existente).forEach((k) => delete existente[k]); Object.assign(existente, r, { id }); gravados.push(existente); }
    else { const novo = { ...r, id: /^[0-9a-f-]{36}$/i.test(r.id || '') ? r.id : uid() }; motoristas.push(novo); gravados.push(novo); }
  }
  return gravados;
}

/* ---------- navegação ---------- */
$$('.nav-btn').forEach((b) => b.addEventListener('click', () => {
  $$('.nav-btn').forEach((x) => x.classList.toggle('active', x === b));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
}));
$('#btn-novo').addEventListener('click', () => abrirForm());
$('#busca').addEventListener('input', render);
['#f-tipo', '#f-status', '#f-cidade', '#f-origem', '#f-resp', '#f-parados'].forEach((s) => $(s).addEventListener('change', render));
$('#drawer').addEventListener('click', (ev) => { if (ev.target.id === 'drawer') fecharDetalhe(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && drawerId && !$('#dlg-form').open) fecharDetalhe(); });

/* ---------- inicialização ---------- */
function carregarScript(src) {
  return new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => erro(new Error('Sem acesso a ' + src));
    document.head.appendChild(s);
  });
}
function pedirLogin() {
  const tela = $('#tela-login');
  tela.hidden = false;
  $('#form-login').email.focus();
  return new Promise((ok) => {
    $('#form-login').onsubmit = (ev) => {
      ev.preventDefault();
      $('#login-erro').textContent = 'Entrando…';
      ok({ email: ev.target.email.value.trim(), senha: ev.target.senha.value });
    };
  });
}
pedirLogin.erro = (msg) => { $('#login-erro').textContent = msg; };

function mostrarUsuario() {
  $('#usuario-info').innerHTML = store.modo === 'local'
    ? '<small>⚠️ Modo local: os dados ficam só neste navegador.</small>'
    : `<small>Banco compartilhado · ${esc(store.usuario)}</small><button class="btn ghost sm" id="btn-sair">Sair</button>`;
  $('#btn-sair')?.addEventListener('click', async () => { await store.sair(); location.reload(); });
}
function oferecerMigracao() {
  const locais = window.lerDadosLocais();
  if (store.modo === 'local' || !locais.length) return;
  const aviso = $('#aviso');
  aviso.innerHTML = `Este navegador tem <b>${locais.length}</b> cadastro(s) do modo local que ainda não estão no banco compartilhado.
    <button class="btn primary sm" id="btn-migrar">Enviar para o banco</button>
    <button class="btn sm" id="btn-descartar">Descartar</button>`;
  aviso.hidden = false;
  $('#btn-migrar').onclick = async () => {
    const enviados = mesclar(locais, false);
    for (const m of enviados) registrar(m, 'Enviado do modo local para o banco compartilhado');
    await salvar(enviados);
    window.limparDadosLocais(); aviso.hidden = true;
    alert(`${enviados.length} cadastro(s) enviados. ${locais.length - enviados.length} já existiam no banco (mesmo CPF) e foram mantidos como estavam.`);
  };
  $('#btn-descartar').onclick = () => {
    if (!confirm('Apagar os cadastros locais deste navegador? (Faça um Backup JSON antes, se tiver dúvida.)')) return;
    window.limparDadosLocais(); aviso.hidden = true;
  };
}

async function iniciar() {
  try {
    const cfg = window.PROSPERA_CONFIG || {};
    if (cfg.supabaseUrl && cfg.supabaseAnonKey && !window.supabase)
      await carregarScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
    store = window.criarStore();
    if (store.modo === 'supabase') await store.autenticar(pedirLogin);
    $('#tela-login').hidden = true;
    motoristas = await store.iniciar();
    store.aoMudar(aplicarMudancaRemota);
    mostrarUsuario();
    oferecerMigracao();
    render();
  } catch (e) {
    const msg = /eh_da_equipe|permission|row-level/i.test(e?.message || '') ? 'Seu usuário não está liberado na lista da equipe.' : (e?.message || String(e));
    document.body.innerHTML = `<div class="login"><div class="card"><h2>Não foi possível abrir o CRM</h2><p>${esc(msg)}</p>
      <button class="btn primary" onclick="location.reload()">Tentar de novo</button></div></div>`;
  }
}
iniciar();

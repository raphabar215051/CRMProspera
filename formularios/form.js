/* Formulários do site da Próspera → documentos no Supabase Storage (pasta privada) + ficha no CRM.
   O tipo do formulário vem de <body data-tipo="motorista|proprietario">. */
'use strict';
(function () {
  const cfg = window.PROSPERA_FORM_CONFIG || {};
  const TIPO = document.body.dataset.tipo;
  const MAX_BYTES = 10 * 1024 * 1024;
  const MIME_POR_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf' };
  const EXT_POR_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' };

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const form = $('#form');
  const erroEl = $('#erro');
  const soDigitos = (s) => String(s || '').replace(/\D/g, '');

  /* ---------- configuração ---------- */
  const faltando = ['supabaseUrl', 'supabaseAnonKey', 'politicaPrivacidadeUrl'].filter((k) => !cfg[k]);
  $$('a[data-politica]').forEach((a) => { a.href = cfg.politicaPrivacidadeUrl || '#'; });
  if (faltando.length) {
    $('#aviso-config').hidden = false;
    $('#aviso-config').textContent = 'Formulário em configuração: ainda não está recebendo cadastros. (Falta preencher em formularios/config.js: ' + faltando.join(', ') + ')';
    $('#enviar').disabled = true;
  }

  /* ---------- máscaras ---------- */
  function mascaraCPF(v) {
    const d = soDigitos(v).slice(0, 11);
    return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  function mascaraTel(v) {
    const d = soDigitos(v).slice(0, 11);
    if (d.length <= 10) return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
    return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
  }
  form.cpf.addEventListener('input', (e) => (e.target.value = mascaraCPF(e.target.value)));
  form.telefone.addEventListener('input', (e) => (e.target.value = mascaraTel(e.target.value)));
  if (form.placa) form.placa.addEventListener('input', (e) => (e.target.value = e.target.value.toUpperCase()));

  /* ---------- campos condicionais (motorista: veículo) ---------- */
  function atualizarVeiculo() {
    if (!form.veiculoTipo) return;
    const tipoVeic = form.veiculoTipo.value;
    $$('[data-se-tem-carro]').forEach((el) => (el.hidden = tipoVeic === 'nao' || !tipoVeic));
    const crlvObrig = tipoVeic === 'proprio';
    form.crlv.required = crlvObrig;
    $('#crlv-obrig').hidden = !crlvObrig;
  }
  form.veiculoTipo?.addEventListener('change', atualizarVeiculo);
  atualizarVeiculo();

  /* ---------- validação ---------- */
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
  function tipoArquivo(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mime = EXT_POR_MIME[file.type] ? file.type : MIME_POR_EXT[ext];
    return mime ? { mime, ext: EXT_POR_MIME[mime] } : null;
  }
  $$('input[type=file]').forEach((inp) => inp.addEventListener('change', () => {
    const f = inp.files[0];
    const st = inp.closest('.arquivo').querySelector('.status');
    if (!f) { st.textContent = ''; return; }
    if (!tipoArquivo(f)) st.textContent = '⚠️ Formato não aceito. Envie foto (JPG, PNG, HEIC) ou PDF.';
    else if (f.size > MAX_BYTES) st.textContent = '⚠️ Arquivo maior que 10 MB. Tire uma foto com menos resolução ou envie em PDF.';
    else st.textContent = `✓ ${f.name} (${(f.size / 1024 / 1024).toFixed(1)} MB)`;
  }));

  function validar() {
    $$('.campo-erro').forEach((el) => el.classList.remove('campo-erro'));
    const falha = (el, msg) => { el.classList.add('campo-erro'); el.focus(); return msg; };
    for (const el of form.elements) {
      if (el.name === 'aceite') continue; // verificado por último
      if (el.required && !el.closest('[hidden]') && (el.type === 'checkbox' ? !el.checked : el.type === 'file' ? !el.files.length : !el.value.trim())) {
        const rotulo = el.closest('label')?.querySelector('span')?.textContent || el.name;
        return falha(el, `Preencha: ${rotulo.replace('*', '').trim()}.`);
      }
    }
    if (form.nome.value.trim().split(/\s+/).length < 2) return falha(form.nome, 'Informe o nome completo.');
    if (!cpfValido(form.cpf.value)) return falha(form.cpf, 'CPF inválido. Confira os números.');
    if (soDigitos(form.telefone.value).length < 10) return falha(form.telefone, 'Telefone inválido. Inclua o DDD.');
    if (form.placa?.value && !form.placa.closest('[hidden]') && !/^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/.test(form.placa.value.trim().toUpperCase()))
      return falha(form.placa, 'Placa inválida. Use o formato ABC1D23 ou ABC-1234.');
    for (const inp of $$('input[type=file]')) {
      const f = inp.files[0];
      if (!f || inp.closest('[hidden]')) continue;
      if (!tipoArquivo(f)) return falha(inp, 'Formato de arquivo não aceito. Envie foto (JPG, PNG, HEIC) ou PDF.');
      if (f.size > MAX_BYTES) return falha(inp, 'Um dos arquivos passa de 10 MB.');
    }
    if (!form.aceite.checked) return falha(form.aceite, 'Para enviar, é preciso concordar com a Política de Privacidade.');
    return '';
  }

  /* ---------- envio ---------- */
  let sb = null;
  async function cliente() {
    if (sb) return sb;
    if (!window.supabase?.createClient) {
      await new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        s.onload = ok; s.onerror = () => erro(new Error('Sem conexão. Verifique a internet e tente de novo.'));
        document.head.appendChild(s);
      });
    }
    // sessão isolada: o formulário nunca usa o login da equipe, mesmo no mesmo navegador
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    return sb;
  }
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => ((Math.random() * 16) | (c === 'x' ? 0 : 8) & (c === 'x' ? 15 : 11)).toString(16)));

  function mensagemAmigavel(e) {
    const m = e?.message || String(e);
    if (/fetch|network|conex/i.test(m)) return 'Sem conexão. Verifique a internet e tente de novo.';
    if (/payload too large|exceeded the maximum/i.test(m)) return 'Um dos arquivos é grande demais (máximo 10 MB).';
    if (/mime|invalid_mime_type/i.test(m)) return 'Formato de arquivo não aceito. Envie foto (JPG, PNG, HEIC) ou PDF.';
    const falta = m.match(/Falta enviar o documento: (\w+)/);
    if (falta) return 'Falta anexar: ' + ({ cnh: TIPO === 'proprietario' ? 'documento com foto' : 'CNH', residencia: 'comprovante de residência', crlv: 'CRLV' }[falta[1]] || falta[1]) + '.';
    if (/^(CPF inválido|Informe |Telefone inválido|É preciso aceitar)/.test(m)) return m;
    return 'Não foi possível enviar agora. Tente de novo em alguns minutos.';
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erroEl.textContent = '';
    if (faltando.length) return;
    // armadilha para robôs: campo invisível preenchido → finge sucesso e não envia
    if (form.empresa_site?.value) { mostrarSucesso(); return; }
    const msg = validar();
    if (msg) { erroEl.textContent = msg; return; }

    const botao = $('#enviar');
    botao.disabled = true;
    const barra = $('#progresso'); barra.hidden = false;
    const passo = (i, total, texto) => { barra.querySelector('i').style.width = `${Math.round((i / total) * 100)}%`; botao.textContent = texto; };

    try {
      const client = await cliente();
      const envio = uuid(); // cada tentativa usa uma pasta nova
      const arquivos = $$('input[type=file]').filter((inp) => inp.files[0] && !inp.closest('[hidden]'));
      const total = arquivos.length + 1;
      for (let i = 0; i < arquivos.length; i++) {
        const inp = arquivos[i]; const f = inp.files[0]; const t = tipoArquivo(f);
        passo(i, total, `Enviando documentos (${i + 1} de ${arquivos.length})…`);
        const { error } = await client.storage.from('documentos')
          .upload(`envios/${envio}/${inp.name}.${t.ext}`, f, { contentType: t.mime, upsert: false, cacheControl: '0' });
        if (error) throw error;
      }
      passo(arquivos.length, total, 'Finalizando cadastro…');
      const dados = {};
      for (const el of form.elements) {
        if (!el.name || el.type === 'file' || el.name === 'aceite' || el.name === 'empresa_site' || el.closest('[hidden]')) continue;
        dados[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
      }
      const { error } = await client.rpc('receber_cadastro_site', {
        p_tipo: TIPO, p_envio: envio, p_dados: dados,
        p_aceite: { aceito: form.aceite.checked, versao: cfg.versaoPolitica || '', url: cfg.politicaPrivacidadeUrl },
      });
      if (error) throw error;
      passo(total, total, 'Enviado');
      mostrarSucesso();
    } catch (e) {
      erroEl.textContent = mensagemAmigavel(e);
      botao.disabled = false; botao.textContent = 'Enviar cadastro';
      barra.hidden = true;
    }
  });

  function mostrarSucesso() {
    form.hidden = true;
    const s = $('#sucesso'); s.hidden = false;
    const wa = soDigitos(cfg.whatsappContato);
    if (wa) { const a = $('#sucesso-wa'); a.href = `https://wa.me/${wa}`; a.hidden = false; }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // avisa a página do site, caso o formulário esteja dentro de um iframe
    try { window.parent?.postMessage({ prospera: 'cadastro-enviado', tipo: TIPO }, '*'); } catch {}
  }
})();

/* Camada de armazenamento do CRM.
   - Modo local: localStorage (dados só neste navegador).
   - Modo compartilhado: Supabase (login + banco + tempo real), ativado quando config.js tem as chaves. */
'use strict';

const LOCAL_KEY = 'prospera-crm-motoristas-v1';

function lerLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || []; } catch { return []; }
}

const LocalStore = {
  modo: 'local',
  usuario: null,
  async iniciar() { return lerLocal(); },
  async salvar(_lista, todos) { localStorage.setItem(LOCAL_KEY, JSON.stringify(todos)); },
  async remover(_id, todos) { localStorage.setItem(LOCAL_KEY, JSON.stringify(todos)); },
  aoMudar() {},
  async urlArquivo() { throw new Error('Os arquivos enviados pelo site só podem ser abertos no modo compartilhado (Supabase).'); },
  async sair() {},
};

function criarSupabaseStore(cfg) {
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const linha = (m, usuario) => ({ id: m.id, tipo: m.tipo === 'proprietario' ? 'proprietario' : 'motorista', cpf: m.cpf, dados: m, atualizado_em: m.atualizadoEm, atualizado_por: usuario });

  const store = {
    modo: 'supabase',
    usuario: null,
    sb,

    /** Garante login. Resolve com o e-mail do usuário. */
    async autenticar(pedirLogin) {
      const { data } = await sb.auth.getSession();
      if (data.session) return (store.usuario = data.session.user.email);
      for (;;) {
        const { email, senha } = await pedirLogin();
        const { data: d, error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (!error) return (store.usuario = d.user.email);
        pedirLogin.erro?.(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
      }
    },

    async iniciar() {
      const { data: liberado, error: e1 } = await sb.rpc('eh_da_equipe');
      if (e1) throw new Error('O banco ainda não foi configurado (rode o arquivo supabase/schema.sql). Detalhe: ' + e1.message);
      if (!liberado) throw new Error(`O usuário ${store.usuario} não está liberado na lista da equipe. Peça ao administrador para adicioná-lo na tabela "equipe".`);
      const todos = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from('motoristas').select('dados').order('id').range(de, de + 999);
        if (error) throw error;
        todos.push(...data.map((r) => r.dados));
        if (data.length < 1000) break;
      }
      return todos;
    },

    async salvar(lista) {
      for (let i = 0; i < lista.length; i += 500) {
        const { error } = await sb.from('motoristas').upsert(lista.slice(i, i + 500).map((m) => linha(m, store.usuario)));
        if (error) throw error;
      }
    },

    async remover(id, _todos, arquivos = []) {
      const { error } = await sb.from('motoristas').delete().eq('id', id);
      if (error) throw error;
      if (arquivos.length) {
        const { error: e2 } = await sb.storage.from('documentos').remove(arquivos);
        if (e2) throw new Error('Cadastro excluído, mas os arquivos não foram apagados: ' + e2.message);
      }
    },

    /** Link temporário (5 minutos) para a equipe abrir um documento da pasta privada. */
    async urlArquivo(path) {
      const { data, error } = await sb.storage.from('documentos').createSignedUrl(path, 300);
      if (error) throw error;
      return data.signedUrl;
    },

    aoMudar(cb) {
      sb.channel('motoristas')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'motoristas' }, (p) => {
          if (p.eventType === 'DELETE') cb({ tipo: 'remover', id: p.old.id });
          else cb({ tipo: 'salvar', registro: p.new.dados });
        })
        .subscribe();
    },

    async sair() { await sb.auth.signOut(); },
  };
  return store;
}

window.criarStore = function criarStore() {
  const cfg = window.PROSPERA_CONFIG || {};
  if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
    if (!window.supabase?.createClient) throw new Error('Não foi possível carregar a biblioteca do Supabase. Verifique a internet.');
    return criarSupabaseStore(cfg);
  }
  return LocalStore;
};
window.lerDadosLocais = lerLocal;
window.limparDadosLocais = () => localStorage.removeItem(LOCAL_KEY);

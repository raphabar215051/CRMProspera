/* Configuração dos formulários do site da Próspera.
   Enquanto algum campo obrigatório estiver vazio, o formulário aparece como "em configuração" e não envia nada. */
window.PROSPERA_FORM_CONFIG = {
  // Supabase → Project Settings → API (as mesmas do config.js do CRM). Use a chave "anon public", nunca a "service_role".
  supabaseUrl: '',
  supabaseAnonKey: '',

  // Endereço da Política de Privacidade que já está no site da Próspera (obrigatório).
  politicaPrivacidadeUrl: '',
  // Mude quando a política for atualizada: fica registrado na ficha qual versão a pessoa aceitou.
  versaoPolitica: '2026-12',

  // Opcional: WhatsApp da Próspera mostrado na tela de "cadastro enviado" (só números, com DDI e DDD). Ex.: '5511999999999'
  whatsappContato: '',
};

/* Configuração do banco compartilhado (Supabase).
   Deixe em branco para usar o modo local (dados só neste navegador).
   Onde achar: Supabase → Project Settings → API → "Project URL" e "anon public key".
   A chave "anon" pode ficar pública: quem protege os dados é o login + as regras do schema.sql.
   NUNCA coloque aqui a chave "service_role". */
window.PROSPERA_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
};

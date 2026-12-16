# CRM Próspera — Cadastro de Motoristas

CRM para controlar os motoristas que se cadastram na Próspera, da primeira mensagem até o motorista rodar.

## Como usar

O CRM funciona de dois jeitos:

| Modo | Onde ficam os dados | Quando usar |
|---|---|---|
| **Local** (padrão) | Só no navegador de quem usa | Testar, ou uso por uma pessoa só |
| **Compartilhado** | Banco online (Supabase), com login | Equipe toda vendo e editando os mesmos cadastros, em tempo real |

Para o modo local, basta abrir o `index.html` no navegador.

## Ativar o banco compartilhado (Supabase) — uns 10 minutos

1. Crie uma conta grátis em **supabase.com** e clique em **New project** (região: *South America (São Paulo)*).
2. No projeto, abra **SQL Editor → New query**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. **Crie os usuários da equipe:** em **Authentication → Users → Add user → Create new user**, informe e-mail e senha
   e marque *Auto Confirm User*.
4. **Libere esses e-mails no CRM:** no SQL Editor, rode (com os e-mails reais):
   ```sql
   insert into public.equipe (email) values ('pessoa1@prospera.com.br'), ('pessoa2@prospera.com.br');
   ```
   Só quem está nessa lista enxerga os cadastros, mesmo que consiga criar uma conta.
5. **Recomendado:** em **Authentication → Sign In / Providers**, desligue *Allow new users to sign up*.
6. Em **Project Settings → API**, copie a *Project URL* e a chave *anon public* para o arquivo `config.js`.
   (Nunca use a chave *service_role* no `config.js`.)
7. Publique a pasta em uma hospedagem de site estático (Netlify, GitHub Pages, Vercel…) ou abra o `index.html`.

Na primeira vez que alguém entrar num navegador que tinha dados do modo local, o CRM oferece
**"Enviar para o banco"**: os cadastros locais sobem para o banco compartilhado (os CPFs que já existem lá não são alterados).

Para remover o acesso de alguém: `delete from public.equipe where email = '...';` e exclua o usuário em *Authentication*.

**Como funciona:**
- **Tempo real:** o que uma pessoa altera aparece na tela das outras na hora.
- **Histórico:** cada registro guarda o e-mail de quem fez a alteração.
- **CPF duplicado:** é bloqueado pelo próprio banco, mesmo se duas pessoas cadastrarem o mesmo CPF ao mesmo tempo.
- **Backup:** **Backup JSON** baixa tudo; **Restaurar JSON** no modo compartilhado junta o backup ao banco (substitui pelo CPF).

## Funcionalidades

- **Painel**: total de cadastros, em andamento, ativos, novos em 7/30 dias, taxa de conversão,
  tempo médio até ativar, funil por etapa, cadastros por cidade e por origem, e lista de quem precisa de atenção.
- **Funil (kanban)**: arraste o card do motorista entre as etapas:
  Novo cadastro → Primeiro contato → Documentação pendente → Em análise → Aprovado → Ativo, ou Reprovado / Desistiu.
- **Lista de motoristas**: tabela ordenável com filtros por status, cidade, origem, responsável e "parados há +3 dias".
- **Ficha do motorista**: dados pessoais, CNH, veículo, checklist de documentos
  (CNH com EAR, comprovante de residência, CRLV, antecedentes, foto, dados bancários/PIX),
  botão de WhatsApp, troca de etapa e histórico com anotações.
- **Alertas automáticos**: CNH vencida ou vencendo em 30 dias, cadastro parado na mesma etapa há 3+ dias,
  documentação completa pronta para análise.
- **Validações**: CPF (dígitos verificadores), CPF duplicado, telefone com DDD, formato de placa (antiga e Mercosul).
- **Importar / Exportar CSV** (separador `;`, abre direto no Excel) — a importação atualiza pelo CPF quem já existe.

## Personalizar

No início de `app.js` estão as listas que podem ser ajustadas:
`ETAPAS` (etapas do funil), `ORIGENS` (canais de captação), `DOCUMENTOS` (checklist) e `DIAS_PARADO`.

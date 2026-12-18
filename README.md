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

## Formulários do site (motorista e dono de carro)

Ficam na pasta `formularios/`:

- `motorista.html`: cadastro de motorista (dados, CNH, veículo + CNH, comprovante de residência e CRLV)
- `proprietario.html`: cadastro de dono de carro (dados, carro + documento com foto, comprovante e CRLV)

Cada envio:
1. sobe os arquivos para a pasta **privada** `documentos` do Supabase Storage;
2. cria a ficha no CRM com origem "Site Próspera", status "Novo cadastro", documentos marcados e o registro do aceite da política de privacidade (data e versão).

Se o CPF já tiver ficha do mesmo tipo, o envio **complementa** a ficha: junta os arquivos novos, preenche só os campos que estavam vazios e anota no histórico quaisquer dados diferentes.

**Segurança:**
- **O que o público consegue fazer:** só enviar arquivos novos e chamar a função de cadastro. Não consegue ler, listar, substituir nem apagar nada.
- **O que a função de cadastro confere:** CPF, aceite da política e se os documentos obrigatórios estão mesmo na pasta.
- **Quem abre os arquivos:** só a equipe, no CRM, por um link que vale 5 minutos.
- **Arquivos aceitos:** JPG, PNG, WEBP, HEIC ou PDF, com até 10 MB cada.
- **Excluir uma ficha** no CRM apaga também os arquivos dela.
- **Proteção contra robôs:** há um campo invisível que só robôs preenchem. Se aparecer spam, dá para adicionar um captcha (ex.: Cloudflare Turnstile).

**Para ligar:**
1. Rode o `supabase/schema.sql` (atualizado) no SQL Editor. Ele pode ser rodado de novo sem perder dados.
2. Preencha `formularios/config.js`:
   - URL do Supabase;
   - chave *anon public*;
   - **endereço da Política de Privacidade** do site;
   - opcionalmente, o WhatsApp da Próspera.
3. Enquanto faltar algo no `config.js`, o formulário aparece como "em configuração" e não envia nada.

**Para colocar no site:** publique a pasta `formularios/` junto com o site e coloque um link para as páginas,
ou incorpore com um iframe:
```html
<iframe src="/formularios/motorista.html" style="width:100%;height:2200px;border:0" title="Cadastro de motorista"></iframe>
```
Ao concluir o envio, a página avisa o site em volta com `postMessage({ prospera: 'cadastro-enviado', tipo })`. Dá para usar isso, por exemplo, para contar conversões.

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

# CRM Próspera — Cadastro de Motoristas

CRM para controlar os motoristas que se cadastram na Próspera, da primeira mensagem até o motorista rodar.

## Como usar

Abra o arquivo `index.html` no navegador. Não precisa instalar nada nem ter servidor.
Para colocar online, publique a pasta em qualquer hospedagem de site estático (Netlify, GitHub Pages, Vercel…).

> **Atenção:** os dados ficam salvos **no navegador** de quem usa (localStorage). Eles não são
> compartilhados entre computadores. Use **Backup JSON** regularmente e **Restaurar JSON** para
> levar os dados para outra máquina.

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

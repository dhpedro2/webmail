# WebMail — Gmail e Outlook

Webmail responsivo, sem banco de dados, para Gmail e Outlook/Hotmail via IMAP. Lista mensagens recentes em lote, permite navegar por páginas, selecionar várias mensagens e mover mensagens para a lixeira.

## Deploy na Vercel

1. Extraia o ZIP.
2. Envie os arquivos para um repositório GitHub.
3. Na Vercel, escolha **Add New → Project** e importe o repositório.
4. Não precisa configurar variáveis de ambiente.
5. Faça o deploy.

## Requisitos e limitações

- Node.js 20 ou superior (Vercel).
- Gmail: IMAP habilitado e senha de app (normalmente exige verificação em duas etapas).
- Outlook/Hotmail: IMAP habilitado. A Microsoft pode bloquear autenticação IMAP por senha/senha de aplicativo em contas que exigem OAuth2; nesses casos, esta versão não conseguirá autenticar. Não desative proteções da conta para contornar isso.
- A função usa IMAP por conexão TLS na porta 993. A disponibilidade de conexões IMAP de saída depende das restrições atuais da plataforma.
- Excluir mensagens da caixa de entrada move para a lixeira IMAP. Na lixeira, a exclusão é permanente. Esvaziar a lixeira exclui todas as mensagens dela permanentemente.

## Privacidade

Não existe banco de dados. O e-mail e a senha ficam apenas na memória da página, a menos que “Manter conectado” seja ativado; nessa opção, ficam no armazenamento local do navegador até sair. A lista de mensagens é mantida temporariamente no armazenamento da sessão do navegador para exibição rápida e enviada/obtida por HTTPS em `/api/mail` a cada operação. A função usa as credenciais para abrir uma conexão IMAP e encerra a conexão ao terminar. Não há logging intencional de credenciais.

**Importante:** qualquer pessoa que controle o projeto Vercel ou o código implantado pode alterar o backend. Hospede somente em uma conta/repositório sob seu controle. Não use em computadores compartilhados. Ao clicar em “Sair”, as credenciais salvas e o cache da sessão neste navegador são apagados.

## Recursos

- Login de uma conta por vez.
- Detecção automática de Gmail e Outlook/Hotmail.
- Lista paginada de mensagens mais recentes, com escolha de 20, 30, 50 ou 100 por página.
- Atualização automática a cada 45 segundos enquanto a página estiver visível, além de atualização manual.
- Seleção múltipla, lixeira e limpeza permanente da lixeira.
- Busca local por remetente e assunto.
- Leitura do conteúdo HTML/texto em iframe isolado.
- Mover mensagem para lixeira ou excluir permanentemente da lixeira.
- Atualização manual e automática.

## Estrutura

```text
/
├── index.html
├── app.css
├── tokens.css
├── base.css
├── package.json
├── vercel.json
└── api/
    └── mail.js
```

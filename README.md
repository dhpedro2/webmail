# WebMail — Gmail e Outlook

Webmail simples, responsivo e sem banco de dados. Detecta Gmail e Outlook/Hotmail pelo domínio do endereço e usa IMAP para listar, abrir e excluir mensagens.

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
- A exclusão é permanente, conforme o comportamento do servidor IMAP.

## Privacidade

Não existe banco de dados, cookie de sessão ou gravação em disco. O e-mail e a senha são mantidos apenas na memória da página e enviados por HTTPS para `/api/mail` a cada operação. A função usa as credenciais para abrir uma conexão IMAP e encerra a conexão ao terminar. Não há logging intencional de credenciais.

**Importante:** qualquer pessoa que controle o projeto Vercel ou o código implantado pode alterar o backend. Hospede somente em uma conta/repositório sob seu controle. Não use em computadores compartilhados. Ao clicar em “Sair”, as credenciais são descartadas da memória da página.

## Recursos

- Login de uma conta por vez.
- Detecção automática de Gmail e Outlook/Hotmail.
- Lista das últimas 60 mensagens da Caixa de entrada.
- Busca local por remetente e assunto.
- Leitura do conteúdo HTML/texto em iframe isolado.
- Exclusão de mensagem.
- Atualização manual.

## Estrutura

```text
/
├── index.html
├── package.json
├── vercel.json
└── api/
    └── mail.js
```

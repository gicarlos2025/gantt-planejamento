# Gantt: planejamento de projetos

Sistema em HTML, CSS e JavaScript puros (sem build e sem backend). Cada pessoa entra com a própria conta Google e os projetos ficam salvos no Google Drive dela.

## Arquivos

- `index.html`: estrutura da página
- `style.css`: visual (claro e escuro automático)
- `app.js`: tabela, gráfico, login Google e Drive
- `grafgantt.jpg`: imagem de fundo da tela de login

## Como usar

- Entre com sua conta Google para acessar o aplicativo. Ao sair, a tela de login é exibida novamente.
- A tabela funciona como uma planilha: edite tarefa, responsável, início, fim, dias, % feito, dependência e cor.
- **Depende** recebe o número da linha do predecessor. A tarefa é empurrada para depois do fim dele.
- Arraste uma barra para mover e puxe a borda direita para mudar a duração.
- **Dias, Semanas, Meses** muda a escala. **Recolher colunas** ajuda em telas pequenas.
- As alterações são guardadas neste navegador e enviadas ao Drive 1,5 s depois de editar. Se o envio falhar, os dados locais permanecem no navegador.

## Configurar o Google (uma vez)

1. Em https://console.cloud.google.com crie um projeto.
2. **APIs e serviços > Biblioteca:** ative a **Google Drive API**.
3. **Tela de permissão OAuth:** preencha nome e e-mail. Enquanto estiver em modo "Teste", só os e-mails que você adicionar como usuários de teste conseguem entrar. Para liberar a todos, publique o app.
4. **Credenciais > Criar credenciais > ID do cliente OAuth > Aplicativo da Web.**
   Em **Origens JavaScript autorizadas** coloque o endereço do seu site (ex.: `https://gantt.seudominio.com`) e, para testar, `http://localhost:8080`.
5. Copie o ID do cliente para `CLIENT_ID` no início do `app.js`.

O sistema pede só o escopo `drive.file`: ele enxerga apenas os arquivos que ele mesmo criou ou que a pessoa escolheu abrir.
Se o Google não conceder essa permissão, o aplicativo pedirá que você entre novamente e autorize o acesso ao Drive.

## Testar no seu computador

```
cd gantt
python3 -m http.server 8080
```

Abra http://localhost:8080.

## Colocar na internet

Basta servir os arquivos do projeto, incluindo a imagem, por **HTTPS** (o login do Google exige). Serve Netlify, Vercel, GitHub Pages, Cloudflare Pages ou um Nginx comum. Lembre de cadastrar o endereço final nas origens autorizadas.

## Compartilhar projetos entre usuários (opcional)

1. No Google Cloud, ative também a **Google Picker API** e crie uma **chave de API** restrita ao seu domínio.
2. Preencha `API_KEY` e `APP_ID` (número do projeto) no `app.js`.
3. No Drive, compartilhe o arquivo `.gantt.json` com a pessoa (como editora). Ela usa **Abrir do Drive > Escolher outro arquivo do Drive** para abrir.

## Limites desta versão

- Não há edição simultânea em tempo real: vale o último salvamento. Se duas pessoas editarem ao mesmo tempo, uma pode sobrescrever a outra.
- A tela de login não protege dados armazenados neste navegador contra outras pessoas com acesso ao dispositivo.
- A sessão do Google dura cerca de 1 hora; o sistema pede nova autorização sozinho quando expira.
- A dependência é do tipo fim-início, com um predecessor por tarefa.

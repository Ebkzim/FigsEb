<h1 align="center">FigsEb</h1>

<p align="center">
  <a href="https://github.com/Ebkzim/FigsEb/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Ebkzim/FigsEb/ci.yml?branch=main&style=flat-square&label=ci&logo=githubactions&logoColor=white" alt="ci"></a>
  <a href="https://github.com/Ebkzim/FigsEb/actions/workflows/codeql.yml"><img src="https://img.shields.io/github/actions/workflow/status/Ebkzim/FigsEb/codeql.yml?branch=main&style=flat-square&label=codeql&logo=github&logoColor=white" alt="codeql"></a>
  <a href="https://github.com/Ebkzim/FigsEb/releases/latest"><img src="https://img.shields.io/github/v/release/Ebkzim/FigsEb?style=flat-square&color=0A7EA4&label=release" alt="release"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%E2%89%A5%2022.12-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white" alt="node"></a>
  <a href="https://github.com/Ebkzim/FigsEb/blob/main/tsconfig.base.json"><img src="https://img.shields.io/badge/typescript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="typescript"></a>
  <a href="#instalação"><img src="https://img.shields.io/badge/plataformas-linux%20%7C%20macos%20%7C%20windows-555?style=flat-square" alt="plataformas"></a>
</p>

https://github.com/user-attachments/assets/fca7e565-628f-4712-acb6-1d00513f3658

## Instalação

1. Clone o repositório

   ```bash
   git clone https://github.com/Ebkzim/FigsEb.git
   cd FigsEb
   ```

2. Rode o setup, que instala o que faltar (Node.js, ffmpeg e dependências)

   | Sistema | Comando |
   | --- | --- |
   | Linux / macOS | `bash scripts/setup.sh` |
   | Windows | `powershell -ExecutionPolicy Bypass -File scripts\setup.ps1` |

3. Abra o painel

   ```bash
   npm start
   ```

   O painel abre no navegador em `http://localhost:5173`.

## Recursos

| Recurso | Detalhes |
| --- | --- |
| Fontes | Imagem (PNG, JPG, WebP), GIF e vídeo (MP4, MOV, WebM, MKV, TS) de até 10 minutos |
| Recorte | Trecho escolhido sobre miniaturas e forma de onda, com limite de 5 ou 10 segundos |
| Som | Do próprio vídeo, de outro arquivo (áudio ou vídeo), gravado no microfone ou sem som |
| Enquadramento | Recorte quadrado com arraste, pinça e zoom de 1× a 4× |
| Prévia | Reprodução sincronizada e prévia da conversa do WhatsApp com o selo de som |
| Exportação | MP4 (H.264 + AAC), WebM com transparência (VP9 + Opus) e WebP estático até 100 KB |
| Envio | Direto para o seu WhatsApp por QR code ou código de pareamento, com progresso em tempo real |
| Privacidade | Mídia processada localmente; a sessão do WhatsApp fica só na memória e é desconectada após o envio |

## Como usar

1. Rode `npm start` e espere o painel abrir.
2. Solte uma imagem, GIF ou vídeo na tela, ou cole com `ctrl v`.
3. Ajuste o enquadramento arrastando a prévia e, se for vídeo, escolha o trecho.
4. Em **som**, escolha entre o som do vídeo, outro arquivo, uma gravação ou nenhum.
5. Escolha o formato e clique em **gerar figurinha**.
6. Baixe o arquivo ou clique em **enviar para o whatsapp**.
7. No celular, abra **WhatsApp › aparelhos conectados › conectar aparelho** e escaneie o QR code, ou use a aba **número** para conectar com um código.
8. A figurinha chega na conversa com você mesmo. Toque nela e adicione aos favoritos.

## Comandos

| Comando | Função |
| --- | --- |
| `npm start` | Inicia o painel e o servidor de envio e abre o navegador |
| `npm run dev` | Inicia sem abrir o navegador |
| `npm run doctor` | Verifica Node.js, ffmpeg e dependências |
| `npm run check` | Formatação, lint, tipos e testes |

## Aviso

O envio usa o protocolo de aparelhos conectados do WhatsApp por meio de uma biblioteca não oficial. Use com moderação e por sua conta.


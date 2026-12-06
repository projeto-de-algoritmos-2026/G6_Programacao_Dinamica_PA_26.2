# Deploy

O jogo tem duas partes, e cada uma vai para um lugar:

| Parte | Tipo | Onde | Arquivo de configuração |
| :-- | :-- | :-- | :-- |
| `client/` | Site estático (Vite) | **Vercel** (ou Netlify) | [`vercel.json`](../vercel.json) |
| `server/` | Servidor Node.js + WebSocket (Colyseus) | **Render** ou **Fly.io** | [`render.yaml`](../render.yaml), [`fly.toml`](../fly.toml), [`Dockerfile`](../Dockerfile) |

Suba **primeiro o servidor**, porque o cliente precisa saber a URL dele no momento do build.

---

## 1. Servidor

### Opção A: Render (sem Docker)

1. No painel do Render: **New → Blueprint** e selecione este repositório.
2. O Render lê o [`render.yaml`](../render.yaml) e cria o serviço `spritebreach-server`.
3. Quando o deploy terminar, teste: `https://<seu-servico>.onrender.com/health` deve responder `{"ok":true,...}`.

> No plano gratuito o serviço "dorme" depois de ~15 min sem uso, e a primeira conexão pode levar uns 30 s.

### Opção B: Fly.io (Docker)

```bash
fly launch --no-deploy --copy-config   # usa o fly.toml do repositório
fly deploy
```

A região padrão é `gru` (São Paulo). Teste em `https://<app>.fly.dev/health`.

### Opção C: Docker local

```bash
docker build -t spritebreach-server .
docker run -p 2567:2567 spritebreach-server
```

---

## 2. Cliente (Vercel)

1. Na Vercel: **Add New → Project** e importe o repositório (mantenha a raiz `./` como *Root Directory*).
2. As configurações de build vêm do [`vercel.json`](../vercel.json).
3. Em **Settings → Environment Variables**, crie:

   | Nome | Valor |
   | :-- | :-- |
   | `VITE_SERVER_URL` | `wss://<seu-servidor>` (use **`wss://`**, não `ws://`, porque o site é servido via HTTPS) |

4. Faça o deploy. Se mudar a variável depois, é preciso fazer **Redeploy**, porque o Vite embute o valor no build.

---

## Variáveis de ambiente

| Variável | Pacote | Padrão | Descrição |
| :-- | :-- | :-- | :-- |
| `VITE_SERVER_URL` | client | `ws://localhost:2567` | URL WebSocket do servidor Colyseus |
| `PORT` | server | `2567` | Porta HTTP/WebSocket (Render e Fly definem automaticamente) |

Exemplos em [`client/.env.example`](../client/.env.example) e [`server/.env.example`](../server/.env.example).

import http from 'node:http';
import cors from 'cors';
import express from 'express';
import colyseus from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { RaidRoom } from './rooms/RaidRoom.js';

const { Server } = colyseus;

const PORT = Number(process.env.PORT || 2567);

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'spritebreach-server' });
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
  }),
});

gameServer.define('raid', RaidRoom).filterBy(['soloMode']);

httpServer.listen(PORT, () => {
  console.log(`[SPRITEBREACH] Colyseus server listening on ws://localhost:${PORT}`);
});

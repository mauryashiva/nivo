import type { Server } from 'node:http';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { WebSocket, WebSocketServer } from 'ws';
import { SETTINGS, type Settings } from '@/config/environment';
import { type Audience, VersionRepository } from '@/modules/live/live.port';
import { LiveService } from '@/modules/live/live.service';

type Subscription = { audience: Audience; last: string; sent: number };

@Injectable()
export class SocketUpdates implements OnModuleDestroy {
  private readonly sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 1024,
    perMessageDeflate: false,
  });
  private readonly clients = new Map<WebSocket, Subscription>();
  private timer?: NodeJS.Timeout;
  private reading = false;

  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    @Inject(VersionRepository) private readonly versions: VersionRepository,
    @Inject(LiveService) private readonly live: LiveService,
  ) {}

  attach(server: Server) {
    if (this.settings.REALTIME_PROVIDER !== 'websocket') return;
    server.on('upgrade', (req, socket, head) => {
      const origin = req.headers.origin;
      if (req.url !== '/api/live/socket' || !origin || !this.settings.WEB_ORIGINS.includes(origin)) {
        socket.destroy();
        return;
      }
      this.sockets.handleUpgrade(req, socket, head, (ws) => this.accept(ws, origin));
    });
  }

  private accept(ws: WebSocket, origin: string) {
    // The first frame authenticates the subscription. Keep credentials out of URLs and logs.
    const handshake = setTimeout(() => ws.terminate(), 5000);
    const lifetime = setTimeout(() => ws.close(1000), 120000);
    ws.on('error', () => ws.terminate());
    ws.once('close', () => {
      clearTimeout(handshake);
      clearTimeout(lifetime);
      this.clients.delete(ws);
      if (!this.clients.size) {
        clearTimeout(this.timer);
        this.timer = undefined;
      }
    });
    ws.once('message', async (data, binary) => {
      ws.on('message', () => ws.terminate());
      if (binary) return ws.terminate();
      try {
        const audience = await this.live.verify(data.toString(), origin);
        if (ws.readyState !== WebSocket.OPEN) return;
        clearTimeout(handshake);
        this.clients.set(ws, { audience, last: '', sent: 0 });
        if (!this.timer) void this.tick();
      } catch {
        ws.close(1008);
      }
    });
  }

  // No sticky sessions or dedicated database sockets. Every instance reads the
  // same committed revisions, batching all its subscribers into one round trip.
  private async tick() {
    if (this.reading || !this.clients.size) return;
    this.reading = true;
    const batch = Array.from(this.clients);
    try {
      const read = await this.versions.snapshot(batch.map(([, client]) => client.audience));
      const now = Date.now();
      for (const [ws, client] of batch) {
        if (ws.readyState !== WebSocket.OPEN) continue;
        if (ws.bufferedAmount > 4096) {
          ws.terminate();
          continue;
        }
        const next = JSON.stringify(read(client.audience));
        if (next === client.last && now - client.sent < 15000) continue;
        ws.send(next);
        client.last = next;
        client.sent = now;
      }
    } catch {
      Logger.warn('Revision check unavailable. Falling back to HTTP.', 'Live');
      for (const [ws] of batch) ws.close(1013);
    } finally {
      this.reading = false;
      if (this.clients.size)
        this.timer = setTimeout(() => void this.tick(), this.settings.REALTIME_TICK_MS);
    }
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
    for (const ws of this.sockets.clients) ws.terminate();
    this.clients.clear();
    this.sockets.close();
  }
}

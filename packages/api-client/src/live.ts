import type { LiveSnapshot, LiveVersions } from '@nivo/types';

type Options = {
  origin: string | undefined;
  read: (connect: boolean) => Promise<LiveSnapshot>;
  receive: (versions: LiveVersions) => void;
};

const handshakeMs = 8000;
const heartbeatTimeoutMs = 35000;

// A fresh HTTP snapshot closes the gap after every network, deployment or session change.
export function watchVersions({ origin, read, receive }: Options) {
  let generation = 0;
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let pollMs = 5000;
  let retryAt = 0;
  let failures = 0;
  let pollingOnly = false;

  function stop() {
    generation++;
    clearTimeout(timer);
    const previous = socket;
    socket = undefined;
    previous?.close();
  }

  function fallback() {
    stop();
    const delay = Math.min(60000, pollMs * 2 ** Math.min(failures++, 4));
    retryAt = Date.now() + delay + Math.random() * 1000;
    void check();
  }

  function listen(ticket: string) {
    if (!origin) return;
    const ws = new WebSocket(`${origin}/api/live/socket`);
    socket = ws;
    timer = setTimeout(fallback, handshakeMs);
    ws.onopen = () => {
      if (socket === ws) ws.send(ticket);
    };
    ws.onclose = () => {
      if (socket === ws) fallback();
    };
    ws.onerror = () => {
      if (socket === ws) fallback();
    };
    ws.onmessage = (event) => {
      if (socket !== ws) return;
      try {
        const next: LiveVersions = JSON.parse(event.data);
        if (typeof next.catalog !== 'string' || typeof next.methods !== 'string') return fallback();
        clearTimeout(timer);
        timer = setTimeout(fallback, heartbeatTimeoutMs);
        failures = 0;
        receive(next);
      } catch {
        fallback();
      }
    };
  }

  async function check() {
    const current = generation;
    const connect =
      !!origin && !pollingOnly && typeof WebSocket !== 'undefined' && Date.now() >= retryAt;
    try {
      const data = await read(connect);
      if (current !== generation) return;
      pollMs = data.pollMs;
      receive(data.versions);
      if (connect && data.ticket) {
        try {
          listen(data.ticket);
        } catch {
          fallback();
        }
        return;
      }
      if (connect) pollingOnly = true;
    } catch {
      // Retain displayed data during an outage. The next poll retries safely.
      if (current !== generation) return;
    }
    timer = setTimeout(check, pollMs);
  }

  function resume() {
    stop();
    if (!document.hidden && navigator.onLine) void check();
  }
  window.addEventListener('online', resume);
  window.addEventListener('offline', stop);
  document.addEventListener('visibilitychange', resume);
  resume();
  return () => {
    stop();
    window.removeEventListener('online', resume);
    window.removeEventListener('offline', stop);
    document.removeEventListener('visibilitychange', resume);
  };
}

'use client';
import { request, watchVersions } from '@nivo/api-client';
import type { LiveSnapshot, LiveVersions } from '@nivo/types';
import { createContext, useContext, useEffect, useState } from 'react';

export const LiveContext = createContext<LiveVersions | undefined>(undefined);
export function useVersions() {
  return useContext(LiveContext);
}

export function useLiveConnection(surface: 'admin' | 'store', identity: string | undefined) {
  const [state, set] = useState<{ identity: string; versions: LiveVersions }>();
  useEffect(() => {
    if (!identity) return;
    const route = surface === 'admin' ? 'admin/live' : 'live';
    return watchVersions({
      origin: process.env.NEXT_PUBLIC_SOCKET_ORIGIN,
      read: (connect) => request<LiveSnapshot>(connect ? `${route}?connect=1` : route),
      receive: (versions) =>
        set((previous) => {
          if (
            previous?.identity === identity &&
            JSON.stringify(versions) === JSON.stringify(previous.versions)
          )
            return previous;
          return { identity, versions };
        }),
    });
  }, [surface, identity]);
  return state && state.identity === identity ? state.versions : undefined;
}

import type { LiveVersions } from '@nivo/types';

// Scopes are assigned by authenticated HTTP routes, never supplied by subscribers.
export type Audience = 'admin' | 'public' | { customer: string };

export abstract class VersionRepository {
  abstract snapshot(audiences: Audience[]): Promise<(audience: Audience) => LiveVersions>;
}

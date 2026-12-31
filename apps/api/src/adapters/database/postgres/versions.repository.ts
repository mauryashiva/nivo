import type { Database } from '@/adapters/database/postgres/connection';
import type { Audience, VersionRepository } from '@/modules/live/live.port';

export class Versions implements VersionRepository {
  constructor(private readonly db: Database) {}

  // One indexed read per active API instance per tick, regardless of socket count.
  async snapshot(audiences: Audience[]) {
    const topics = new Set(['methods']);
    for (const audience of audiences) {
      if (audience === 'admin') {
        topics.add('orders');
        topics.add('payments');
        topics.add('staff');
      } else if (audience !== 'public') topics.add(audience.customer);
    }
    const rows = await this.db.rows<{ topic: string; revision: string }>(
      `select 'catalog' as topic,version::text as revision from commerce.catalog_version
       union all select topic,revision::text from commerce.live_versions where topic=any($1::text[])`,
      [[...topics]],
    );
    const revisions = new Map(rows.map(({ topic, revision }) => [topic, revision]));
    const read = (topic: string) => revisions.get(topic) ?? '0';
    const common = { catalog: read('catalog'), methods: read('methods') };
    return (audience: Audience) => {
      if (audience === 'public') return common;
      if (audience === 'admin')
        return {
          ...common,
          orders: read('orders'),
          payments: read('payments'),
          staff: read('staff'),
        };
      return { ...common, orders: read(audience.customer) };
    };
  }
}

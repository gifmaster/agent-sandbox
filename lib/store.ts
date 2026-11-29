import { Redis } from '@upstash/redis';
import type { SimEvent, WorldState } from './types';

/**
 * State lives in Upstash Redis on Vercel (serverless functions share nothing in memory).
 * Locally, with no Redis configured, it falls back to process memory.
 */
export interface Store {
  kind: 'redis' | 'memory';
  load(): Promise<WorldState | null>;
  save(state: WorldState): Promise<void>;
  pushEvents(events: SimEvent[]): Promise<void>;
  events(since: number): Promise<SimEvent[]>;
  clearEvents(): Promise<void>;
  lock(): Promise<boolean>;
  unlock(): Promise<void>;
}

const MAX_EVENTS = 600;
const K = { state: 'sandbox:state', events: 'sandbox:events', lock: 'sandbox:lock' };

function redisStore(redis: Redis): Store {
  return {
    kind: 'redis',
    async load() {
      return ((await redis.get<WorldState>(K.state)) as WorldState | null) ?? null;
    },
    async save(state) {
      await redis.set(K.state, state);
    },
    async pushEvents(events) {
      if (!events.length) return;
      await redis.rpush(K.events, ...events.map((e) => JSON.stringify(e)));
      await redis.ltrim(K.events, -MAX_EVENTS, -1);
    },
    async events(since) {
      const raw = await redis.lrange<string | SimEvent>(K.events, 0, -1);
      return raw
        .map((r) => (typeof r === 'string' ? (JSON.parse(r) as SimEvent) : r))
        .filter((e) => e.seq > since);
    },
    async clearEvents() {
      await redis.del(K.events);
    },
    async lock() {
      return (await redis.set(K.lock, '1', { nx: true, ex: 280 })) === 'OK';
    },
    async unlock() {
      await redis.del(K.lock);
    },
  };
}

type Mem = { state: WorldState | null; events: SimEvent[]; locked: boolean };
const g = globalThis as unknown as { __sandbox?: Mem };

function memoryStore(): Store {
  const m = (g.__sandbox ??= { state: null, events: [], locked: false });
  return {
    kind: 'memory',
    async load() {
      return m.state ? structuredClone(m.state) : null;
    },
    async save(state) {
      m.state = structuredClone(state);
    },
    async pushEvents(events) {
      m.events.push(...events);
      m.events = m.events.slice(-MAX_EVENTS);
    },
    async events(since) {
      return m.events.filter((e) => e.seq > since);
    },
    async clearEvents() {
      m.events = [];
    },
    async lock() {
      if (m.locked) return false;
      m.locked = true;
      return true;
    },
    async unlock() {
      m.locked = false;
    },
  };
}

export function getStore(): Store {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return redisStore(new Redis({ url, token }));
  return memoryStore();
}

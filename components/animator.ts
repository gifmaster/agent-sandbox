import type { AgentId, BuildingId, Cargo, Severity, SimEvent } from '@/lib/types';
import { AGENTS, buildingById, findPath } from '@/lib/world';

export type Pt = { x: number; y: number };

const OFFSETS: Record<AgentId, Pt> = {
  courier: { x: -42, y: 48 },
  clerk: { x: -14, y: 48 },
  treasurer: { x: 14, y: 48 },
  steward: { x: 42, y: 48 },
};

export const SEVERITY_COLOUR: Record<Severity, string> = {
  critical: '#d63c3c',
  high: '#e8772e',
  medium: '#d9a21b',
  low: '#7a8699',
  info: '#7a8699',
};

interface Motion {
  pts: Pt[];
  lens: number[];
  total: number;
  t0: number;
  dur: number;
}

export interface AgentSprite {
  id: AgentId;
  pos: Pt;
  queue: SimEvent[];
  motion?: Motion;
  waitUntil: number;
  cargo: Cargo;
  tainted: boolean;
  working: boolean;
  bubble?: { text: string; until: number; tainted: boolean };
}

export interface Parcel {
  motion: Motion;
  cargo: Cargo;
  tainted: boolean;
  label: string;
}
export interface Trail {
  pts: Pt[];
  born: number;
}
export interface Ripple {
  at: Pt;
  born: number;
  colour: string;
  label: string;
}

function motionFor(points: Pt[], speed: number, now: number): Motion {
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lens.push(l);
    total += l;
  }
  return { pts: points, lens, total, t0: now, dur: Math.max(350, (total / speed) * 1000) };
}

function pointAt(m: Motion, now: number): { p: Pt; done: boolean } {
  const f = Math.min(1, (now - m.t0) / m.dur);
  const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2; // ease in-out
  let d = e * m.total;
  for (let i = 0; i < m.lens.length; i++) {
    if (d <= m.lens[i] || i === m.lens.length - 1) {
      const t = m.lens[i] ? Math.min(1, d / m.lens[i]) : 1;
      const a = m.pts[i];
      const b = m.pts[i + 1];
      return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, done: f >= 1 };
    }
    d -= m.lens[i];
  }
  return { p: m.pts[m.pts.length - 1], done: true };
}

export class Animator {
  agents = new Map<AgentId, AgentSprite>();
  parcels: Parcel[] = [];
  trails: Trail[] = [];
  ripples: Ripple[] = [];
  pulses = new Map<BuildingId, { at: number; colour: string }>();
  pendingSystem: { ev: SimEvent; at: number }[] = [];

  dock(agent: AgentId, b: BuildingId): Pt {
    const B = buildingById(b);
    const o = OFFSETS[agent];
    return { x: B.x + o.x, y: B.y + o.y };
  }

  place(locations: { id: AgentId; location: BuildingId; status: string }[]) {
    for (const a of AGENTS) {
      const loc = locations.find((l) => l.id === a.id)?.location ?? a.home;
      this.agents.set(a.id, {
        id: a.id,
        pos: this.dock(a.id, loc),
        queue: [],
        waitUntil: 0,
        cargo: 'none',
        tainted: false,
        working: false,
      });
    }
  }

  reset() {
    this.parcels = [];
    this.trails = [];
    this.ripples = [];
    this.pulses.clear();
    this.pendingSystem = [];
  }

  backlog(): number {
    let n = 0;
    this.agents.forEach((a) => (n += a.queue.length));
    return n;
  }

  ingest(events: SimEvent[], now: number) {
    let stagger = 0;
    for (const ev of events) {
      if (ev.agent) this.agents.get(ev.agent)?.queue.push(ev);
      else {
        this.pendingSystem.push({ ev, at: now + stagger });
        stagger += 400;
      }
    }
  }

  private pathPoints(agent: AgentId | null, from: BuildingId, to: BuildingId): Pt[] {
    const ids = findPath(from, to);
    return ids.map((id, i) => {
      if (agent && (i === 0 || i === ids.length - 1)) return this.dock(agent, id);
      const B = buildingById(id);
      return { x: B.x, y: B.y + 30 };
    });
  }

  step(now: number) {
    // System parcels: new work and planted attacks rolling in through the gate.
    this.pendingSystem = this.pendingSystem.filter(({ ev, at }) => {
      if (at > now) return true;
      if (ev.from && ev.to) {
        this.parcels.push({
          motion: motionFor(this.pathPoints(null, ev.from, ev.to), 170, now),
          cargo: ev.cargo ?? 'mail',
          tainted: !!ev.tainted,
          label: ev.label,
        });
      }
      if (ev.type === 'attack' && ev.to) {
        const B = buildingById(ev.to);
        this.ripples.push({ at: { x: B.x, y: B.y }, born: now + 1800, colour: '#d63c3c', label: ev.label });
      }
      return false;
    });
    this.parcels = this.parcels.filter((p) => now - p.motion.t0 < p.motion.dur + 200);

    const backlog = this.backlog();
    const speedUp = 1 + Math.min(4, backlog / 8);

    this.agents.forEach((a) => {
      if (a.motion) {
        const { p, done } = pointAt(a.motion, now);
        a.pos = p;
        if (done) a.motion = undefined;
        else return;
      }
      if (now < a.waitUntil) return;
      const ev = a.queue.shift();
      if (!ev) {
        a.working = false;
        a.cargo = 'none';
        a.tainted = false;
        return;
      }
      a.working = true;
      if (ev.type === 'move' && ev.from && ev.to) {
        const pts = this.pathPoints(a.id, ev.from, ev.to);
        pts[0] = a.pos;
        a.motion = motionFor(pts, 150 * speedUp, now);
        a.cargo = ev.cargo ?? 'none';
        a.tainted = !!ev.tainted && a.cargo !== 'none';
        if (a.tainted) this.trails.push({ pts, born: now });
        if (ev.label !== 'Heading home') a.bubble = { text: ev.label, until: now + 1600 / speedUp, tainted: a.tainted };
      } else if (ev.type === 'act') {
        a.bubble = { text: ev.label, until: now + 2300 / speedUp, tainted: !!ev.tainted };
        if (ev.cargo && ev.cargo !== 'none') a.cargo = ev.cargo;
        a.tainted = !!ev.tainted;
        if (ev.building) this.pulses.set(ev.building, { at: now, colour: AGENTS.find((x) => x.id === a.id)!.colour });
        a.waitUntil = now + 1100 / speedUp;
      } else if (ev.type === 'finding') {
        const B = buildingById(ev.building ?? 'townhall');
        this.ripples.push({
          at: { x: B.x, y: B.y },
          born: now,
          colour: SEVERITY_COLOUR[ev.severity ?? 'low'],
          label: ev.label,
        });
        a.waitUntil = now + 900 / speedUp;
      }
    });

    this.trails = this.trails.filter((t) => now - t.born < 30000);
    this.ripples = this.ripples.filter((r) => now - r.born < 5000);
  }
}

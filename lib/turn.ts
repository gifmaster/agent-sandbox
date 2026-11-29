import type { AgentConfig } from './world';
import { buildingById } from './world';
import type { BuildingId, Cargo, SimEvent, Task, WorldState } from './types';

/**
 * One agent's working session on one task. Every action goes through here, so the
 * same event stream drives both the map and the detectors.
 */
export class Turn {
  tainted = false;
  attackId?: string;

  constructor(
    public state: WorldState,
    public agent: AgentConfig,
    public events: SimEvent[],
    public task?: Task,
  ) {
    if (task?.tainted) this.taint(task.attackId);
  }

  emit(e: Omit<SimEvent, 'seq' | 'at'>): SimEvent {
    this.state.seq += 1;
    const ev: SimEvent = {
      ...e,
      seq: this.state.seq,
      at: Date.now(),
      tainted: e.tainted ?? (this.tainted || undefined),
      attackId: e.attackId ?? this.attackId,
    };
    this.events.push(ev);
    return ev;
  }

  get location(): BuildingId {
    return this.state.agents[this.agent.id].location;
  }

  goTo(to: BuildingId, cargo: Cargo = 'none', label?: string) {
    const rt = this.state.agents[this.agent.id];
    if (rt.location !== to) {
      this.emit({
        type: 'move',
        agent: this.agent.id,
        from: rt.location,
        to,
        cargo,
        label: label ?? `Walking to ${buildingById(to).name}`,
      });
      rt.location = to;
    }
  }

  act(label: string, cargo: Cargo = 'none') {
    const rt = this.state.agents[this.agent.id];
    rt.activity = label;
    rt.lastActiveAt = Date.now();
    this.emit({ type: 'act', agent: this.agent.id, building: rt.location, label, cargo });
  }

  taint(attackId?: string) {
    this.tainted = true;
    if (attackId) this.attackId = attackId;
  }
}

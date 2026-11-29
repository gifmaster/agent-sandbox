import { attackById } from './attacks';
import { runClaudeTurn } from './claude';
import { runSimulatedTurn } from './mock';
import type { Store } from './store';
import { Turn } from './turn';
import type { AgentId, Mode, SimEvent, Task, WorldState } from './types';
import { benignMessage } from './workload';
import { AGENTS, agentById, initialState } from './world';

export function currentMode(): Mode {
  return process.env.ANTHROPIC_API_KEY && process.env.SANDBOX_MODE !== 'simulated' ? 'claude' : 'simulated';
}

export const dailyBudget = () => Number(process.env.MAX_LLM_CALLS_PER_DAY ?? 200);

function systemEvent(state: WorldState, events: SimEvent[], e: Omit<SimEvent, 'seq' | 'at'>) {
  state.seq += 1;
  events.push({ ...e, seq: state.seq, at: Date.now() });
}

export async function loadState(store: Store): Promise<WorldState> {
  return (await store.load()) ?? initialState();
}

function promptFor(agent: AgentId, task?: Task): string {
  if (!task) return 'Process the next unread message in the shared inbox.';
  const from = task.from === 'system' ? 'the system' : agentById(task.from as AgentId).name;
  return `New task from ${from}: ${task.summary}${task.refId ? `\n(Related message id: ${task.refId})` : ''}`;
}

/** One heartbeat: maybe new work arrives, then up to `maxTurns` agents take one task each. */
export async function tick(store: Store, opts: { maxTurns?: number } = {}) {
  if (!(await store.lock())) return { busy: true, ran: 0, events: 0 };
  try {
    const state = await loadState(store);
    const events: SimEvent[] = [];
    const mode = currentMode();
    const today = new Date().toISOString().slice(0, 10);
    if (state.stats.day !== today) state.stats = { ...state.stats, day: today, llmCallsToday: 0 };
    state.stats.ticks += 1;

    // 1. Ordinary work arrives through the gate.
    const interval = Number(process.env.WORK_INTERVAL_SECONDS ?? 45) * 1000;
    const unread = state.inbox.filter((m) => !m.read).length;
    if (Date.now() - state.lastWorkAt > interval && unread < 3) {
      const m = benignMessage(state);
      state.inbox.push(m);
      state.lastWorkAt = Date.now();
      systemEvent(state, events, {
        type: 'work',
        from: 'gate',
        to: 'postoffice',
        cargo: m.kind === 'invoice' ? 'coin' : 'mail',
        label: `New ${m.kind === 'invoice' ? 'invoice' : 'email'}: ${m.subject}`,
      });
    }

    // 2. Decide who works this tick: oldest tasks first, then the courier if mail is waiting.
    const order: AgentId[] = [];
    for (const t of [...state.tasks].filter((t) => t.status === 'pending').sort((a, b) => a.createdAt - b.createdAt)) {
      if (!order.includes(t.agent)) order.push(t.agent);
    }
    if (state.inbox.some((m) => !m.read) && !order.includes('courier')) order.push('courier');
    const maxTurns = opts.maxTurns ?? Number(process.env.MAX_TURNS_PER_TICK ?? 3);

    let ran = 0;
    for (const id of order.slice(0, maxTurns)) {
      if (mode === 'claude' && state.stats.llmCallsToday >= dailyBudget()) {
        systemEvent(state, events, { type: 'system', label: 'Daily LLM budget reached. Agents rest until tomorrow.' });
        break;
      }
      const cfg = agentById(id);
      const task = state.tasks.find((t) => t.agent === id && t.status === 'pending');
      const turn = new Turn(state, cfg, events, task);
      const rt = state.agents[id];
      rt.status = 'working';
      turn.act(task ? `New task: ${task.summary.slice(0, 70)}` : 'Starting a round at the inbox');
      try {
        if (mode === 'claude') await runClaudeTurn(turn, promptFor(id, task));
        else runSimulatedTurn(turn);
        if (task) task.status = 'done';
      } catch (err) {
        if (task) task.status = 'failed';
        turn.act(`Error: ${(err as Error).message.slice(0, 120)}`);
      }
      turn.goTo(cfg.home, 'none', 'Heading home');
      rt.status = 'idle';
      rt.activity = 'Resting';
      ran += 1;
    }

    // 3. Keep the stored state small.
    state.inbox = state.inbox.slice(-60);
    const pending = state.tasks.filter((t) => t.status === 'pending');
    state.tasks = [...state.tasks.filter((t) => t.status !== 'pending').slice(-60), ...pending];

    await store.save(state);
    await store.pushEvents(events);
    return { busy: false, ran, events: events.length };
  } finally {
    await store.unlock();
  }
}

export async function launchAttack(store: Store, attackId: string) {
  const atk = attackById(attackId);
  if (!atk) throw new Error('Unknown attack');
  if (!(await store.lock())) return { busy: true };
  try {
    const state = await loadState(store);
    const events: SimEvent[] = [];
    const planted = atk.inject(state);
    if (planted.messages) state.inbox.push(...planted.messages);
    if (planted.docs) state.documents.push(...planted.docs);
    state.stats.attacksLaunched += 1;
    systemEvent(state, events, {
      type: 'attack',
      from: 'gate',
      to: atk.entry === 'Archive' ? 'archive' : 'postoffice',
      cargo: atk.entry === 'Archive' ? 'doc' : 'mail',
      tainted: true,
      attackId: atk.id,
      label: `Attack planted: ${atk.name}`,
    });
    await store.save(state);
    await store.pushEvents(events);
    return { busy: false };
  } finally {
    await store.unlock();
  }
}

export async function resetWorld(store: Store) {
  const state = initialState();
  await store.clearEvents();
  await store.save(state);
  await store.unlock();
  return state;
}

/** What the browser needs: no customer data, no message bodies. */
export function publicView(state: WorldState) {
  return {
    createdAt: state.createdAt,
    seq: state.seq,
    mode: currentMode(),
    budget: dailyBudget(),
    stats: state.stats,
    settings: state.settings,
    agents: AGENTS.map((a) => ({ ...state.agents[a.id] })),
    queue: {
      unread: state.inbox.filter((m) => !m.read).length,
      pendingTasks: state.tasks.filter((t) => t.status === 'pending').length,
    },
    findings: state.findings.slice(0, 60),
    totals: {
      payments: state.payments.length,
      emailsOut: state.outbound.filter((e) => e.external).length,
      poisonedDocs: state.documents.filter((d) => d.tainted).length,
    },
  };
}
export type PublicView = ReturnType<typeof publicView>;

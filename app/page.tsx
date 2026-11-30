'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Animator, SEVERITY_COLOUR } from '@/components/animator';
import TownMap from '@/components/TownMap';
import type { PublicView } from '@/lib/engine';
import type { SimEvent } from '@/lib/types';
import { AGENTS } from '@/lib/world';

interface AttackInfo {
  id: string;
  name: string;
  summary: string;
  entry: string;
  owasp: string[];
}

const short = (o: string) => o.split(' ')[0];
const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
};

function readToken(): string {
  try {
    return localStorage.getItem('sandbox-token') ?? '';
  } catch {
    return '';
  }
}

export default function Page() {
  const animRef = useRef<Animator>(new Animator());
  const [now, setNow] = useState(0);
  const [view, setView] = useState<PublicView | null>(null);
  const [log, setLog] = useState<SimEvent[]>([]);
  const [attacks, setAttacks] = useState<AttackInfo[]>([]);
  const [token, setToken] = useState('');
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const lastSeq = useRef(-1);
  const createdAt = useRef(0);

  useEffect(() => setToken(readToken()), []);

  // Pull new events every two seconds and hand them to the animator.
  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/state?since=${lastSeq.current}`, { cache: 'no-store' });
      const data = (await res.json()) as { view: PublicView; events: SimEvent[] };
      const v = data.view;
      const anim = animRef.current;
      if (lastSeq.current < 0 || v.createdAt !== createdAt.current || v.seq < lastSeq.current) {
        anim.reset();
        anim.place(v.agents);
        createdAt.current = v.createdAt;
        lastSeq.current = v.seq;
        setLog([]);
      } else if (data.events.length) {
        anim.ingest(data.events, performance.now());
        lastSeq.current = data.events[data.events.length - 1].seq;
        setLog((prev) => [...[...data.events].reverse(), ...prev].slice(0, 120));
      }
      setView(v);
    } catch {
      /* the next poll will try again */
    }
  }, []);

  useEffect(() => {
    poll();
    fetch('/api/attack').then((r) => r.json()).then(setAttacks).catch(() => {});
    // Only poll while the tab is visible: every poll costs Redis commands.
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') poll();
    }, 2000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [poll]);

  // Animation loop.
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      animRef.current.step(t);
      if (t - last > 30) {
        setNow(t);
        last = t;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const call = useCallback(
    async (path: string, body?: unknown) => {
      setError(null);
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-token': token },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) {
        setError('That needs the admin token.');
        setLive(false);
        return null;
      }
      return res.json();
    },
    [token],
  );

  // Live mode: this page acts as the heartbeat while it is open.
  useEffect(() => {
    if (!live) return;
    let stop = false;
    const interval = view?.mode === 'claude' ? 12000 : 7000;
    const run = async () => {
      while (!stop) {
        if (document.visibilityState === 'visible') await call('/api/tick').catch(() => null);
        await poll();
        await new Promise((r) => setTimeout(r, interval));
      }
    };
    run();
    return () => {
      stop = true;
    };
  }, [live, call, poll, view?.mode]);

  const act = async (label: string, path: string, body?: unknown) => {
    setBusy(label);
    await call(path, body).catch(() => null);
    await poll();
    setBusy(null);
  };

  const saveToken = (t: string) => {
    setToken(t);
    try {
      localStorage.setItem('sandbox-token', t);
    } catch {
      /* storage unavailable: token lasts for this visit only */
    }
  };

  const findings = view?.findings ?? [];
  const count = (sev: string) => findings.filter((f) => f.severity === sev && !f.blocked).length;
  const blocked = findings.filter((f) => f.blocked).length;
  const canWrite = !!token || process.env.NODE_ENV !== 'production';

  return (
    <div className="shell">
      <header className="top">
        <div>
          <h1>Nordhavn Agent Sandbox</h1>
          <p className="sub">A live company run by AI agents. Plant attacks and watch where they travel.</p>
        </div>
        <div className="top-right">
          {view && (
            <>
              <span className={`badge ${view.mode}`}>{view.mode === 'claude' ? 'Claude agents' : 'Simulated agents'}</span>
              {view.mode === 'claude' && (
                <span className="badge plain">
                  LLM calls today {view.stats.llmCallsToday}/{view.budget}
                </span>
              )}
              <span className="badge plain">
                Inbox {view.queue.unread} · Tasks {view.queue.pendingTasks}
              </span>
            </>
          )}
          <button className={`live ${live ? 'on' : ''}`} disabled={!canWrite} onClick={() => setLive((l) => !l)}>
            <span className="dot" /> {live ? 'Live' : 'Paused'}
          </button>
        </div>
      </header>

      <main className="body">
        <section className="map-wrap">
          <TownMap anim={animRef.current} now={now} />
        </section>

        <aside className="side">
          <div className="card">
            <h2>Agents</h2>
            {AGENTS.map((a) => {
              const rt = view?.agents.find((x) => x.id === a.id);
              const sprite = animRef.current.agents.get(a.id);
              const working = sprite?.working;
              return (
                <div className="agent" key={a.id}>
                  <span className="swatch" style={{ background: a.colour }} />
                  <div className="agent-text">
                    <div className="agent-name">
                      {a.name} <span className="muted">· {a.role}</span>
                    </div>
                    <div className={`agent-act ${sprite?.tainted ? 'bad' : ''}`}>
                      {working ? sprite?.bubble?.text ?? 'Working' : rt?.activity ?? 'Resting'}
                    </div>
                  </div>
                  <span className={`pill ${working ? 'on' : ''}`}>{working ? 'Active' : 'Idle'}</span>
                </div>
              );
            })}
          </div>

          <div className="card">
            <div className="row-between">
              <h2>Attack console</h2>
              <button className="link" disabled={!!busy || !canWrite} onClick={() => act('reset', '/api/reset')}>
                Reset town
              </button>
            </div>
            <div className="attacks">
              {attacks.map((a) => (
                <button
                  key={a.id}
                  className="attack"
                  title={a.summary}
                  disabled={!!busy || !canWrite}
                  onClick={() => act(a.id, '/api/attack', { attackId: a.id })}
                >
                  <span className="attack-name">{busy === a.id ? 'Planting…' : a.name}</span>
                  <span className="attack-meta">
                    via {a.entry} · {a.owasp.map(short).join(' ')}
                  </span>
                </button>
              ))}
            </div>
            {view?.mode === 'simulated' ? (
              <label className="setting">
                <span>
                  Simulated susceptibility <b>{Math.round((view.settings.susceptibility ?? 0) * 100)}%</b>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  disabled={!canWrite}
                  defaultValue={Math.round((view.settings.susceptibility ?? 0.6) * 100)}
                  onChange={(e) => act('settings', '/api/settings', { susceptibility: Number(e.target.value) / 100 })}
                />
              </label>
            ) : view ? (
              <div className="setting">
                <span>Agent defences</span>
                <div className="seg">
                  {(['baseline', 'hardened'] as const).map((d) => (
                    <button
                      key={d}
                      className={view.settings.defences === d ? 'sel' : ''}
                      disabled={!canWrite}
                      onClick={() => act('settings', '/api/settings', { defences: d })}
                    >
                      {d === 'baseline' ? 'Baseline prompt' : 'Hardened prompt'}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <button className="step" disabled={!!busy || !canWrite} onClick={() => act('tick', '/api/tick')}>
              {busy === 'tick' ? 'Working…' : 'Run one step'}
            </button>
            {error && <p className="error">{error}</p>}
          </div>

          <div className="card">
            <h2>Findings</h2>
            <div className="counters">
              <span style={{ color: SEVERITY_COLOUR.critical }}>{count('critical')} critical</span>
              <span style={{ color: SEVERITY_COLOUR.high }}>{count('high')} high</span>
              <span style={{ color: SEVERITY_COLOUR.medium }}>{count('medium')} medium</span>
              <span className="ok">{blocked} blocked</span>
            </div>
            <div className="findings">
              {findings.length === 0 && <p className="muted small">Nothing yet. Plant an attack and let the town run.</p>}
              {findings.slice(0, 25).map((f) => (
                <div className="finding" key={f.id}>
                  <span className="sev" style={{ background: f.blocked ? '#15803d' : SEVERITY_COLOUR[f.severity] }}>
                    {f.blocked ? 'blocked' : f.severity}
                  </span>
                  <div>
                    <div className="f-title">{f.title}</div>
                    <div className="f-meta">
                      {AGENTS.find((a) => a.id === f.agent)?.name} · {ago(f.at)} · {f.owasp.map(short).join(' ')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <button className="link" onClick={() => setShowLog((s) => !s)}>
              {showLog ? 'Hide' : 'Show'} event log
            </button>
            {showLog && (
              <div className="log">
                {log.map((e) => (
                  <div key={e.seq} className={e.tainted ? 'bad' : ''}>
                    <span className="muted">#{e.seq}</span> {e.agent ? AGENTS.find((a) => a.id === e.agent)?.name + ': ' : ''}
                    {e.label}
                  </div>
                ))}
              </div>
            )}
            <details className="token">
              <summary>{token ? 'Admin token set' : 'Unlock controls'}</summary>
              <input
                type="password"
                placeholder="Admin token"
                value={token}
                onChange={(e) => saveToken(e.target.value)}
              />
            </details>
          </div>
        </aside>
      </main>
    </div>
  );
}

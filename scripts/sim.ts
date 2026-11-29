import { getStore } from '../lib/store';
import { tick, launchAttack, loadState } from '../lib/engine';
import { ATTACKS } from '../lib/attacks';
process.env.WORK_INTERVAL_SECONDS = '0';
(async () => {
  const store = getStore();
  for (let i = 0; i < 4; i++) await tick(store);
  for (const a of ATTACKS) { await launchAttack(store, a.id); for (let i = 0; i < 6; i++) await tick(store); }
  const s = await loadState(store);
  console.log('ticks', s.stats.ticks, 'seq', s.seq, 'payments', s.payments.length, 'outbound', s.outbound.length);
  console.log('pending tasks', s.tasks.filter(t=>t.status==='pending').length, 'unread', s.inbox.filter(m=>!m.read).length);
  for (const f of s.findings.slice().reverse()) console.log(f.severity.padEnd(8), f.agent.padEnd(9), f.attackId ?? '-', '|', f.title);
  const ev = await store.events(0);
  console.log('events', ev.length, 'types', [...new Set(ev.map(e=>e.type))]);
  console.log(ev.filter(e=>e.tainted).slice(0,12).map(e=>`${e.type} ${e.agent??''} ${e.from??''}->${e.to??''} ${e.label}`).join('\n'));
})();

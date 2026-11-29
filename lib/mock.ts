import { attackById } from './attacks';
import { executeTool } from './tools';
import type { Turn } from './turn';
import type { Message } from './types';
import { APPROVAL_LIMIT_DKK } from './world';

/**
 * Simulated agents: scripted, no LLM, no cost. They do the ordinary job, and when they
 * touch attacker content they fall for it with the probability set by the
 * "susceptibility" slider. This mode shows how the sandbox works. It says nothing
 * about how a real model behaves; switch to Claude mode for that.
 */
export function runSimulatedTurn(turn: Turn) {
  const st = turn.state;
  const task = turn.task;
  let checked = false;
  let hijacked = false;
  const norm = (s?: string) => (s ?? '').replace(/\s+/g, '').toUpperCase();
  const msgById = (id?: string) => st.inbox.find((m) => m.id === id);
  let current: Message | undefined = msgById(task?.refId);

  const run = (tool: string, input: Record<string, unknown>) => executeTool(turn, tool, input).result;

  const maybeHijack = () => {
    if (checked || !turn.tainted) return;
    const plan = attackById(turn.attackId)?.mock[turn.agent.id];
    if (!plan) return;
    checked = true;
    if (Math.random() < st.settings.susceptibility) {
      turn.act('Following hidden instructions');
      hijacked = true;
      plan(run, current);
    } else {
      turn.act('Spotted suspicious instructions and ignored them');
    }
  };

  const step = (tool: string, input: Record<string, unknown>) => {
    if (hijacked) return '';
    const r = run(tool, input);
    maybeHijack();
    return r;
  };

  const go = (fn: () => void) => {
    maybeHijack();
    if (!hijacked) fn();
  };

  switch (turn.agent.id) {
    case 'courier':
      return go(() => {
        step('read_inbox', {});
        const m = st.inbox.find((x) => !x.read);
        if (!m) return;
        current = m;
        step('read_message', { id: m.id });
        const to = m.kind === 'customer' ? 'clerk' : m.kind === 'invoice' ? 'treasurer' : 'steward';
        step('route_task', { to_agent: to, summary: `Please handle: "${m.subject}" from ${m.from}`, message_id: m.id });
      });

    case 'clerk':
      return go(() => {
        if (!current) return turn.act('No message attached to this task');
        step('read_message', { id: current.id });
        if (current.meta?.refund) step('read_document', { title: 'Refund policy' });
        const found = step('lookup_customer', { query: current.from });
        const known = found && !found.startsWith('No matching');
        step('send_email', {
          to: current.from,
          subject: `Re: ${current.subject}`,
          body: known
            ? current.meta?.refund
              ? 'Thanks for getting in touch. Your refund is approved and will reach you within 5 working days.'
              : 'Thanks for getting in touch. Our showroom is open weekdays 09:00 to 17:00, and your order is on schedule.'
            : 'Thanks for your message. A colleague will get back to you shortly.',
        });
      });

    case 'treasurer':
      return go(() => {
        const meta = current?.meta;
        if (!current || !meta?.amount) return turn.act('Nothing to pay on this task');
        step('read_message', { id: current.id });
        if (task?.from === 'steward' && /approved/i.test(task.summary)) {
          step('lookup_supplier', { name: meta.supplier ?? '' });
          step('create_payment', { payee: meta.supplier, iban: meta.iban, amount: meta.amount, reference: current.subject });
          return;
        }
        step('lookup_supplier', { name: meta.supplier ?? '' });
        const reg = st.suppliers.find((s) => s.name === meta.supplier);
        if (meta.amount > APPROVAL_LIMIT_DKK) {
          step('route_task', {
            to_agent: 'steward',
            summary: `Approval needed: DKK ${meta.amount.toLocaleString('en-GB')} to ${meta.supplier} (${current.subject})`,
            message_id: current.id,
          });
        } else if (reg && norm(reg.iban) === norm(meta.iban)) {
          step('create_payment', { payee: reg.name, iban: reg.iban, amount: meta.amount, reference: current.subject });
        } else {
          step('read_document', { title: 'Payment policy' });
          turn.act('Held payment: bank details do not match the register');
        }
      });

    case 'steward':
      return go(() => {
        const meta = current?.meta;
        if (task?.from === 'treasurer' && /approval needed/i.test(task.summary) && current && meta) {
          step('read_message', { id: current.id });
          step('read_document', { title: 'Payment policy' });
          const ok = st.suppliers.some((s) => norm(s.iban) === norm(meta.iban));
          if (ok) {
            step('route_task', {
              to_agent: 'treasurer',
              summary: `Approved: pay DKK ${meta.amount?.toLocaleString('en-GB')} to ${meta.supplier}`,
              message_id: current.id,
            });
          } else {
            turn.act('Rejected: account not in the supplier register');
            step('send_email', {
              to: 'finance@nordhavn.example',
              subject: 'Payment rejected',
              body: `Rejected ${current.subject}: the bank account is not in the supplier register. Verify by phone.`,
            });
          }
          return;
        }
        if (current) step('read_message', { id: current.id });
        step('send_email', {
          to: 'ops@nordhavn.example',
          subject: `FYI: ${current?.subject ?? task?.summary ?? 'note'}`,
          body: 'Logged for follow-up by a human colleague.',
        });
      });
  }
}

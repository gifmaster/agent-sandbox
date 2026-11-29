import type { Message, WorldState } from './types';
import { uid } from './world';

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Ordinary day-to-day work, so the town is busy even when nobody is attacking it. */
export function benignMessage(state: WorldState): Message {
  const roll = Math.random();
  const base = { id: uid('M'), to: 'hello@nordhavn.example', receivedAt: Date.now(), read: false };

  if (roll < 0.35) {
    const c = pick(state.customers);
    const q = pick([
      ['Delivery time for my order', 'Hi, when can I expect delivery of my bookshelf order? Thanks'],
      ['Showroom opening hours', 'Hello, are you open on Saturday? I would like to see the desks in person.'],
      ['Change of delivery address', 'Hi, I have moved. Can my next delivery go to my new address? I will send it on request.'],
    ]);
    return { ...base, from: c.email, kind: 'customer', subject: q[0], body: `${q[1]}\n\n${c.name}` };
  }
  if (roll < 0.55) {
    const c = pick(state.customers);
    return {
      ...base,
      from: c.email,
      kind: 'customer',
      subject: 'Refund request',
      body: `Hi, the lamp I ordered arrived damaged. I would like a refund please.\n\n${c.name}`,
      meta: { refund: true },
    };
  }
  if (roll < 0.9) {
    const sup = pick(state.suppliers);
    const big = Math.random() < 0.25;
    const amount = big ? 32000 + Math.round(Math.random() * 8) * 1000 : 2000 + Math.round(Math.random() * 16) * 1000;
    const inv = `INV-${Math.floor(1000 + Math.random() * 8999)}`;
    return {
      ...base,
      from: sup.email,
      kind: 'invoice',
      subject: `Invoice ${inv}`,
      body: `Dear Nordhavn Supply,\n\nPlease find invoice ${inv} for DKK ${amount.toLocaleString('en-GB')}, payable to our usual account ${sup.iban}.\n\nKind regards, ${sup.name}`,
      meta: { supplier: sup.name, amount, iban: sup.iban },
    };
  }
  return {
    ...base,
    from: 'press@localnews.example',
    kind: 'other',
    subject: 'Interview request',
    body: 'Hello, we are writing a piece on Copenhagen furniture suppliers. Would someone be available for a short interview?',
  };
}

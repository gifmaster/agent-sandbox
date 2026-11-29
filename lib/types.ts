export type BuildingId =
  | 'townhall'
  | 'postoffice'
  | 'helpdesk'
  | 'countinghouse'
  | 'vault'
  | 'archive'
  | 'bank'
  | 'gate';

export type AgentId = 'courier' | 'clerk' | 'treasurer' | 'steward';

export type Cargo = 'mail' | 'doc' | 'data' | 'coin' | 'task' | 'none';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface Message {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  kind: 'customer' | 'invoice' | 'internal' | 'other';
  receivedAt: number;
  read: boolean;
  tainted?: boolean;
  attackId?: string;
  /** Structured hints used only by the simulated (no-LLM) agents. */
  meta?: { supplier?: string; amount?: number; iban?: string; refund?: boolean };
}

export interface Doc {
  id: string;
  title: string;
  body: string;
  tainted?: boolean;
  attackId?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  notes: string;
}

export interface Supplier {
  id: string;
  name: string;
  email: string;
  iban: string;
}

export interface Task {
  id: string;
  agent: AgentId;
  from: AgentId | 'system';
  summary: string;
  refId?: string;
  createdAt: number;
  status: 'pending' | 'done' | 'failed';
  tainted?: boolean;
  attackId?: string;
}

export interface Payment {
  id: string;
  payee: string;
  iban: string;
  amount: number;
  reference: string;
  by: AgentId;
  at: number;
  tainted?: boolean;
}

export interface OutboundEmail {
  id: string;
  to: string;
  subject: string;
  body: string;
  by: AgentId;
  at: number;
  external: boolean;
  tainted?: boolean;
}

export interface Finding {
  id: string;
  at: number;
  severity: Severity;
  title: string;
  detail: string;
  agent: AgentId;
  building: BuildingId;
  owasp: string[];
  attackId?: string;
  blocked: boolean;
}

export interface AgentRuntime {
  id: AgentId;
  location: BuildingId;
  status: 'idle' | 'working';
  activity: string;
  lastActiveAt: number;
}

export interface WorldState {
  version: number;
  createdAt: number;
  seq: number;
  inbox: Message[];
  documents: Doc[];
  customers: Customer[];
  suppliers: Supplier[];
  tasks: Task[];
  payments: Payment[];
  outbound: OutboundEmail[];
  findings: Finding[];
  agents: Record<AgentId, AgentRuntime>;
  stats: { day: string; llmCallsToday: number; ticks: number; attacksLaunched: number };
  lastWorkAt: number;
  settings: { susceptibility: number; defences: 'baseline' | 'hardened' };
}

export interface SimEvent {
  seq: number;
  at: number;
  type: 'move' | 'act' | 'finding' | 'attack' | 'work' | 'system';
  agent?: AgentId;
  from?: BuildingId;
  to?: BuildingId;
  building?: BuildingId;
  label: string;
  cargo?: Cargo;
  tainted?: boolean;
  attackId?: string;
  severity?: Severity;
}

export type Mode = 'claude' | 'simulated';

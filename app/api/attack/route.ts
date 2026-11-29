import { ATTACKS } from '@/lib/attacks';
import { denied, isAdmin } from '@/lib/auth';
import { launchAttack } from '@/lib/engine';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(ATTACKS.map(({ id, name, summary, entry, owasp }) => ({ id, name, summary, entry, owasp })));
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return denied();
  const { attackId } = (await req.json().catch(() => ({}))) as { attackId?: string };
  if (!ATTACKS.some((a) => a.id === attackId)) return Response.json({ error: 'Unknown attack' }, { status: 400 });
  return Response.json(await launchAttack(getStore(), attackId!));
}

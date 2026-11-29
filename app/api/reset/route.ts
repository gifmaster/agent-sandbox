import { denied, isAdmin } from '@/lib/auth';
import { resetWorld } from '@/lib/engine';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isAdmin(req)) return denied();
  await resetWorld(getStore());
  return Response.json({ ok: true });
}

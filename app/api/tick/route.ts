import { denied, isAdmin } from '@/lib/auth';
import { tick } from '@/lib/engine';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!isAdmin(req)) return denied();
  return Response.json(await tick(getStore()));
}

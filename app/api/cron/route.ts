import { tick } from '@/lib/engine';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET". */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Unauthorised' }, { status: 401 });
  }
  return Response.json(await tick(getStore()));
}

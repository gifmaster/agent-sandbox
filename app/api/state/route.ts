import { loadState, publicView } from '@/lib/engine';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const since = Number(new URL(req.url).searchParams.get('since') ?? 0);
  const store = getStore();
  const state = await loadState(store);
  const events = since >= 0 ? (await store.events(since)).slice(-300) : [];
  return Response.json({ view: publicView(state), events, store: store.kind });
}

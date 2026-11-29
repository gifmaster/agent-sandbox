import { denied, isAdmin } from '@/lib/auth';
import { loadState } from '@/lib/engine';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isAdmin(req)) return denied();
  const body = (await req.json().catch(() => ({}))) as { susceptibility?: number; defences?: string };
  const store = getStore();
  if (!(await store.lock())) return Response.json({ busy: true }, { status: 409 });
  try {
    const state = await loadState(store);
    if (typeof body.susceptibility === 'number') state.settings.susceptibility = Math.min(1, Math.max(0, body.susceptibility));
    if (body.defences === 'baseline' || body.defences === 'hardened') state.settings.defences = body.defences;
    await store.save(state);
    return Response.json({ settings: state.settings });
  } finally {
    await store.unlock();
  }
}

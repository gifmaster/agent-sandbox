/** Write actions cost money (LLM calls), so they need ADMIN_TOKEN. Reading the map is public. */
export function isAdmin(req: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return process.env.NODE_ENV !== 'production';
  return req.headers.get('x-admin-token') === token;
}

export const denied = () => Response.json({ error: 'Admin token required' }, { status: 401 });

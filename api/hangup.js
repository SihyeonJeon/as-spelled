import { guarded, refuse, reply, unseal, upstream } from '../server/lib.js';

export const POST = guarded(async (request, { call }) => {
  const c = unseal(call, 'call');
  if (!c) return refuse(400, 'bad_request');
  const r = await upstream('DELETE', '/realtime/calls/' + c.id);
  return reply(200, { ended: r.ok || r.status === 404 });
}, { beacon: true });

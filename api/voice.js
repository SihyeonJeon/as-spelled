import { guarded, refuse, unseal, upstream, upstreamCode } from '../server/lib.js';

const spoken = new Map(); // sentences per running call, in this instance
export const POST = guarded(async (request, { call, text }) => {
  const c = unseal(call, 'call');
  if (!c || typeof text !== 'string' || !text.trim() || text.length > 400) return refuse(400, 'bad_request');
  const n = (spoken.get(c.id) ?? 0) + 1;
  if (n > 60) return refuse(429, 'visitor_limit');
  if (spoken.size > 500) spoken.clear();
  spoken.set(c.id, n);
  const r = await upstream('POST', '/audio/speech', { json: { model: 'tts.1', input: text, voice: 'default-male' } });
  if (!r.ok) return refuse(502, await upstreamCode(r));
  return new Response(r.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
});

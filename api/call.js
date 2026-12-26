import { waitUntil } from '@vercel/functions';
import { guarded, limits, refuse, reply, seal, unseal, upstream, upstreamCode } from '../server/lib.js';

// Opens the call on the page's behalf, so the server knows its id and can end it at the session limit even if the page doesn't.
export const POST = guarded(async (request, { ticket, sdp }) => {
  const open = unseal(ticket, 'open');
  if (!open || typeof sdp !== 'string' || sdp.length > 60000) return refuse(400, 'bad_request');
  const r = await upstream('POST', '/realtime/calls', { auth: open.secret, type: 'application/sdp', body: sdp });
  if (r.status !== 201) return refuse(502, await upstreamCode(r));
  const id = r.headers.get('location').split('/').pop(), seconds = limits().sessionSeconds;
  waitUntil(new Promise((done) => setTimeout(done, (seconds + 20) * 1000)).then(() => upstream('DELETE', '/realtime/calls/' + id)).catch(() => {}));
  return reply(200, { sdp: await r.text(), call: seal({ kind: 'call', id }, seconds + 60) });
});

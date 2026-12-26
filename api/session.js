import { addressCount, blocked, guarded, limits, refuse, reply, seal, upstream, upstreamCode, visitCookie, visits } from '../server/lib.js';

// One sentence at a time for the practice voice; continuous reading for a talk. Both use 30 frames a second.
const SIGNING = {
  sentence: () => ({ model: process.env.PRACTICE_MODEL || 'iris.5.gaze', fps: 30, interim: { model: process.env.PRACTICE_INTERIM_MODEL || 'iris.5.glance', rate_hz: 2 } }),
  timed: () => ({ model: 'iris.5.glance', fps: 30, interim: { model: 'iris.5.glimpse', rate_hz: 3 }, continuous: true, eagerness: 'balanced' }),
};

export const POST = guarded(async (request, { mode }) => {
  if (!Object.hasOwn(SIGNING, mode)) return refuse(400, 'bad_request');
  const why = await blocked(request);
  if (why) return refuse(429, why);
  const slr = SIGNING[mode]();
  const r = await upstream('POST', '/realtime/client_secrets', { beta: mode === 'timed' ? 'slr-continuous' : undefined, json: { expires_after_seconds: 120, session: { modalities: ['slr', 'asr'], asr: { model: 'asr.1' }, slr } } });
  if (!r.ok) return refuse(502, await upstreamCode(r));
  const d = await r.json();
  addressCount(request, 1);
  return reply(200, { ticket: seal({ kind: 'open', secret: d.client_secret.value }, 120), iceServers: d.ice_servers, sessionSeconds: limits().sessionSeconds, models: { signing: slr.model, interim: slr.interim.model, speech: 'asr.1' } }, { 'Set-Cookie': visitCookie(visits(request) + 1) });
});

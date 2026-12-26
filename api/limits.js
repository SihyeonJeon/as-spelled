import { blocked, limits, refuse, reply, visits } from '../server/lib.js';

export async function GET(request) {
  const l = limits();
  try { return reply(200, { sessionSeconds: l.sessionSeconds, daily: { signMinutes: l.dailyMinutes, credits: l.dailyCredits }, sessionsLeft: Math.max(0, l.sessionsPerVisitor - visits(request)), blocked: await blocked(request) }); }
  catch { return refuse(502, 'service_error'); }
}

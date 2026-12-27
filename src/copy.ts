/** Terms found in recordings of public talks by Deaf presenters, with no glossary sent (this project's test, 25 December 2026). */
const FOUND: Record<string, string> = { 'iris.5.gaze': '64 of 86 terms', 'iris.5.glance': '67 of 92 terms, and 14 of 22 names of people' };
export const foundIn = (model: string) => (FOUND[model] ? `In our test on recorded public talks by Deaf presenters, ${model} returned ${FOUND[model]}. No glossary was sent to it.` : '');

// Messages for states that stop or limit a session.
export const PROBLEMS: Record<string, { title: string; text: string }> = {
  no_media: { title: 'This browser can’t open a camera here', text: 'Open the page over https in another browser. It was tested in Chrome 159 on Linux.' },
  camera_denied: { title: 'The camera is blocked', text: 'Allow the camera for this site in your browser’s address bar, then start again.' },
  camera_busy: { title: 'The camera could not be started', text: 'Another app may be using it. Close other apps that use the camera, then start again.' },
  camera_missing: { title: 'No camera found', text: 'Connect a camera, then start again.' },
  camera_lost: { title: 'The camera stopped', text: 'The browser reports that the camera was turned off or unplugged.' },
  avatar_missing: { title: 'The sample talk could not be loaded', text: 'Check your internet connection, then start again.' },
  microphone_denied: { title: 'The microphone is blocked', text: 'Allow the microphone for this site in your browser’s address bar, or go back and choose to practice alone, which needs none.' },
  microphone_missing: { title: 'No microphone found', text: 'Connect a microphone, or go back and choose to practice alone, which needs none.' },
  tab_denied: { title: 'No tab was shared', text: 'Start again, pick the tab with your video call, and turn on “Also share tab audio”.' },
  tab_silent: { title: 'The tab was shared without its sound', text: 'Start again, pick the tab with your call, and turn on “Also share tab audio”.' },
  sound_lost: { title: 'The voice source stopped', text: 'The shared tab or the microphone was turned off. What was found until then is in the record below.' },
  connection_lost: { title: 'The connection to Sign-Speak dropped', text: 'What was found until then is in the record below. Start again to go on in a new record.' },
  offline: { title: 'This page can’t reach its server', text: 'Check your internet connection, then start again.' },
  visitor_limit: { title: 'You have used today’s sessions', text: 'This free version allows a set number of sessions per visitor each day. The count starts over at midnight UTC.' },
  daily_limit: { title: 'Today’s shared time is used up', text: 'All visitors share a set number of recognition minutes and credits over about the last 24 hours. Try again later. You can still open the example record and your own saved records.' },
  account_limit: { title: 'The app’s Sign-Speak credit has run out', text: 'New sessions can’t start. You can still open the example record and your own saved records.' },
  closed: { title: 'New sessions are turned off', text: 'You can still open the example record and your own saved records.' },
  busy: { title: 'Sign-Speak is busy', text: 'It could not take another session just now. Try again later.' },
  waiting_timeout: { title: 'No place became free', text: 'Sign-Speak ends the wait after ten minutes. Start again to rejoin the line.' },
  session_limit: { title: 'The session reached its time limit', text: 'The record below is complete up to that point.' },
  service_error: { title: 'Sign-Speak returned an error', text: 'The session could not go on. Start again, or try again later.' },
};
const NO_RECORD = 'There is no record, because nothing had been read yet. Check your internet connection, then start again.';
/** What to say about a problem. A session can stop before it has anything to record. */
export function problemOf(code: string, hasRecord: boolean): { title: string; text: string } {
  const p = PROBLEMS[code] ?? PROBLEMS.service_error;
  return code === 'connection_lost' && !hasRecord ? { ...p, text: NO_RECORD } : p;
}
export const NOTES: Record<string, string> = {
  nothing_read: 'IRIS 5 returned no text for that sentence, so nothing was added to the record. If you are signing, check that you are the only person in the picture. Then try again.',
  voice_failed: 'The practice voice could not be made for that sentence, so nothing was added to the record. Try the sentence again.',
  idle: 'The session closed after two and a half minutes without signing, to free its place for others.',
  session_limit: 'The session reached its time limit.',
};

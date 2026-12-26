// Messages for states that stop or limit a session.
export const PROBLEMS: Record<string, { title: string; text: string }> = {
  no_media: { title: 'This browser can’t open a camera here', text: 'Open the page over https in a current version of Chrome, Edge, Safari or Firefox.' },
  camera_denied: { title: 'The camera is blocked', text: 'Allow the camera for this site in your browser’s address bar, then start again.' },
  camera_busy: { title: 'The camera is in use', text: 'Another app is holding the camera. Close it, then start again.' },
  camera_missing: { title: 'No camera found', text: 'Connect a camera, then start again.' },
  camera_lost: { title: 'The camera stopped', text: 'The browser reports that the camera was turned off or unplugged.' },
  microphone_denied: { title: 'The microphone is blocked', text: 'Allow the microphone for this site in your browser’s address bar, or go back and choose the practice voice, which needs no microphone.' },
  microphone_missing: { title: 'No microphone found', text: 'Connect a microphone, or go back and choose the practice voice, which needs none.' },
  tab_denied: { title: 'No tab was shared', text: 'Start again, pick the tab with your video call, and turn on “Also share tab audio”.' },
  tab_silent: { title: 'The tab was shared without its sound', text: 'Start again and turn on “Also share tab audio”. Chrome and Edge offer it when you pick a browser tab. Safari and Firefox don’t share tab sound.' },
  sound_lost: { title: 'The voice source stopped', text: 'The shared tab or the microphone was turned off. What was found until then is in the record below.' },
  connection_lost: { title: 'The connection to Sign-Speak dropped', text: 'What was found until then is in the record below. Start again to go on in a new record.' },
  offline: { title: 'This page can’t reach its server', text: 'Check your internet connection, then start again.' },
  visitor_limit: { title: 'You have used today’s sessions', text: 'This free version allows a set number of sessions per visitor each day. The count starts over at midnight UTC.' },
  daily_limit: { title: 'Today’s shared time is used up', text: 'All visitors share a set number of recognition minutes in any 24 hours. Try again in a few hours. You can still open the example record and your own saved records.' },
  account_limit: { title: 'The app’s Sign-Speak credit has run out', text: 'New sessions can’t start. You can still open the example record and your own saved records.' },
  closed: { title: 'New sessions are turned off', text: 'You can still open the example record and your own saved records.' },
  busy: { title: 'Sign-Speak is busy', text: 'It could not take another session just now. Wait a minute, then start again.' },
  waiting_timeout: { title: 'No place became free', text: 'Two sessions can run at the same time, and both stayed in use for ten minutes. Start again to rejoin the line.' },
  session_limit: { title: 'The session reached its time limit', text: 'The record below is complete up to that point.' },
  service_error: { title: 'Sign-Speak returned an error', text: 'The session could not go on. Start again; if it repeats, wait a few minutes.' },
};
export const NOTES: Record<string, string> = {
  nothing_read: 'IRIS 5 returned no text for that sentence, so nothing was added to the record. Check that one person fills the picture with both hands in view, then sign it again.',
  voice_failed: 'The practice voice could not be made for that sentence, so nothing was added to the record. Sign it again.',
  idle: 'The session closed after two and a half minutes without signing, to free its place for others.',
  session_limit: 'The session reached its time limit.',
};

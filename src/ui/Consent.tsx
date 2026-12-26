import { isPractice, type Source } from '../store.ts';

export function Consent({ source, onAgree, onBack }: { source: Source; onAgree: () => void; onBack: () => void }) {
  const avatar = source === 'avatar';
  return (
    <main className="consent">
      <h1>{avatar ? 'Before you start' : 'Before your camera opens'}</h1>
      <ul>
        <li><strong>{avatar ? 'The avatar’s video and the practice voice go to Sign-Speak.' : 'Your video and the voice go to Sign-Speak.'}</strong> Its API reads the signing and the speech. Its terms allow it to keep using what it receives to improve its services, including to train its AI models.</li>
        {isPractice(source)
          ? <li><strong>{avatar ? 'Your camera and microphone stay off.' : 'Your microphone stays off.'}</strong> The only voice in this session is the practice voice. Its sentences are made by Sign-Speak’s text to speech.</li>
          : <li><strong>Ask first.</strong> The interpreter and anyone else who can be heard or seen should agree before you start.</li>}
        {source === 'tab' && <li><strong>Only the call’s sound is used.</strong> Your browser also hands over the tab’s picture; this app doesn’t show it, store it or send it.</li>}
        <li><strong>The record stays in this browser.</strong> This app’s server keeps no video, sound, text or terms. It stays until you delete it; the latest 50 are kept.</li>
        <li><strong>Don’t use this for</strong> health diagnosis, medical emergencies, decisions about loans or other financial services, or any contact with the police. Sign-Speak’s terms rule these out.</li>
      </ul>
      <p>By going on you also accept Sign-Speak’s <a href="https://develop.sign-speak.com/eula" target="_blank" rel="noreferrer">End User License Agreement</a> and <a href="https://develop.sign-speak.com/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>, which open in a new tab.</p>
      <p className="hint">There is no ASL version of this screen, because the avatar’s version did not carry the full text.</p>
      <div className="actions">
        <button className="main" onClick={onAgree} autoFocus>{avatar ? 'I agree, start' : source === 'practice' ? 'I agree, open my camera' : 'Everyone agrees, open my camera'}</button>
        <button className="second" onClick={onBack}>Go back</button>
      </div>
    </main>
  );
}

import type { Source } from '../store.ts';

export function Consent({ source, onAgree, onBack }: { source: Source; onAgree: () => void; onBack: () => void }) {
  return (
    <main className="consent">
      <h1>Before your camera opens</h1>
      <ul>
        <li><strong>Your video and the voice go to Sign-Speak.</strong> Its API reads the signing and the speech. Its terms allow it to keep using what it receives to improve its services, including to train its AI models.</li>
        {source === 'practice'
          ? <li><strong>Your microphone stays off.</strong> The only voice in this session is the practice voice. Its sentences are made by Sign-Speak’s text to speech.</li>
          : <li><strong>Ask first.</strong> The interpreter and anyone else who can be heard or seen should agree before you start.</li>}
        {source === 'tab' && <li><strong>Only the call’s sound is used.</strong> Your browser also hands over the tab’s picture; this app doesn’t show it, store it or send it.</li>}
        <li><strong>The record stays in this browser.</strong> This app’s server keeps no video, sound, text or terms. You can export the record or delete it.</li>
        <li><strong>Don’t use this for</strong> health diagnosis, medical emergencies, decisions about loans or other financial services, or any contact with the police. Sign-Speak’s terms rule these out.</li>
      </ul>
      <p>By going on you also accept Sign-Speak’s <a href="https://develop.sign-speak.com/eula" target="_blank" rel="noreferrer">End User License Agreement</a> and <a href="https://develop.sign-speak.com/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>, which open in a new tab.</p>
      <div className="actions">
        <button className="main" onClick={onAgree} autoFocus>{source === 'practice' ? 'I agree, open my camera' : 'Everyone agrees, open my camera'}</button>
        <button className="second" onClick={onBack}>Go back</button>
      </div>
    </main>
  );
}

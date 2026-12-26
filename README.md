# As Spelled

For a Deaf presenter who signs in ASL while an interpreter voices them in English: a record of which of your exact words were heard.

You list your names, field terms and numbers. In one Sign-Speak real-time session the app reads your signing with IRIS 5 and the interpreter's voice with `asr.1`. For each stretch of one to two minutes it shows, for each term, whether it was found in the signing and whether it was heard in the voice. A term that was signed and not heard is marked, with the words that were heard instead.

The interpreter stays. The app doesn't speak for you in a talk and doesn't rate the interpreter.

## Try it alone

Choose **Practice alone, with my camera**. Sign one sentence with one or two of your terms. A computer voice says what IRIS 5 read and swaps the terms you picked for plainer words. Its sound goes through the same speech recognition as an interpreter's would. You don't need to speak or hear.

Without a camera, choose **See it work without a camera**. Sign-Speak's avatar, a computer figure, signs two sentences in place of you and goes through the same session. **Open an example record** shows a saved record of one such run and starts no session. The four avatar terms were each found in five of five deployed runs on 26 December 2026.

## How it uses the Sign-Speak API

| Part | Call | Settings |
| --- | --- | --- |
| Session | `POST /v1/realtime/client_secrets`, `POST /v1/realtime/calls`, `DELETE /v1/realtime/calls/{id}` | WebRTC, `slr` and `asr` together, relay addresses only |
| Signing, in a talk | `slr` events | `iris.5.glance`, interim `iris.5.glimpse` at 3 a second, 30 frames a second, continuous |
| Signing, in practice | `slr` events | `iris.5.gaze`, interim `iris.5.glance`, one sentence at a time |
| Voice | `asr` events | `asr.1` |
| Practice voice | `POST /v1/audio/speech` | `tts.1` |
| Spending guard | `GET /v1/usage` | last 24 hours |

`src/core` holds the matcher and the record. It keeps a term from the first time it appears in running text, because later text can drop it. It also looks for the spoken word up to 12 seconds across a stretch boundary, and waits 15 seconds after a stretch ends before it writes "not heard".

## What it can't show

- A term voiced once and replaced later in the same stretch reads "Heard".
- Speech recognition doesn't tell speakers apart.
- "Not found" in the signing means IRIS 5 didn't return the term. You may have signed it.
- "Not heard" means speech recognition didn't write the term. In the example record the practice voice says Gallaudet and the text reads "Geladet".

## Privacy

Video and voice go to Sign-Speak's API. The app's server passes on the connection setup and the practice sentences, and stores neither them nor the glossary. Records stay in the browser until you export or delete them. One cookie holds a date and a count of today's sessions.

## Run it

Node 22 or later and a Sign-Speak secret key.

```
npm install
npm run build
SIGN_SPEAK_API_KEY=... TOKEN_SECRET=any-long-random-text npm run dev
npm test
```

Limits come from the environment: `APP_OPEN` (`no` turns new sessions off), `SESSION_SECONDS` (360, at most 720), `SESSIONS_PER_VISITOR_PER_DAY` (12), `SESSIONS_PER_ADDRESS_PER_DAY` (40), `DAILY_SIGN_MINUTES` (40) and `DAILY_CREDITS` (45). The daily values count everything the Sign-Speak account used in the last 24 hours.

## Third-party parts

The two clips in `public/avatar` were made with Sign-Speak's avatar through its API. No person appears in them.

React (MIT), MediaPipe Tasks Vision and its BlazeFace model (Apache 2.0, runs in the browser to check your size in the picture), Atkinson Hyperlegible Next (SIL Open Font License 1.1, licence in `public/vendor`).

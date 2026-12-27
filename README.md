# As Spelled

For a Deaf presenter who signs in ASL while an interpreter voices them in English: a record of which of your exact words were heard.

You list your names, field terms and numbers. In one Sign-Speak real-time session the app reads your signing with IRIS 5 and the interpreter's voice with `asr.1`. For each stretch of up to 90 seconds, or 1 or 2 minutes if you choose, it shows, for each term, whether it was found in the signing and whether it was heard in the voice. A term that was signed and not heard is marked, with the words that were heard instead.

The interpreter stays. The app doesn't speak for you in a talk and doesn't rate the interpreter.

## Try it alone

Choose **Practice alone, with my camera**. Sign one sentence with one or two of your terms. A computer voice says what IRIS 5 read and swaps the terms you picked for plainer words. Its sound goes through the same speech recognition as an interpreter's would. You don't need to speak or hear.

Without a camera, press **See it work without a camera**, then **I agree, start**. This runs the talk mode on a sample talk of under a minute, and it starts and ends by itself. Sign-Speak's avatar, a computer figure, signs five sentences in place of a presenter. A computer voice stands in for the interpreter, starts each sentence 0.8 seconds after its signing ends, and replaces two of the three listed terms. For Kubernetes it says "the software", which is listed as its other word, so the record counts both. For Gallaudet it says words nobody listed, so the record says "Not heard" and shows the words heard around then. It does say chemistry. One real-time session reads both sides, and you end on the record.

| The avatar signs | The computer voice says |
| --- | --- |
| Hello, everyone. Today I will talk about my work. | the same words |
| My team uses Kubernetes every day, and it works well. | My team uses the software every day, and it works well. |
| I studied history at Gallaudet, and now I teach chemistry there. | I studied history at university, and now I teach chemistry there. |
| We moved our chemistry data to Kubernetes last year. | We moved our chemistry data to the software last year. |
| Students at Gallaudet can use it now. | Students there can use it now. |

The signing clips (`slg.3.md`) and the voice (`tts.1`, `default-female`) were made once and are files in `public/avatar`; IRIS 5 and `asr.1` read them live in every run. The app knows what the avatar was asked to sign, so a term IRIS 5 misses is named as its miss. **Open the example record** shows one such run, saved unedited from revision `1f0dc83`, and starts no session.

## How it uses the Sign-Speak API

| Part | Call | Settings |
| --- | --- | --- |
| Session | `POST /v1/realtime/client_secrets`, `POST /v1/realtime/calls`, `DELETE /v1/realtime/calls/{id}` | WebRTC, `slr` and `asr` together, relay addresses only |
| Signing, in a talk | `slr` events | `iris.5.glance`, interim `iris.5.glimpse` at 3 a second, 30 frames a second, continuous |
| Signing, in practice | `slr` events | `iris.5.gaze`, interim `iris.5.glance`, one sentence at a time |
| Voice | `asr` events | `asr.1` |
| Practice voice | `POST /v1/audio/speech` | `tts.1` |
| Spending guard | `GET /v1/usage` | about the last 24 hours |

`src/core` holds the matcher and the record. It keeps a term from the first time it appears in running text, because later text can drop it.

- In a talk it looks for the spoken word up to 12 seconds across a stretch boundary and waits 15 seconds after a stretch ends before it writes "not heard". When the presenter finishes, it listens for 6 more seconds and then closes the record.
- In practice a sentence keeps to itself: nothing is looked for across a boundary, and "not heard" is written 4 seconds after the sentence ends.
- In a talk each term can have a second word, a plainer one an interpreter might say. The record counts both words in the voice for each stretch. When only the plainer word was written, the row says so, whether or not IRIS 5 found the term in the signing.

## What it can't show

- A term voiced once and replaced later in the same stretch reads "Heard". If you listed the plainer word, both counts are shown.
- The app counts words. It can't tell why an interpreter chose one.
- Speech recognition doesn't tell speakers apart.
- "Not returned by IRIS 5" is a gap in the reading. You may have signed the term. In our test on recorded public talks signed in ASL, with no glossary sent, `iris.5.glance` returned 67 of 92 terms and `iris.5.gaze` 64 of 86. The talks are public recordings. The people in them were not asked, and no footage from them is in this repository, the app or the demo video.
- "Not heard" means speech recognition didn't write the term. The interpreter may have said it.

## Privacy

Video and voice go to Sign-Speak's API. The app's server passes on the connection setup and the practice sentences, and stores neither them nor the glossary. Its log holds the kind of an error and an HTTP status, never what was sent; `test/server.test.ts` checks this. Records stay in the browser until you delete them. The latest 50 are kept, and an export makes a copy. One cookie holds a date and a count of today's sessions.

## Run it

Node 22 or later and a Sign-Speak secret key.

```
npm install
npm run build
SIGN_SPEAK_API_KEY=... TOKEN_SECRET=any-long-random-text npm run dev
npm test
```

Limits come from the environment: `APP_OPEN` (`no` turns new sessions off), `SESSION_SECONDS` (360, at most 720), `SESSIONS_PER_VISITOR_PER_DAY` (12), `SESSIONS_PER_ADDRESS_PER_DAY` (40), `DAILY_SIGN_MINUTES` (40) and `DAILY_CREDITS` (45). The daily values count everything the Sign-Speak account used in about the last 24 hours: the window starts on the full hour, so it covers 24 to 25 hours. The server ends each call 20 seconds after `SESSION_SECONDS`, counted from when the call was created, whatever the browser does.

The sample talk is tested in Chrome 159 and Firefox 162 on Linux. The video-call mode is tested in Chrome 159 on Linux, with the avatar as the camera and a recorded voice in the shared tab.

## Third-party parts

The clips in `public/avatar` and `public/asl` were made with Sign-Speak's avatar, and the voice files with its text to speech, through its API. No person appears in them. The English each ASL clip was made from is in `src/ui/bits.tsx`.

React (MIT). MediaPipe Tasks Vision (Apache-2.0, the `license` field of its `@mediapipe/tasks-vision` package) runs in the browser to check your size in the picture. The face model it loads is BlazeFace short-range from Google's MediaPipe model store, and [Google's model card for it](https://storage.googleapis.com/mediapipe-assets/MediaPipe%20BlazeFace%20Model%20Card%20(Short%20Range).pdf) links the Apache License 2.0. The licence text is in `public/vendor`. Atkinson Hyperlegible Next (SIL Open Font License 1.1, licence in `public/vendor`).

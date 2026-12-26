import assert from 'node:assert/strict';
import { test } from 'node:test';
import { steadyVideo } from '../src/connection.ts';

test('the video rate floor goes on the video codecs only', () => {
  const sdp = ['v=0', 'm=audio 9 X 111', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10', 'm=video 9 X 96 97 98', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:98 H264/90000', 'a=fmtp:98 packetization-mode=1', ''].join('\r\n');
  const fmtp = steadyVideo(sdp).split('\r\n').filter((l) => l.startsWith('a=fmtp'));
  const rates = 'x-google-min-bitrate=800;x-google-start-bitrate=1500';
  assert.deepEqual(fmtp, ['a=fmtp:111 minptime=10', `a=fmtp:96 ${rates}`, 'a=fmtp:97 apt=96', `a=fmtp:98 packetization-mode=1;${rates}`]);
});

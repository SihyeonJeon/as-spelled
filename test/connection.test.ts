import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADDRESS_WAIT, addressesFound, publicOnly, steadyVideo } from '../src/connection.ts';

test('the video rate floor goes on the video codecs only', () => {
  const sdp = ['v=0', 'm=audio 9 X 111', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10', 'm=video 9 X 96 97 98', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:98 H264/90000', 'a=fmtp:98 packetization-mode=1', ''].join('\r\n');
  const fmtp = steadyVideo(sdp).split('\r\n').filter((l) => l.startsWith('a=fmtp'));
  const rates = 'x-google-min-bitrate=800;x-google-start-bitrate=1500';
  assert.deepEqual(fmtp, ['a=fmtp:111 minptime=10', `a=fmtp:96 ${rates}`, 'a=fmtp:97 apt=96', `a=fmtp:98 packetization-mode=1;${rates}`]);
});

test('only private addresses leave the answer', () => {
  const at = (ip: string, rest = 'typ host generation 0') => `a=candidate:6f93 1 udp 2130706431 ${ip} 38799 ${rest}`;
  const kept = ['v=0', 'o=- 1 1 IN IP4 10.0.11.171', 'm=audio 38799 X 111', 'c=IN IP4 10.0.11.171', at('3.95.79.216', 'typ srflx raddr 10.0.11.171 rport 38799 generation 0'), at('104.30.144.132', 'typ relay raddr 3.95.79.216 rport 36977'),
    at('172.15.0.1'), at('172.32.0.1'), at('192.169.0.1'), at('100.10.0.1'), at('2600:1f18::1'), 'a=end-of-candidates', 'm=video 9 X 96'];
  const dropped = [at('10.0.11.171'), at('172.17.0.1'), at('172.16.0.1'), at('172.31.255.1'), at('192.168.1.5')];
  for (const end of ['\r\n', '\n']) {
    const lines = [...kept.slice(0, 4), ...dropped, ...kept.slice(4), ...dropped, 'a=mid:1'];
    assert.equal(publicOnly(lines.join(end) + end), [...kept, 'a=mid:1'].join(end) + end);
  }
  assert.equal(publicOnly(kept.join('\r\n')), kept.join('\r\n'));
});

class Search extends EventTarget {
  iceGatheringState: RTCIceGatheringState = 'gathering';
  find(candidate: string | null) { this.dispatchEvent(Object.assign(new Event('icecandidate'), { candidate: candidate === null ? null : { candidate } })); }
  end() { this.iceGatheringState = 'complete'; this.dispatchEvent(new Event('icegatheringstatechange')); }
}
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
test('the offer waits for late relay addresses, but not for the whole search', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const start = () => { const pc = new Search(); const s = { pc, done: false }; void addressesFound(pc as any).then(() => { s.done = true; }); return s; };
  const slow = start();
  t.mock.timers.tick(500); slow.pc.find('first'); t.mock.timers.tick(600); slow.pc.find('late'); slow.pc.find(''); slow.pc.find(null);
  t.mock.timers.tick(ADDRESS_WAIT - 601); await settle(); assert.equal(slow.done, false);
  t.mock.timers.tick(1); await settle(); assert.equal(slow.done, true, 'counted from the first address');
  const quick = start(); quick.pc.find('only'); quick.pc.end(); await settle(); assert.equal(quick.done, true, 'the search ended');
  const none = start(); t.mock.timers.tick(5999); await settle(); assert.equal(none.done, false); t.mock.timers.tick(1); await settle(); assert.equal(none.done, true, 'no address at all');
});

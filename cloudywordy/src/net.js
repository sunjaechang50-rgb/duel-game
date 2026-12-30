// 두 브라우저를 직접 연결한다(WebRTC). 서로를 찾을 때만 PeerJS 공개 중개 서버를 쓴다.
import { Peer } from 'peerjs';

const PREFIX = 'cloudywordy-v2-';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';      // 헷갈리는 0 O 1 I L은 뺐다
export const CODE = 6;
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE)), (n) => LETTERS[n % LETTERS.length]).join('');
export const cleanCode = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE);

const MESSAGES = {
  'peer-unavailable': '그 코드의 방을 찾지 못했어요. 코드를 다시 확인하고, 친구의 방이 아직 열려 있는지 봐 주세요.',
  'browser-incompatible': '이 브라우저는 연결 기능을 지원하지 않아요. 크롬이나 엣지 최신 버전을 써 주세요.',
};
const NETWORK = '연결 서버에 닿지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
const BLOCKED = '두 기기를 연결하지 못했어요. 같은 와이파이에서 다시 해 보세요. 회사나 학교 인터넷은 막혀 있을 수 있어요.';

// on: { code(코드), open(), message(데이터), close(이유), fail(이유) }
export function createNet(on, options = {}) {
  let peer = null, conn = null, live = false, timer = 0, beat = 0, last = 0;

  function close() {
    clearTimeout(timer); clearInterval(beat);
    const p = peer; peer = conn = null; live = false;
    p?.destroy();
  }
  const fail = (why) => { close(); on.fail(why); };
  function lost() { if (live) { close(); on.close('상대와 연결이 끊겼어요.'); } }

  function wire(c) {
    conn = c;
    const opened = () => {
      if (conn !== c) return;
      clearTimeout(timer); live = true; last = performance.now();
      beat = setInterval(() => { if (performance.now() - last > 20000) lost(); }, 1000);
      on.open();
    };
    c.on('open', opened);
    c.on('data', (d) => {
      if (conn !== c || !d || typeof d !== 'object') return;
      last = performance.now();
      if (d.t === 'full') return fail('이미 두 명이 들어간 방이에요.');
      if (live) on.message(d);
    });
    c.on('close', () => { if (conn === c) { if (live) lost(); else drop(c); } });
    c.on('error', () => { if (conn === c && !live) drop(c); });
  }
  // 연결이 되기 전에 끊긴 손님은 잊고 방장은 계속 기다린다.
  let hosting = false;
  function drop(c) { if (hosting) { if (conn === c) conn = null; } else fail(BLOCKED); }

  function start(id, ready, retry) {
    const p = peer = new Peer(id, { debug: 0, ...options });
    p.on('open', () => { if (peer === p) ready(p); });
    p.on('error', (e) => {
      if (peer !== p || live) return;                       // 연결된 뒤의 중개 서버 문제는 대결에 영향이 없다
      if (e.type === 'unavailable-id' && retry) { p.destroy(); peer = null; retry(); return; }
      if (hosting && e.type === 'webrtc') return;
      fail(MESSAGES[e.type] || NETWORK);
    });
  }

  function host(tries = 3) {
    close(); hosting = true;
    const code = newCode();
    timer = setTimeout(() => fail(NETWORK), 15000);
    start(PREFIX + code, (p) => {
      clearTimeout(timer); on.code(code);
      p.on('connection', (c) => {
        if (conn) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
        wire(c);
        setTimeout(() => { if (conn === c && !live) { c.close(); drop(c); } }, 15000);
      });
      // 기다리는 동안 중개 서버와 끊기면 다시 붙는다.
      p.on('disconnected', () => { if (peer === p && !live) setTimeout(() => { if (peer === p && p.disconnected && !p.destroyed) p.reconnect(); }, 1000); });
    }, tries > 0 ? () => host(tries - 1) : null);
  }
  function join(code) {
    close(); hosting = false;
    timer = setTimeout(() => fail(BLOCKED), 20000);
    start(undefined, (p) => wire(p.connect(PREFIX + code, { serialization: 'json', reliable: true })));
  }
  return { host, join, close, send(d) { if (live && conn?.open) conn.send(d); }, get live() { return live; } };
}

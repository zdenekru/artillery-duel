// Anonymous play statistics via GoatCounter (https://www.goatcounter.com).
// No cookies and no personal data, so no consent banner is needed.
//
// Setup: create a free GoatCounter site and put its code below
// (for https://mycode.goatcounter.com the code is 'mycode').
// While the code is empty, nothing is sent.
//
// Only the live site is counted: localhost, ?debug=1 and ?demo=1 are ignored.
//
// Events show up in the GoatCounter dashboard as paths:
//   /event/game-start/<mode>     a game was started (mode: vs-cpu, hot-seat, mixed, watch)
//   /event/game-players/<n>      how many players that game had
//   /event/round-end             a round was played to the end
//   /event/game-end/<mode>       a whole game was played to the end
//   /event/device/<touch|mouse>  which input the player used (once per visit)
// Page views (with browser, screen size and country) are counted automatically.

const GOATCOUNTER_CODE = '';

const params = new URLSearchParams(location.search);
const enabled = !!GOATCOUNTER_CODE
  && /\.github\.io$/.test(location.hostname)
  && !params.has('debug') && !params.has('demo');

const queue = [];

if (enabled) {
  // window.goatcounter must exist before count.js loads to pass settings.
  window.goatcounter = { no_onload: false };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
  s.onload = flush;
  document.head.append(s);
}

function flush() {
  const gc = window.goatcounter;
  if (!gc || typeof gc.count !== 'function') return;
  while (queue.length) {
    const path = queue.shift();
    try { gc.count({ path, title: path, event: true }); } catch { /* ignore */ }
  }
}

export function track(path) {
  if (!enabled) return;
  queue.push(path);
  flush();
}

const sent = new Set();
export function trackOnce(path) {
  if (sent.has(path)) return;
  sent.add(path);
  track(path);
}

// Classify a game by its player setup.
export function gameMode(players) {
  const active = players.filter(p => p.control !== 'off');
  const humans = active.filter(p => p.control === 'human').length;
  if (humans === 0) return 'watch';
  if (humans === active.length) return 'hot-seat';
  return humans === 1 ? 'vs-cpu' : 'mixed';
}

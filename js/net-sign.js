// The little sign that shows how good the connection is, and the line of text for when something is wrong with it.
const $ = (id) => document.getElementById(id);
const WORDS = { good: 'Good connection', fair: 'Connection is a bit slow', poor: 'Bad connection', gone: 'Reconnecting' };
let drawn = '', next = 0, until = 0, noted = '', poorSince = 0;
const set = (id, text) => { const e = $(id); if (e && e.textContent !== text) e.textContent = text; };

// something worth knowing: somebody lost the line, the host changed. Shown for a few seconds
export function noteNet(text, seconds = 4.5) {
  noted = text; until = text ? performance.now() + seconds * 1000 : 0; next = 0;
  if (!text) { set('net-note', ''); drawn = ''; if ($('net')) $('net').hidden = true; }
}
export function showNet(lobby, screen) {
  const now = performance.now();
  if (now < next) return;
  next = now + 250;
  const sign = $('net');
  if (!sign || !lobby || lobby.closed) return;
  const { ping, quality, alone } = lobby.health, inside = !!lobby.players.length && !!lobby.code;
  const show = inside && !alone && (screen === null || ['spectate', 'online', 'pause'].includes(screen));
  const menu = screen === 'online', look = show ? `${quality} ${ping} ${menu}` : '';
  if (look !== drawn) {
    drawn = look;
    sign.hidden = !show;
    if (show) { sign.className = quality + (menu ? ' menu' : ''); sign.title = WORDS[quality]; sign.setAttribute('aria-label', `${WORDS[quality]}, ${ping} milliseconds`); set('net-ping', quality === 'gone' ? '…' : `${ping} ms`); }
  }
  $('net-note').className = screen && screen !== 'spectate' ? 'menu' : ''; // out of the way of what you are reading
  poorSince = quality === 'poor' && lobby.going ? poorSince || now : 0;
  set('net-note', !inside ? '' : lobby.recovering ? 'Connection lost. Reconnecting…' : now < until ? noted : quality === 'gone' && !alone ? 'Connection trouble…' : poorSince && now - poorSince > 2500 && now - poorSince < 9000 ? 'Your connection is unstable' : '');
}

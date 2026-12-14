// A compact, reversible address for the home network, never a password.
// Separate lengths keep computer codes distinct from six-digit room numbers.
const ranges = [
  { first:10000, base:[192,168,0,0], size:2**16 },
  { first:1000000, base:[172,16,0,0], size:2**20 },
  { first:10000000, base:[10,0,0,0], size:2**24 },
];
const value = octets => octets.reduce((n,part) => n*256 + Number(part),0);
const gamePath = '/magic-game-world/games/toy-rally/';
export const official = 'https://nicktim791113.github.io' + gamePath;

export function homeCode(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4 || parts.some(p => !/^(0|[1-9]\d{0,2})$/.test(p) || +p > 255)) return null;
  for (const {first,base,size} of ranges) {
    const index = value(parts) - value(base);
    if (index >= 0 && index < size) return String(first + index);
  }
  return null;
}

export function homeAddress(code) {
  if (typeof code !== 'string' || !/^[1-9]\d{4,7}$/.test(code)) return null;
  for (const {first,base,size} of ranges) {
    const offset = Number(code) - first;
    if (offset < 0 || offset >= size) continue;
    const ip = value(base) + offset;
    return [24,16,8,0].map(bits => (ip >>> bits) & 255).join('.');
  }
  return null;
}

// Only a user action navigates to the LAN, with a fixed port and game path.
export function homeLink(code, course, { color, style }) {
  const host = homeAddress(code);
  if (!host) return null;
  const selection = new URLSearchParams({ course, color, style });
  return 'http://' + host + ':8788' + gamePath + '#play=' + selection;
}

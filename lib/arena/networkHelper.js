const os = require('os');

/**
 * Detecta la mejor dirección IPv4 local (Wi-Fi / Ethernet) para acceso en red local.
 */
function getLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        const lower = name.toLowerCase();
        const isWifi = lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan');
        const isVirtual = lower.includes('vmware') || lower.includes('vbox') || lower.includes('virtual') || lower.includes('wsl') || lower.includes('hyper-v');
        const score = (isWifi ? 100 : 50) - (isVirtual ? 80 : 0) + (addr.address.startsWith('192.168.') ? 20 : 0);
        candidates.push({ name, address: addr.address, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.length > 0 ? candidates[0].address : '127.0.0.1';
}

/**
 * Normaliza texto para comparaciones tolerantes (sin tildes, minúsculas, sin signos).
 */
function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\sñ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clasifica la edad en perfil 'nino' (<= 12) o 'adulto' (> 12).
 */
function getAgeGroup(age) {
  const n = Number(age);
  if (!Number.isFinite(n) || n <= 0) return 'adulto';
  return n <= 12 ? 'nino' : 'adulto';
}

module.exports = {
  getLocalIPv4,
  normalizeText,
  getAgeGroup
};

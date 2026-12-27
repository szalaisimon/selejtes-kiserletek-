import { networkInterfaces } from 'node:os';

// Docker, virtuális gép, VPN: ezeket a telefonok nem érik el.
const VIRTUAL = /docker|veth|vethernet|virtual|vbox|vmware|vmnet|^br-|virbr|wsl|tailscale|^tun|^tap|^ppp|zerotier|hamachi|wireguard|^wg|vpn|nordlynx|proton|tap-|warp|mullvad|podman|lxc|lxd|bluetooth/i;
const WIFI = /wi-?fi|wlan|^wl|wireless|vezet.k n.lk/i;
// A VirtualBox alapértelmezett belső hálózata, az adapter neve gyakran csak "Ethernet 2".
const VIRTUAL_NET = /^192\.168\.56\./;
const HOME = /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./;

export interface LanAddress { name: string; address: string }

export function rankAddresses(nets: ReturnType<typeof networkInterfaces>): LanAddress[] {
  const found: (LanAddress & { rank: number })[] = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const net of list ?? []) {
      if (net.internal || net.family !== 'IPv4' || net.address.startsWith('169.254.')) continue;
      const rank = (VIRTUAL.test(name) || VIRTUAL_NET.test(net.address) ? 4 : WIFI.test(name) ? 0 : 1) + (HOME.test(net.address) ? 0 : 2);
      found.push({ name, address: net.address, rank });
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map(({ name, address }) => ({ name, address }));
}

/** Ha az operációs rendszer épp nem ad címlistát, helyben folytatódhat a játék. A következő lekérés újra próbálkozik. */
export function lanAddresses(read = networkInterfaces): LanAddress[] {
  let nets: ReturnType<typeof networkInterfaces>;
  try { nets = read(); } catch { return []; }
  return rankAddresses(nets);
}

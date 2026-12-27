import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lanAddresses } from '../src/server/addresses.ts';

test('ha nem olvasható a hálózati cím, később még megjelenhet a telefonos link', () => {
  let offline = true;
  const read = () => {
    if (offline) throw new Error('uv_interface_addresses');
    return { wlan0: [{ family: 'IPv4' as const, address: '192.168.0.4', internal: false, cidr: null, netmask: '255.255.255.0', mac: '' }] };
  };
  assert.deepEqual(lanAddresses(read), []);
  offline = false;
  assert.deepEqual(lanAddresses(read), [{ name: 'wlan0', address: '192.168.0.4' }]);
});

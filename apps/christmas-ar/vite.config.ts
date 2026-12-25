import { defineConfig, type Plugin } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import QRCode from 'qrcode';
import { networkInterfaces } from 'node:os';

function lanAddress() {
  const all = Object.entries(networkInterfaces())
    .filter(([name]) => !/vEthernet|WSL|VirtualBox|VMware|Tailscale|Loopback/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'));
  return all[0]?.address;
}

/** Prints a QR code for opening the site on a phone on the same Wi-Fi. */
const phoneCode = (port: number): Plugin => ({
  name: 'phone-qr',
  configureServer(server) {
    server.httpServer?.once('listening', async () => {
      const ip = lanAddress();
      if (!ip) return console.log('\n  No Wi-Fi or network connection found.\n');
      const url = `https://${ip}:${port}/`;
      const code = await QRCode.toString(url, { type: 'terminal', small: true });
      setTimeout(() => console.log(`\n${code}\n  Scan with your phone (same Wi-Fi), or type: ${url}\n`), 300);
    });
  },
});

/** Prints the speed reports the phone sends (src/speed.ts). */
const phoneSpeed = (): Plugin => ({
  name: 'phone-speed',
  configureServer(server) {
    server.middlewares.use('/__speed', (req, res) => {
      let body = '';
      req.on('data', (d) => { if (body.length < 2000) body += d; });
      req.on('end', () => {
        try {
          const r = JSON.parse(body) as Record<string, unknown>;
          console.log('  speed ' + Object.entries(r).map(([k, v]) => `${k}=${String(v)}`).join('  ').replace(/[^\x20-\x7e]/g, '?'));
        } catch { /* not a report */ }
        res.end();
      });
    });
  },
});

// Phones only allow the camera and motion sensors on HTTPS pages, so `npm run phone`
// serves on the local network with a self-signed certificate.
export default defineConfig(({ mode }) => {
  const phone = mode === 'phone';
  const port = phone ? 5480 : 5180;
  return {
    base: './', // works at the root of a domain or in a folder such as /christmas-ar/
    plugins: phone ? [basicSsl(), phoneCode(port), phoneSpeed()] : [],
    server: { port, strictPort: true },
    build: { chunkSizeWarningLimit: 800 }, // Three.js alone is about 600 kB.
  };
});

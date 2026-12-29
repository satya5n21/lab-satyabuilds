// Phones only allow the camera on https pages, so this serves the page on your Wi-Fi with a
// self-signed certificate (the phone shows a warning once). Used by `npm run phone:pocket-bolt`.
import { fileURLToPath } from 'node:url';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default {
  root: fileURLToPath(new URL('./site', import.meta.url)),
  plugins: [basicSsl()],
  server: { host: true, port: 5498, strictPort: true },
};

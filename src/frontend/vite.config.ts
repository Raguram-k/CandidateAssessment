import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api calls are proxied to the ASP.NET Core API, so the browser only ever talks to one address.
const apiProxy = {
  '/api': { target: 'https://localhost:7180', changeOrigin: true, secure: false },
};

// Tunnel addresses testers may use: VS Code port forwarding (dev tunnels) and Cloudflare quick tunnels.
// Vite refuses any other host name.
const tunnelHosts = ['.devtunnels.ms', '.trycloudflare.com'];

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: apiProxy,
    allowedHosts: tunnelHosts,
  },
  // `npm run share`: the production build, served on 4173 for testers through a forwarded port.
  preview: {
    port: 4173,
    strictPort: true,
    proxy: apiProxy,
    allowedHosts: tunnelHosts,
  },
});

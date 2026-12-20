import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const normalizeTarget = (value, fallback) =>
  ((value || '').trim().replace(/\/+$/, '')) || fallback;

const createServiceProxy = (target, serviceName) => ({
  target,
  changeOrigin: true,
  configure: (proxy) => {
    proxy.on('error', (_err, _req, res) => {
      if (res && !res.headersSent && typeof res.writeHead === 'function') {
        const isLocalTarget = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(target);
        const hint = isLocalTarget
          ? 'Start the backend services with start-backend.bat or start-all.bat.'
          : `Check that the shared backend (${target}) is online and reachable.`;
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            status: 'ERROR',
            message: `${serviceName} is currently unreachable. ${hint}`,
            data: null,
          })
        );
      }
    });
  },
});

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const sharedTarget = normalizeTarget(env.VITE_API_PROXY_TARGET, '');

  const authTarget = normalizeTarget(
    env.VITE_AUTH_PROXY_TARGET,
    sharedTarget || 'http://127.0.0.1:8081'
  );
  const customerTarget = normalizeTarget(
    env.VITE_CUSTOMER_PROXY_TARGET,
    sharedTarget || 'http://127.0.0.1:8082'
  );
  const transactionTarget = normalizeTarget(
    env.VITE_TRANSACTION_PROXY_TARGET,
    sharedTarget || 'http://127.0.0.1:8083'
  );

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    server: {
      port: 5173,
      proxy: {
        '/auth': createServiceProxy(authTarget, 'Auth Service'),
        '/customer': createServiceProxy(customerTarget, 'Customer Service'),
        '/transaction': createServiceProxy(transactionTarget, 'Transaction Service'),
      },
    },
  };
});

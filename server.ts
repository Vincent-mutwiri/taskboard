/**
 * Custom HTTP server: Next.js + WebSocket (/ws) for realtime activity push.
 * Run: `pnpm dev` or `pnpm start` (see package.json).
 * Scripts clear NODE_PATH so Turbopack/webpack can resolve `tailwindcss` (a polluted NODE_PATH breaks resolution).
 */
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseUrl } from 'next/dist/shared/lib/router/utils/parse-url';
import next from 'next';
import { WebSocketServer } from 'ws';
import { verifyWsToken } from './lib/realtime/ws-token';
import { registerSocket } from './lib/realtime/hub';

const dev = process.env.NODE_ENV !== 'production';
/** Default to loopback in dev so the browser `Host` is `127.0.0.1` / `localhost` (reliable cookies). Use `HOSTNAME=0.0.0.0` to listen on all interfaces. */
const hostname = process.env.HOSTNAME ?? (dev ? '127.0.0.1' : '0.0.0.0');
const port = parseInt(process.env.PORT || '3000', 10);

/** Always use this package as the Next app root (avoids wrong cwd / stray ~/package.json affecting resolution). */
const appDir = path.dirname(fileURLToPath(import.meta.url));
/**
 * Dev defaults to Turbopack (`TURBOPACK=auto`). Use webpack here to avoid rare Turbopack worker panics
 * (e.g. turbo-tasks-backend "Every task must have a task type"). Remove `webpack: true` when upgrading Next if stable.
 */
const app = next({ dev, dir: appDir, webpack: true });

app.prepare().then(() => {
    const handle = app.getRequestHandler();
    const handleUpgrade = app.getUpgradeHandler();
    const server = createServer((req, res) => {
        try {
            /** Same URL shape as legacy `url.parse(req.url, true)` — use Next’s WHATWG-based parser (avoids Node’s deprecated `url.parse`). */
            const parsedUrl = parseUrl(req.url || '/');
            void handle(req, res, parsedUrl);
        } catch (err) {
            console.error('Request handling error', err);
            res.statusCode = 500;
            res.end('Internal server error');
        }
    });

    const wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
        const host = request.headers.host || 'localhost';
        const pathname = new URL(request.url || '/', `http://${host}`).pathname;
        if (pathname === '/ws') {
            // App-level realtime WebSocket
            wss.handleUpgrade(request, socket, head, ws => {
                wss.emit('connection', ws, request);
            });
        } else {
            // Let Next.js handle everything else (HMR, dev overlay, etc.)
            void handleUpgrade(request, socket, head);
        }
    });

    wss.on('connection', (ws, request) => {
        const host = request.headers.host || 'localhost';
        const url = new URL(request.url || '/', `http://${host}`);
        const token = url.searchParams.get('token');
        const userId = token ? verifyWsToken(token) : null;
        if (!userId) {
            ws.close(4401, 'Unauthorized');
            return;
        }
        registerSocket(userId, ws);
    });

    server.listen(port, hostname, () => {
        console.log(`> Ready on http://${hostname}:${port} (WebSocket /ws)`);
        console.log(
            '> Open that URL in your browser — Next.js compiles on the first request (watch this terminal for "Compiling …").'
        );
    });
});

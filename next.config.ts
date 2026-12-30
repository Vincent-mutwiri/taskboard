import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/** Resolve installed package root under this app (avoids `exports`-blocked `…/package.json` lookups). */
function packageDir(pkg: string): string {
  const dir = path.join(rootDir, "node_modules", pkg);
  if (!fs.existsSync(path.join(dir, "package.json"))) {
    throw new Error(`Expected ${pkg} under ${dir}; run pnpm install in ${rootDir}`);
  }
  return fs.realpathSync(dir);
}

const tailwindcssDir = packageDir("tailwindcss");
const tailwindPostcssDir = packageDir("@tailwindcss/postcss");

const nextConfig: NextConfig = {
  /**
   * Explicitly expose server-only env vars to the proxy (middleware) bundle.
   * Webpack compiles proxy.ts separately and does not automatically inline
   * process.env values from .env.local — they must be listed here so that
   * iron-session receives the password instead of `undefined`.
   */
  env: {
    SESSION_SECRET: process.env.SESSION_SECRET,
  },
  /**
   * Dev-only: allow the browser origin when it differs from where Next injects HMR
   * (e.g. opening `http://0.0.0.0:3000` while scripts use `localhost`).
   * @see https://nextjs.org/docs/app/api-reference/config/next-config-js/allowedDevOrigins
   */
  allowedDevOrigins: ["0.0.0.0", "127.0.0.1", "localhost"],
  /** Pin Turbopack to this app so a parent `pnpm-lock.yaml` is not picked as the workspace root. */
  turbopack: {
    root: rootDir,
    /** Absolute aliases so resolution never walks up to `~/package.json` / the wrong directory. */
    resolveAlias: {
      tailwindcss: tailwindcssDir,
      "@tailwindcss/postcss": tailwindPostcssDir,
    },
  },
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...config.resolve.alias,
      tailwindcss: tailwindcssDir,
      "@tailwindcss/postcss": tailwindPostcssDir,
    };
    return config;
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.amazonaws.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 's3.*.amazonaws.com',
        pathname: '/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/offline.html',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      {
        source: '/icons/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
      {
        source: '/logo.svg',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
      {
        source: '/favicon.ico',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
    ];
  },
};

export default nextConfig;

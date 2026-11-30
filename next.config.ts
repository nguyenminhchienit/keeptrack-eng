import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allows a production build/test server to use a separate folder so it never
  // collides with a running `npm run dev` (which uses .next).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // The Turso (libSQL) driver ships native binaries; load it from node_modules at runtime
  // instead of letting webpack try to bundle it.
  serverExternalPackages: ["@prisma/adapter-libsql", "@libsql/client", "libsql"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
  // Local uploads are read from disk on every request (see src/app/api/uploads), so files uploaded
  // while `next start` is running are available right away. Runs before the public folder lookup.
  async rewrites() {
    return { beforeFiles: [{ source: "/uploads/:path*", destination: "/api/uploads/:path*" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;

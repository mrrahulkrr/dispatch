import type { NextConfig } from "next";

// Same-origin proxy to the FastAPI engine: the hosted engine does not return
// CORS headers for the preview/deployed web origins, so browser calls go
// through Next.js instead of directly to Render.
const ENGINE_URL = (
  process.env.DISPATCH_ENGINE_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "https://dispatch-1um0.onrender.com"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/engine/:path*",
        destination: `${ENGINE_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: allow the dev server assets/endpoints to be requested
  // via 127.0.0.1 (e.g. Android/Termux) in addition to localhost. Without
  // this, Next.js blocks those requests and client hydration can fail,
  // leaving forms to submit natively. No effect in production.
  allowedDevOrigins: ["127.0.0.1", "localhost"]
};

export default nextConfig;

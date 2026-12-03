import type { NextConfig } from "next";

// Static export for Cloudflare Pages; the API lives in /functions.
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres"],
  typedRoutes: false,
};

export default nextConfig;

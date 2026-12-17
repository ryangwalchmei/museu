import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.14.51"],
  outputFileTracingIncludes: {
    "/api/v1/migrations": ["./infra/migrations/**/*"],
    "/api/v1/migrations/preview": ["./infra/migrations/**/*"],
  },
};

export default nextConfig;

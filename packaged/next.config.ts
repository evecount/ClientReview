import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["pdfkit", "pg", "@libsql/client"],
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;

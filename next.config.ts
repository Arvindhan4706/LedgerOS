import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(__dirname),
  serverExternalPackages: ["@electric-sql/pglite", "pg", "bcryptjs", "nodemailer", "pdf-lib"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

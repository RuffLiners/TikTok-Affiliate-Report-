import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The committed report build is read at request time; make sure every route ships it
  outputFileTracingIncludes: { '/**': ['./data/**/*.json'] },
};

export default nextConfig;

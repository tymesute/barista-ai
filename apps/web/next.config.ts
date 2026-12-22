import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@repo/schema", "@repo/protocol"],
};

export default config;

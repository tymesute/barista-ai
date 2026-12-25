import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@repo/schema", "@repo/protocol", "@repo/scenarios"],
};

export default config;

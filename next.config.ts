import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Windows browser launcher uses the documented custom server API.
  // The macOS Tauri package still builds a standalone server explicitly.
  output: process.env.AIHOME_BUILD_STANDALONE === '1' ? 'standalone' : undefined,
  experimental: {
    agentUpgrade: 'security',
  },
};

export default nextConfig;

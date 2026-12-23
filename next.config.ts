import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Windows browser launcher uses the documented custom server API.
  // The macOS Tauri package still builds a standalone server explicitly.
  output: process.env.AIHOME_BUILD_STANDALONE === '1' ? 'standalone' : undefined,
  experimental: {
    agentUpgrade: 'security',
  },
  redirects() {
    return [
      { source: '/vault', destination: '/models?tab=vault', permanent: false },
      { source: '/workbench', destination: '/models?tab=workbench', permanent: false },
      { source: '/health', destination: '/settings?tab=diagnostics', permanent: false },
      { source: '/board', destination: '/agents?view=board', permanent: false },
      { source: '/graph', destination: '/agents?view=graph', permanent: false },
      { source: '/sync', destination: '/skills?tab=sync', permanent: false },
    ];
  },
};

export default nextConfig;

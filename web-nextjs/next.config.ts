import type { NextConfig } from 'next';

const externalOrigin = process.env.EXTERNAL_BACKEND_ORIGIN?.replace(/\/$/, '');

const nextConfig: NextConfig = {
  turbopack: {
    root: import.meta.dirname,
  },
  async rewrites() {
    if (!externalOrigin) return [];
    return [
      {
        source: '/api/:path*',
        destination: `${externalOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

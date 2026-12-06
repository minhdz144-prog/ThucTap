import type { NextConfig } from 'next';

const legacyRoutes = [
  '/admin/analytics',
  '/admin/brands',
  '/admin/campaigns/:path*',
  '/admin/documents',
  '/admin/notifications',
  '/admin/settings',
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**/image/upload/**',
        search: '',
      },
    ],
  },
  async redirects() {
    return legacyRoutes.map((source) => ({
      source,
      destination: '/admin/dashboard',
      permanent: false,
    }));
  },
};

export default nextConfig;

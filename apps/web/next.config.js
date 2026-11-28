/** @type {import('next').NextConfig} */
const API = process.env.API_INTERNAL_URL || 'http://localhost:4000';
module.exports = {
  reactStrictMode: true,
  typescript: { ignoreBuildErrors: true }, // TODO: set to false once the codebase has been type-checked in CI
  eslint: { ignoreDuringBuilds: true },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/api/:path*` }];
  },
};

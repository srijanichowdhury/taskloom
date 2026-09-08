/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@taskloom/shared'],
  experimental: {
    // Allow importing from the monorepo packages folder
  },
};

module.exports = nextConfig;

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ['node:sqlite', 'bcryptjs', 'jsonwebtoken', 'nodemailer']
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push('node:sqlite');
    }
    return config;
  },
  images: {
    unoptimized: true
  }
};

export default function configForPhase(phase) {
  return {
    ...nextConfig,
    distDir: phase === 'phase-development-server' ? '.next-dev' : '.next'
  };
}

export function webConfig() {
  const origin = process.env.API_ORIGIN;
  if (!origin) throw new Error('Set API_ORIGIN for this Next app before building.');
  const target = new URL(origin);
  if (
    !['http:', 'https:'].includes(target.protocol) ||
    target.username ||
    target.password ||
    target.origin !== origin
  )
    throw new Error('Invalid API_ORIGIN');
  return {
    poweredByHeader: false,
    devIndicators: false,
    transpilePackages: ['@nivo/ui', '@nivo/api-client'],
    async rewrites() {
      return [{ source: '/api/:path*', destination: `${target.origin}/api/:path*` }];
    },
  };
}

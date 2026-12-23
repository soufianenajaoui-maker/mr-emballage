/** The browser calls /api on the web domain; Next forwards it to Render, so the auth cookie stays first-party. */
const api = process.env.API_URL || 'http://localhost:4000';

export default {
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
  async redirects() {
    return [{ source: '/login', destination: '/admin/login', permanent: false }];
  },
};

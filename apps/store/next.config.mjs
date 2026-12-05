/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  // Production serves /api through nginx on the same origin. Locally the API lives on
  // its own port, so this rewrite keeps the browser talking to one origin (cookies,
  // CSRF checks and fetch calls all behave exactly like production).
  async rewrites() {
    const api = (process.env.API_URL ?? "").replace(/\/$/, "");
    return api ? [{ source: "/api/:path*", destination: `${api}/api/:path*` }] : [];
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }, { protocol: "http", hostname: "**" }] },
};
export default nextConfig;

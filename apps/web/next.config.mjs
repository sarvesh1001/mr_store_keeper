import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  additionalPrecacheEntries: [
    { url: "/", revision: String(Date.now()) },
    { url: "/stock", revision: String(Date.now()) },
    { url: "/login", revision: String(Date.now()) },
  ],
});
const BACKEND_URL = (
  process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:4000"
).replace(/\/+$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ["192.168.101.23", "*.ngrok-free.dev", "*.ngrok-free.app"],
  transpilePackages: [
    "@mr-store/shared-types",
    "@mr-store/permissions",
    "@mr-store/api-client",
    "@mr-store/offline-sync",
  ],
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${BACKEND_URL}/api/v1/:path*`,
      },
    ];
  },
};

export default withSerwist(nextConfig);
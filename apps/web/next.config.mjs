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

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: [
    "192.168.101.23",
    "*.ngrok-free.dev",
    "*.ngrok-free.app",
  ],
  transpilePackages: [
    "@mr-store/shared-types",
    "@mr-store/permissions",
    "@mr-store/api-client",
    "@mr-store/offline-sync",
  ],
  async rewrites() {
    const backendUrl = (
      process.env.BACKEND_INTERNAL_URL || "http://mr-store-api:8080"
    ).replace(/\/+$/, "");

    const authUrl = (
      process.env.AUTH_INTERNAL_URL || "http://mbison-auth:8081"
    ).replace(/\/+$/, "");

    return [
      {
        source: "/api/v1/auth/:path*",
        destination: `${authUrl}/api/v1/auth/:path*`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default withSerwist(nextConfig);
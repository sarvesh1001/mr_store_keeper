import type { Metadata, Viewport } from "next";
import "../styles/globals.css";
import { WebAuthProvider } from "../context/WebAuthContext";
import { PlatformAuthProvider } from "../context/PlatformAuthContext";

export const metadata: Metadata = {
  metadataBase: new URL("https://store.mbisontechnologies.com"),
  title: "MR Store Manager — Platform & Factory Inventory",
  description:
    "Permission-based factory store inventory, offline sync, CA MIS, and SaaS platform console",
  robots: {
    index: false,
    follow: false,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MR Store",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    url: "https://store.mbisontechnologies.com",
    title: "MR Store Manager — Platform & Factory Inventory",
    description:
      "Permission-based factory store inventory, offline sync, CA MIS, and SaaS platform console",
    images: [
      {
        url: "/icons/og-image.png",
        width: 1200,
        height: 630,
        alt: "MR Store Manager",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/icons/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#49B9DF",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PlatformAuthProvider>
          <WebAuthProvider>{children}</WebAuthProvider>
        </PlatformAuthProvider>
      </body>
    </html>
  );
}
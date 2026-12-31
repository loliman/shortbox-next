import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const outfit = Outfit({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-outfit",
});
import AppProviders from "@/src/components/AppProviders";
import ServiceWorkerRegistration from "@/src/components/ServiceWorkerRegistration";
import { buildWebsiteStructuredData } from "@/src/lib/routes/structured-data";
import { env } from "@/src/lib/env";

const SITE_URL = env.NEXT_PUBLIC_SITE_URL;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: "Shortbox",
    template: "%s | Shortbox",
  },
  description: "Shortbox listet deutsche und US-Marvel-Veröffentlichungen serverseitig und detailreich auf.",
  applicationName: "Shortbox",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Shortbox",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    siteName: "Shortbox",
    locale: "de_DE",
    type: "website",
    images: [
      {
        url: `${SITE_URL}/Shortbox_Logo.png`,
        width: 512,
        height: 512,
        alt: "Shortbox",
      },
    ],
  },
  twitter: {
    card: "summary",
    images: [`${SITE_URL}/Shortbox_Logo.png`],
  },
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const websiteJsonLd = buildWebsiteStructuredData();

  return (
    <html lang="de" suppressHydrationWarning className={`${inter.variable} ${outfit.variable}`}>
      <body>
        <script
          key="website-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <InitColorSchemeScript
          attribute="data-theme"
          defaultMode="light"
          modeStorageKey="shortbox_theme_mode"
          colorSchemeStorageKey="shortbox_color_scheme"
        />
        <AppProviders>
          <ServiceWorkerRegistration />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}

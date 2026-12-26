import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AppProvider } from "@/components/AppProvider";
import { BottomNav, DesktopTopNav } from "@/components/BottomNav";
import {
  DEFAULT_OG_IMAGE,
  OG_IMAGE_ALT,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Kajzajest",
      alternateName: [
        "Kaj za jest",
        "Kaj za jest Varaždin",
        "Menza Varaždin uživo",
        "Kajzajest Varaždin",
      ],
      url: `${SITE_URL}/`,
      inLanguage: "hr-HR",
      description: SITE_DESCRIPTION,
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Kajzajest",
      alternateName: "Kaj za jest",
      url: `${SITE_URL}/`,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Web, iOS, Android",
      inLanguage: "hr-HR",
      isAccessibleForFree: true,
      description: SITE_DESCRIPTION,
      image: `${SITE_URL}/og-image.png`,
      screenshot: `${SITE_URL}/og-image.png`,
      author: {
        "@type": "Person",
        name: "Leon Zjakić",
        url: "https://github.com/Crynspier",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "EUR",
      },
      about: {
        "@type": "FoodEstablishment",
        name: "Studentski restoran Varaždin",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Julija Merlića 9",
          addressLocality: "Varaždin",
          postalCode: "42000",
          addressCountry: "HR",
        },
      },
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: SITE_TITLE,
    template: "%s | Kajzajest",
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  robots: "index, follow, max-image-preview:large",
  openGraph: {
    type: "website",
    locale: "hr_HR",
    url: `${SITE_URL}/`,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.png",
        alt: OG_IMAGE_ALT,
      },
    ],
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Kajzajest",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0E0E0D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hr" className="dark" data-theme="dark">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
      </head>
      <body className="antialiased">
        <AppProvider>
          <DesktopTopNav />
          <div className="app-shell">
            {children}
            <footer className="site-footer font-mono-num">
              <span>Kajzajest · Studentski restoran Varaždin</span>
              <nav
                aria-label="Podnožje"
                data-nosnippet
                className="flex items-center gap-4"
              >
                <Link href="/info" className="hover:text-[var(--fg-muted)]">
                  Info
                </Link>
                <Link href="/privatnost" className="hover:text-[var(--fg-muted)]">
                  Privatnost
                </Link>
              </nav>
            </footer>
          </div>
          <BottomNav />
        </AppProvider>
      </body>
    </html>
  );
}

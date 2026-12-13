import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AppProvider } from "@/components/AppProvider";
import { BottomNav, DesktopTopNav } from "@/components/BottomNav";
import "./globals.css";

const SITE_URL = "https://kajzajest.vercel.app";
const SITE_TITLE = "Kajzajest | Menza Varaždin uživo: gužva i jelovnik";
const SITE_DESCRIPTION =
  "Prati gužvu uživo u Studentskom restoranu Varaždin (Red 1 i Red 2), aktivne termine narudžbi, ponudu na pultu i tjedni SCVZ jelovnik.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "hr_HR",
    url: SITE_URL,
    siteName: "Kajzajest",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Kajzajest",
  },
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon.svg",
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
      <body className="antialiased">
        <AppProvider>
          <DesktopTopNav />
          <div className="app-shell">
            {children}
            <footer className="site-footer font-mono-num">
              <span>Kajzajest · Studentski restoran Varaždin</span>
              <nav aria-label="Podnožje" className="flex items-center gap-4">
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

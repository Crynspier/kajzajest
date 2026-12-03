import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/components/AppProvider";
import { BottomNav, DesktopTopNav } from "@/components/BottomNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kajzajest — Menza VŽ uživo",
  description:
    "Stanje redova uživo, status narudžbi i stvarni dnevni meni Studentskog restorana Varaždin.",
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
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hr" className="dark" data-theme="dark">
      <body className="antialiased selection:bg-[var(--brand-soft)] selection:text-[var(--fg)]">
        <AppProvider>
          <DesktopTopNav />
          <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col pb-24 md:min-h-[calc(100dvh-3.5rem)] md:max-w-4xl md:pb-12">
            {children}
          </div>
          <BottomNav />
        </AppProvider>
      </body>
    </html>
  );
}

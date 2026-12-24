import type { Metadata } from "next";

export const SITE_URL = "https://kajzajest.vercel.app";
export const SITE_NAME = "Kajzajest";
export const SITE_TITLE = "Kajzajest | Menza Varaždin uživo: gužva i jelovnik";
export const SITE_DESCRIPTION =
  "Kaj za jest danas? Prati gužvu uživo u Studentskom restoranu Varaždin, redove za ručak i večeru, termine narudžbi, ponudu na pultu i SCVZ jelovnik.";
export const OG_IMAGE_ALT =
  "Kajzajest: Menza Varaždin uživo, stanje redova za Red 1 i Red 2 i dnevni SCVZ jelovnik";

export const DEFAULT_OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: OG_IMAGE_ALT,
};

export function buildPageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  robots?: string;
}): Metadata {
  const fullTitle = `${opts.title} | ${SITE_NAME}`;
  const canonicalUrl = `${SITE_URL}${opts.path}`;

  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: opts.path },
    ...(opts.robots ? { robots: opts.robots } : {}),
    openGraph: {
      type: "website",
      locale: "hr_HR",
      siteName: SITE_NAME,
      url: canonicalUrl,
      title: fullTitle,
      description: opts.description,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: opts.description,
      images: [{ url: "/og-image.png", alt: OG_IMAGE_ALT }],
    },
  };
}

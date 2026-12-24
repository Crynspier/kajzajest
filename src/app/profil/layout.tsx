import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Profil",
  description: "Postavke računa, anonimnog načina, izgleda aplikacije i pregled bodova na Kajzajestu.",
  alternates: { canonical: "/profil" },
  robots: "noindex, follow",
};

export default function ProfilLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

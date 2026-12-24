import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Javni profil",
  description: "Javna statistika doprinosa i razina studenta na aplikaciji Kajzajest.",
  robots: "index, follow, max-image-preview:large",
};

export default function PublicProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

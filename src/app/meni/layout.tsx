import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Dnevni jelovnik i narudžbe",
  description:
    "Današnji i tjedni SCVZ jelovnik Studentskog restorana Varaždin: doručak, ručak, večera, stalna ponuda narudžbi i provjera dostupnosti jela uživo.",
  path: "/meni",
});

export default function MeniLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

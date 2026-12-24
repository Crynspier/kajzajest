import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Info o aplikaciji",
  description:
    "Kako radi Kajzajest za Studentski restoran Varaždin: GPS provjera u krugu menze, računanje gužve, potvrde jela i kontakt.",
  path: "/info",
});

export default function InfoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Ljestvica doprinosa",
  description:
    "Tjedna i ukupna ljestvica najaktivnijih studenata u Varaždinu te omjer bodova po fakultetima za potvrđene prijave gužve i dostupnosti jela.",
  path: "/ljestvica",
});

export default function LjestvicaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

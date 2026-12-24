import Link from "next/link";
import { IconArrowLeft } from "@/components/Icons";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Privatnost",
  description:
    "Politika privatnosti aplikacije Kajzajest: kako koristimo GPS provjeru lokacije, anonimni način rada i podatke o računu.",
  path: "/privatnost",
});

export default function PrivatnostPage() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-4 pt-4 md:px-6 md:pt-7">
      <Link
        href="/info"
        className="inline-flex items-center gap-1.5 font-mono-num text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
      >
        <IconArrowLeft className="h-3.5 w-3.5" />
        Natrag na Info
      </Link>

      <article className="max-w-2xl space-y-5 text-sm leading-relaxed text-[var(--fg-muted)]">
        <header className="border-b border-[var(--border)] pb-4">
          <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
            Politika privatnosti
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Kajzajest prikuplja samo minimum podataka potreban za rad aplikacije i sprječavanje lažnih prijava.
          </p>
        </header>

        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-[var(--fg)]">
            1. Podaci o računu
          </h2>
          <p>
            Aplikacija se može koristiti bez registracije (anonimna sesija). Ako korisnik sam odabere povezivanje Google, Discord ili email računa radi čuvanja bodova, spremaju se isključivo identifikator računa, email adresa i javni link profilne slike s odabranog servisa.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-[var(--fg)]">
            2. GPS lokacija
          </h2>
          <p>
            Lokacija se traži isključivo u trenutku slanja prijave gužve ili dostupnosti jela kako bi se potvrdilo da se korisnik nalazi u krugu menze ili studentskog doma. Točne GPS koordinate se ne spremaju trajno niti se ikada prikazuju drugim korisnicima; bilježi se samo zona (menza ili dom) i udaljenost radi provjere valjanosti.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-[var(--fg)]">
            3. Anonimnost i brisanje podataka
          </h2>
          <p>
            U postavkama profila korisnik u svakom trenutku može uključiti Anonimni način (skriva ime, profilnu sliku i po želji fakultet) ili zatražiti brisanje svih svojih podataka putem kontakta ispod.
          </p>
        </section>

        <section className="space-y-1.5 border-t border-[var(--border)] pt-4">
          <h2 className="font-display text-base font-bold text-[var(--fg)]">
            4. Kontakt
          </h2>
          <p>
            Podaci se ne prodaju niti dijele s trećim stranama. Za sva pitanja ili zahtjev za brisanje računa javi se na{" "}
            <a
              href="mailto:leon.zjakic@gmail.com?subject=Kajzajest%20-%20privatnost"
              className="text-[var(--brand-fg)] underline underline-offset-2"
            >
              leon.zjakic@gmail.com
            </a>
            .
          </p>
        </section>
      </article>
    </main>
  );
}

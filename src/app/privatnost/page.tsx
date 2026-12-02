import { ArrowLeft, Shield } from "lucide-react";
import Link from "next/link";

export const metadata = {
  title: "Privatnost - Kajzajest",
  description: "Politika privatnosti aplikacije Kajzajest.",
};

export default function PrivatnostPage() {
  return (
    <main className="flex flex-1 flex-col gap-4 px-4 pt-4">
      <Link
        href="/info"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Natrag na Info
      </Link>

      <article className="surface-card space-y-4 p-5 text-xs leading-relaxed text-zinc-300">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 accent-text" />
          <h1 className="text-base font-semibold text-white">
            Politika privatnosti (Kajzajest)
          </h1>
        </div>

        <p className="text-zinc-400">
          Kajzajest je nezavisna studentska aplikacija za praćenje gužvi i dnevnog menija u Studentskom restoranu Varaždin. Prikupljamo isključivo minimum podataka potreban za rad aplikacije i sprječavanje lažnih prijava.
        </p>

        <section className="space-y-1">
          <h2 className="text-sm font-semibold text-white">1. Podaci o računu</h2>
          <p>
            Aplikacija se može koristiti bez registracije (anonimna sesija). Ako korisnik sam odabere povezivanje Google, Discord ili email računa radi čuvanja bodova, spremaju se isključivo identifikator računa, email adresa i javni link profilne slike s odabranog servisa.
          </p>
        </section>

        <section className="space-y-1">
          <h2 className="text-sm font-semibold text-white">2. GPS lokacija</h2>
          <p>
            Lokacija se traži isključivo u trenutku slanja prijave gužve ili dostupnosti jela kako bi se potvrdilo da se korisnik nalazi u krugu menze ili studentskog doma. Točne GPS koordinate se ne spremaju trajno niti se ikada prikazuju drugim korisnicima — bilježi se samo zona (menza / dom) i udaljenost radi provjere valjanosti.
          </p>
        </section>

        <section className="space-y-1">
          <h2 className="text-sm font-semibold text-white">3. Anonimnost i kontrola</h2>
          <p>
            U postavkama profila korisnik u svakom trenutku može uključiti Anonimni način (skriva ime, profilnu sliku i po želji fakultet) ili zatražiti brisanje svih svojih podataka putem kontakta ispod.
          </p>
        </section>

        <section className="space-y-1">
          <h2 className="text-sm font-semibold text-white">4. Dijeljenje podataka i kontakt</h2>
          <p>
            Podaci se ne prodaju niti dijele s trećim stranama u marketinške svrhe. Za sva pitanja ili zahtjev za brisanje računa javi se na{" "}
            <a
              href="mailto:leon.zjakic@gmail.com?subject=Kajzajest%20-%20privatnost"
              className="accent-text underline"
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

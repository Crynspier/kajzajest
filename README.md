# Kajzajest

**Aplikacija uživo:** [https://kajzajest.vercel.app](https://kajzajest.vercel.app)

Real-time PWA aplikacija za praćenje gužvi, statusa linija/narudžbi i stvarne dnevne ponude u **Studentskom restoranu Varaždin** (Julija Merlića 9).

## Što aplikacija nudi
- **Gužva uživo po redovima:** Praćenje duljine reda za **Red 1 (glavna linija)** i statusa za **Red 2 (druga linija / narudžbe)** uz procjenu čekanja i povijesni fallback kad nema live prijava.
- **Tjedni jelovnik i narudžbe:** Automatsko povlačenje tjednog jelovnika (pon–ned) sa stranice SCVZ-a grupiranog po menijima (`Meni 1`, `Meni 2`, `Vege`, `Jela na narudžbu`), bilježenje naknadnih promjena u tjednu te razdvojena stalna ponuda jutarnjih (`08:00–10:45`) i toplih narudžbi (`15:00–17:30`, `20:00–21:00`).
- **Stvarna dostupnost i „Na pultu“:** Prikaz razine sigurnosti (confidence) za jela, prijava kolača, voća i peciva te dnevne ocjene zvjezdicama (`1–5 ★`).
- **Zaštita od lažnih prijava:** 2-zonska GPS provjera (`≤ 50 m` menza / `50–200 m` studentski dom), težinski medijan za gužvu, kvorum od najmanje 5 različitih osoba za oznaku „Nestalo“, zaključavanje potvrđivanja na aktivni termin obroka i Cloudflare Turnstile zaštita od botova.
- **Privatnost i profili:** Korištenje odmah bez prijave, opcionalni trajni profil (Google, Discord ili Email Magic Link), opcionalni anonimni način na ljestvici te prilagodljive svijetle i tamne teme s izborom akcentne boje.

---

## Licenca
Projekt je objavljen pod **MIT licencom** ([LICENSE](./LICENSE)) — slobodno korištenje, izmjena i distribucija uz obavezno navođenje izvornog autora (**Leon Zjakić**).

Nezavisni studentski projekt — nije službeno povezan sa Studentskim centrom u Varaždinu (SCVZ).

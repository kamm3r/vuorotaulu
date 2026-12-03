# Vuorotaulu

**Demo:** https://kamm3r.github.io/vuorotaulu/

Demo siivousvuorojen sijaisjärjestelyyn (React + TypeScript). Kaikki tiedot ovat keksittyjä. Sovelluksella ei ole taustapalvelua eikä yhteyksiä muihin järjestelmiin, ja tila on vain selaimen muistissa.

## Ongelma

Siivooja ilmoittaa aamulla olevansa sairaana, ja hänen vuoronsa jäävät auki. Esimiehen pitää löytää niihin nopeasti tekijä niin, ettei kukaan joudu kahteen paikkaan samaan aikaan.

## Kokeile näin

1. **Täytä vuoro:** klikkaa siivoojan riviltä vihreää ehdotusta (*Ehtii klo …*) tai mitä tahansa vapaata kohtaa hänen aikajanallaan. Aikataulu päivittyy, ja määräyksen voi perua.
2. **Poikkeustilanne:** klikkaa Mikon rivillä klo 16–19 kirjastovuoron kohtaa. Määräys hylätään, estävä vuoro näytetään punaisena ja aikataulu säilyy ennallaan.
3. **Palauta alkutilanne** palauttaa esimerkkitiedot (`src/seed.ts`).

## Käynnistys

Vaatii Node.js 22.18:n tai uudemman.

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # yksikkötestit
npm run e2e     # selaintarkistukset (vaatii Chromiumin)
```

## Suunnitteluvalinnat

- **Säännöt erillään käyttöliittymästä.** `src/schedule.ts` on puhtaita funktioita, jotka palauttavat uuden vuorolistan tai hylkäyksen syyn. Hylätty määräys ei siksi voi muuttaa aikataulua, ja säännöt voi testata ilman selainta.
- **Vuorot ovat puoliavoimia välejä.** Klo 17 päättyvä ja klo 17 alkava vuoro eivät ole päällekkäin.
- **Kesto on kiinteä, alkamisaika joustaa.** Sijaisen ei tarvitse ehtiä täsmälleen alkuperäiseen aikaan, kunhan hän ehtii saman mittaisen vuoron työpäivän aikana. Näin vuoro saadaan täytettyä useammin.
- **Yksi näkymä.** Jokaisella siivoojalla on rivi, jossa näkyvät hänen vuoronsa ja aika, jolloin hän ehtii. Vapaata kohtaa klikataan suoraan, eikä erillisiä painikkeita tarvita. Hiiren alla näkyy esikatselu, ja puhelimella toimii napautus.
- **Tila kerrotaan myös tekstinä.** Värit (sininen valinta, vihreä vapaa, punainen päällekkäin) eivät ole ainoa vihje. Kaikki toimii myös näppäimistöllä ja ruudunlukijalla.

## Testaus

- 16 yksikkötestiä (`npm test`): päällekkäisyyden rajatapaukset, onnistunut ja hylätty määräys, poissaolo, peruminen ja vapaan ajan haku.
- 34 selaintarkistusta (`npm run e2e`): koko työnkulku hiirellä ja kosketuksella, ristiriita, peruminen, palautus sekä puhelimen asettelu.
- GitHub Actions ajaa yksikkötestit ennen jokaista julkaisua.

## Jatkokehitys

- Poissaolon kirjaaminen sovelluksessa (nyt sairausilmoitus tulee esimerkkitiedoista).
- Tallennus, useampi käyttäjä ja useampi päivä.
- Kohteiden aukioloajat ja sijaisten järjestäminen sopivuuden mukaan.
- Ilmoitus sijaiselle ja vahvistus ennen kuin vuoro lukitaan.

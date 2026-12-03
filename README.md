# Vuorotaulu

**Demo:** https://kamm3r.github.io/vuorotaulu/

Pieni selainpohjainen demo siivousvuorojen sijaisjärjestelyyn. Toteutettu Reactilla ja TypeScriptillä. Kaikki data on keksittyä, eikä demolla ole yhteyksiä ulkoisiin järjestelmiin.

## Käynnistys

Vaatii Node.js:n version 22.18 tai uudemman.

```bash
npm install
npm run dev      # kehityspalvelin, avaa tulostettu osoite (oletus http://localhost:5173)
npm test         # sovelluslogiikan yksikkötestit
npm run build    # tyyppitarkistus ja tuotantoversio kansioon dist/
npm run e2e      # selaintarkistukset (vaatii Chromiumin, polun voi antaa muuttujalla CHROME)
```

`dist/`-kansion voi julkaista mille tahansa staattiselle palvelimelle. Polut ovat suhteellisia, joten se toimii myös alikansiossa.

## Ongelma

Siivooja ilmoittaa aamulla sairauspoissaolosta, jolloin hänen vuoronsa jäävät auki. Esimiehen pitää löytää sijainen nopeasti ja varmistaa, ettei kukaan joudu kahteen paikkaan samaan aikaan.

Demossa esimies voi:

1. valita avoimen vuoron
2. määrätä siihen siivoojan, jolloin aikataulu päivittyy heti
3. nähdä päällekkäisen määräyksen kohdalla, mikä vuoro on ristiriidassa. Tällöin aikataulu säilyy ennallaan.
4. palauttaa esimerkkitilanteen alkuun.

### Kokeile näin

- Avoimilla vuoroilla on vain kohde ja kesto (2,5 h ja 4 h). Kunkin siivoojan rivillä lukee, milloin hän ehtii, esim. *Mikko: Ehtii klo 19.00–23.00*. Aikaa klikkaamalla siivooja määrätään juuri siihen aikaan.
- **Muu aika:** vie hiiri siivoojan aikajanalle. Vuoron mittainen esikatselu näyttää vihreänä vapaan kohdan ja punaisena päällekkäisen. Klikkaus määrää siivoojan siihen aikaan.
- **Ristiriita:** klikkaa Mikon rivillä klo 16–19 kirjastovuoron kohtaa. Määräys hylätään, kirjastovuoro korostuu punaisena ja aikataulu säilyy ennallaan.
- *Aino* on sairaana, joten hänen riviään ei voi valita.

## Tehtävänannon vaatimukset

| Vaatimus | Toteutus |
|---|---|
| Vähintään yksi toimiva työnkulku | Sairauspoissaolon jättämän vuoron täyttäminen: vuoron valinta, siivoojan määrääminen vapaaseen aikaan, aikataulun päivitys ja peruminen. |
| Siihen liittyvän poikkeustilanteen käsittely | Päällekkäinen määräys hylätään: estävä vuoro nimetään ja korostetaan, ja aikataulu säilyy ennallaan. Poissa olevaa siivoojaa ei voi valita. |
| Kuvitteelliset esimerkkitiedot | `src/seed.ts`: viisi keksittyä siivoojaa ja kohdetta sekä aamun sairausilmoitus. Molemmat tilanteet voi kokeilla heti, ja *Palauta alkutilanne* palauttaa lähtötilan. |
| Erillinen demoympäristö | Itsenäinen selainsovellus ilman taustapalvelua, kirjautumista tai verkkopyyntöjä. Ei oikeita henkilötietoja, luottamuksellista aineistoa eikä yhteyksiä yritysjärjestelmiin. Tila on vain selaimen muistissa. |

## Suunnitteluvalinnat

- **Säännöt erillään käyttöliittymästä.** `src/schedule.ts` sisältää puhtaat funktiot (`assignCleaner`, `findConflicts`, `overlaps`). Ne eivät muuta syötettä vaan palauttavat uuden vuorolistan tai syyn, miksi määräys hylättiin. Tämän ansiosta hylätty määräys ei voi vahingossa muuttaa aikataulua, ja säännöt voi testata ilman selainta.
- **Vuorot ovat puoliavoimia välejä.** Klo 17.00 päättyvä ja klo 17.00 alkava vuoro eivät ole päällekkäin. Peräkkäiset vuorot ovat siivoustyössä tavallisia.
- **Vain olennainen.** Näkymässä on se, mitä esimies tarvitsee vuoron täyttämiseen: montako vuoroa on ilman tekijää ja miksi, valittavat vuorot sekä päivän aikajana, jossa jokaisella siivoojalla on oma rivinsä. Täytetty vuoro kuittautuu vihreäksi tekijän nimellä.
- **Vuorolla on kesto, ei kellonaikaa.** Kaksi avointa vuoroa ovat toisistaan riippumattomia: kumpikin tarvitsee vain tekijän, ja kummankin kesto on kiinteä. Aika määräytyy sen mukaan, milloin valittu siivooja ehtii. Rivi kertoo lähimmän vapaan ajan (`findFreeStart`), ja sitä klikkaamalla siivooja määrätään siihen. Ehdotuksen lähtökohtana on aika, jolloin poissa oleva siivooja olisi tehnyt vuoron. Tämä on tietoinen tulkinta tehtävästä: vuoron kesto ja kohde pysyvät, mutta alkamisaika saa joustaa, koska monen kohteen siivouksen voi tehdä mihin aikaan tahansa työpäivän sisällä. Näin vuoro saadaan täytettyä useammin kuin jos sijaisen pitäisi ehtiä täsmälleen alkuperäiseen aikaan.
- **Rivi on ehdokas.** Aikajana ja ehdokaslista on yhdistetty: nimi ja ehdotettu aika ovat samalla rivillä kuin hänen vuoronsa. Kun hiiren vie riville, ehdotettu aika näkyy katkoviivana hänen aikajanallaan.
- **Muu aika valitaan klikkaamalla vapaata kohtaa.** Vuoron mittainen esikatselu seuraa osoitinta 15 minuutin tarkkuudella ja näyttää heti, onko kohta vapaa (vihreä) vai päällekkäinen (punainen, teksti *Päällekkäin*). Klikkaus määrää siivoojan siihen aikaan. Puhelimella napautus määrää suoraan. Sormea voi myös liu'uttaa sivuttain, jolloin esikatselu näkyy ennen kuin sormi nostetaan. Pystyvieritys ei määrää mitään. Erillisiä Määrää-painikkeita ei ole, koska klikkaus aikajanalla tekee saman asian. Väärän määräyksen voi perua heti ilmoituksesta, ja peruminen palauttaa vuoron alkuperäisen ajan.
- **Päällekkäistä määräystä voi silti yrittää.** Klikkaus varattuun kohtaan kulkee `moveShift`- ja `assignCleaner`-funktioiden kautta, joten tarkistusta ei voi ohittaa. Hylätyn yrityksen selitys nimeää estävän vuoron, se korostuu punaisena ja aikataulu säilyy ennallaan. Rivin ehdottama vapaa aika on yhä klikattavissa. Hylättyä yritystä ei kirjata muutoksiin, koska mikään ei muuttunut.
- **Onnistuminen näkyy heti.** Uusi vuoro piirtyy tekijänsä riville vihreänä, täytetty vuoro näyttää saamansa ajan ja tekijän, ilmoitus vahvistaa määräyksen ja näkymä siirtyy seuraavaan vuoroon, jolla ei ole tekijää.
- **Määräyksen voi perua.** Vahvistusilmoituksessa on Peru-painike. Päivän muutokset ovat kokoon taitetussa luettelossa, jossa jokaisen määräyksen voi perua erikseen. Luettelo näkyy vasta, kun muutoksia on, eikä se vie tilaa aikajanalta.
- **Puhelin.** Kapealla näytöllä täytettävät vuorot ovat vierekkäin, aikajanalla on joka kolmas tunti ja vuoroissa lyhyt kellonaika (esim. 6–10), joten koko päivä mahtuu ilman sivuttaisvieritystä. Aika-akseli ja täytettävän vuoron nimi pysyvät ruudun yläreunassa vieritettäessä. Painikkeet ovat vähintään 44 pikseliä korkeita.
- **Visuaalinen ilme.** Työpinta on viileän harmaa ja yläpalkki tumma. Sininen merkitsee toimintoja ja valittua vuoroa, vihreä vapaata aikaa ja onnistunutta määräystä ja punainen päällekkäisyyttä. Tila kerrotaan aina myös tekstinä, ei pelkällä värillä. Otsikoissa on Bricolage Grotesque ja leipätekstissä Schibsted Grotesk. Molemmat fontit on paketoitu sovellukseen, joten sivu ei tee pyyntöjä ulkoisiin palveluihin.
- **Tulos kirjataan tyyppiturvallisesti.** `AssignResult` on erotteleva unionityyppi, joten käyttöliittymä joutuu käsittelemään jokaisen hylkäyssyyn.
- **Kevyt toteutus.** Mukana ovat vain React ja Vite, ei tilanhallinta- tai komponenttikirjastoja. Testit ajetaan Noden sisäänrakennetulla testiajurilla.
- **Saavutettavuus.** Tulosilmoitukset luetaan ruudunlukijalla (`aria-live`, `role="alert"`), ja kaikki toiminnot onnistuvat näppäimistöllä: ehdotettu aika on painike, jonka nimessä on siivoojan koko nimi, kohde ja aika. Sovellus tukee vähennettyä liikettä ja kapeita näyttöjä. Jokaisella aikajanalla on myös tekstimuotoinen kuvaus ruudunlukijoille.

## Testaus

- `npm test` ajaa 16 yksikkötestiä (`src/schedule.test.ts`). Ne kattavat päällekkäisyyden rajatapaukset (osittainen, sisäkkäinen ja peräkkäinen vuoro), onnistuneen määräyksen, hylätyn määräyksen, jossa alkuperäinen lista säilyy muuttumattomana, poissaolon, jo täytetyn vuoron, ketjutetut määräykset sekä tuntemattomat tunnisteet. Lisäksi testataan kunkin siivoojan lähimmän vapaan ajan laskenta (`src/fit.ts`) sekä määräyksen peruminen, vuoron siirto työpäivän sisällä ja lähimmän vapaan ajan haku.
- `npm run build` ajaa TypeScriptin tiukan tyyppitarkistuksen.
- `npm run e2e` käy käyttöliittymän läpi headless-Chromiumissa (`e2e/check.mjs`, 34 tarkistusta hiirellä ja simuloidulla kosketuksella: avoimissa vuoroissa ei kellonaikaa, jokaisen siivoojan lähin vapaa aika, esikatselu vapaan ja varatun kohdan päällä, ristiriita ja muuttumaton aikataulu, ehdotettu aika hylkäyksen jälkeen, onnistuminen, siirtyminen seuraavaan vuoroon, peruminen, klikkaus vapaaseen kohtaan, kaikkien vuorojen täyttäminen, palautus, ei sivuttaisvieritystä 390 ja 320 pikselin leveydellä, painikkeiden koko puhelimella sekä kosketuksella varatun kohdan hylkäys, liu'utuksen esikatselu, määräys sormen nostaessa, peruminen ja ehdotetun ajan painike).

## Jatkokehitys

- Tallennus ja useampi käyttäjä: nyt tila on vain selaimen muistissa ja nollautuu, kun sivu ladataan uudelleen.
- Useamman päivän ja yön yli jatkuvien vuorojen tuki (nyt yksi päivä, ajat "HH:MM").
- Tumma teema.
- Kohteiden aukioloajat: nyt vuoron voi sijoittaa mihin tahansa työpäivän kohtaan, vaikka todellisuudessa esimerkiksi vastaanotto siivotaan vasta sulkemisen jälkeen.
- Vuoron jakaminen kahdelle tekijälle, kun kukaan ei ehdi koko vuoroa.
- Sijaisten järjestäminen sopivuuden mukaan (pätevyydet, kohteen tuntemus, työaikalain rajat, matka-aika kohteiden välillä).
- Ilmoitus sijaiselle ja vahvistus, ennen kuin vuoro lukitaan.
- Muutoshistorian tallennus.
- Selaintarkistukset Playwrightiin useammalle selaimelle sekä CI.

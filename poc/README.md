# Tila: toimiva PoC

Selaimessa toimiva työtila, joka toteuttaa Käli 2030 -konseptien ideat oikeina toimintoina.

| Konsepti | Mitä se tekee täällä |
|---|---|
| **Kerros** | Paneelit elävät syvyydessä: siirto, koko, rinnakkain, yleiskuva. Syvä fokus on jakso, jonka ajan ilmoitukset odottavat. |
| **Kiertorata** | Claude jakaa tavoitteen 2–5 agentille. Ne tekevät työn yhtä aikaa, kiertävät työtilaa ja kysyvät sinulta, kun päätös on sinun. |
| **Muisti** | Jokainen teko on askel aikajanalla ja hetki aikatunnelissa. Kysy omin sanoin: `mitä tein eilen`. Palauta kaikki tai yksi sovellus. |
| **Rakentuva** | Kerro tehtävä, niin käli kokoutuu toimivista osista: listat, taulukot, sää, ajastimet, laskurit. Ilman Claudea käytössä ovat valmiit pohjat. |
| **Ele** | Ympyrä: fokus. Ruksi: hyväksy ehdotus tai agentin suositus. Siksak: kumoa. Viivat: vaihda paneelia, yleiskuva, työnnä taakse. |
| **Ympäristö** | Taivas ja teema auringon mukaan, seinätaulu kun olet poissa, vierastila, melun kuuntelu. Kertoo aina, miksi näyttää siltä. |

Sovellukset: Kiertorata, Rakentuva, Pasianssi, Miinaharava, Muistio, Paint, Laskin, Tiedostot, Selain, Kamera ja Ajastin.

## Claude

Kun säännöt eivät riitä, aikomuksen voi antaa Claudelle. Se käyttää työtilaa työkaluilla (`src/ai/tools.ts`): laskee, kirjoittaa ja muokkaa tiedostoja, piirtää, rakentaa käliä, hakee verkosta, asettaa ajastimia, järjestää paneeleita, neuvoo peleissä ja selaa muistia. Jokaisessa paneelissa on oma Claude-nappi, Muistiossa Claude jatkaa tai parantaa tekstiä, ja Kameran ja Paintin kuvasta voi kysyä. Koko työn voi kumota yhdellä painalluksella.

- **GitHub Pages:** oma API-avain, joka lähtee selaimesta vain osoitteeseen `api.anthropic.com`. Oletuksena avain säilyy vain välilehden ajan. Muistettuna se on `localStorage`ssa, jota kaikki saman osoitteen sivut voivat lukea, joten käytä avainta, jolla on pieni kulukatto.
- **Claude-artefakti:** käyttää katsojan omaa Claude-tiliä, avainta ei tarvita.

Pyynnön mukana lähtevät tiedostojen nimet, avoinna olevan tekstin alku, viimeisimmät laskut ja pelien tila. Tiedoston koko sisältö lähtee vain, jos Claude lukee sen tehtävää varten. Kuva lähtee vain, kun pyydät jotain edessä olevasta kuvasta.

## Rakenne

- `src/logic/`: puhdas logiikka ilman käyttöliittymää (säännöt, laskin, aikomukset, eleet, aurinko) ja testit
- `src/store.ts`: tila, historia, kumoaminen ja paneelit
- `src/persist.ts`: tallennus IndexedDB:hen, yksi tietue historian askelta kohti
- `src/ai/`: Clauden moottori ja työkalut, parvi, käliin koonti, tekstiehdotukset, sanelu
- `src/shell/`: työtila, `src/apps/`: sovellukset

## Pikanäppäimet

`Ctrl+K` aikomus, `Alt+1…9` sovellukset, `Alt+Q` seuraava paneeli, `Alt+W` yleiskuva, `Alt+M` Muisti, `Alt+Enter` hyväksy, `Ctrl+J` ehdotus Muistiossa, `Esc` takaisin nykyhetkeen.

## Rajat

- Työtila tallentuu vain tähän selaimeen. Laitteiden välistä synkronointia ei ole.
- Selain näyttää vain sivut, jotka sallivat upotuksen. Muut, kuten Google, Yle ja HS, avautuvat omaan välilehteen. Haku etsii suomenkielisestä Wikipediasta.
- Kamera on päällä vain, kun sen paneeli on edessä. Videon enimmäispituus on 2 minuuttia.
- Palautettavia askelia on 240. Muisti pitää tapahtumat 3000 viimeisestä teosta.
- Agentit lopettavat, jos sivu suljetaan.
- Vierastila peittää näkyvistä mutta ei ole lukko.
- Ajastin soi vain, kun sivu on auki.

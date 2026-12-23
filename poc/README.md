# Tila: toimiva PoC

Selaimessa toimiva työtila, joka toteuttaa Käli 2030 -konseptien ideat oikeina toimintoina.

| Konsepti | Mitä se tekee täällä |
|---|---|
| Kerros | Paneelit elävät syvyydessä: edessä se, mitä teet, muut näkyvissä taaempana. Siirto, koon muutos, rinnakkain, koko ruutu, yleiskuva. |
| Muisti | Jokainen teko on askel aikajanalla. Kelaa koko työtila taaksepäin, palauta kaikki tai vain yksi sovellus. |
| Kiertorata | Aikomuskenttä suorittaa komentoja: `uusi pasianssi`, `1250 * 1,255`, `ajastin 10 min`, `mitä tein 5 min sitten`. Selvät komennot ja niiden ketjut hoituvat säännöillä laitteessa, vapaa puhe Claudella. |
| Ele | Ympyrä: syvä fokus. Siksak: kumoa. Viivat: vaihda paneelia, yleiskuva, työnnä taakse. |
| Ympäristö | Taivas ja teema lasketaan auringon oikeasta korkeudesta Tampereella. |

Sovellukset: Pasianssi, Miinaharava, Muistio, Paint, Laskin, Tiedostot, Selain, Kamera ja Ajastin.

## Claude

Kun säännöt eivät riitä, aikomuksen voi antaa Claudelle. Se käyttää työtilaa työkaluilla (`src/ai/tools.ts`): laskee, kirjoittaa ja muokkaa tiedostoja, piirtää, asettaa ajastimia, järjestää paneeleita, pelaa pasianssia ja kelaa aikajanaa. Koko työn voi kumota yhdellä painalluksella.

- **GitHub Pages:** oma API-avain, joka lähtee selaimesta vain osoitteeseen `api.anthropic.com`. Oletuksena avain säilyy vain välilehden ajan. Muistettuna se on `localStorage`ssa, jota kaikki saman osoitteen sivut voivat lukea, joten käytä avainta, jolla on pieni kulukatto.
- **Claude-artefakti:** käyttää katsojan omaa Claude-tiliä, avainta ei tarvita.

Pyynnön mukana lähtevät tiedostojen nimet, avoinna olevan tekstin alku, viimeisimmät laskut ja pelien tila. Tiedoston koko sisältö lähtee vain, jos Claude lukee sen tehtävää varten.

## Rakenne

- `src/logic/`: puhdas logiikka ilman käyttöliittymää (säännöt, laskin, aikomukset, eleet, aurinko) ja testit
- `src/store.ts`: tila, historia, kumoaminen ja paneelit
- `src/persist.ts`: tallennus IndexedDB:hen, yksi tietue historian askelta kohti
- `src/ai/`: Clauden työkalut, agenttisilmukka, sanelu
- `src/shell/`: työtila, `src/apps/`: sovellukset

## Pikanäppäimet

`Ctrl+K` aikomus, `Alt+1…9` sovellukset, `Alt+Q` seuraava paneeli, `Alt+W` yleiskuva, `Esc` takaisin nykyhetkeen.

## Rajat

- Työtila tallentuu vain tähän selaimeen. Laitteiden välistä synkronointia ei ole.
- Selain näyttää vain sivut, jotka sallivat upotuksen. Muut, kuten Google, Yle ja HS, avautuvat omaan välilehteen. Haku etsii suomenkielisestä Wikipediasta.
- Kamera on päällä vain, kun sen paneeli on edessä. Videon enimmäispituus on 2 minuuttia.
- Historiassa on 240 viimeisintä askelta.
- Ajastin soi vain, kun sivu on auki.

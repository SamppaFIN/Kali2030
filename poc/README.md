# Tila: toimiva PoC

Selaimessa toimiva työtila, joka toteuttaa Käli 2030 -konseptien ideat oikeina toimintoina.

| Konsepti | Mitä se tekee täällä |
|---|---|
| Kerros | Paneelit elävät syvyydessä: edessä se, mitä teet, muut näkyvissä taaempana. Siirto, koon muutos, rinnakkain, koko ruutu, yleiskuva. |
| Muisti | Jokainen teko on askel aikajanalla. Kelaa koko työtila taaksepäin, palauta kaikki tai vain yksi sovellus. |
| Kiertorata | Aikomuskenttä suorittaa komentoja: `uusi pasianssi`, `1250 * 1,255`, `ajastin 10 min`, `mitä tein 5 min sitten`. Säännöt ajetaan laitteessa, tekoälyä ei käytetä. |
| Ele | Ympyrä: syvä fokus. Siksak: kumoa. Viivat: vaihda paneelia, yleiskuva, työnnä taakse. |
| Ympäristö | Taivas ja teema lasketaan auringon oikeasta korkeudesta Tampereella. |

Sovellukset: Pasianssi, Miinaharava, Muistio, Paint, Laskin, Tiedostot ja Ajastin.

## Rakenne

- `src/logic/`: puhdas logiikka ilman käyttöliittymää (säännöt, laskin, aikomukset, eleet, aurinko) ja testit
- `src/store.ts`: tila, historia, kumoaminen ja paneelit
- `src/persist.ts`: tallennus IndexedDB:hen, yksi tietue historian askelta kohti
- `src/shell/`: työtila, `src/apps/`: sovellukset

## Pikanäppäimet

`Ctrl+K` aikomus, `Alt+1…7` sovellukset, `Alt+Q` seuraava paneeli, `Alt+W` yleiskuva, `Esc` takaisin nykyhetkeen.

## Rajat

- Kaikki tallentuu vain tähän selaimeen. Laitteiden välistä synkronointia ei ole.
- Historiassa on 240 viimeisintä askelta.
- Ajastin soi vain, kun sivu on auki.

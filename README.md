# Käli 2030

Seitsemän interaktiivista 3D-konseptia siitä, miltä käyttöliittymä voisi tuntua vuonna 2030. Ikkunoiden ja valikoiden tilalla on syvyys, agentit, aika ja eleet, ja lopuksi ne yhdessä.

**Demo:** https://samppafin.github.io/Kali2030/

## Toimiva työtila (PoC)

**https://samppafin.github.io/Kali2030/poc/** (lähdekoodi kansiossa [`poc/`](poc/))

Konseptien ideat oikeina toimintoina: seitsemän sovellusta, jotka jakavat saman tilan, historian ja tiedostot.

## Konseptidemot

| Demo | Idea | Kokeile |
|---|---|---|
| [Tila OS](https://samppafin.github.io/Kali2030/#tila) | Kaikki yhdessä työpöydässä | Ympyräele vie syvään fokukseen, aikaliukusäädin aiempiin versioihin |
| [Kerros](https://samppafin.github.io/Kali2030/#kerros) | Syvyys kertoo, mihin keskityt | Napauta paneelia, niin se lentää eteen |
| [Kiertorata](https://samppafin.github.io/Kali2030/#kiertorata) | Aikomus, ei sovelluksia | Raahaa kehää ja päätä, kun agentti odottaa |
| [Muisti](https://samppafin.github.io/Kali2030/#muisti) | Aika on syvyyttä | Rullaa aikajanaa tai kysy ”Mitä tiistaina päätettiin?” |
| [Ele](https://samppafin.github.io/Kali2030/#ele) | Käli ilman nappeja | Piirrä ympyrä, ruksi, nuoli tai siksak |
| [Rakentuva](https://samppafin.github.io/Kali2030/#rakentuva) | Käli kokoaa itsensä tehtävästä | Kerro tehtävä ja lisää tai poista osia |
| [Ympäristö](https://samppafin.github.io/Kali2030/#ymparisto) | Käli, joka huomaa tilanteen | Säädä etäisyyttä, valoa ja melua tai simuloi koko päivä |

Konseptidemojen sisältö on keksittyä esimerkkiä, ja agenttien edistyminen on simuloitu.

## Tekniikka

Konseptidemot: React, TypeScript, React Three Fiber ja Vite. Niistä repossa on valmis tuotantobuild (`index.html` ja `assets/`). PoC rakennetaan lähdekoodista julkaisun yhteydessä. Fontit ovat mukana, joten sivu ei hae mitään ulkoisista palveluista.

Konseptidemot paikallisesti: `npx serve .`

PoC paikallisesti: `cd poc && npm install && npm run dev`

Push `main`-haaraan julkaisee sivun automaattisesti GitHub Pagesiin.

# Silly Poker
Privé multiplayer pokerroom (2-8 spelers). Node.js + WebSockets, opslag in `rooms.json`.

## Op GitHub zetten (telefoon)
1. Pak de ZIP uit (Bestanden-app).
2. Ga in je browser naar github.com, maak een nieuwe (privé) repository.
3. Kies "uploading an existing file", selecteer alle bestanden en tik op "Commit changes". `.gitignore` mag je overslaan.

## Online zetten (Render, gratis instance)
1. Maak een account op render.com en koppel GitHub.
2. New > Web Service > kies je repository.
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`. Instance type: Free.
4. Open het adres `https://jouwnaam.onrender.com`.

Beperkingen van gratis: na 15 minuten zonder verkeer gaat de server slapen (opstarten duurt ongeveer een minuut) en `rooms.json` gaat verloren bij slapen, herstart of nieuwe versie. Refreshen en korte disconnects tijdens het spelen werken wel. Voor blijvende opslag: eigen computer of server met een vaste schijf (zet eventueel `DATA_FILE`).

## Zelf starten (computer)
Installeer Node.js 18+, dan `npm install`, `npm start`, open http://localhost:3000. Testen: `npm test`.

## Vrienden uitnodigen
Vul je naam in > Room maken > Kopieer uitnodigingslink > stuur die. De host start het spel. De link bevat alleen de roomcode; je plek wordt in je eigen browser onthouden.

## Keuzes in de regels
- Ruil met river: de twee kaarten wisselen van plaats. Wil je dat je oude kaart naar de discard pile gaat en de river uit de blinde stapel wordt aangevuld: zet `RIVER_SWAP_DISCARDS=true` in `game.js`.
- Wie past, doet nog mee aan de showdown.
- Na vuile was komt er een nieuwe river, die niet opnieuw wordt gecontroleerd.
- Is een speler offline tijdens zijn beurt, dan kan een ander hem laten passen.

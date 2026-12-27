# Mijn voeding

Voedingsdagboek voor op de telefoon, met micronutriënten, barcodescanner, scores en tips. Werkt als installeerbare web-app via Chrome.

- `doel.js`: advies voor cutten, onderhouden of bulken, met calorieën en macro’s.
- `eten.js`: tijdstippen, porties en zoeken in producten, maaltijden en dagboek.
- `vergelijk.js`: legt je dagen naast de producten die Cronometer naar Health Connect schreef, voor het overstappen.
- `index.html`, `app.js`, `app.css`, `stoffen.js`: de app. Je dagboek staat in IndexedDB op het toestel, nooit in deze repository.
- `basis.json`: basisproducten met micronutriënten.
- `sync.js`: houdt gekoppelde toestellen gelijk via de back-up in Google Drive (samenvoegen per dag en per regel).
- `gebaren.js`: slepen, swipen en het menu per regel in het dagboek.
- `beeld.js`: kleuren per macro, balken, eetmomenten en plaatjes per soort eten.
- `kies.js`: meerdere regels kiezen, en hele dagen kopiëren.
- `foto.js`: camera in de app, foto's verkleinen en het concept dat bewaard blijft als Android de app afsluit.
- `macro.js`: waar eiwit, koolhydraten, vet en calorieën uit komen, van meeste naar minste.
- `zeker.js`: marge van geschatte calorieën (foto, grof schatten, snel invullen).
- `rapport.js`: dagrapport.
- Balkjes: groen, oranje, rood en grijs, zie `toneNut` in `app.js`.
- `check.js`: waarschuwt voor waarden die niet kunnen.
- `supp.js`: supplementen per dosis invoeren.
- `grof.js`: uit eten grof schatten.
- `week.js`: weekrapport.
- `gerechten.js`, `menu.js`: gerechten, weekmenu en boodschappenlijst.
- `rest.js`: ideeën voor de calorieën die vandaag over zijn.
- `micros.js`: producten waarvan vitamines en mineralen ontbreken, en ze aanvullen.
- `koppeling.gs`: script voor Google Apps Script dat een back-up en een dagoverzicht in je eigen Google Drive zet.
- `sw.js`: bewaart de app offline. Draai `node bouw.cjs` na elke wijziging, anders krijgt niemand de nieuwe versie.

## Bronnen

- Basisproducten: USDA National Nutrient Database for Standard Reference, Release 28 (publiek domein). Nederlandse namen zijn toegevoegd; koolhydraten zijn omgerekend naar de Europese telling zonder vezels.
- Barcodes en merkproducten: [Open Food Facts](https://world.openfoodfacts.org), Open Database License.
- Aanbevolen hoeveelheden: Voedingscentrum, mei 2025 (Gezondheidsraad en EFSA).
- NEVO (RIVM) zit niet in de app, maar kun je er zelf in laden.
- Barcodelezer als de browser er geen heeft: [barcode-detector](https://github.com/Sec-ant/barcode-detector) en [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT).
- Lettertype: Barlow (SIL Open Font License).

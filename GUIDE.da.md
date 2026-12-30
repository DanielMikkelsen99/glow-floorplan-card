# Glow Floorplan Card – installation, opsætning og dashboard

**Miljø:** Home Assistant OS (192.168.0.206) · Ekstern adgang: `https://ha.dmweb.dk`
**Kort:** Glow Floorplan Card (`DanielMikkelsen99/glow-floorplan-card`), installeret via Marketplace
**Formål:** En plantegning, hvor hvert rum lyser i lampernes rigtige farve og lysstyrke. Rum pulserer ved bevægelse, robotter og vaskemaskine får en statusring, og tegningen kan vises i 2D og 3D med flere etager. Alt redigeres med træk-og-slip direkte i dashboard-editoren.

---

## 1. Overblik

| Hvad | Hvor |
|---|---|
| Kildekode og releases | `https://github.com/DanielMikkelsen99/glow-floorplan-card` |
| Installeret fil | `/config/www/community/glow-floorplan-card/glow-floorplan-card.js` |
| Dashboard-ressource | Oprettes automatisk af Marketplace |
| Selve plantegningen | Dashboard *Forside* → visningen *Plantegning* (`/dashboard-forside/plantegning`) |
| Kopi, der læser fra Forside | Dashboard *Tablet* → *Plantegning* (`/dashboard-tablet/plantegning`) |

> Plantegningen vedligeholdes **kun ét sted**: på Forside. Tablet-kortet henter den derfra med `layout_from`, så ændringer vises begge steder.

---

## 2. Forudsætninger

- [ ] Home Assistant 2024.1 eller nyere (Marketplace kræver 2026.11; på ældre versioner bruges HACS)
- [ ] Marketplace er åbnet én gang, og advarslen om community-projekter er accepteret
- [ ] En GitHub-konto er forbundet i Marketplace (kræves for at tilføje et eget repository)

---

## 3. Installation

1. Gå til **Indstillinger → Marketplace**.
2. Tryk **⋮** øverst til højre → **Add from link** (i HACS: **Custom repositories**).
3. Indsæt `https://github.com/DanielMikkelsen99/glow-floorplan-card` og vælg typen **Dashboard** (i HACS: *Dashboard* / *Plugin*).
4. Find **Glow Floorplan Card** på listen og tryk **Download / Installér**.
5. Genindlæs browseren eller appen. På telefonen: **Indstillinger → Companion app → Fejlfinding → Nulstil frontend-cache**.

Marketplace registrerer selv kortet som dashboard-ressource. Der skal **ikke** tilføjes noget manuelt under *Ressourcer*.

### Manuel installation (kun hvis Marketplace ikke kan bruges)

1. Hent `glow-floorplan-card.js` fra seneste release på GitHub.
2. Læg filen i `/config/www/`.
3. Gå til **Indstillinger → Dashboards → ⋮ → Ressourcer → Tilføj ressource**, URL `/local/glow-floorplan-card.js?v=1.4.3`, type **JavaScript-modul**.
4. Hæv `?v=` ved hver opdatering, ellers bruger browseren den gamle fil fra sin cache.

---

## 4. Tilføj kortet til et dashboard

### Ny plantegning

1. Åbn dashboardet → **⋮ → Rediger dashboard**.
2. Tilføj en ny visning med typen **Panel (1 kort)**, så plantegningen fylder hele skærmen. Slå eventuelt **Subview** til og angiv en tilbage-sti, hvis siden åbnes fra en knap.
3. Tryk **+ Tilføj kort**, søg efter **Glow Floorplan Card** og vælg det.
4. Byg tegningen i den visuelle editor (se afsnit 5), og tryk **Gem**.

### Samme plantegning på et andet dashboard

Brug kodeeditoren på kortet og indsæt:

```yaml
type: custom:glow-floorplan-card
layout_from: dashboard-forside
```

Kortet læser det første Glow Floorplan Card på det angivne dashboard. Sådan er Tablet sat op.

### Knap, der åbner plantegningen

En knap eller et heading-badge med:

```yaml
tap_action:
  action: navigate
  navigation_path: /dashboard-tablet/plantegning
```

---

## 5. Opsætning i editoren

Editoren har faner øverst:

| Fane | Bruges til |
|---|---|
| **Enheder** | Træk ikoner på plads. Klik på et ikon for at vælge entitet, ikon og hvad der sker ved tryk. **+ Måling** tilføjer en værdi-chip, fx temperatur. |
| **Rum** | Klik på et rum og træk i hjørnerne. Den blå prik flytter navnet. Tilføj eller fjern hjørner for L-formede rum. Hjørner snapper til naborum; hold **Alt** for at flytte frit. |
| **Åbninger** | Fjern væggen mellem to rum (fx stue og spisestue). |
| **Møbler** | Vælg et møbel, træk det på plads, ændr størrelse med den blå prik og drej i trin på 90°. Blandt møblerne er *Trappe op*, *Trappe ned*, *Fjernsyn*, *Natbord*, *Badekar*, *Håndvask*, *Reol*, *Tremmeseng*, *Plante*, *Tæppe (gulv)*, *Brusekabine*, *Håndvask (væghængt)*, *Køkkenbord (tomt)*, *Køkkenø*, *Barstol*, *Køleskab (højt)*, *TV-bord*, *Standerlampe*, *Sidebord*, *Bænk*, *Skrivebord (uden stol)* og *Kontorstol*. Barstole kan stå ind under køkkenøens bordplade. Listen er delt i grupper (**Lamper & lys** først) og har et søgefelt; Enter tilføjer det første fund. |
| **Døre & vinduer** | Tegn døre og vinduer i væggene. Den orange ende er hængslet. Kobl en sensor på, så døren tegnes åben, når den er åben. **↻ Drej 90°** drejer døren, vinduet eller åbningen. Typen *Åbning (uden dør)* gør en dør til et hul i væggen, og **Gør til dør** gør det modsatte. |
| **Kortindstillinger** | Størrelse på tegnefladen, tema (auto/dag/nat), glødstyrke og 3D-indstillinger. |

### Etager

- Vælg, tilføj, omdøb, flyt og slet etager øverst i editoren.
- Tryk **★ Standard** på den etage, kortet skal åbne på (hos os: *Stueetage*).
- På kortet viser en gul prik ved en anden etage, at der er tændt lys dér; en blå prik, at der er bevægelse.

### 2D og 3D

Knappen **2D / 3D** står over tegningen. Valget huskes pr. browser. Startvisning og knappen kan styres i koden:

```yaml
view: 2d            # eller 3d
view_toggle: true   # false skjuler knappen
```

### Drej og zoom i 3D

I 3D kan du trække plantegningen til siden med en finger eller musen for at dreje huset hele vejen rundt. Knib med to fingre for at zoome ind på et rum, og flyt dem for at panorere. Når der er zoomet ind, flytter én finger (eller musen) plantegningen; hold Shift nede, mens du trækker, for at dreje den. Drejer du de to fingre, drejer huset med. På en computer zoomer du med Ctrl + scrollhjul eller ved at knibe på pladen. Stryger du lodret, scroller siden som normalt, og et tryk lige efter en drejning tænder eller slukker ikke noget.

Vinklen huskes pr. dashboard i den browser. Knappen **⟲** ved siden af 2D/3D sætter vinkel og zoom tilbage. `view_3d: { interactive: false }` slår det fra.

### Ægte lys og sol i 3D

I 3D lyser lamperne ikke kun på gulvet: væggene og møblerne i lampens eget rum får lampens farve, kraftigst tæt på lampen og på de flader, der vender mod den. Lyset stopper ved væggene.

Om dagen falder skyggerne efter den rigtige sol (`sun.sun`), og hvor solen skinner på et vindue, falder der et stykke sollys ind på gulvet. Sæt `north` til den retning, nord vender på din tegning, i grader med uret fra op: 0 er op, 90 til højre, 180 ned og 270 til venstre. `sun: false` giver faste skygger, og `light_3d: false` lader lamperne kun lyse på gulvet. Når nord er sat, viser et lille kompas nederst til venstre på tegningen, hvor nord er; i 3D drejer det med huset. `compass: false` skjuler det.

### Kopiér og indsæt

På en computer: vælg noget på tegningen (enhed, rum, åbning, dør, vindue eller møbel) og tryk **Ctrl+C**, derefter **Ctrl+V** (på Mac ⌘C / ⌘V). Kopien lægges lidt forskudt; tryk Ctrl+V igen for flere. Du kan skifte etage, før du indsætter.

### Tryk på et rum

Et tryk på et rum tænder eller slukker alle lamper i rummet samlet: er én tændt, slukker alle, ellers tændes alle. Kortet finder selv lamperne ud fra, hvor ikonerne står, og kontakter med *Gløder* tæller med. Flytter du et ikon til et andet rum, følger det med. Et hold på rummet åbner detaljerne. Vil et rum kun styre sin ene enhed, sæt `tap_devices: false`.

### Gulv i rummene

Under **Gulv** i rum-panelet vælges gulvtæppe, fliser, klinker, træ (plankegulv), sildeben eller laminat. Gulvet vises i 2D og 3D, om dagen og om natten, og lyset fra lamperne ligger stadig hen over.

Står gulvet på **Automatisk**, får badeværelser, toiletter og bryggers (ud fra navnet) fliser, og alle andre rum får plankegulv. **Intet (ensfarvet)** giver det gamle ensfarvede gulv. Vil du ændre standarden for hele kortet, sæt `floor_default` (fx `none` eller `laminate`).

Hver lampe gløder omkring sig selv i sin egen farve, kraftigst ved lampen og svagere udad; resten af rummet forbliver mørkt. Jo højere lysstyrke, jo større glød. Størrelsen justeres med `glow_radius` (standard 95).

Møbler i lampens glød kaster en blød skygge væk fra lampen. Skyggens længde afhænger af møblets højde og af, hvor højt lampen hænger: loftlamper (ikon med *ceiling*) regnes som højt oppe, standerlamper (*lamp*) i hovedhøjde og bordlamper (*desk*, *table*, *bedside*) lavt. Sæt `light_height` på en enhed for at angive højden selv, eller `light_shadows: false` for at slå skyggerne fra.

### 2D med dybde

På dashboardet ses 2D gennem et kamera lige over midten af boligen: væggene viser top og inderside, og møblerne står op, som et billede taget fra loftet. Editoren viser stadig den flade tegning. `perspective_2d: false` giver den flade tegning på dashboardet, og `perspective_distance` (standard 1.7) styrer kameraets højde – lavere tal giver mere udtalte vægge.

Om natten er farverne mørke og varme i stedet for blågrå, så et rum med tændt lys ligner et hjem om aftenen.

### Fjernsyn, der lyser

Vælg møblet *Fjernsyn*. Under **Enhed** vælges det, der viser om fjernsynet er i brug, fx en strømsensor (`sensor.fjernsyn_power_2`). Under **Standby under** skrives grænsen i watt (standard 5 W). Over grænsen sender fjernsynet en blød hvid lyskegle ud over gulvet, og i 3D lyser skærmen. En mediaafspiller eller et stik virker også – så lyser det, når det er tændt.

### Lamper og LED-strimler som møbler

Lamper kan sættes ind som møbler i stedet for ikoner. Vælg en lampe under **Lamper & lys**, og skriv lys-enheden i feltet **Lys**. Så tegnes den rigtige lampe, og lyset kommer fra den: ud af bunden på en loftlampe, ud af top og bund på en stander- og bordlampe. Et tryk på lampen tænder/slukker den, et hold åbner detaljerne.

Typer: *Loftlampe – plafond*, *Spot (indbygget)*, *Spotskinne*, *Pendel – kuppel*, *Pendel – kugle* (lyser hele vejen rundt), *Pendel – klynge*, *Standerlampe* og *Bordlampe* (stiller sig selv oven på møblet under den). Et *Natbord* med **Lys** tænder sin egen lille lampe. Ny type *Pendel – stang*: en vandret stang med flere skærme over fx spisebordet. Under **Skærm** vælger du materialet (glat metal, opalglas, stof/linned, rispapir, flet/rattan eller træ-lameller), og under **Farve** farven (hvid, sort, grå, messing, træ, naturfiber). Lamperne tegnes massive med skygger; tændt lyser stof, papir og opal igennem, og pæren skinner frem mellem flet og lameller. Pendler hænger i højden **Højde** (underkant, standard 140 ≈ 1,7 m).

Alle andre møbler kan få en **LED-strimmel i bunden**: skriv lys-enheden i **LED i bunden**. Køkkenbord, kommode, skab, TV-bord osv. lyser kun på forsiden; køkkenø, senge og sofaer hele vejen rundt. Vælg selv under **LED-side**.

Fjernsynets lys flimrer en smule, mens det er tændt, som om noget afspilles.

### Hurtigpanel: styr alt fra plantegningen

Hold fingeren på en lampe, en enhed eller et rum i et halvt sekund, så åbner et lille panel direkte på kortet: lysstyrke, farvetemperatur og farver for lamper; tænd/sluk for kontakter; position for gardiner; temperatur for radiatorer; afspilning og lydstyrke for højttalere; start/pause/hjem for robotter. Et rum viser alle sine lamper samlet, rummets øvrige enheder og – med Glow Vacuum Map – knapperne **Støvsug / Mop / Begge** og **+ Vælg flere rum**. **Detaljer** åbner Home Assistants eget vindue.

### Kameraer

Et kamera på kortet viser sit synsfelt som en blød kegle. Retning, vinkel og længde indstilles under enheden i editoren. Tryk på kameraet viser live-billedet oven på plantegningen.

### Udelamper, garageport, biler og gardiner

- **Udelamper** (*Udelampe – op/ned* og *Udelampe – lanterne* under *Ude & biler*): sæt dem på ydersiden af en væg med ryggen mod muren. Med en lys-enhed lyser de jorden foran huset op og muren op/ned. Tryk tænder/slukker.
- **Garageport**: vælg *Garageport* som type på en dør og skriv portens enhed (cover eller switch). Kortet viser, hvor åben porten er; tryk åbner/lukker.
- **Biler**: sedan, stationcar og elbil-SUV med farvevalg. *Hjemme/væk* (device_tracker, person eller binary_sensor) viser bilen, når den er hjemme, ellers en stiplet p-plads. *Lader* får ladestikket til at lyse grønt.
- **Gardiner** på vinduer: vælg *Rullegardin* eller *Persienne* og skriv gardinets enhed. Kortet viser, hvor langt det er trukket ned (og persiennens vinkel), og solindfaldet gennem vinduet bliver mindre tilsvarende.

### Elbiler: batteri, rækkevidde og menu

Bilen viser **batteri i %, rækkevidde og ⚡, når den lader** direkte på plantegningen. Hold fingeren på bilen for dens menu: batteri, rækkevidde, ladestatus, **kabinetemperatur**, **klima** (− temperatur + og start/stop), **afisning** og bilens låse og klapper. Enhederne findes selv blandt bilens egne enheder; vil du vælge dem selv, står felterne under bilen i editoren (grå tekst = det, kortet har fundet).

### Radiatorer, aircondition og gulvvarme

- **Radiator** og **Aircondition** findes under *Varme & køling* i møbellisten. Vælg termostaten (climate). Radiatoren gløder varmt, når den varmer; airconditionen blæser blå luft, når den køler.
- **Varmekilde** vælges på rummet; gulvet bliver varmt farvet, mens det varmer. Feltet vises kun, når rummet har en radiator, aircondition eller gulvvarme (placeret i rummet eller i dets område).
- **Brændeovn** (under *Varme & køling*): vælg en temperaturføler (brænder over 45 °C, kan ændres), en kontakt eller en termostat. Ilden lyser i lågen og varmer gulvet foran, mens den brænder.
- Hold fingeren på en radiator, en aircondition eller et rum: − og + justerer 0,5 °C ad gangen (flere tryk lægges sammen og sendes samlet), med den ønskede temperatur i midten og den aktuelle under.

### Målinger i farve

Under *Kortindstillinger → Målinger* vælger du *Farve på rummet + lille tal*. Hvert rums gulv farves efter temperaturen: blåt, når det er koldt, grønt omkring 20–23 °C og orange til rødt, når det er varmt. Målingerne bliver til små tal, f.eks. `22,4° · 61%`. En måling kan have to enheder (*Entitet 2*), f.eks. temperatur og fugtighed på badeværelset. Hold på et rum for at se dets målinger øverst i kortet; tryk på en for historikken.

### Hvidevarer, affald og dørklokke

- **Restid:** melder en maskine selv sin restid (fx en vaskemaskine med egen integration), får ikonet en cirkel, der fyldes op, og minutterne tilbage. Sidder den bag en smart stikkontakt, vises den som før.
- **Skraldespande** (under *Affald*): sort, grønt og blåt låg samt rød boks til farligt affald. Vælg en sensor med dage til tømning. Spanden lyser fra kl. 17 dagen før til kl. 12 på tømmedagen og står i kioskens *Lige nu*.
- **Dørklokke:** sæt dørklokkens kamera på plantegningen. Når der ringes, pulserer klokken og døren ved siden af, og kiosken viser kamerabilledet i 30 sekunder (eller til man trykker).

### Have og terrasse

Under *Have & terrasse* i møbellisten: havebord med stole, loungesofa, liggestol, parasol og tre levende møbler:
- **Terrassevarmer** med en kontakt: gløder varmt rundt om sig, når den er tændt. Tryk tænder/slukker.
- **Markise** med sin cover-enhed: sæt den lange bagkant mod ydersiden af væggen. Den tegnes så langt ude, som markisen er kørt ud. Tryk kører den ud eller ind.
- **Vanding** med en kontakt eller ventil: cirklen er området, der vandes, og vandet sprøjter, mens den kører. Tryk tænder/slukker.

### Vægge i 3D og vinduer fra gulv til loft

- I 3D står **Lav / Halv / Fuld** ved siden af 2D/3D: en lav kant, halv højde eller til loftet. Valget huskes i browseren. 2D er uændret.
- Fulde vægge er så høje som et rigtigt rum i din tegnings målestok (regnet ud fra dørenes bredde). Vinduer har brystning og væg over sig, og døre har væg over karmen – undtagen vinduer fra gulv til loft.
- Sæt flueben i *Gulv til loft* på et vindue, så glasset (og solindfald og gardin) går helt ned til gulvet.

### Flyt musikken mellem højttalere

En højttaler, der spiller og kan grupperes (f.eks. Sonos), får en lille node. Træk noden hen på en anden højttaler på plantegningen, så flytter musikken derhen og fortsætter.

### Rum koblet til områder

Et rum hører til området i Home Assistant med samme navn (eller det, du vælger under *Område*). Når du vælger rummet i editoren, ser du områdets enheder, der ikke er på plantegningen endnu: **+** sætter én ind i rummet, **Bevægelse** gør en bevægelsessensor til rummets, og **Tilføj alle** tager dem alle. Under fanen *Rum* fylder **+ Enheder fra områder** alle rum på én gang.

### Sprog

Kortet og editoren findes på dansk og engelsk. Som standard følger de brugerens sprog i Home Assistant (dansk → dansk, alt andet → engelsk). Under *Kortindstillinger → Sprog* kan du låse det til dansk eller engelsk.

### Kioskvisning og gæstetilstand

Til en tablet på væggen. Under *Kioskvisning og gæstetilstand* i editoren:
- *Når adressen ender på ?kiosk*: dashboardet åbnet med `?kiosk` (f.eks. `/dashboard-forside/0?kiosk`) bliver til kiosk; telefoner uden `?kiosk` ser det normale kort. *Altid* bruges til et dashboard kun til tabletten.
- Home Assistants menu og topbjælke skjules. Ved siden af plantegningen: ur, dato, vejr, etageknapper, **scener**, **Lige nu** (tændte lys med Sluk-knap, åbne døre/vinduer, robotter, musik) og alarmen. Scener, advarsler og *Mere i "Lige nu"* vises som brikker i editoren: × fjerner en, feltet tilføjer. Alarmen kan vises med knap, kun som visning eller skjules helt. **Advarsler** (vandlæk, røg …) fylder skærmen, indtil man trykker dem væk.
- Efter et minut uden berøring går den tilbage til oversigten; om natten dæmpes skærmen. Hold på uret i 3 sekunder for at forlade kiosken.
- **Gæstetilstand** slås til og fra med lås-knappen i kiosken og kræver PIN-koden. Den styres af en kontakt (input_boolean), og mens den er tændt, kan tabletten kun bruge det, du har krydset af under *Gæster må*. Telefoner og andre dashboards påvirkes ikke.

### Byg en etage fra støvsugerkortet

Har du **Glow Vacuum Map**, viser en tom etage i editoren **Byg etagen fra støvsugerkort**. Rummene bygges i rigtig størrelse ud fra støvsugerens rum (1 enhed = 12 mm), så møblerne passer. Hvor rummenes rammer overlapper, får det mindste rum pladsen, og større rum bliver L-formede. Vælg drejning og evt. spejlvending, så det vender som din tegning; lærredet vokser, hvis huset ikke kan være der. Så længe etagen kun har de byggede rum, kan du trykke **Byg igen** med en anden drejning. Rummene beholder støvsugerens navne, så robotten straks findes på kortet. Ret væggene til under **Rum** bagefter.

### Møbler i 3D og placering

I 3D er møblerne bygget af rigtige dele: sofaer med ryglæn, armlæn, puder og ben, senge med gavl, madras og puder, borde på ben, spisebord med stole, skrivebord med skærm og kontorstol, kommode og skab med fronter. Stof og træ har en let tekstur.

Står et møbel ind i en væg eller et andet møbel, flyttes det på dashboardet den korteste vej fri (højst 80 enheder). Editoren viser stadig de gemte placeringer. Slås fra med `avoid_overlap: false`.

### Skygger og dybde

Gulvet bliver mørkere ind mod væggene, og vægge og møbler kaster bløde skygger. Slås fra med `shading: false`.

### Statusring (robotter og vaskemaskine)

Støvsugere og plæneklippere får automatisk en grøn, pulserende ring, mens de kører, og en rød ved fejl. Andre enheder kan få ringen med `ring_states`. Eksempel fra kælderen:

```yaml
- entity: input_boolean.vaskemaskine_korer
  icon: mdi:washing-machine
  ring_states: ["on"]
  tap_action:
    action: more-info
    entity: sensor.kaelder_vaske_torre_elektrisk_effekt
  x: 420
  y: 595
```

`input_boolean.vaskemaskine_korer` styres af automationen *Vaske-tørre – færdig og elpris*.

### Robotten kører rundt på plantegningen

Med integrationen [Glow Vacuum Map](https://github.com/DanielMikkelsen99/glow-vacuum-map) flytter støvsuger-ikonet sig live hen, hvor robotten er, med et kort spor efter sig. Der skal ikke sættes noget op: kortet finder positions-sensoren ud fra støvsugeren og lægger robottens kort oven på plantegningen ved at matche rumnavnene (robottens "Kitchen" er jeres "Køkken", "Gangen" er "Gang" osv.). Der skal være mindst to rum med navne, der passer.

Hedder et rum noget helt andet i Xiaomi-appen, kan det rettes med `room_map`:

```yaml
- entity: vacuum.xiaomi_de_1152154335_d102gl
  icon: mdi:robot-vacuum
  x: 230
  y: 645
  room_map:
    "Rum 21": Spisestue
```

`trail: false` slår sporet fra, og `track: false` slår live-positionen fra.

### Tidslinje: de sidste 24 timer

Ur-knappen over plantegningen åbner en skyder over de sidste 24 timer. Træk i den (eller tryk afspil), så viser plantegningen huset, som det så ud på det tidspunkt: lys, døre, bevægelse, robotter og hvidevarer. Yderst til højre er live igen. Der skal ikke sættes noget op: kortet læser Home Assistants egen historik for de enheder, der allerede er på plantegningen, og kun når tidslinjen åbnes.

- **Hændelser:** en liste over hvad der er sket (lys tændt og slukket, døre og vinduer åbnet, robotter, hvidevarer, dørklokke, enheder der blev utilgængelige), nyeste først. Tryk på en for at hoppe dertil.
- **Varmekort:** rummene farves efter, hvor tit bevægelsessensorerne har slået til.
- **Robotspor:** hvor robotterne har kørt, én streg pr. tur. Kræver positioner i historikken (positions-sensorens `runs`-attribut eller optagede `x`/`y`); knappen vises kun, når der er et spor.

Tidslinjen vises ikke i editoren eller for gæster i kioskvisning. Slås fra med `timeline: false` eller under *Kortindstillinger* i editoren.

---

## 6. Opdatering

1. Når en ny release er udgivet på GitHub, vises opdateringen under **Indstillinger → Opdateringer** og i Marketplace.
2. Tryk **Opdatér**, og genindlæs bagefter browseren/appen (nulstil frontend-cachen på telefonen).
3. Vil du se den med det samme: Marketplace → **Glow Floorplan Card → ⋮ → Refresh information**.

### Ny release (når kortet er ændret)

1. Hæv `VERSION` øverst i `glow-floorplan-card.js` (fx `1.4.3` → `1.4.4`).
2. På GitHub: **Releases → Draft a new release** (direkte: `github.com/DanielMikkelsen99/glow-floorplan-card/releases/new`).
3. **Choose a tag** → skriv `v1.4.4` → **Create new tag on publish**, target `main`.
4. Titel `v1.4.4`, eventuelt **Generate release notes**, og tryk **Publish release**.
5. Workflowen *Release* lægger kortfilen på releasen. Den fejler, hvis tagget ikke passer til `VERSION` i filen.

---

## 7. Fejlsøgning

| Problem | Løsning |
|---|---|
| "Custom element doesn't exist: glow-floorplan-card" | Ressourcen er ikke indlæst. Genindlæs, nulstil frontend-cachen, og tjek under *Ressourcer*, at `/local/community/glow-floorplan-card/glow-floorplan-card.js` findes. |
| Ændringer i kortet vises ikke efter opdatering | Browseren bruger en gammel fil fra cachen. Hård genindlæsning eller *Nulstil frontend-cache* i appen. |
| Tablet viser en besked om, at plantegningen hentes fra Forside | Det er editoren på Tablet-kortet. Rediger tegningen på Forside i stedet. |
| Kopien med `layout_from` viser en fejl | Tjek, at dashboardets url-sti er rigtig (`dashboard-forside`), og at der ligger et Glow Floorplan Card på det. |
| Et rum lyser ikke | Lampen skal stå **inde i rummet** som enhed. Lamper uden for alle rum får kun en svag glorie. |
| Ingen statusring | Ringen vises kun, når entitetens tilstand står i `ring_states` (eller er `cleaning`/`mowing`/`returning` for robotter). |
| Marketplace kan ikke tilføje repoet | Forbind en GitHub-konto i Marketplace, og acceptér første-gangs-advarslen. |

---

*Oprettet 23.11.2026. Installeret version: v1.4.3.*

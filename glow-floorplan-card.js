/*
 * Glow Floorplan Card for Home Assistant
 * https://github.com/DanielMikkelsen99/glow-floorplan-card
 *
 * A dependency-free Lovelace card that draws a floor plan, lets every room
 * glow in the actual colour and brightness of its lamps, pulses rooms on
 * motion, switches between day and night, and ships with a drag-and-drop
 * visual editor.
 *
 * License: MIT
 */

const VERSION = "1.25.1";
const CARD_TAG = "glow-floorplan-card";
const EDITOR_TAG = "glow-floorplan-card-editor";

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const DEFAULT_ICONS = {
  light: "mdi:lightbulb",
  switch: "mdi:power-socket-eu",
  fan: "mdi:fan",
  vacuum: "mdi:robot-vacuum",
  lawn_mower: "mdi:robot-mower",
  lock: "mdi:lock",
  cover: "mdi:window-shutter",
  climate: "mdi:thermostat",
  media_player: "mdi:speaker",
  binary_sensor: "mdi:checkbox-blank-circle-outline",
  sensor: "mdi:eye",
  camera: "mdi:cctv",
  scene: "mdi:palette",
  script: "mdi:script-text",
  input_boolean: "mdi:toggle-switch",
};

const ACTIVE_STATES = ["on", "open", "unlocked", "playing", "cleaning", "mowing", "returning", "heating", "cooling"];
const BUSY_STATES = ["cleaning", "returning", "mowing"];
const ERROR_STATES = ["error"];

const PALETTE = {
  day: {
    bg: "transparent",
    floorA: "#eef1f7",
    floorB: "#dfe4ee",
    wall: "#ffffff",
    opening: "#e7ebf3",
    dash: "#c9d0de",
    text: "#5b6478",
    shadow: 0.5,
    ao: 0.34,
    cast: 0.26,
  },
  night: {
    bg: "transparent",
    floorA: "#3a342e",
    floorB: "#2f2a25",
    wall: "#5e574f",
    opening: "#38332e",
    dash: "#5d564e",
    text: "#cfc4b6",
    shadow: 0.6,
    ao: 0.55,
    cast: 0.42,
  },
};

const domainOf = (entityId) => (entityId || "").split(".")[0];

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const clone = (o) => JSON.parse(JSON.stringify(o));

const slug = (s) =>
  String(s || "rum")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "oe")
    .replace(/å/g, "aa")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "rum";

function fireEvent(node, type, detail) {
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

/* ---------- Language ---------- */

/** "da" or "en" for the card being drawn: `language` in the config, else Home Assistant's language. */
let LANG = "da";
function setLang(config, hass) {
  const want = config && config.language && config.language !== "auto" ? config.language : (hass && ((hass.locale && hass.locale.language) || hass.language)) || "da";
  LANG = String(want).toLowerCase().startsWith("da") ? "da" : "en";
  return LANG;
}

/** Translates a Danish UI text (the key) to English when needed; {x} are filled from vars. */
function tx(key, vars) {
  let out = LANG === "da" ? key : EN[key] !== undefined ? EN[key] : key;
  if (LANG !== "da" && EN[key] === undefined && typeof window !== "undefined" && window.__glowMissing) window.__glowMissing.add(key);
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k]));
  return out;
}

/**
 * Translates the static texts of freshly built HTML (text and title/placeholder) in English.
 * Plans (svg), entity lists (datalist) and anything marked data-nt (names from Home Assistant) are left alone.
 */
function localize(root) {
  if (LANG === "da" || !root) return;
  const skip = (el) => el.tagName === "svg" || el.tagName === "STYLE" || el.tagName === "DATALIST" || el.tagName === "SCRIPT" || (el.hasAttribute && el.hasAttribute("data-nt"));
  const walker = document.createTreeWalker(root, 1 | 4, {
    acceptNode: (n) => (n.nodeType === 1 && skip(n) ? 2 : 1),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 3) {
      const raw = n.nodeValue;
      const str = raw.trim();
      if (!str || !/[A-Za-zÆØÅæøå]/.test(str)) continue;
      const out = tx(str);
      if (out !== str) n.nodeValue = raw.replace(str, out);
      continue;
    }
    for (const a of ["title", "placeholder", "aria-label", "label"]) {
      if (a === "label" && n.tagName !== "OPTGROUP") continue;
      if (!n.hasAttribute(a) || (a === "title" && n.classList.contains("dev"))) continue;
      const v = n.getAttribute(a);
      if (/[A-Za-zÆØÅæøå]/.test(v) && !/^[a-z_]+\.[a-z0-9_]+/.test(v)) n.setAttribute(a, tx(v));
    }
  }
}

/* English texts, keyed by the Danish text. */
const EN = {
  "Der ringes på døren": "Someone is at the door",
  "Ringer": "Rings",
  "event.dorklokke_ring (valgfri)": "event.doorbell_ring (optional)",
  "Når der ringes, pulserer klokken og døren ved siden af, og kiosken viser kamerabilledet i 30 sek. (eller til man trykker). Tomt felt = dørklokkens egne hændelser findes selv.": "When someone rings, the bell and the door next to it pulse, and the kiosk shows the camera for 30 s (or until tapped). Empty = the doorbell's own events are found automatically.",
  "Skraldespand – sort låg": "Wheelie bin – black lid",
  "Skraldespand – grønt låg": "Wheelie bin – green lid",
  "Skraldespand – blåt låg": "Wheelie bin – blue lid",
  "Farligt affald – rød boks": "Hazardous waste – red box",
  "Sort spand": "Black bin",
  "Grøn spand": "Green bin",
  "Blå spand": "Blue bin",
  "Rød boks": "Red box",
  "Affald": "Waste",
  "Tømning": "Pickup",
  "{name} tømmes i dag": "{name} is emptied today",
  "{name} skal ud i aften": "{name} goes out tonight",
  "En sensor med antal dage til næste tømning (eller datoen). Spanden lyser fra kl. 17 dagen før til kl. 12 på tømmedagen og står i kioskens \"Lige nu\". Hjul og hængsel er bagpå.": "A sensor with the number of days to the next pickup (or its date). The bin lights up from 17:00 the day before until 12:00 on the day and shows in the kiosk's \"Right now\". Wheels and hinge are at the back.",
  "Restid": "Time left",
  "Findes selv, hvis maskinen melder den": "Found automatically if the appliance reports it",
  "Havebord m. stole": "Garden table with chairs",
  "Loungesofa (have)": "Lounge sofa (garden)",
  "Liggestol": "Sun lounger",
  "Parasol": "Parasol",
  "Terrassevarmer": "Patio heater",
  "Markise": "Awning",
  "Vanding": "Watering",
  "Brændeovn": "Wood stove",
  "Have & terrasse": "Garden & terrace",
  "Gløder varmt rundt om sig, når den er tændt. Tryk tænder/slukker; hold for detaljer.": "Glows warm around it while it is on. Tap turns it on/off; hold for details.",
  "Sæt den lange bagkant mod ydersiden af husets væg; dybden er hvor langt den kan køre ud. Den tegnes så langt ude, som markisen er. Tryk kører den ud eller ind; hold for detaljer.": "Put the long back edge against the outside of the house wall; the depth is how far it can go out. It is drawn as far out as the awning is. Tap runs it out or in; hold for details.",
  "Cirklen er det område, der vandes – træk i den blå prik for at gøre den større. Vandet sprøjter, mens den kører. Tryk tænder/slukker; hold for detaljer.": "The circle is the area that gets watered – drag the blue dot to make it bigger. Water sprays while it runs. Tap turns it on/off; hold for details.",
  "Brænder over": "Burning above",
  "°C (for en temperaturføler)": "°C (for a temperature sensor)",
  "En temperaturføler, en kontakt eller en termostat. Ilden lyser i lågen og varmer gulvet foran, mens den brænder. Forsiden med lågen er den side, der vender ind i rummet.": "A temperature sensor, a switch or a thermostat. The fire glows in the door and warms the floor in front while it burns. The front with the door is the side facing into the room.",
  "switch.vanding eller valve.have": "switch.watering or valve.garden",
  "Varmekilde": "Heat source",
  "Reguleres, når man holder på rummet. Gulvet lyser varmt, mens den varmer.": "Adjusted by holding the room. The floor glows warm while it heats.",
  "Væghøjde i 3D": "Wall height in 3D",
  "Lav": "Low",
  "Halv": "Half",
  "Fuld": "Full",
  "Målinger": "Readings",
  "Som skilte": "As labels",
  "Farve på rummet + lille tal": "Room colour + small number",
  "Farve: gulvet bliver blåt (koldt), grønt (20–23°) eller orange (varmt)": "Colour: the floor turns blue (cold), green (20–23°) or orange (warm)",
  "Entitet 2": "Entity 2",
  "fx sensor.fugtighed_bad (valgfri)": "e.g. sensor.bathroom_humidity (optional)",
  "Vis med knap til at slå til og fra": "Show with a button to arm and disarm",
  "Kun visning": "Display only",
  "Tilføj scene eller script": "Add a scene or script",
  "Tilføj fx binary_sensor.vandlaek": "Add e.g. binary_sensor.water_leak",
  "Tilføj fx sensor.temperatur_stue": "Add e.g. sensor.living_room_temperature",
  "Fjern": "Remove",
  "Skift mellem 2D og 3D": "Switch between 2D and 3D",
  "Nulstil drejning og zoom": "Reset turn and zoom",
  "Luk": "Close",
  "Sluk": "Turn off",
  "Tænd": "Turn on",
  "Detaljer": "Details",
  "nu {t}°": "now {t}°",
  "varmer": "heating",
  "køler": "cooling",
  "Fra": "Off",
  "Varme": "Heat",
  "Køl": "Cool",
  "Auto": "Auto",
  "Affugt": "Dry",
  "Blæser": "Fan",
  "Start": "Start",
  "Pause": "Pause",
  "Hjem": "Home",
  "Lås op": "Unlock",
  "Lås": "Lock",
  "Kør": "Run",
  "Hjemme": "Home",
  "Væk": "Away",
  "Lader": "Charging",
  "Lader ikke": "Not charging",
  "Kabine {t}°": "Cabin {t}°",
  "Klima": "Climate",
  "Start klima": "Start climate",
  "Stop klima": "Stop climate",
  "Afis ruder": "Defrost windows",
  "Afisning kører": "Defrosting",
  "{n} af {m} tændt": "{n} of {m} on",
  "Lys slukket": "Lights off",
  "Støvsug": "Vacuum",
  "Mop": "Mop",
  "Begge": "Both",
  "– vælg rum": "– pick rooms",
  "Robotstøvsuger": "Robot vacuum",
  "Tryk på rummene på kortet for at vælge flere.": "Tap the rooms on the plan to pick more.",
  "+ Vælg flere rum": "+ Pick more rooms",
  "Opdater Glow Vacuum Map for at støvsuge rummet herfra.": "Update Glow Vacuum Map to clean the room from here.",
  "Låst i gæstetilstand": "Locked in guest mode",
  "Hold i 3 sekunder for at forlade kioskvisningen": "Hold for 3 seconds to leave the kiosk view",
  "Gæstetilstand": "Guest mode",
  "Gæstetilstand er slået til": "Guest mode is on",
  "Gæstetilstand er slået fra": "Guest mode is off",
  "{n} lys tændt": "{n} lights on",
  "{n} døre og vinduer er åbne": "{n} doors and windows are open",
  "{name} er åben": "{name} is open",
  "{name} kører": "{name} is running",
  "{name} kører hjem": "{name} is returning",
  "{name} spiller": "{name} is playing",
  "Alt er roligt": "All quiet",
  "Frakoblet": "Disarmed",
  "Tilkoblet – hjemme": "Armed – home",
  "Tilkoblet – ude": "Armed – away",
  "Tilkoblet – nat": "Armed – night",
  "Tilkoblet – ferie": "Armed – vacation",
  "Tilkoblet": "Armed",
  "Tilkobler …": "Arming …",
  "Venter …": "Pending …",
  "Frakobler …": "Disarming …",
  "Udløst!": "Triggered!",
  "Scener": "Scenes",
  "Lige nu": "Right now",
  "Frakobl": "Disarm",
  "Tilkobl": "Arm",
  "Tryk for at lukke": "Tap to close",
  "Sol": "Sunny",
  "Klart": "Clear",
  "Delvis skyet": "Partly cloudy",
  "Skyet": "Cloudy",
  "Regn": "Rain",
  "Skybrud": "Pouring",
  "Sne": "Snow",
  "Slud": "Sleet",
  "Tåge": "Fog",
  "Blæst": "Windy",
  "Torden": "Thunder",
  "Torden og regn": "Thunder and rain",
  "Hagl": "Hail",
  "Usædvanligt vejr": "Unusual weather",
  "Slå gæstetilstand til": "Turn guest mode on",
  "Slå gæstetilstand fra": "Turn guest mode off",
  "Forlad kioskvisning": "Leave kiosk view",
  "Annullér": "Cancel",
  "Forkert kode": "Wrong code",
  "Vent {n} sekunder": "Wait {n} seconds",
  "Musikken flyttes til {name}": "Moving the music to {name}",
  "Kunne ikke flytte musikken: {err}": "Could not move the music: {err}",
  "Ingen andre højttalere at flytte til": "No other speakers to move to",
  "Træk tonen hen på en anden højttaler for at flytte musikken": "Drag the note onto another speaker to move the music",
  "Ugyldig konfiguration": "Invalid configuration",
  "Fandt ingen {card} i {path}": "No {card} found in {path}",
  "+ Enheder fra områder ({n})": "+ Devices from areas ({n})",
  "+ Møbel eller lampe …": "+ Furniture or lamp …",
  "{n} fundet …": "{n} found …",
  "Intet fundet": "Nothing found",
  "Slet etage": "Delete floor",
  "Bekræft: slet etage": "Confirm: delete floor",
  "Enheder": "Devices",
  "Rum": "Rooms",
  "Åbninger": "Openings",
  "Døre & vinduer": "Doors & windows",
  "Møbler": "Furniture",
  "+ Enhed": "+ Device",
  "+ Måling": "+ Reading",
  "Etage": "Floor",
  "Navn på etagen": "Floor name",
  "Flyt etagen til venstre": "Move the floor left",
  "Flyt etagen til højre": "Move the floor right",
  "Etagen der vises, når plantegningen åbnes": "The floor shown when the plan opens",
  "★ Standard": "★ Default",
  "+ Etage": "+ Floor",
  "Træk ikonerne på plads. Klik på et ikon for at ændre det. En lampe lyser det rum op, den står i.": "Drag the icons into place. Click an icon to change it. A lamp lights up the room it stands in.",
  "Kortindstillinger": "Card settings",
  "Sprog": "Language",
  "Automatisk (Home Assistants sprog)": "Automatic (Home Assistant's language)",
  "Titel": "Title",
  "Størrelse": "Size",
  "Tema": "Theme",
  "Tidslinje": "Timeline",
  "Afspil": "Play",
  "Tidslinjen viser de sidste 24 timer under plantegningen": "The timeline shows the last 24 hours under the plan",
  "Varmekort": "Heat map",
  "Robotspor": "Robot routes",
  "Nu": "Now",
  "i går": "yesterday",
  "Luk tidslinje": "Close timeline",
  "Henter historik …": "Loading history …",
  "Kunne ikke hente historik": "Couldn't load history",
  "Ingen hændelser de sidste 24 timer": "No events in the last 24 hours",
  "Ingen bevægelsessensorer på denne etage": "No motion sensors on this floor",
  "Ingen robotture de sidste 24 timer": "No robot runs in the last 24 hours",
  "blev utilgængelig": "became unavailable",
  "ringede": "rang",
  "Auto (sol)": "Auto (sun)",
  "Dag": "Day",
  "Nat": "Night",
  "Glødstyrke": "Glow strength",
  "Test bevægelse": "Test motion",
  "Nord": "North",
  "Op": "Up",
  "Højre": "Right",
  "Ned": "Down",
  "Venstre": "Left",
  "Hvor nord vender på tegningen (solen i 3D)": "Where north is on the drawing (the sun in 3D)",
  "Sol i 3D": "Sun in 3D",
  "Lys på vægge": "Light on walls",
  "Vægge i 3D": "Walls in 3D",
  "Som nu (halv højde)": "As now (half height)",
  "Fuld højde": "Full height",
  "Kun en lav kant": "Only a low edge",
  "Kioskvisning og gæstetilstand": "Kiosk view and guest mode",
  "Kioskvisning": "Kiosk view",
  "Når adressen ender på ?kiosk": "When the address ends with ?kiosk",
  "Altid (eget dashboard)": "Always (own dashboard)",
  "Plantegningen fylder hele skærmen med ur, vejr, scener og \"Lige nu\" ved siden af. Home Assistants menu skjules. Hold på uret i 3 sekunder for at forlade den.": "The plan fills the whole screen with clock, weather, scenes and \"Right now\" beside it. Home Assistant's menu is hidden. Hold the clock for 3 seconds to leave.",
  "Vejr": "Weather",
  "Første vejr-entitet": "First weather entity",
  "Alarm": "Alarm",
  "Første alarm, hvis der er en": "First alarm, if there is one",
  "Advarsler": "Alerts",
  "Fylder skærmen, når de er tændt, indtil man trykker dem væk.": "Fill the screen while they are on, until tapped away.",
  "Mere i \"Lige nu\"": "More in \"Right now\"",
  "Tilbage efter": "Back after",
  "sekunder uden berøring": "seconds without touch",
  "Dæmp om natten": "Dim at night",
  "Gæstetilstand (kun i kioskvisning)": "Guest mode (kiosk view only)",
  "Kontakt": "Switch",
  "PIN-kode": "PIN code",
  "PIN er sat – skriv en ny for at skifte": "PIN is set – type a new one to change it",
  "4–8 cifre": "4–8 digits",
  "Kræves for at slå gæstetilstand til og fra på tabletten. Kun et hash af koden gemmes.": "Needed to turn guest mode on and off on the tablet. Only a hash of the code is stored.",
  "Koden skal være 4–8 cifre": "The code must be 4–8 digits",
  "PIN er gemt": "PIN saved",
  "Gæster må": "Guests may use",
  "Lys": "Lights",
  "Musik og TV": "Music and TV",
  "Gardiner": "Covers",
  "Ventilatorer": "Fans",
  "Scripts": "Scripts",
  "Kontakter": "Switches",
  "Låse": "Locks",
  "Garageport": "Garage door",
  "Kameraer": "Cameras",
  "Enhed": "Device",
  "Entitet": "Entity",
  "Ikon": "Icon",
  "Tryk": "Tap",
  "Hold": "Hold",
  "Automatisk": "Automatic",
  "Tænd/sluk": "Toggle",
  "Vis detaljer": "Show details",
  "Gå til side": "Go to page",
  "Ingen": "None",
  "Gløder": "Glows",
  "Automatisk (lamper)": "Automatic (lamps)",
  "Ja": "Yes",
  "Nej": "No",
  "Position": "Position",
  "Slet": "Delete",
  "Kopiér": "Copy",
  "Sti": "Path",
  "Måling": "Reading",
  "Synsfelt": "Field of view",
  "Vis kegle": "Show cone",
  "Skjul": "Hide",
  "Retning": "Direction",
  "° (0 = op, 90 = højre)": "° (0 = up, 90 = right)",
  "Vinkel / længde": "Angle / length",
  "Tryk på kameraet på kortet viser live-billede; hold for hurtigpanel.": "Tapping the camera on the plan shows the live picture; hold for the quick panel.",
  "Sætter alle enheder fra Home Assistants områder ind i de rum, der hedder det samme (eller er koblet til området)": "Puts every device from Home Assistant's areas into the rooms with the same name (or linked to the area)",
  "+ Rum": "+ Room",
  "Klik på et rum og træk det for at flytte det (ikonerne i rummet følger med). Træk i hjørnerne – de snapper vandret og lodret. Den blå prik flytter navnet. Hold Alt for at flytte frit.": "Click a room and drag it to move it (the icons in the room come along). Drag the corners – they snap horizontally and vertically. The blue dot moves the name. Hold Alt to move freely.",
  "Samme navn": "Same name",
  "I {area}, ikke på plantegningen ({n})": "In {area}, not on the plan ({n})",
  "Alle enheder i {area} er på plantegningen.": "All devices in {area} are on the plan.",
  "Navn": "Name",
  "Bevægelse": "Motion",
  "Tryk på rum": "Room tap",
  "fx light.stue (valgfri)": "e.g. light.living_room (optional)",
  "Gulvvarme": "Floor heating",
  "Gulv": "Floor",
  "Gulvfarve": "Floor colour",
  "Intet (ensfarvet)": "None (plain)",
  "Gulvtæppe": "Carpet",
  "Fliser": "Tiles",
  "Klinker": "Stone tiles",
  "Træ (plankegulv)": "Wood (planks)",
  "Sildeben": "Herringbone",
  "Laminat": "Laminate",
  "Gråt egetræ": "Grey oak",
  "Mørk marmor": "Dark marble",
  "Skifer": "Slate",
  "Lys sten": "Light stone",
  "Mørkt gulvtæppe": "Dark carpet",
  "Vis navn": "Show name",
  "Område": "Area",
  "Intet": "None",
  "Tilføj alle": "Add all",
  "Sæt på plantegningen i rummet": "Put it on the plan in this room",
  "Brug som rummets bevægelsessensor": "Use as the room's motion sensor",
  "+ Hjørne": "+ Corner",
  "− Hjørne": "− Corner",
  "Slet rum": "Delete room",
  "Lamper behøver ikke at blive valgt her: alle lamper, der står i rummet, får det til at gløde.": "Lamps need not be chosen here: every lamp in the room makes it glow.",
  "Vælg rummets område i Home Assistant for at få dets enheder foreslået.": "Pick the room's area in Home Assistant to get its devices suggested.",
  "+ Åbning": "+ Opening",
  "En åbning fjerner væggen mellem to rum. Træk i enderne – de snapper til væggene og til 90°. Den udfyldte prik i midten flytter hele åbningen. Hold Alt for at flytte frit.": "An opening removes the wall between two rooms. Drag the ends – they snap to the walls and to 90°. The filled dot in the middle moves the whole opening. Hold Alt to move freely.",
  "Åbning": "Opening",
  "Til": "To",
  "Bredde": "Width",
  "Automatisk (vægtykkelse)": "Automatic (wall thickness)",
  "Stiplet linje": "Dashed line",
  "↻ Drej 90°": "↻ Turn 90°",
  "↺ 90°": "↺ 90°",
  "Gør til dør": "Make it a door",
  "+ Dør": "+ Door",
  "+ Vindue": "+ Window",
  "Tegn døre og vinduer i væggene. Træk i enderne (de snapper til væggene) – den første ende er hængslet. Vælg en sensor, så vises døren åben, når sensoren melder åben.": "Draw doors and windows in the walls. Drag the ends (they snap to the walls) – the first end is the hinge. Pick a sensor and the door is drawn open while the sensor reports open.",
  "Dør": "Door",
  "Type": "Type",
  "Vindue": "Window",
  "Åbning (uden dør)": "Opening (no door)",
  "Fløje": "Leaves",
  "Én fløj": "One leaf",
  "To fløje": "Two leaves",
  "Sensor": "Sensor",
  "⇅ Vend åbningsretning": "⇅ Flip swing",
  "⇆ Vend hængsel": "⇆ Flip hinge",
  "Den orange prik er hængslet. Ctrl+C / Ctrl+V kopierer det valgte. Uden sensor vises døren lukket, og den stiplede bue viser, hvordan den åbner.": "The orange dot is the hinge. Ctrl+C / Ctrl+V copies the selection. Without a sensor the door is drawn closed, and the dashed arc shows how it opens.",
  "Den orange prik er hængslet. Ctrl+C / Ctrl+V kopierer det valgte. Uden sensor vises vinduet lukket, og den stiplede bue viser, hvordan den åbner.": "The orange dot is the hinge. Ctrl+C / Ctrl+V copies the selection. Without a sensor the window is drawn closed, and the dashed arc shows how it opens.",
  "Gardin": "Blind",
  "Rullegardin": "Roller blind",
  "Persienne": "Venetian blind",
  "Fast vindue": "Fixed window",
  "Gulv til loft": "Floor to ceiling",
  "Porten viser, hvor åben den er (cover med position, ellers åben/lukket). Tryk på porten på kortet åbner/lukker den; hold for detaljer.": "The door shows how far it is open (a cover with position, else open/closed). Tapping it on the plan opens/closes it; hold for details.",
  "Gardin-enhed": "Blind entity",
  "Søg møbel eller lampe …": "Search furniture or lamp …",
  "Lamper & lys": "Lamps & lights",
  "Stue": "Living room",
  "Soveværelse": "Bedroom",
  "Køkken & spisestue": "Kitchen & dining",
  "Bad & bryggers": "Bath & utility",
  "Varme & køling": "Heating & cooling",
  "Kontor & andet": "Office & other",
  "Ude & biler": "Outdoor & cars",
  "Andet": "Other",
  "Loftlampe – plafond": "Ceiling light – flush",
  "Spot (indbygget)": "Spot (recessed)",
  "Spotskinne": "Spot rail",
  "Pendel – kuppel": "Pendant – dome",
  "Pendel – kugle": "Pendant – globe",
  "Pendel – klynge": "Pendant – cluster",
  "Pendel – stang": "Pendant – bar",
  "Standerlampe": "Floor lamp",
  "Bordlampe": "Table lamp",
  "Sofa, 2 pers.": "Sofa, 2 seats",
  "Sofa, 3 pers.": "Sofa, 3 seats",
  "Hjørnesofa": "Corner sofa",
  "Lænestol": "Armchair",
  "Sofabord": "Coffee table",
  "Sidebord": "Side table",
  "Fjernsyn": "TV",
  "TV-bord": "TV bench",
  "Reol": "Bookshelf",
  "Tæppe (gulv)": "Rug (floor)",
  "Plante": "Plant",
  "Enkeltseng": "Single bed",
  "Dobbeltseng": "Double bed",
  "Tremmeseng": "Crib",
  "Natbord": "Nightstand",
  "Kommode": "Dresser",
  "Skab": "Cabinet",
  "Køkkenbord": "Kitchen counter",
  "Køkkenbord (tomt)": "Counter (plain)",
  "Køkkenø": "Kitchen island",
  "Køleskab (højt)": "Fridge (tall)",
  "Barstol": "Bar stool",
  "Spisebord": "Dining table",
  "Bænk": "Bench",
  "Toilet": "Toilet",
  "Bruser": "Shower",
  "Brusekabine": "Shower cabin",
  "Badekar": "Bathtub",
  "Håndvask": "Sink",
  "Håndvask (væghængt)": "Washbasin (wall-hung)",
  "Vaskemaskine": "Washing machine",
  "Tørretumbler": "Dryer",
  "Radiator": "Radiator",
  "Aircondition (vægenhed)": "Air conditioner (wall unit)",
  "Aircondition (loftrist)": "Air conditioner (ceiling grille)",
  "Aircondition (vægpanel)": "Air conditioner (wall controller)",
  "Styringen på væggen. Skærmen viser den indstillede temperatur og lyser blåt, når anlægget køler, og orange, når det varmer. Tryk for detaljer; hold på den for − og + (0,5 °C ad gangen). Bagsiden skal vende mod væggen.": "The controller on the wall. Its screen shows the set temperature and lights up blue while cooling and orange while heating. Tap for details; hold it for − and + (0.5 °C at a time). The back goes against the wall.",
  "Skrivebord m. kontorstol": "Desk with office chair",
  "Skrivebord (uden stol)": "Desk (no chair)",
  "Kontorstol": "Office chair",
  "Trappe op": "Stairs up",
  "Trappe ned": "Stairs down",
  "Udelampe – op/ned": "Outdoor lamp – up/down",
  "Udelampe – lanterne": "Outdoor lamp – lantern",
  "Bil – sedan": "Car – sedan",
  "Bil – stationcar": "Car – estate",
  "Bil – elbil-SUV": "Car – electric SUV",
  "Bil – kantet crossover": "Car – boxy crossover",
  "LED-strimmel": "LED strip", "Julelys – lyskæde": "Christmas lights – string", "Julelys – istapper": "Christmas lights – icicles", "Jul": "Christmas",
  "Placering": "Position", "Ved gulvet": "At the floor", "Under skab / hylde": "Under a cabinet / shelf", "Langs loftet": "Along the ceiling",
  "Sæt den langs ydersiden af en væg; forsiden (den lange side væk fra huset) er hvor istapperne hænger. I 3D hænger lysene oppe under tagkanten. Træk i den blå prik for at gøre kæden længere, og brug flere stykker rundt om huset. Tryk tænder/slukker.": "Place it along the outside of a wall; the front (the long side away from the house) is where the icicles hang. In 3D the lights hang up under the eaves. Drag the blue dot to make the string longer, and use several pieces around the house. Tap toggles.",
  "Bil – kompakt SUV": "Car – compact SUV",
  "Bil – coupé-SUV": "Car – coupé SUV",
  "Vælg et møbel i listen for at tilføje det. Træk det på plads – det snapper til væggene. Træk i den blå prik for at ændre størrelsen, og drej det i panelet. Hold Alt for at flytte frit.": "Pick a piece in the list to add it. Drag it into place – it snaps to the walls. Drag the blue dot to resize it, and turn it in the panel. Hold Alt to move freely.",
  "Møbel": "Furniture",
  "Dybde": "Depth",
  "LED i bunden": "LED underneath",
  "Drejning": "Rotation",
  "1 enhed ≈ 1,2 cm": "1 unit ≈ 1.2 cm",
  "Indhold": "Contents",
  "Mapper": "Files",
  "Tom": "Empty",
  "Kogeplade": "Hob",
  "Vask": "Sink",
  "Til venstre": "On the left",
  "I midten": "In the middle",
  "Til højre": "On the right",
  "Reolvæg med skærm": "Shelf wall with screen",
  "Skærme": "Screens",
  "Hylde ovenpå": "Shelf on top",
  "LED-side": "LED side",
  "Automatisk (forside)": "Automatic (front)",
  "Automatisk (hele vejen rundt)": "Automatic (all the way round)",
  "Forside": "Front",
  "Hele vejen rundt": "All the way round",
  "Forside og ender": "Front and ends",
  "Bagside": "Back",
  "Tryk på lampen på kortet tænder/slukker den; hold for detaljer.": "Tapping the lamp on the plan toggles it; hold for details.",
  "Standby under": "Standby below",
  "W – over det lyser skærmen": "W – above it the screen lights up",
  "Termostat": "Thermostat",
  "Radiatoren gløder varmt, når den varmer. Hold på den for − og + (0,5 °C ad gangen); tryk for detaljer. Forsiden er den lange side, der vender ind i rummet.": "The radiator glows warm while it heats. Hold it for − and + (0.5 °C at a time); tap for details. The front is the long side facing into the room.",
  "Blæser blå luft, når den køler (rød, når den varmer). Hold på den for − og + (0,5 °C ad gangen); tryk for detaljer. Forsiden er den lange side, der vender ind i rummet.": "Blows blue air while it cools (red while it heats). Hold it for − and + (0.5 °C at a time); tap for details. The front is the long side facing into the room.",
  "Farve": "Colour",
  "Sengetøj": "Bedding",
  "Sengestel": "Bed frame",
  "Træ / bordplade": "Wood / worktop",
  "Standardfarve": "Default colour",
  "Brug standardfarven": "Use the default colour",
  "Hvid": "White",
  "Sort": "Black",
  "Sølv": "Silver",
  "Grå": "Grey",
  "Blå": "Blue",
  "Rød": "Red",
  "Grøn": "Green",
  "Sand": "Sand",
  "Hjemme/væk": "Home/away",
  "Batteri": "Battery",
  "Rækkevidde": "Range",
  "Afisning": "Defrost",
  "Flere knapper": "More buttons",
  "Er enheden væk (not_home/off), vises en stiplet p-plads. Lader bilen, lyser ladestikket grønt. Batteri og rækkevidde står på bilen. Tryk = detaljer; hold = bilens menu med klima, afisning og kabinetemperatur. Tomme felter findes selv blandt bilens egne enheder (grå tekst = fundet).": "When the entity is away (not_home/off) a dashed parking space is shown. While the car charges, the charge port lights green. Battery and range are shown on the car. Tap = details; hold = the car's menu with climate, defrost and cabin temperature. Empty fields are found among the car's own entities (grey text = found).",
  "Skærm": "Shade",
  "Glat metal": "Smooth metal",
  "Opalglas": "Opal glass",
  "Stof / linned": "Fabric / linen",
  "Rispapir": "Rice paper",
  "Flet / rattan": "Wicker / rattan",
  "Træ-lameller": "Wood slats",
  "Standard": "Standard",
  "Messing": "Brass",
  "Træ": "Wood",
  "Naturfiber": "Natural fibre",
  "Højde": "Height",
  "underkant over gulv (140 ≈ 1,7 m)": "bottom above the floor (140 ≈ 1.7 m)",
  "Mount": "Mount",
  "Tom etage. Har du <b>Glow Vacuum Map</b>, kan etagen bygges ud fra støvsugerens kort med rigtige størrelser.": "Empty floor. With <b>Glow Vacuum Map</b> the floor can be built from your vacuum's map in true size.",
  "Byg igen fra støvsugerkort": "Build again from the vacuum map",
  "Byg etagen fra støvsugerkort": "Build the floor from the vacuum map",
  "Kort": "Map",
  "{n} rum": "{n} rooms",
  "Spejlvend": "Mirror",
  "Byg igen": "Build again",
  "Byg etage": "Build floor",
  "Rummene bygges i rigtig størrelse ud fra støvsugerens rum-rammer. Hvor rammerne overlapper, får det mindste rum pladsen. Ret bagefter væggene til under <b>Rum</b>.": "The rooms are built in true size from the vacuum's room frames. Where the frames overlap, the smallest room gets the space. Adjust the walls afterwards under <b>Rooms</b>.",
  "Så længe etagen kun har de byggede rum, kan du bygge igen med en anden drejning.": "As long as the floor only has the built rooms, you can build again with another rotation.",
  "Dette kort henter sin plantegning fra <b>{src}</b>. Rediger plantegningen dér – ændringer vises automatisk her. Brug kodeeditoren for at fjerne <code>layout_from</code>.": "This card takes its plan from <b>{src}</b>. Edit the plan there – changes show up here automatically. Use the code editor to remove <code>layout_from</code>.",
};

/* ---------- Kiosk and guest mode helpers ---------- */

/** SHA-256 as hex (plain JS: crypto.subtle is missing on plain http). */
function sha256(str) {
  const bytes = new TextEncoder().encode(str);
  const K = [];
  const H = [];
  const frac = (x) => ((x - Math.floor(x)) * 4294967296) >>> 0;
  for (let n = 2, c = 0; c < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (c < 8) H.push(frac(Math.sqrt(n)));
    K.push(frac(Math.cbrt(n)));
    c++;
  }
  const len = bytes.length;
  const total = (((len + 9 + 63) >> 6) << 6);
  const m = new Uint8Array(total);
  m.set(bytes);
  m[len] = 0x80;
  const bits = len * 8;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 4, bits >>> 0);
  dv.setUint32(total - 8, Math.floor(bits / 4294967296));
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, "0")).join("");
}

/** The stored form of a guest PIN (never the code itself). */
const pinHash = (pin) => sha256(`glow-floorplan-pin:${String(pin)}`);

/** What guests may control by default (garage = a garage door on the plan). */
const GUEST_DEFAULT = ["light", "media_player", "climate", "cover", "fan", "scene"];
const GUEST_CHOICES = [
  ["light", "Lys"], ["media_player", "Musik og TV"], ["climate", "Varme"], ["cover", "Gardiner"], ["fan", "Ventilatorer"],
  ["scene", "Scener"], ["script", "Scripts"], ["switch", "Kontakter"], ["vacuum", "Robotstøvsuger"], ["lock", "Låse"],
  ["garage", "Garageport"], ["camera", "Kameraer"],
];

const WEATHER = {
  "sunny": ["mdi:weather-sunny", "Sol"], "clear-night": ["mdi:weather-night", "Klart"], "partlycloudy": ["mdi:weather-partly-cloudy", "Delvis skyet"],
  "cloudy": ["mdi:weather-cloudy", "Skyet"], "rainy": ["mdi:weather-rainy", "Regn"], "pouring": ["mdi:weather-pouring", "Skybrud"],
  "snowy": ["mdi:weather-snowy", "Sne"], "snowy-rainy": ["mdi:weather-snowy-rainy", "Slud"], "fog": ["mdi:weather-fog", "Tåge"],
  "windy": ["mdi:weather-windy", "Blæst"], "windy-variant": ["mdi:weather-windy-variant", "Blæst"], "lightning": ["mdi:weather-lightning", "Torden"],
  "lightning-rainy": ["mdi:weather-lightning-rainy", "Torden og regn"], "hail": ["mdi:weather-hail", "Hagl"], "exceptional": ["mdi:alert-circle-outline", "Usædvanligt vejr"],
};

const ALARM_STATES = {
  disarmed: "Frakoblet", armed_home: "Tilkoblet – hjemme", armed_away: "Tilkoblet – ude", armed_night: "Tilkoblet – nat",
  armed_vacation: "Tilkoblet – ferie", armed_custom_bypass: "Tilkoblet", arming: "Tilkobler …", pending: "Venter …", disarming: "Frakobler …", triggered: "Udløst!",
};

/** Every shadow root under a node (bounded), to find Home Assistant's own sidebar and header. */
function deepRoots(start, max = 6000) {
  const out = [];
  const stack = [start];
  let n = 0;
  while (stack.length && n < max) {
    const r = stack.pop();
    out.push(r);
    for (const el of r.querySelectorAll("*")) {
      n++;
      if (el.shadowRoot) stack.push(el.shadowRoot);
    }
  }
  return out;
}

/** A media player that can join others (MediaPlayerEntityFeature.GROUPING), e.g. Sonos. */
const canGroup = (s) => !!(s && s.entity_id && s.entity_id.startsWith("media_player.") && ((Number(s.attributes.supported_features) || 0) & 524288));

/**
 * Wall height in plan units. The turnable 3D view can show the walls in full height
 * (to the ceiling) or as a low edge (view_3d.walls: "full" | "low"); the 2D view keeps its own.
 */
function wallHeight(c, persp) {
  const o = c.view_3d || {};
  if (!persp && o.walls === "full") return fullWallHeight(c);
  if (!persp && o.walls === "low") return 8;
  return Number(o.wall_height) > 0 ? Number(o.wall_height) : 70;
}

/**
 * Room height for full-height walls, in plan units: `ceiling_height` when set,
 * else read off the plan's own scale. A door is about 0.9 m wide and a room
 * about 2.5 m high, so the doors on the plan say how high the walls should be.
 */
function fullWallHeight(c) {
  if (Number(c.ceiling_height) > 0) return Number(c.ceiling_height);
  const ws = (c.doors || []).filter((d) => d.type !== "window" && d.type !== "garage" && d.line)
    .map((d) => Math.hypot(d.line[2] - d.line[0], d.line[3] - d.line[1]))
    .filter((w) => w > 20 && w < 200)
    .sort((a, b) => a - b);
  if (!ws.length) return 165;
  const med = ws[Math.floor(ws.length / 2)];
  return Math.max(110, Math.min(200, Math.round(med * 2.7)));
}

/** Is a thermostat heating right now (its hvac_action, else "heat" below the set point)? */
function isHeating(s) {
  if (!s || !s.attributes) return false;
  const a = s.attributes;
  if (a.hvac_action) return a.hvac_action === "heating" || a.hvac_action === "preheating";
  return s.state === "heat" && Number(a.current_temperature) < Number(a.temperature);
}

const isCooling = (s) => !!(s && s.attributes && (s.attributes.hvac_action === "cooling" || (!s.attributes.hvac_action && s.state === "cool")));

const fmtTemp = (t) => (t === undefined || t === null || isNaN(Number(t)) ? "–" : Number(t).toLocaleString("da-DK", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

/* ---------- Rooms linked to Home Assistant areas ---------- */

const AREA_SENSOR_CLASSES = ["door", "window", "garage_door", "opening", "motion", "occupancy", "presence", "moisture", "smoke", "gas", "carbon_monoxide"];
const AREA_DOMAINS = ["light", "switch", "fan", "cover", "climate", "media_player", "vacuum", "lawn_mower", "lock", "camera", "humidifier",
  "water_heater", "valve", "siren", "binary_sensor", "sensor"];
const MOTION_CLASSES = ["motion", "occupancy", "presence"];

/** The Home Assistant area a room belongs to: chosen in the editor, else the area with the same name. */
function roomArea(hass, room) {
  if (!hass || !hass.areas || !room || room.area === "none") return null;
  if (room.area) return hass.areas[room.area] ? room.area : null;
  const want = canonRoom(room.name);
  const hit = Object.values(hass.areas).find((a) => canonRoom(a.name) === want || (a.aliases || []).some((al) => canonRoom(al) === want));
  return hit ? hit.area_id : null;
}

/** Longest remaining time seen per entity in the current run, for the progress circle. */
const REM_MAX = new Map();

/**
 * Remaining time of an appliance, if its integration reports it: `remaining`
 * on the device, else found among the entities of the same device (a duration
 * such as "remaining time", a finish time, or a progress in %).
 * Returns { id, min, frac } or null. Smart plugs report none: then nothing shows.
 */
function applianceRemaining(hass, d) {
  if (!hass) return null;
  const ids = [];
  if (d.remaining) ids.push(d.remaining);
  else if (hass.entities) {
    const devs = new Set([d.entity, d.tap_action && d.tap_action.entity].filter(Boolean).map((id) => hass.entities[id] && hass.entities[id].device_id).filter(Boolean));
    if (devs.size) {
      for (const e of Object.values(hass.entities)) {
        if (!devs.has(e.device_id) || !/^sensor\./.test(e.entity_id)) continue;
        const st = hass.states[e.entity_id];
        if (!st) continue;
        const dc = st.attributes.device_class;
        const txt = `${e.entity_id} ${e.original_name || ""} ${e.translation_key || ""}`.toLowerCase();
        const dur = dc === "duration" && /remain|rest|tilbage|left|time_to|program_time/.test(txt);
        const fin = dc === "timestamp" && /finish|end|done|færdig|faerdig|slut|complet|ready/.test(txt);
        const prog = st.attributes.unit_of_measurement === "%" && /progress|fremskridt|program_progress/.test(txt);
        if (dur || fin || prog) ids.push(e.entity_id);
      }
    }
  }
  let min = null;
  let frac = null;
  let id = null;
  for (const eid of ids) {
    const st = hass.states[eid];
    if (!st || ["unknown", "unavailable", ""].includes(st.state)) continue;
    const a = st.attributes;
    if (a.unit_of_measurement === "%" && a.device_class !== "duration") {
      const n = parseFloat(st.state);
      if (!isNaN(n)) frac = Math.max(0, Math.min(1, n / 100));
      continue;
    }
    if (a.device_class === "timestamp") {
      const t = Date.parse(st.state);
      if (!isNaN(t)) {
        min = (t - Date.now()) / 60000;
        id = eid;
      }
    } else {
      const n = parseFloat(st.state);
      if (isNaN(n)) {
        // "1:25:00" style durations.
        const m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(st.state);
        if (m) {
          min = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0);
          id = eid;
        }
        continue;
      }
      const u = (a.unit_of_measurement || "min").toLowerCase();
      min = u === "s" ? n / 60 : u === "h" ? n * 60 : u === "d" ? n * 1440 : n;
      id = eid;
    }
  }
  if (min === null && frac === null) return null;
  if (min !== null) {
    if (min <= 0.5) {
      if (id) REM_MAX.delete(id);
      if (frac === null) return null;
      min = null;
    } else if (frac === null) {
      // The total is the longest remaining time seen in this run.
      const mx = Math.max(REM_MAX.get(id) || 0, min);
      REM_MAX.set(id, mx);
      frac = mx > 0 ? 1 - min / mx : 0;
    }
  }
  return { id, min: min === null ? null : Math.ceil(min), frac: frac === null ? 0 : frac };
}

/** How long a doorbell ring is shown (the kiosk picture closes after this, or on a tap). */
const RING_MS = 30000;

/**
 * The event entities that mean "someone rang" for a device on the plan: `ring` on the
 * device, else the doorbell events of the same device (e.g. the camera of a video doorbell).
 */
function doorbellEvents(hass, d) {
  if (d.ring) return listOf(d.ring);
  if (!hass || !hass.entities || !d.entity) return [];
  const e0 = hass.entities[d.entity];
  if (!e0 || !e0.device_id) return [];
  return Object.values(hass.entities)
    .filter((e) => e.device_id === e0.device_id && /^event\./.test(e.entity_id) && hass.states[e.entity_id])
    .filter((e) => hass.states[e.entity_id].attributes.device_class === "doorbell" || /doorbell|ding|ring|klokke/.test(`${e.entity_id} ${e.original_name || ""}`.toLowerCase()))
    .map((e) => e.entity_id);
}

/** When the doorbell last rang (ms), if that was within RING_MS; else null. */
function doorbellRang(hass, d) {
  let last = null;
  for (const id of doorbellEvents(hass, d)) {
    const s = hass.states[id];
    const t = s ? Date.parse(s.state) : NaN;
    if (!isNaN(t) && (last === null || t > last)) last = t;
  }
  return last !== null && Date.now() - last < RING_MS && Date.now() - last > -5000 ? last : null;
}

/** Whole days from today to a pickup: from a number of days, a date, a timestamp or a calendar's next event. */
function pickupDays(s) {
  if (!s || ["unknown", "unavailable", ""].includes(s.state)) return null;
  const n = Number(s.state);
  if (s.state !== "" && !isNaN(n) && !/^\d{4}-/.test(s.state)) return Math.round(n);
  const raw = domainOf(s.entity_id || "") === "calendar" ? s.attributes.start_time : s.state;
  const t = raw ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : String(raw).replace(" ", "T")) : null;
  if (!t || isNaN(t)) return null;
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((day(t) - day(new Date())) / 86400000);
}

/** Should the bin go out now? From 17:00 the day before the pickup until 12:00 on the day. */
function binDue(s, now = new Date()) {
  const d = pickupDays(s);
  if (d === null) return false;
  const h = now.getHours();
  return (d === 1 && h >= 17) || (d === 0 && h < 12);
}

/** Is this state a temperature (device class or a degree unit)? */
function isTempState(s) {
  return !!s && (s.attributes.device_class === "temperature" || /°/.test(s.attributes.unit_of_measurement || ""));
}

/**
 * Colour for a room temperature: blue when cold, green when comfortable (about
 * 20–23 °C), orange to red when warm. In °F the scale is converted first.
 */
function tempColor(t, unit) {
  let c = Number(t);
  if (/F/.test(unit || "")) c = ((c - 32) * 5) / 9;
  const stops = [[16, [70, 140, 255]], [19.5, [90, 180, 255]], [21.5, [100, 205, 110]], [23.5, [120, 210, 100]], [25.5, [255, 160, 60]], [28, [255, 80, 60]]];
  if (c <= stops[0][0]) return `rgb(${stops[0][1]})`;
  for (let i = 1; i < stops.length; i++) {
    if (c <= stops[i][0]) {
      const [t0, a] = stops[i - 1];
      const [t1, b2] = stops[i];
      const k = (c - t0) / (t1 - t0);
      return `rgb(${a.map((v, j) => Math.round(v + (b2[j] - v) * k)).join(",")})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1]})`;
}

/** Every entity id already used somewhere on the plan (all floors). */
function placedEntities(c) {
  const ids = new Set();
  for (const f of c.floors || [c]) {
    (f.devices || []).forEach((d) => [d.entity, d.entity2].forEach((id) => id && ids.add(id)));
    (f.furniture || []).forEach((p) => ["light", "entity", "charging", "battery", "range", "climate", "defrost"].forEach((k) => p[k] && ids.add(p[k])));
    (f.doors || []).forEach((d) => ["sensor", "cover", "entity"].forEach((k) => d[k] && ids.add(d[k])));
    (f.rooms || []).forEach((r) => {
      (r.motion || []).forEach((m) => ids.add(m));
      if (r.entity) ids.add(r.entity);
      if (r.heating) ids.add(r.heating);
    });
  }
  return ids;
}

/** The useful entities of an area that are not on the plan yet: [{id, name, motion}]. */
function areaSuggestions(hass, c, areaId) {
  if (!hass || !hass.entities || !areaId) return [];
  const used = placedEntities(c);
  const out = [];
  for (const e of Object.values(hass.entities)) {
    const id = e.entity_id;
    const dom = domainOf(id);
    if (!AREA_DOMAINS.includes(dom) || used.has(id) || e.hidden || e.entity_category) continue;
    const area = e.area_id || (e.device_id && hass.devices && hass.devices[e.device_id] && hass.devices[e.device_id].area_id);
    if (area !== areaId) continue;
    const st = hass.states[id];
    if (!st) continue;
    const dc = st.attributes.device_class;
    if (dom === "binary_sensor" && !AREA_SENSOR_CLASSES.includes(dc)) continue;
    if (dom === "sensor" && !["temperature", "humidity"].includes(dc)) continue;
    out.push({ id, name: st.attributes.friendly_name || id, motion: dom === "binary_sensor" && MOTION_CLASSES.includes(dc) });
  }
  const order = (x) => (x.motion ? 99 : AREA_DOMAINS.indexOf(domainOf(x.id)));
  return out.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
}

/**
 * The heat sources of a room: radiators and air conditioners placed in it,
 * climate devices placed in it, and the climate entities of its area.
 */
function roomClimates(hass, c, room) {
  if (!room || room.points.length < 3) return [];
  const ids = [];
  const add = (id) => id && domainOf(id) === "climate" && !ids.includes(id) && ids.push(id);
  (c.furniture || []).forEach((f) => isRoomClimate(f) && pointInPolygon(...furnitureCenter(f), room.points) && add(f.entity));
  (c.devices || []).forEach((d) => d.type !== "label" && pointInPolygon(d.x, d.y, room.points) && add(d.entity));
  const area = hass && hass.entities ? roomArea(hass, room) : null;
  if (area) {
    for (const e of Object.values(hass.entities)) {
      if (domainOf(e.entity_id) !== "climate" || e.hidden) continue;
      const a = e.area_id || (e.device_id && hass.devices && hass.devices[e.device_id] && hass.devices[e.device_id].area_id);
      if (a === area && hass.states[e.entity_id]) add(e.entity_id);
    }
  }
  return ids;
}

/** Free spots inside a room for new icons, spread out from its middle. */
function spotsInRoom(room, n, taken = []) {
  const pts = room.points;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [cx, cy] = pointInPolygon(...polyCentroid(pts), pts) ? polyCentroid(pts) : [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const step = 44;
  const out = [];
  const free = (x, y) => pointInPolygon(x, y, pts) && ![...taken, ...out].some(([a, b]) => Math.hypot(a - x, b - y) < step * 0.8);
  for (let ring = 0; out.length < n && ring < 12; ring++) {
    for (let i = -ring; i <= ring && out.length < n; i++)
      for (let j = -ring; j <= ring && out.length < n; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const x = Math.round(cx + i * step);
        const y = Math.round(cy + j * step);
        if (free(x, y)) out.push([x, y]);
      }
  }
  while (out.length < n) out.push([Math.round(cx), Math.round(cy)]);
  return out;
}

const listOf = (v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => String(x).trim()).filter(Boolean);

/** Kelvin to approximate RGB (Tanner Helland). */
function kelvinToRgb(k) {
  const t = Math.max(1000, Math.min(40000, k)) / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v) => Math.round(Math.max(0, Math.min(255, v)));
  return [c(r), c(g), c(b)];
}

/** Colour of a lit entity: real bulb colour when available, warm white otherwise. */
function lightColor(stateObj, fallback) {
  const a = (stateObj && stateObj.attributes) || {};
  if (Array.isArray(a.rgb_color)) return a.rgb_color;
  if (a.color_temp_kelvin) return kelvinToRgb(a.color_temp_kelvin);
  if (Array.isArray(a.hs_color)) return hsToRgb(a.hs_color[0], a.hs_color[1]);
  return fallback || [255, 196, 120];
}

function hsToRgb(h, s) {
  s /= 100;
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return 255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return [Math.round(f(5)), Math.round(f(3)), Math.round(f(1))];
}

function brightnessOf(stateObj) {
  const b = stateObj && stateObj.attributes && stateObj.attributes.brightness;
  return typeof b === "number" ? Math.max(0.08, b / 255) : 1;
}

function isOn(stateObj) {
  return !!stateObj && ACTIVE_STATES.includes(stateObj.state);
}

function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function bbox(pts) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

/* ------------------------------------------------------------------ */
/* Live robot position (Glow Vacuum Map)                                */
/* ------------------------------------------------------------------ */

/*
 * A vacuum (or mower) icon can follow the robot live. The position comes from
 * a sensor of the Glow Vacuum Map integration (state attributes x, y in mm and
 * the robot's room list). The two coordinate systems are lined up by matching
 * room names (the robot's "Kitchen" is the plan's "Køkken"), so nothing has
 * to be measured. `room_map` fixes names that do not match; `calibration`
 * with point pairs overrides the automatic fit.
 */
const ROOM_ALIASES = {
  kitchen: ["køkken", "kokken", "kjøkken", "kök", "küche", "kueche", "cuisine", "keuken"],
  living: ["living room", "livingroom", "stue", "dagligstue", "opholdsstue", "vardagsrum", "wohnzimmer", "lounge", "salon", "woonkamer"],
  dining: ["dining room", "dining", "spisestue", "spiserum", "matsal", "esszimmer"],
  bedroom: ["bedroom", "master bedroom", "soveværelse", "sovevaerelse", "soverum", "sovrum", "schlafzimmer", "chambre"],
  bathroom: ["bathroom", "bath", "toilet", "wc", "badeværelse", "badevaerelse", "bad", "badrum", "badezimmer", "restroom", "lavatory"],
  hallway: ["hallway", "hall", "corridor", "entrance", "entry", "gang", "entré", "entre", "hal", "korridor", "flur", "diele", "foyer"],
  office: ["office", "study", "kontor", "arbejdsværelse", "büro", "arbeitszimmer"],
  kids: ["kids room", "children room", "children's room", "nursery", "børneværelse", "boerneværelse", "barnrum", "kinderzimmer"],
  guest: ["guest room", "gæsteværelse", "gaesteværelse", "gästrum", "gästezimmer"],
  laundry: ["laundry", "utility", "utility room", "bryggers", "vaskerum", "tvättstuga", "waschküche"],
  conservatory: ["conservatory", "sunroom", "udestue", "orangeri", "vinterhave", "wintergarten"],
};
const ROOM_ALIAS_INDEX = (() => {
  const m = {};
  for (const [k, list] of Object.entries(ROOM_ALIASES)) for (const n of [k, ...list]) m[n] = k;
  return m;
})();

function canonRoom(name) {
  const n = String(name || "").toLowerCase().trim().replace(/\s+/g, " ");
  if (!n) return "";
  if (ROOM_ALIAS_INDEX[n]) return ROOM_ALIAS_INDEX[n];
  for (const suf of ["et", "en", "n"]) {
    const b = n.slice(0, -suf.length);
    if (n.endsWith(suf) && ROOM_ALIAS_INDEX[b]) return ROOM_ALIAS_INDEX[b];
  }
  return n;
}

/** Least-squares similarity (scale, turn, shift, maybe mirrored) taking src onto dst. */
function fitSimilarity(src, dst) {
  const n = src.length;
  if (n < 2) return null;
  const cs = [0, 0];
  const cd = [0, 0];
  for (let i = 0; i < n; i++) {
    cs[0] += src[i][0] / n; cs[1] += src[i][1] / n;
    cd[0] += dst[i][0] / n; cd[1] += dst[i][1] / n;
  }
  const fit = (mirror) => {
    const m = mirror ? -1 : 1;
    let a = 0;
    let b = 0;
    let ss = 0;
    for (let i = 0; i < n; i++) {
      const px = src[i][0] - cs[0];
      const py = m * (src[i][1] - cs[1]);
      const qx = dst[i][0] - cd[0];
      const qy = dst[i][1] - cd[1];
      a += px * qx + py * qy;
      b += px * qy - py * qx;
      ss += px * px + py * py;
    }
    if (ss < 1e-9) return null;
    const th = Math.atan2(b, a);
    const sc = Math.hypot(a, b) / ss;
    const c = Math.cos(th) * sc;
    const si = Math.sin(th) * sc;
    const apply = ([x, y]) => {
      const px = x - cs[0];
      const py = m * (y - cs[1]);
      return [c * px - si * py + cd[0], si * px + c * py + cd[1]];
    };
    let err = 0;
    for (let i = 0; i < n; i++) {
      const q = apply(src[i]);
      err += Math.hypot(q[0] - dst[i][0], q[1] - dst[i][1]);
    }
    return { apply, err: err / n, mirror, scale: sc, angle: (th * 180) / Math.PI };
  };
  const A = fit(false);
  const B = fit(true);
  if (!A || !B) return A || B;
  if (n === 2) return B; // robot maps have y up, plans y down: prefer the mirrored fit
  return B.err <= A.err ? B : A;
}

function polyCentroid(pts) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    a += f;
    cx += (pts[j][0] + pts[i][0]) * f;
    cy += (pts[j][1] + pts[i][1]) * f;
  }
  if (Math.abs(a) < 1e-9) return [bbox(pts).cx, bbox(pts).cy];
  return [cx / (3 * a), cy / (3 * a)];
}

/** Pairs the robot's rooms with the plan's rooms by name and fits robot mm -> plan units. */
function calibrateRooms(vacRooms, planRooms, roomMap = {}) {
  const plan = {};
  for (const r of planRooms || []) {
    if (!r.name || !r.points || r.points.length < 3) continue;
    const k = canonRoom(r.name);
    (plan[k] = plan[k] || []).push(r);
  }
  const pairs = [];
  const used = new Set();
  for (const v of vacRooms || []) {
    if (!v || !Array.isArray(v.center)) continue;
    const k = canonRoom(roomMap[v.name] || roomMap[v.id] || v.name);
    const cand = plan[k];
    if (!cand || cand.length !== 1 || used.has(k)) continue;
    used.add(k);
    pairs.push({ vac: v.name, plan: cand[0].name, src: v.center, dst: polyCentroid(cand[0].points) });
  }
  if (pairs.length < 2) return { ok: false, pairs };
  // A robot room can cover two plan rooms (living + dining as one): drop pairs
  // that fit much worse than the rest, as long as three remain.
  let use = pairs;
  let t = fitSimilarity(use.map((p) => p.src), use.map((p) => p.dst));
  while (t && use.length > 3) {
    const res = use.map((p) => { const q = t.apply(p.src); return Math.hypot(q[0] - p.dst[0], q[1] - p.dst[1]); });
    const sorted = [...res].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    const worst = res.indexOf(sorted[sorted.length - 1]);
    if (sorted[sorted.length - 1] < Math.max(2.5 * med, 1e-6)) break;
    use = use.filter((_, i) => i !== worst);
    t = fitSimilarity(use.map((p) => p.src), use.map((p) => p.dst));
  }
  pairs.forEach((p) => (p.used = use.includes(p)));
  return t ? { ok: true, pairs, ...t } : { ok: false, pairs };
}

const TRACK_CACHE = new Map();

/** The position sensor that belongs to a vacuum entity (found by its vacuum_entity attribute). */
function findTracker(hass, entity) {
  if (!hass || !hass.states || !entity) return null;
  const hit = TRACK_CACHE.get("src:" + entity);
  if (hit && hit.id && hass.states[hit.id]) return hit.id;
  // Looking through every state is cheap, but signature() runs on each update: remember misses for a minute.
  if (hit && !hit.id && Date.now() - hit.at < 60000) return null;
  let id = null;
  for (const [k, e] of Object.entries(hass.states)) {
    if (k.startsWith("sensor.") && e && e.attributes && e.attributes.vacuum_entity === entity && Array.isArray(e.attributes.rooms)) {
      id = k;
      break;
    }
  }
  TRACK_CACHE.set("src:" + entity, { id, at: Date.now() });
  return id;
}

const FLOOR_KEYS = ["rooms", "devices", "openings", "doors", "furniture"];

/**
 * A config can hold one plan (rooms, devices … at the top level) or several
 * floors (`floors: [{ name, rooms, devices, … }]`). Internally there is always
 * a `floors` list; the top-level arrays point at the first floor.
 */
function normalizeConfig(config) {
  const c = clone(config || {});
  c.size = Array.isArray(c.size) && c.size.length === 2 ? c.size.map(Number) : [850, 1250];
  const src = Array.isArray(c.floors) && c.floors.length
    ? c.floors
    : [{ name: c.floor_name || "Stueetage", rooms: c.rooms, devices: c.devices, openings: c.openings, doors: c.doors, furniture: c.furniture }];
  c.floors = src.map((f, i) => normalizeFloor({ ...f, name: (f && f.name) || `Etage ${i + 1}` }));
  FLOOR_KEYS.forEach((k) => (c[k] = c.floors[0][k]));
  return c;
}

function floorIndexOf(c, want) {
  if (want === undefined || want === null || want === "") return 0;
  if (typeof want === "number") return Math.max(0, Math.min(c.floors.length - 1, want));
  const i = c.floors.findIndex((f) => f.name === want || f.id === want);
  return i < 0 ? 0 : i;
}

/** The config the renderer sees for one floor (shared settings + that floor's arrays). */
function floorView(c, idx) {
  const f = c.floors[Math.max(0, Math.min(c.floors.length - 1, idx))];
  const v = { ...c };
  FLOOR_KEYS.forEach((k) => (v[k] = f[k]));
  return v;
}

function normalizeFloor(f) {
  const c = { ...(f || {}) };
  c.rooms = Array.isArray(c.rooms) ? c.rooms : [];
  c.devices = Array.isArray(c.devices) ? c.devices : [];
  c.openings = (Array.isArray(c.openings) ? c.openings : [])
    .map((o) => (Array.isArray(o) ? { line: o.map(Number) } : o && Array.isArray(o.line) ? { ...o, line: o.line.map(Number) } : null))
    .filter(Boolean);
  c.doors = (Array.isArray(c.doors) ? c.doors : [])
    .filter((d) => d && Array.isArray(d.line))
    .map((d) => ({ ...d, type: d.type === "window" || d.type === "garage" ? d.type : "door", line: d.line.map(Number) }));
  c.furniture = (Array.isArray(c.furniture) ? c.furniture : [])
    .filter((f) => f && f.type)
    .map((f) => ({ ...f, x: Number(f.x) || 0, y: Number(f.y) || 0 }));
  c.rooms.forEach((r, i) => {
    r.id = r.id || slug(r.name || `rum_${i + 1}`);
    r.points = Array.isArray(r.points) ? r.points.map((p) => [Number(p[0]), Number(p[1])]) : [];
    r.motion = r.motion ? [].concat(r.motion) : [];
  });
  return c;
}

/** Tidy one floor for YAML output: drop empty lists and generated ids. */
function cleanFloor(f) {
  const out = clone(f);
  out.rooms.forEach((r) => {
    if (!r.motion || !r.motion.length) delete r.motion;
    if (r.id === slug(r.name)) delete r.id;
  });
  ["openings", "doors", "furniture"].forEach((k) => out[k] && !out[k].length && delete out[k]);
  return out;
}

/* ------------------------------------------------------------------ */
/* Furniture (static, drawn top-down like an architect's plan)          */
/* ------------------------------------------------------------------ */

/** Default size (canvas units, roughly 1 unit = 1.2 cm) and 3D height per type. */
const FURNITURE = {
  single_bed: { name: "Enkeltseng", w: 75, h: 165, z: 40 },
  double_bed: { name: "Dobbeltseng", w: 150, h: 165, z: 40 },
  sofa_2: { name: "Sofa, 2 pers.", w: 140, h: 75, z: 60 },
  sofa_3: { name: "Sofa, 3 pers.", w: 190, h: 75, z: 60 },
  sofa_corner: { name: "Hjørnesofa", w: 190, h: 160, z: 60 },
  armchair: { name: "Lænestol", w: 70, h: 70, z: 60 },
  dining_table: { name: "Spisebord", w: 165, h: 100, z: 55, chairs: true, inset: [18, 18, 18, 18] },
  desk: { name: "Skrivebord m. kontorstol", w: 120, h: 100, z: 60, chairs: true, inset: [0, 0, 0, 42] },
  coffee_table: { name: "Sofabord", w: 95, h: 50, z: 32 },
  dresser: { name: "Kommode", w: 85, h: 40, z: 70 },
  cabinet: { name: "Skab", w: 85, h: 50, z: 150 },
  toilet: { name: "Toilet", w: 35, h: 55, z: 33 },
  shower: { name: "Bruser", w: 75, h: 75, z: 3 },
  kitchen_counter: { name: "Køkkenbord", w: 200, h: 50, z: 75 },
  washing_machine: { name: "Vaskemaskine", w: 50, h: 50, z: 70 },
  dryer: { name: "Tørretumbler", w: 50, h: 50, z: 70 },
  stairs: { name: "Trappe op", w: 80, h: 230, z: 95, stairs: true },
  stairs_down: { name: "Trappe ned", w: 80, h: 230, z: 40, down: true, depth: 110 },
  tv: { name: "Fjernsyn", w: 120, h: 12, z: 70, tv: true },
  radiator: { name: "Radiator", w: 80, h: 10, z: 60, radiator: true, climate: true },
  air_conditioner: { name: "Aircondition (vægenhed)", w: 85, h: 22, z: 18, ac: true, climate: true },
  // Ducted air conditioning: the grille in the ceiling, and the controller on the wall (the back, y = 0, against the wall).
  ac_grille: { name: "Aircondition (loftrist)", w: 85, h: 22, z: 4, ac: "grille", climate: true, fixed: true },
  ac_panel: { name: "Aircondition (vægpanel)", w: 36, h: 4, z: 36, ac: "panel", climate: true, fixed: true },
  nightstand: { name: "Natbord", w: 42, h: 38, z: 48 },
  bathtub: { name: "Badekar", w: 70, h: 160, z: 50 },
  sink: { name: "Håndvask", w: 55, h: 42, z: 72 },
  bookshelf: { name: "Reol", w: 90, h: 32, z: 160 },
  crib: { name: "Tremmeseng", w: 62, h: 120, z: 80 },
  plant: { name: "Plante", w: 38, h: 38, z: 85, plant: true },
  rug: { name: "Tæppe (gulv)", w: 200, h: 140, z: 1, flat: true },
  shower_cabin: { name: "Brusekabine", w: 75, h: 75, z: 165 },
  washbasin: { name: "Håndvask (væghængt)", w: 50, h: 38, z: 72 },
  counter: { name: "Køkkenbord (tomt)", w: 200, h: 50, z: 75 },
  kitchen_island: { name: "Køkkenø", w: 220, h: 95, z: 75 },
  bar_stool: { name: "Barstol", w: 32, h: 32, z: 62 },
  fridge: { name: "Køleskab (højt)", w: 50, h: 52, z: 150 },
  tv_bench: { name: "TV-bord", w: 150, h: 35, z: 40 },
  floor_lamp: { name: "Standerlampe", w: 36, h: 36, z: 135, lamp: "floor", beam: "updown" },
  side_table: { name: "Sidebord", w: 40, h: 40, z: 45 },
  bench: { name: "Bænk", w: 110, h: 32, z: 38 },
  desk_simple: { name: "Skrivebord (uden stol)", w: 120, h: 60, z: 60 },
  multigym: { name: "Multigym", w: 133, h: 117, z: 164, open: true },
  office_chair: { name: "Kontorstol", w: 50, h: 50, z: 82 },
  // Lamps: drawn as fixtures, lit from their own light entity (`light:`).
  // lamp = where it sits (ceiling, hang, floor, table); beam = how the light leaves it.
  ceiling_flush: { name: "Loftlampe – plafond", w: 40, h: 40, z: 0, lamp: "ceiling", beam: "wide" },
  spot: { name: "Spot (indbygget)", w: 14, h: 14, z: 0, lamp: "ceiling", beam: "narrow" },
  spot_rail: { name: "Spotskinne", w: 120, h: 10, z: 0, lamp: "ceiling", beam: "narrow" },
  pendant_dome: { name: "Pendel – kuppel", w: 42, h: 42, z: 0, lamp: "hang", beam: "down" },
  pendant_globe: { name: "Pendel – kugle", w: 34, h: 34, z: 0, lamp: "hang", beam: "all" },
  pendant_cluster: { name: "Pendel – klynge", w: 90, h: 36, z: 0, lamp: "hang", beam: "down" },
  pendant_bar: { name: "Pendel – stang", w: 140, h: 30, z: 0, lamp: "hang", beam: "down" },
  // Outdoor lamps on the outside of a wall: the back (y = 0) against the wall, the front facing out.
  wall_updown: { name: "Udelampe – op/ned", w: 14, h: 12, z: 0, lamp: "wall", beam: "updown" },
  wall_lantern: { name: "Udelampe – lanterne", w: 16, h: 14, z: 0, lamp: "wall", beam: "down" },
  // Cars, front towards +x. `entity` (home/away), `charging`, `color`.
  car_sedan: { name: "Bil – sedan", w: 400, h: 150, z: 112, car: "sedan" },
  car_wagon: { name: "Bil – stationcar", w: 410, h: 152, z: 116, car: "wagon" },
  car_suv: { name: "Bil – elbil-SUV", w: 390, h: 156, z: 138, car: "suv" },
  car_crossover: { name: "Bil – kantet crossover", w: 395, h: 158, z: 132, car: "crossover" },
  car_compact: { name: "Bil – kompakt SUV", w: 360, h: 150, z: 134, car: "compact" },
  car_coupe_suv: { name: "Bil – coupé-SUV", w: 400, h: 158, z: 128, car: "coupe" },
  table_lamp: { name: "Bordlampe", w: 26, h: 26, z: 32, lamp: "table", beam: "updown" },
  // A free LED strip: one even line of light at floor, cabinet or ceiling height (strip_at).
  led_strip: { name: "LED-strimmel", w: 150, h: 6, z: 0, lamp: "strip", beam: "wide" },
  // Christmas lights along the house, up at the eaves; the front (y = h) faces away from the wall.
  xmas_string: { name: "Julelys – lyskæde", w: 220, h: 6, z: 0, xmas: "string" },
  xmas_icicle: { name: "Julelys – istapper", w: 220, h: 8, z: 0, xmas: "icicle" },
  // Garden and terrace.
  garden_table: { name: "Havebord m. stole", w: 150, h: 110, z: 55, chairs: true, inset: [18, 18, 18, 18] },
  garden_lounge: { name: "Loungesofa (have)", w: 190, h: 80, z: 55 },
  sun_lounger: { name: "Liggestol", w: 60, h: 160, z: 32 },
  parasol: { name: "Parasol", w: 220, h: 220, z: 190, outdoor: "parasol", fixed: true },
  // Live pieces: a patio heater (light: switch), an awning (entity: cover), watering (entity: switch/valve),
  // a wood stove (entity: temperature sensor, switch or climate; burns over `threshold` °C).
  patio_heater: { name: "Terrassevarmer", w: 40, h: 40, z: 175, outdoor: "heater" },
  awning: { name: "Markise", w: 300, h: 200, z: 0, outdoor: "awning", fixed: true },
  sprinkler: { name: "Vanding", w: 180, h: 180, z: 0, outdoor: "sprinkler", fixed: true },
  wood_stove: { name: "Brændeovn", w: 50, h: 45, z: 90, outdoor: "stove" },
  // Waste bins (entity: days to the next pickup, or its date): they light up from 17:00 the day
  // before until 12:00 on the day. The back (y = 0) has the hinge and the wheels.
  bin_black: { name: "Skraldespand – sort låg", w: 48, h: 60, z: 90, outdoor: "bin", lid: "#2b2d31", short: "Sort spand" },
  bin_green: { name: "Skraldespand – grønt låg", w: 48, h: 60, z: 90, outdoor: "bin", lid: "#2f8f4e", short: "Grøn spand" },
  bin_blue: { name: "Skraldespand – blåt låg", w: 48, h: 60, z: 90, outdoor: "bin", lid: "#2f6fb8", short: "Blå spand" },
  bin_red: { name: "Farligt affald – rød boks", w: 34, h: 26, z: 26, outdoor: "bin", lid: "#d63a2f", box: true, short: "Rød boks" },
};

/** A piece that heats or cools the room it stands in (a wall controller only shows and sets it). */
const isRoomClimate = (f) => {
  const s = FURNITURE[f.type] || {};
  return !!s.climate && s.ac !== "panel" && !!f.entity;
};

/** Sits in the ceiling or on the wall: no shadow on the floor. */
const fixedUp = (spec) => spec.ac === "grille" || spec.ac === "panel";

/** Groups for the furniture list in the editor (lamps first, then furniture by room). */
const FURNITURE_GROUPS = [
  ["Lamper & lys", ["ceiling_flush", "spot", "spot_rail", "pendant_dome", "pendant_globe", "pendant_cluster", "pendant_bar", "floor_lamp", "table_lamp", "led_strip"]],
  ["Stue", ["sofa_2", "sofa_3", "sofa_corner", "armchair", "coffee_table", "side_table", "tv", "tv_bench", "bookshelf", "rug", "plant"]],
  ["Soveværelse", ["single_bed", "double_bed", "crib", "nightstand", "dresser", "cabinet"]],
  ["Køkken & spisestue", ["kitchen_counter", "counter", "kitchen_island", "fridge", "bar_stool", "dining_table", "bench"]],
  ["Bad & bryggers", ["toilet", "shower", "shower_cabin", "bathtub", "sink", "washbasin", "washing_machine", "dryer"]],
  ["Varme & køling", ["radiator", "air_conditioner", "ac_grille", "ac_panel", "wood_stove"]],
  ["Have & terrasse", ["garden_table", "garden_lounge", "sun_lounger", "parasol", "patio_heater", "awning", "sprinkler"]],
  ["Affald", ["bin_black", "bin_green", "bin_blue", "bin_red"]],
  ["Jul", ["xmas_string", "xmas_icicle"]],
  ["Kontor & andet", ["desk", "desk_simple", "office_chair", "multigym", "stairs", "stairs_down"]],
  ["Ude & biler", ["wall_updown", "wall_lantern", "car_suv", "car_crossover", "car_compact", "car_coupe_suv", "car_sedan", "car_wagon"]],
];

/** Pieces that usually stand against a wall: their LED strip lights only the front. */
const LED_FRONT = ["kitchen_counter", "counter", "sink", "washbasin", "dresser", "cabinet", "tv_bench", "bookshelf", "fridge", "desk", "desk_simple", "washing_machine", "dryer", "tv", "bench"];

/** Colours a lamp can have (`finish`): [name in the editor, colour]. */
const LAMP_FINISH = {
  white: ["Hvid", "#efebe4"], black: ["Sort", "#2b2b2d"], grey: ["Grå", "#8b9097"],
  brass: ["Messing", "#b8914a"], wood: ["Træ", "#a8774a"], natural: ["Naturfiber", "#c9a467"],
};
/** Shade materials (`shade`): how a lamp looks and how its light shines through. */
const LAMP_SHADES = {
  smooth: "Glat metal", opal: "Opalglas", fabric: "Stof / linned", paper: "Rispapir", woven: "Flet / rattan", slats: "Træ-lameller",
};
const SHADE_FINISH = { smooth: "white", opal: "white", fabric: "white", paper: "white", woven: "natural", slats: "wood" };

/** The shade material of a lamp, with a default per lamp type. */
function lampShade(f) {
  if (LAMP_SHADES[f.shade]) return f.shade;
  if (f.type === "pendant_globe" || f.type === "ceiling_flush") return "opal";
  if (f.type === "floor_lamp" || f.type === "table_lamp" || f.type === "nightstand") return "fabric";
  return "smooth";
}

/** The colour of a lamp's shade (hex). */
function lampFinish(f) {
  const k = LAMP_FINISH[f.finish] ? f.finish : SHADE_FINISH[lampShade(f)] || "white";
  return LAMP_FINISH[k][1];
}

/** The shape of a pendant's shades: dome or globe. */
function pendantShape(f) {
  if (f.type === "pendant_globe") return "globe";
  if (f.type === "pendant_dome") return "dome";
  return ["opal", "paper", "slats"].includes(lampShade(f)) ? "globe" : "dome";
}

/** Car paint colours (`color`): [name in the editor, colour]. */
const CAR_COLORS = {
  white: ["Hvid", "#e9eaec"], black: ["Sort", "#1f2124"], silver: ["Sølv", "#b8bdc4"], grey: ["Grå", "#6b7179"],
  blue: ["Blå", "#2f5d9a"], red: ["Rød", "#a8262b"], green: ["Grøn", "#3c6b4a"], sand: ["Sand", "#c8b89a"],
};

/** How far a cover (garage door, blind) is closed (0..1) and how open its slats are (0..1). */
function coverInfo(s) {
  if (!s) return { closed: 0, tilt: 1, moving: false };
  const a = s.attributes || {};
  const pos = Number(a.current_position);
  const closed = a.current_position !== undefined && !isNaN(pos) ? 1 - pos / 100 : ["closed", "closing", "off"].includes(s.state) ? 1 : 0;
  const tl = Number(a.current_tilt_position);
  const tilt = a.current_tilt_position !== undefined && !isNaN(tl) ? tl / 100 : 1;
  const cl = (v) => Math.max(0, Math.min(1, v));
  return { closed: cl(closed), tilt: cl(tilt), moving: ["opening", "closing"].includes(s.state) };
}

/** Is a car home? From a device_tracker / person (home), binary_sensor (on) or anything else (present unless away). */
function carHome(s) {
  if (!s || ["unavailable", "unknown"].includes(s.state)) return true;
  const dom = domainOf(s.entity_id || "");
  if (dom === "binary_sensor" || dom === "input_boolean") return s.state === "on";
  return !["not_home", "away", "off"].includes(s.state);
}

/** Is a car charging? From a binary_sensor (on) or a sensor/select saying charging. */
function carCharging(s) {
  return !!s && (s.state === "on" || /charg|lader|lade/i.test(s.state) && !/not|ikke|dis|complete|full/i.test(s.state));
}

/**
 * The entities of an (electric) car: battery, range, charging, cabin climate, defrost and extra
 * controls. Set in the editor, else found among the entities of the car's own device.
 */
function carEntities(hass, f) {
  const out = { battery: f.battery, range: f.range, charging: f.charging, climate: f.climate, cabin: f.cabin, defrost: f.defrost, controls: listOf(f.controls) };
  const E = hass && hass.entities;
  if (!E || f.auto === false) return out;
  const devs = new Set([f.entity, f.charging, f.climate, f.battery, f.range].filter(Boolean).map((id) => E[id] && E[id].device_id).filter(Boolean));
  if (!devs.size) return out;
  const ents = Object.values(E).filter((e) => devs.has(e.device_id) && !e.hidden && hass.states[e.entity_id]);
  const txt = (e) => `${e.entity_id} ${hass.states[e.entity_id].attributes.friendly_name || ""}`.toLowerCase();
  const find = (dom, test) => {
    const e = ents.find((x) => domainOf(x.entity_id) === dom && test(x, hass.states[x.entity_id]));
    return e && e.entity_id;
  };
  out.battery = out.battery || find("sensor", (e, st) => st.attributes.device_class === "battery" && !/12v|key|nøgle/.test(txt(e)));
  out.range = out.range || find("sensor", (e, st) => /range|rækkevidde|reichweite|räckvidd/.test(txt(e)) && (st.attributes.device_class === "distance" || /km|mi/.test(st.attributes.unit_of_measurement || "")));
  out.charging = out.charging || find("binary_sensor", (e, st) => st.attributes.device_class === "battery_charging" || /charging|lader/.test(txt(e)))
    || find("sensor", (e) => /charging_state|charging state|ladestatus|charging_status/.test(txt(e)));
  out.climate = out.climate || find("climate", () => true);
  out.cabin = out.cabin || find("sensor", (e, st) => st.attributes.device_class === "temperature" && /cabin|inside|interior|kabine|indvendig|innen/.test(txt(e)));
  out.defrost = out.defrost || find("switch", (e) => /defrost|window_heat|windowheat|defog|demist|afis|rudevarme/.test(txt(e)))
    || find("button", (e) => /defrost|window_heat|defog|demist|afis|rudevarme/.test(txt(e)));
  // Without chosen controls: the car's locks and hatches (doors, boot, charge port).
  if (!out.controls.length) out.controls = ents.filter((e) => ["lock", "cover"].includes(domainOf(e.entity_id)) && !e.entity_category).map((e) => e.entity_id);
  return out;
}

/** The 3D parts of a car (front towards +x), as furniture3dParts boxes. */
/**
 * Body shapes of the cars (generic, no make or model), front towards +x. Heights in plan units
 * (≈ cm × 0.6): b0 underside, belt the window line, roof the roof; cab and top are the glasshouse
 * at the belt and at the roof as fractions of the length, from the rear; clad = dark wheel-arch trim.
 */
const CAR_SHAPES = {
  suv: { b0: 16, belt: 84, roof: 138, R: 31, hood: 16, cab: [0.08, 0.7], top: [0.16, 0.62], clad: true, rails: true },
  crossover: { b0: 16, belt: 80, roof: 132, R: 31, hood: 14, cab: [0.03, 0.72], top: [0.05, 0.62], clad: true },
  compact: { b0: 17, belt: 82, roof: 134, R: 29, hood: 16, cab: [0.07, 0.68], top: [0.15, 0.6], clad: true, rails: true },
  coupe: { b0: 16, belt: 80, roof: 128, R: 31, hood: 14, cab: [0.04, 0.72], top: [0.28, 0.6], clad: true },
  sedan: { b0: 12, belt: 66, roof: 112, R: 28, hood: 12, cab: [0.2, 0.71], top: [0.33, 0.6], trunk: 6 },
  wagon: { b0: 13, belt: 68, roof: 116, R: 28, hood: 12, cab: [0.04, 0.7], top: [0.07, 0.62], rails: true },
};
const carShape = (kind) => CAR_SHAPES[kind] || CAR_SHAPES.suv;

/** A hex colour mixed towards another hex colour by k. */
function hexMix(a, b, k) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}

/** True for a piece drawn as a lamp (a lamp type, or a nightstand whose lamp has a light). */
function isLampPiece(f) {
  const spec = FURNITURE[f.type] || {};
  return !!spec.lamp || (f.type === "nightstand" && !!f.light);
}

/** How a lamp's light leaves it, as radius factor of the floor pool. */
const BEAM_RADIUS = { wide: 1.15, narrow: 0.5, down: 0.85, all: 1.05, updown: 0.8 };

/**
 * The light-giving heads of a lamp in local coordinates:
 * { lx, ly, z0 (bottom), z1 (top), r, beam }. `ceil` is the ceiling height,
 * `base` the top of the furniture a table lamp stands on.
 */
function lampHeads(f, w, h, ceil, base = 0) {
  const spec = FURNITURE[f.type] || {};
  const beam = spec.beam || "updown";
  // Pendants never hang above the ceiling (the 3D view uses a lower one, see Renderer.ceil).
  const hang = Math.min(Number(f.hang) > 0 ? Number(f.hang) : 140, ceil - 12);
  const m = Math.min(w, h);
  switch (f.type) {
    case "ceiling_flush":
      return [{ lx: w / 2, ly: h / 2, z0: ceil - 6, z1: ceil, r: m / 2, beam }];
    case "spot":
      return [{ lx: w / 2, ly: h / 2, z0: ceil - 2, z1: ceil, r: m / 2, beam }];
    case "led_strip": {
      // `base` is the strip's height; light leaves it evenly all along.
      const n = Math.max(2, Math.round(w / 45));
      return Array.from({ length: n }, (_, i) => ({ lx: (w * (i + 0.5)) / n, ly: h / 2, z0: base - 1, z1: base + 1, r: 3, beam }));
    }
    case "spot_rail": {
      const n = Math.max(2, Math.round(w / 32));
      return Array.from({ length: n }, (_, i) => ({ lx: (w * (i + 0.5)) / n, ly: h / 2, z0: ceil - 14, z1: ceil - 6, r: Math.min(6, h * 0.6), beam }));
    }
    case "pendant_dome":
      return [{ lx: w / 2, ly: h / 2, z0: hang, z1: hang + m * 0.4, r: m / 2, beam }];
    case "pendant_globe":
      return [{ lx: w / 2, ly: h / 2, z0: hang - m / 2, z1: hang + m / 2, r: m / 2, beam }];
    case "pendant_cluster": {
      const n = Math.max(2, Math.round(w / 30));
      const r = Math.min(10, h * 0.32, w / n / 2.2);
      const dz = [0, 16, -10, 8, -4];
      const k = pendantShape(f) === "globe" ? 2 : 0.8;
      return Array.from({ length: n }, (_, i) => ({ lx: (w * (i + 0.5)) / n, ly: h / 2 + (i % 2 ? -h * 0.12 : h * 0.12), z0: hang + dz[i % 5], z1: hang + dz[i % 5] + r * k, r, beam }));
    }
    case "pendant_bar": {
      // A rod with shades hanging from it; the rod sits at hang + 22.
      const n = Math.max(2, Math.round(w / 38));
      const r = Math.min(h * 0.5, w / n / 2.3);
      const k = pendantShape(f) === "globe" ? 2 : 0.8;
      return Array.from({ length: n }, (_, i) => ({ lx: (w * (i + 0.5)) / n, ly: h / 2, z0: hang, z1: hang + r * k, r, beam }));
    }
    case "floor_lamp":
      return [{ lx: w / 2, ly: h / 2, z0: (spec.z || 135) - 30, z1: spec.z || 135, r: m * 0.42, beam }];
    case "table_lamp":
      return [{ lx: w / 2, ly: h / 2, z0: base + 16, z1: base + 32, r: m * 0.42, beam }];
    case "nightstand":
      return [{ lx: w / 2, ly: h / 2, z0: (spec.z || 48) + 16, z1: (spec.z || 48) + 30, r: 9, beam: "updown" }];
    case "wall_updown":
      // `base` is the mounting height on the wall.
      return [{ lx: w / 2, ly: h * 0.55, z0: base - 7, z1: base + 7, r: Math.min(w, h) * 0.4, beam }];
    case "wall_lantern":
      return [{ lx: w / 2, ly: h * 0.55, z0: base - 9, z1: base + 6, r: Math.min(w, h) * 0.4, beam }];
    default:
      return [];
  }
}

/** A colour mixed towards white by k (0..1), as an rgb() string. */
function paler([r, g, b], k) {
  return `rgb(${Math.round(r + (255 - r) * k)},${Math.round(g + (255 - g) * k)},${Math.round(b + (255 - b) * k)})`;
}

/**
 * Floor materials a room can have. Each is a pattern laid over the floor colour,
 * so day and night still apply and the light glow is drawn on top.
 */
const FLOORS = {
  carpet: "Gulvtæppe",
  tiles: "Fliser",
  klinker: "Klinker",
  wood: "Træ (plankegulv)",
  herringbone: "Sildeben",
  laminate: "Laminat",
  greyoak: "Gråt egetræ",
  marble: "Mørk marmor",
  slate: "Skifer",
  stone_light: "Lys sten",
  terrazzo: "Terrazzo",
  carpet_dark: "Mørkt gulvtæppe",
};

const FURN_PALETTE = {
  day: { fur: "#fbfaf8", line: "#bdb6ab", accent: "#e9e5df", soft: "#f6f4f0", wood: "#d2aa7c", metal: "#c9ccd1", side: "#e4e1dc", side2: "#d4d0ca", screen: "#2a2f3a", screenEdge: "#565e70", woodSide: "#bb9165", woodSide2: "#a98055", fabric: "#e8e4dd", fabricSide: "#d8d3cb", fabricSide2: "#c9c3ba", leg: "#5f5146", linen: "#ffffff", linenSide: "#eceae6", linenSide2: "#dfdcd7", throw: "#8e949d", throwSide: "#7b818a", throwSide2: "#6d737c", pot: "#c98a63", potSide: "#b07650", potSide2: "#9c6744", leaf: "#6f9a5b", leaf2: "#55804a", leaf3: "#8db574", rug: "#cfc6b8", rugEdge: "#b9ae9d", water: ["#bcd9ea", "#a9cbe0", "#98bdd4"], glass: ["#dff0fa", "#cfe6f6", "#bcdcf0", "#a9c8dd"], book: ["#7d8fa6", "#b9785f", "#d7c28f", "#7f9c84", "#a97f9b"] },
  night: { fur: "#5e5851", line: "#7d746a", accent: "#524c46", soft: "#58524c", wood: "#6a5644", metal: "#6b655e", side: "#4b4641", side2: "#413c38", screen: "#1a1a1c", screenEdge: "#3e3b38", woodSide: "#584736", woodSide2: "#4c3d2f", fabric: "#5b554f", fabricSide: "#4e4944", fabricSide2: "#45403b", leg: "#2c2620", linen: "#6c665f", linenSide: "#5e5852", linenSide2: "#544e48", throw: "#43403c", throwSide: "#393634", throwSide2: "#312f2d", pot: "#6b4a36", potSide: "#5a3e2d", potSide2: "#4d3526", leaf: "#3d5636", leaf2: "#30472b", leaf3: "#4c6a42", rug: "#4d4a47", rugEdge: "#3f3c39", water: ["#4a5a66", "#41505c", "#3a4752"], glass: ["#6c7f8a", "#56697a", "#4c5e6e", "#7d909c"], book: ["#3f4a5a", "#5e4135", "#655a44", "#40503f", "#56434f"] },
};

/** The average colour of a floor pattern: what a colour of your own takes the place of. */
function floorTone(pattern) {
  const c = (pattern.match(/<rect[^>]*fill="#[0-9a-f]{6}"/gi) || []).map((x) => x.slice(-7, -1));
  if (!c.length) return "#c9a175";
  return "#" + [0, 2, 4].map((i) => Math.round(c.reduce((n, x) => n + parseInt(x.slice(i, i + 2), 16), 0) / c.length).toString(16).padStart(2, "0")).join("");
}

/** The pattern of one floor kind out of all of them. */
function floorPattern(all, u, kind) {
  const m = new RegExp(`<pattern id="fl-${u}-${kind}"[\\s\\S]*?</pattern>`).exec(all);
  return m ? m[0] : "";
}

/** A floor in a colour of your own: boards, joints and veins keep how much lighter or darker they are. */
function tintFloor(pattern, kind, color, mode) {
  const lum = (c) => 0.3 * parseInt(c.slice(1, 3), 16) + 0.59 * parseInt(c.slice(3, 5), 16) + 0.11 * parseInt(c.slice(5, 7), 16);
  const to = mode === "night" ? hexMix(color, "#1c1814", 0.5) : color;
  const base = Math.max(1, lum(floorTone(pattern)));
  return pattern
    .replace(/#[0-9a-f]{6}/gi, (c) => {
      const k = lum(c) / base;
      return k > 1 ? hexMix(to, "#ffffff", Math.min(0.75, (k - 1) * 0.6)) : hexMix(to, "#000000", Math.min(0.75, 1 - k));
    })
    .replace(`-${kind}"`, `-${kind}-${color.slice(1).toLowerCase()}"`);
}

/**
 * A piece's own colours (hex): `color` paints it, `color2` its wood parts or worktop.
 * Beds paint the bedding, rugs the rug. Without them the palette is used as it is.
 */
const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
function furnTint(q, f, mode) {
  if ((FURNITURE[f.type] || {}).car || (!isHex(f.color) && !isHex(f.color2) && f.books !== "files")) return q;
  const night = mode === "night";
  const shades = (c) => [0, 0.12, 0.22].map((k) => hexMix(night ? hexMix(c, "#1c1814", 0.5) : c, "#000000", k));
  const o = { ...q };
  const set = (c, groups) => {
    const s = shades(c);
    groups.forEach((g) => g.forEach((k, i) => (o[k] = s[i])));
  };
  const wood = [["wood", "woodSide", "woodSide2"]];
  const linen = ["linen", "linenSide", "linenSide2"];
  if (isHex(f.color)) {
    if (/_bed$/.test(f.type)) set(f.color, [["throw", "throwSide", "throwSide2"], linen]);
    else if (f.type === "rug") set(f.color, [["rug", "rugEdge"]]);
    else set(f.color, [["fur", "side", "side2"], ["fabric", "fabricSide", "fabricSide2"], ["soft", "accent"], ...(f.type === "fridge" ? [linen] : []), ...(isHex(f.color2) ? [] : wood)]);
  }
  if (isHex(f.color2)) set(f.color2, wood);
  // Ring binders instead of books.
  if (f.books === "files") o.book = ["#26272a", "#dcd8ce", "#26272a", "#a8362e", "#b99a68"].map((c) => (night ? hexMix(c, "#1c1814", 0.5) : c));
  return o;
}

/** The parts of a piece in 3D with its own options (books, hob, screens …) worked in. */
function pieceParts(f, w, h, z, q) {
  // A machine under a worktop: body, slab and the round door in front.
  if (/^(washing_machine|dryer)$/.test(f.type) && isHex(f.color2)) return [[0, 0, w, h - 2, 0, z + 1, "box"], [0, 0, w, h, z + 1, z + 5, "wood"], [w * 0.18, h - 2, w * 0.82, h - 1, 14, z - 18, "screen"]];
  const parts = furniture3dParts(f.type, w, h, z, q);
  if (!parts) return parts;
  if (f.type === "bookshelf" && f.books === false) return parts.filter((p) => !/^book/.test(p[6]));
  // A bath with a coloured panel, and a basin on a wooden cabinet.
  if (f.type === "bathtub" && isHex(f.color)) return parts.map((a, i) => (i ? a : [...a.slice(0, 6), "box"]));
  if (f.type === "sink" && isHex(f.color2)) return [[0, 0, w, h - 1, 22, z - 6, "wood"], [0, 0, w, h, z - 6, z, "white"]];
  // The worktop colour of a dining table is its top only; the chairs keep the main colour.
  if (f.type === "dining_table" && isHex(f.color2)) return parts.map((a, i) => (i > 4 && a[6] !== "leg" ? [...a.slice(0, 6), "fabric"] : a));
  if (f.type === "tv_bench" && f.media_wall) {
    // Open shelves above the bench with the screen between them.
    const T = z + 90;
    return [...parts, [0, 0, w, 3, z, T, "wood"], [0, 3, w, h, T - 3, T, "wood"], [0, 3, w, h, T - 32, T - 29, "wood"],
      ...[0, 0.25, 0.5, 0.75].map((k) => [k * w, 3, k * w + 3, h, T - 29, T - 3, "wood"]), [w - 3, 3, w, h, T - 29, T - 3, "wood"], [w * 0.27, 3, w * 0.75, 6, z + 8, T - 36, "screen"]];
  }
  if (f.type === "desk") {
    const dh = h - 42;
    let out = parts;
    if (Array.isArray(f.screens)) {
      out = out.filter((a, i) => i !== 3 && i !== 4);
      f.screens.forEach((k) => out.push([k * w - 23, dh * 0.2, k * w + 23, dh * 0.26, z + 5, z + 34, "screen"], [k * w - 2, dh * 0.18, k * w + 2, dh * 0.32, z, z + 6, "leg"]));
    }
    if (f.printer !== undefined) out.push([f.printer * w - 18, dh * 0.15, f.printer * w + 18, dh * 0.8, z, z + 24, "steel"]);
    if (f.hutch) out.push([0, 0, 3, dh * 0.4, z, z + 38, "wood"], [w - 3, 0, w, dh * 0.4, z, z + 38, "wood"], [0, 0, w, dh * 0.4, z + 38, z + 41, "wood"]);
    return out;
  }
  return [...parts, ...worktopItems(f, w, h).map((p) => [p[0], p[1], p[2], p[3], z, z + 1, p[4]])];
}

/** Hob and sink in a plain worktop or island: [x0, y0, x1, y1, material]; the position is 0 (left) to 1 (right). */
function worktopItems(f, w, h) {
  if (!["counter", "kitchen_island"].includes(f.type)) return [];
  const at = (k, len, m) => (f[k] === undefined ? [] : [[f[k] * w - len / 2, h * 0.18, f[k] * w + len / 2, h * 0.7, m]]);
  return [...at("hob", 50, "screen"), ...at("sink", 45, "steel")];
}

/** The same options seen from above, on top of the piece's own drawing. */
function pieceTop(f, w, h, q) {
  const R = (x0, y0, x1, y1, fill, rx = 2) => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${rx}" fill="${fill}"/>`;
  if (/^(washing_machine|dryer)$/.test(f.type) && isHex(f.color2)) return `${R(0, 0, w, h, q.wood, 0)}<circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.28}" fill="none" stroke="#f4f4f2" stroke-width="3"/>`;
  if (f.type === "desk") {
    const dh = h - 42;
    return (Array.isArray(f.screens) ? f.screens : []).map((k) => R(k * w - 23, dh * 0.15, k * w + 23, dh * 0.27, "#17181b")).join("")
      + (f.printer !== undefined ? R(f.printer * w - 18, dh * 0.15, f.printer * w + 18, dh * 0.8, q.metal) : "");
  }
  return worktopItems(f, w, h).map((p) => R(p[0], p[1], p[2], p[3], p[4] === "screen" ? "#17181b" : q.metal, 4)).join("");
}

/** Which colours a piece can be given in the editor: [key, label, palette colour it replaces]. */
function furnColourFields(f) {
  const s = FURNITURE[f.type] || {};
  if (s.car || s.lamp || s.xmas || s.outdoor || s.climate || (s.flat && f.type !== "rug") || /^(tv|plant|shower|shower_cabin|washbasin)$/.test(f.type)) return [];
  if (/_bed$/.test(f.type)) return [["color", "Sengetøj", "throw"], ["color2", "Sengestel", "wood"]];
  if (f.type === "rug") return [["color", "Farve", "rug"]];
  if (/^(sofa.*|armchair|cabinet|fridge|bar_stool|toilet|bathtub|garden_lounge|office_chair|multigym|stairs|stairs_down)$/.test(f.type)) return [["color", "Farve", "fur"]];
  return [["color", "Farve", "fur"], ["color2", "Træ / bordplade", "wood"]];
}

/** Colours for a 3D furniture part by material. */
function partColors(kind, q) {
  switch (kind) {
    case "wood": return { top: q.wood, side: q.woodSide, side2: q.woodSide2, edge: q.line, tex: "wood" };
    case "fabric": return { top: q.fabric, side: q.fabricSide, side2: q.fabricSide2, edge: q.line, tex: "fabric" };
    case "cushion": return { top: q.fur, side: q.accent, side2: q.fabricSide, edge: q.line, tex: "fabric" };
    case "soft": return { top: q.soft, side: q.accent, side2: q.fabricSide, edge: q.line };
    case "leg": return { top: q.leg, side: q.leg, side2: q.leg, edge: "none" };
    case "screen": return { top: q.screen, side: q.screen, side2: q.screen, edge: q.screenEdge };
    case "plinth": return { top: q.side2, side: q.side2, side2: q.side2, edge: "none" };
    case "linen": return { top: q.linen, side: q.linenSide, side2: q.linenSide2, edge: q.line };
    case "throw": return { top: q.throw, side: q.throwSide, side2: q.throwSide2, edge: "none", tex: "fabric" };
    case "pot": return { top: q.potSide2, side: q.pot, side2: q.potSide, edge: "none" };
    case "white": return { top: q.linen, side: q.linenSide, side2: q.linenSide2, edge: q.line };
    case "glass": return { top: q.glass[0], side: q.glass[1], side2: q.glass[2], edge: q.glass[3], glass: true };
    case "steel": return { top: q.metal, side: q.metal, side2: q.leg, edge: "none" };
    case "water": return { top: q.water[0], side: q.water[1], side2: q.water[2], edge: "none" };
    case "car": return q.car || { top: q.fur, side: q.side, side2: q.side2, edge: q.line };
    case "carglass": return { top: "#2b3442", side: "#3a4658", side2: "#1f2733", edge: "none" };
    case "tyre": return { top: "#1b1c1f", side: "#25262a", side2: "#141518", edge: "none" };
    case "headl": return q.carOn ? { top: "#fff6d8", side: "#fff6d8", side2: "#f3e6b8", edge: "none" } : { top: "#d8dde4", side: "#c9ced6", side2: "#aab0b9", edge: "none" };
    case "taill": return { top: "#7a1a1e", side: "#a3242a", side2: "#6b1418", edge: "none" };
    case "lit": return q.lit ? { top: q.lit.top, side: q.lit.side, side2: q.lit.side2, edge: "none" } : { top: q.linen, side: q.linenSide, side2: q.linenSide2, edge: q.line };
    case "book0": case "book1": case "book2": case "book3": case "book4": {
      const c = q.book[Number(kind.slice(4))];
      return { top: c, side: c, side2: c, edge: "none" };
    }
    default: return { top: q.fur, side: q.side, side2: q.side2, edge: q.line };
  }
}

/**
 * 3D build of a piece as boxes in local coordinates:
 * [x0, y0, x1, y1, z0, z1, material]. The back is at y = 0, the front at y = h.
 * Returns null for pieces that stay a simple box.
 */
function furniture3dParts(type, w, h, z, q) {
  const P = [];
  const add = (x0, y0, x1, y1, z0, z1, m) => x1 - x0 > 0.5 && y1 - y0 > 0.5 && z1 - z0 > 0.2 && P.push([x0, y0, x1, y1, z0, z1, m]);
  const legs = (x0, y0, x1, y1, z1, t = 4, inset = 3) => {
    add(x0 + inset, y0 + inset, x0 + inset + t, y0 + inset + t, 0, z1, "leg");
    add(x1 - inset - t, y0 + inset, x1 - inset, y0 + inset + t, 0, z1, "leg");
    add(x0 + inset, y1 - inset - t, x0 + inset + t, y1 - inset, 0, z1, "leg");
    add(x1 - inset - t, y1 - inset - t, x1 - inset, y1 - inset, 0, z1, "leg");
  };
  const chair = (x0, y0, x1, y1, backAt) => {
    // A chair: four legs, a seat and a backrest on the side away from the table.
    legs(x0, y0, x1, y1, 26, 2.5, 1.5);
    add(x0, y0, x1, y1, 26, 30, "wood");
    if (backAt === "top") add(x0, y0, x1, y0 + 3, 30, 52, "wood");
    if (backAt === "bottom") add(x0, y1 - 3, x1, y1, 30, 52, "wood");
    if (backAt === "left") add(x0, y0, x0 + 3, y1, 30, 52, "wood");
    if (backAt === "right") add(x1 - 3, y0, x1, y1, 30, 52, "wood");
  };
  switch (type) {
    case "sun_lounger": {
      // Low frame on legs, a flat bed and a raised back rest at the head end (y = 0).
      legs(0, 0, w, h, 16, 3, 3);
      add(0, h * 0.32, w, h, 16, 21, "wood");
      add(3, h * 0.34, w - 3, h - 3, 21, 25, "cushion");
      const n = 4;
      for (let i = 0; i < n; i++) add(0, (h * 0.32 * i) / n, w, (h * 0.32 * (i + 1)) / n, 16, 21 + (n - i) * 7, i === 0 ? "wood" : "cushion");
      return P;
    }
    case "sofa_2":
    case "sofa_3":
    case "garden_lounge":
    case "armchair": {
      const seats = type === "sofa_3" || type === "garden_lounge" ? 3 : type === "sofa_2" ? 2 : 1;
      const a = Math.min(16, w * 0.14);
      const b = h * 0.28;
      add(0, 0, w, b, 4, z, "fabric");
      add(0, b, a, h, 4, z * 0.68, "fabric");
      add(w - a, b, w, h, 4, z * 0.68, "fabric");
      add(a, b, w - a, h, 4, z * 0.4, "fabric");
      legs(0, 0, w, h, 4, 4, 2);
      const sw = (w - 2 * a - 3 * (seats - 1)) / seats;
      for (let i = 0; i < seats; i++) {
        const x0 = a + i * (sw + 3);
        // Seat cushion with a loose back cushion leaning on the backrest.
        add(x0, b + 9, x0 + sw, h - 3, z * 0.4, z * 0.56, "cushion");
        add(x0 + 1, b, x0 + sw - 1, b + 9, z * 0.4, z * 0.94, "cushion");
      }
      // A throw pillow in the corner of the sofa.
      if (seats > 1) add(a + 2, b + 10, a + 18, b + 15, z * 0.56, z * 0.86, "throw");
      return P;
    }
    case "sofa_corner": {
      const D = Math.min(75, w * 0.45, h * 0.45);
      const a = 14;
      const b = D * 0.28;
      add(0, 0, w, b, 4, z, "fabric");
      add(0, b, b, h, 4, z, "fabric");
      add(w - a, b, w, D, 4, z * 0.68, "fabric");
      add(b, h - a, D, h, 4, z * 0.68, "fabric");
      add(b, b, w - a, D, 4, z * 0.4, "fabric");
      add(b, D, D, h - a, 4, z * 0.4, "fabric");
      legs(0, 0, w, h, 4, 4, 2);
      const top = (w - a - D - 3) / 2;
      for (let i = 0; i < 2; i++) add(D + i * (top + 3), b + 1, D + i * (top + 3) + top, D - 2, z * 0.4, z * 0.56, "cushion");
      add(b + 1, b + 1, D - 2, D - 2, z * 0.4, z * 0.56, "cushion");
      add(b + 1, D + 1, D - 2, h - a - 2, z * 0.4, z * 0.56, "cushion");
      return P;
    }
    case "single_bed":
    case "double_bed": {
      const n = type === "double_bed" ? 2 : 1;
      add(0, 0, w, h * 0.05, 0, z * 1.6, "wood");
      add(0, h * 0.05, w, h, 4, z * 0.45, "wood");
      legs(0, h * 0.05, w, h, 4, 5, 2);
      add(3, h * 0.05, w - 3, h - 3, z * 0.45, z * 0.95, "linen");
      const gap = 6;
      const pw = (w - 12 - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) add(6 + i * (pw + gap), h * 0.08, 6 + i * (pw + gap) + pw, h * 0.22, z * 0.95, z * 1.22, "linen");
      // Duvet with its folded-back top edge, and a throw across the foot end.
      add(2, h * 0.27, w - 2, h * 0.33, z * 0.95, z * 1.16, "linen");
      add(2, h * 0.33, w - 2, h * 0.7, z * 0.95, z * 1.1, "linen");
      add(1, h * 0.7, w - 1, h * 0.86, z * 0.95, z * 1.14, "throw");
      add(2, h * 0.86, w - 2, h - 2, z * 0.95, z * 1.1, "linen");
      return P;
    }
    case "garden_table":
    case "dining_table": {
      const c = 18;
      add(c, c, w - c, h - c, z - 4, z, "wood");
      legs(c, c, w - c, h - c, z - 4, 5, 4);
      const nC = Math.max(1, Math.round((w - 2 * c) / 55));
      const step = (w - 2 * c) / nC;
      for (let i = 0; i < nC; i++) {
        const x = c + step * i + (step - 30) / 2;
        chair(x, 1, x + 30, c + 6, "top");
        chair(x, h - c - 6, x + 30, h - 1, "bottom");
      }
      if (h - 2 * c >= 30) {
        chair(1, h / 2 - 15, c + 6, h / 2 + 15, "left");
        chair(w - c - 6, h / 2 - 15, w - 1, h / 2 + 15, "right");
      }
      return P;
    }
    case "desk": {
      const dh = h - 42;
      add(0, 0, w, dh, z - 3, z, "wood");
      add(0, 0, 3, dh, 0, z - 3, "wood");
      add(w - 3, 0, w, dh, 0, z - 3, "wood");
      add(w * 0.3, dh * 0.12, w * 0.7, dh * 0.18, z + 4, z + 36, "screen");
      add(w * 0.48, dh * 0.15, w * 0.52, dh * 0.3, z, z + 6, "leg");
      const cx = w / 2;
      const cy = dh + 22;
      add(cx - 2.5, cy - 2.5, cx + 2.5, cy + 2.5, 2, 40, "leg");
      add(cx - 14, cy - 14, cx + 14, cy + 14, 0, 2, "leg");
      add(cx - 15, cy - 13, cx + 15, cy + 12, 40, 46, "cushion");
      add(cx - 15, cy + 12, cx + 15, cy + 18, 44, 82, "fabric");
      return P;
    }
    case "coffee_table":
      add(0, 0, w, h, z - 4, z, "wood");
      legs(0, 0, w, h, z - 4, 4, 4);
      add(5, 5, w - 5, h - 5, 10, 12, "wood");
      return P;
    case "dresser": {
      add(0, 0, w, h - 1, 4, z, "wood");
      legs(0, 0, w, h - 1, 4, 4, 2);
      const k = (z - 8) / 3;
      for (let i = 0; i < 3; i++) {
        add(2, h - 1, w - 2, h, 6 + i * k + 1, 6 + (i + 1) * k - 1, "wood");
        add(w / 2 - 8, h, w / 2 + 8, h + 1.4, 6 + i * k + k * 0.55, 6 + i * k + k * 0.55 + 2, "leg");
      }
      return P;
    }
    case "cabinet": {
      // Wardrobe: plinth, body, a door per ~45 cm with a long bar handle each.
      add(1, 0, w - 1, h - 3, 0, 6, "plinth");
      add(0, 0, w, h - 1.5, 6, z, "box");
      const nd = Math.max(2, Math.round(w / 45));
      const dw = (w - 3) / nd;
      for (let i = 0; i < nd; i++) {
        const x0 = 1.5 + i * dw;
        add(x0 + 0.6, h - 1.5, x0 + dw - 0.6, h, 8, z - 2, "soft");
        const hx = i % 2 ? x0 + 4 : x0 + dw - 6;
        add(hx, h, hx + 2, h + 1.6, z * 0.45, z * 0.62, "leg");
      }
      return P;
    }
    case "nightstand":
      add(0, 0, w, h, z - 3, z, "wood");
      add(0, 0, w, h - 1, 14, z - 3, "wood");
      add(3, h - 1, w - 3, h, 17, z - 6, "wood");
      legs(0, 0, w, h, 14, 3, 2);
      // A small lamp on top.
      add(w / 2 - 2, h / 2 - 2, w / 2 + 2, h / 2 + 2, z, z + 18, "leg");
      add(w / 2 - 9, h / 2 - 9, w / 2 + 9, h / 2 + 9, z + 16, z + 30, "linen");
      return P;
    case "bathtub": {
      const r = 7;
      add(0, 0, w, h, 0, z - 4, "white");
      add(0, 0, w, r, z - 4, z, "white");
      add(0, h - r, w, h, z - 4, z, "white");
      add(0, r, r, h - r, z - 4, z, "white");
      add(w - r, r, w, h - r, z - 4, z, "white");
      add(r, r, w - r, h - r, z - 4, z - 3, "water");
      return P;
    }
    case "sink":
      add(2, 0, w - 2, h - 4, 0, z - 6, "wood");
      add(4, h - 4, w - 4, h - 3, 6, z - 10, "wood");
      add(0, 0, w, h, z - 6, z, "white");
      add(w / 2 - 1.5, 2, w / 2 + 1.5, 8, z, z + 14, "leg");
      return P;
    case "bookshelf": {
      const t = 3;
      add(0, 0, w, 2, 0, z, "wood");
      add(0, 0, t, h, 0, z, "wood");
      add(w - t, 0, w, h, 0, z, "wood");
      add(0, 0, w, h, z - t, z, "wood");
      const rows = Math.max(2, Math.round(z / 38));
      const sh = (z - t) / rows;
      for (let i = 0; i < rows; i++) {
        const z0 = i * sh;
        add(t, 2, w - t, h, z0, z0 + t, "wood");
        // Books of different heights and colours on each shelf.
        let x = t + 1;
        let k = i * 3;
        while (x < w - t - 6) {
          const bw = 3 + ((k * 7) % 5);
          const bh = sh * (0.6 + ((k * 13) % 7) / 25);
          if (k % 6 !== 5) add(x, 4, Math.min(x + bw, w - t - 1), h - 3, z0 + t, z0 + t + bh, `book${k % 5}`);
          x += bw + 0.6;
          k++;
        }
      }
      return P;
    }
    case "crib": {
      const p = 4;
      for (const [x, y] of [[0, 0], [w - p, 0], [0, h - p], [w - p, h - p]]) add(x, y, x + p, y + p, 0, z, "wood");
      add(p, p, w - p, h - p, 18, 30, "linen");
      add(p, p, w - p, h - p, 14, 18, "wood");
      // Rails top and bottom, and the bars between them.
      for (const [y0, y1] of [[0, 2.5], [h - 2.5, h]]) {
        add(p, y0, w - p, y1, z - 4, z, "wood");
        for (let x = p + 4; x < w - p - 2; x += 8) add(x, y0, x + 2, y1, 30, z - 4, "wood");
      }
      for (const [x0, x1] of [[0, 2.5], [w - 2.5, w]]) {
        add(x0, p, x1, h - p, z - 4, z, "wood");
        for (let y = p + 4; y < h - p - 2; y += 8) add(x0, y, x1, y + 2, 30, z - 4, "wood");
      }
      return P;
    }
    case "toilet":
      // Cistern against the wall, a narrow foot, the bowl and the seat on top.
      add(w * 0.06, 0, w * 0.94, h * 0.3, z * 0.35, z * 2.1, "white");
      add(w * 0.3, h * 0.32, w * 0.7, h * 0.85, 0, z * 0.7, "white");
      add(w * 0.08, h * 0.3, w * 0.92, h, z * 0.7, z * 0.94, "white");
      add(w * 0.08, h * 0.3, w * 0.92, h, z * 0.94, z, "soft");
      return P;
    case "shower":
    case "shower_cabin": {
      // Tray, glass walls on the open front and right side, a rail with a shower head at the back.
      const tz = type === "shower" ? z : 5;
      add(0, 0, w, h, 0, tz, "white");
      if (type === "shower_cabin") {
        add(0, h - 1.5, w, h, tz, z, "glass");
        add(w - 1.5, 0, w, h - 1.5, tz, z, "glass");
        add(0, h - 2, w, h, z - 2, z, "steel");
        add(w - 2, 0, w, h, z - 2, z, "steel");
      }
      const rz = type === "shower" ? 165 : z;
      add(w / 2 - 1, 0, w / 2 + 1, 2, tz, rz * 0.9, "steel");
      add(w / 2 - 6, 1, w / 2 + 6, 9, rz * 0.86, rz * 0.9, "steel");
      return P;
    }
    case "washbasin":
      add(w / 2 - 3, 0, w / 2 + 3, 5, z * 0.45, z - 10, "steel");
      add(0, 0, w, h, z - 12, z, "white");
      add(w / 2 - 1.5, 2, w / 2 + 1.5, 8, z, z + 14, "steel");
      return P;
    case "counter":
      add(0, 0, w, h - 6, 0, 10, "plinth");
      add(0, 0, w, h - 2, 10, z - 4, "box");
      add(0, 0, w, h, z - 4, z, "wood");
      // Cupboard fronts with handles.
      for (let x = 0; x + 30 <= w + 0.5; x += w / Math.max(1, Math.round(w / 55))) {
        const dw = w / Math.max(1, Math.round(w / 55));
        add(x + 1, h - 2, x + dw - 1, h - 1.5, 12, z - 6, "soft");
        add(x + dw / 2 - 6, h - 1.5, x + dw / 2 + 6, h - 0.5, z - 12, z - 10, "steel");
      }
      return P;
    case "kitchen_island": {
      // Cupboards on the back side, the worktop overhangs the front for bar stools.
      const o = Math.min(28, h * 0.3);
      add(0, 0, w, h - o, 0, 10, "plinth");
      add(0, 0, w, h - o, 10, z - 4, "box");
      add(-2, -2, w + 2, h, z - 4, z, "wood");
      return P;
    }
    case "bar_stool": {
      const c = w / 2;
      add(c - 11, c - 11, c + 11, c + 11, 0, 2, "steel");
      add(c - 2, c - 2, c + 2, c + 2, 2, z - 6, "steel");
      // Foot rest ring.
      add(c - 10, c - 10, c + 10, c - 8.5, 22, 24, "steel");
      add(c - 10, c + 8.5, c + 10, c + 10, 22, 24, "steel");
      add(c - 10, c - 8.5, c - 8.5, c + 8.5, 22, 24, "steel");
      add(c + 8.5, c - 8.5, c + 10, c + 8.5, 22, 24, "steel");
      add(2, 2, w - 2, h - 2, z - 6, z, "cushion");
      return P;
    }
    case "fridge":
      add(0, 0, w, h - 2, 0, z, "white");
      add(1, h - 2, w - 1, h, z * 0.62, z - 1, "white");
      add(1, h - 2, w - 1, h, 1, z * 0.6, "white");
      add(w - 6, h, w - 4, h + 1.6, z * 0.68, z * 0.9, "steel");
      add(w - 6, h, w - 4, h + 1.6, z * 0.4, z * 0.55, "steel");
      return P;
    case "tv_bench":
      add(0, 0, w, h - 1, 6, z, "wood");
      legs(0, 0, w, h - 1, 6, 3, 3);
      for (let i = 0; i < 3; i++) add(2 + (i * (w - 4)) / 3 + 1, h - 1, 2 + ((i + 1) * (w - 4)) / 3 - 1, h, 9, z - 3, "wood");
      return P;
    case "floor_lamp": {
      const c = w / 2;
      add(c - 10, c - 10, c + 10, c + 10, 0, 2, "leg");
      add(c - 1.5, c - 1.5, c + 1.5, c + 1.5, 2, z - 26, "leg");
      add(c - 15, c - 15, c + 15, c + 15, z - 30, z, "linen");
      return P;
    }
    case "side_table":
      add(0, 0, w, h, z - 3, z, "wood");
      legs(0, 0, w, h, z - 3, 3, 3);
      add(3, 3, w - 3, h - 3, 12, 14, "wood");
      return P;
    case "bench":
      add(0, 0, w, h, z - 4, z, "wood");
      legs(0, 0, w, h, z - 4, 4, 3);
      add(4, 4, w - 4, h - 4, 10, 12, "wood");
      return P;
    case "multigym": {
      // A power rack with steel front uprights, bar, plates and weight stack; the front is y = h.
      const [a, b, m, F, T] = [18, w - 12, h * 0.4, h - 8, z - 6];
      const post = (x, y, c) => add(x, y, x + 6, y + 6, 4, T, c);
      for (const x of [a, b - 6]) {
        add(x, 0, x + 6, h, 0, 4, "box");
        add(x, 0, x + 6, h, T, T + 6, "box");
        post(x, 0, "box");
        post(x, m, "box");
        post(x, F, "steel");
      }
      add(a + 6, 0, b - 6, 6, T, T + 6, "box");
      add(a + 6, m, b - 6, m + 6, T, T + 6, "box");
      add(a + 6, 0, b - 6, 6, 0, 4, "box");
      add(a + 6, h * 0.55, b - 6, h * 0.72, 0, 1.5, "box");
      add(a - 14, h * 0.62, w * 0.36, h * 0.62 + 3, 116, 119, "steel");
      add(w * 0.36, h * 0.62 - 1, w * 0.68, h * 0.62 + 4, 115, 120, "box");
      add(w * 0.68, h * 0.62, w, h * 0.62 + 3, 116, 119, "steel");
      add(a - 13, h * 0.12, a - 1, h * 0.36, 14, 42, "screen");
      add(a - 9, h * 0.13, a - 1, h * 0.35, 56, 82, "screen");
      add(b - 26, 9, b - 9, m - 5, 4, 62, "screen");
      add(b - 23, 14, b - 21, 16, 62, T, "steel");
      add(b - 14, 14, b - 12, 16, 62, T, "steel");
      return P;
    }
    case "desk_simple":
      add(0, 0, w, h, z - 3, z, "wood");
      legs(0, 0, w, h, z - 3, 3, 2);
      return P;
    case "office_chair": {
      const c = w / 2;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) add(c - 2 + dx * 12, c - 2 + dy * 12, c + 2 + dx * 12, c + 2 + dy * 12, 0, 3, "leg");
      add(c - 2.5, c - 2.5, c + 2.5, c + 2.5, 2, 40, "leg");
      add(c - 17, c - 15, c + 17, c + 17, 40, 46, "cushion");
      add(c - 16, c + 17, c + 16, c + 23, 46, z, "fabric");
      return P;
    }
    case "kitchen_counter":
      add(0, 0, w, h - 6, 0, 10, "plinth");
      add(0, 0, w, h - 2, 10, z - 4, "box");
      add(0, 0, w, h, z - 4, z, "wood");
      return P;
    default:
      return null;
  }
}

/**
 * The material a room gets when it has none set (`floor_default`, default "auto"):
 * bathrooms and utility rooms get tiles, every other room a warm plank floor.
 * "none" keeps the plain floor colour; a material key forces that material.
 */
function roomFloor(r, def) {
  if (r.floor === "none") return null;
  if (FLOORS[r.floor]) return r.floor;
  if (def === "none" || def === false) return null;
  if (FLOORS[def]) return def;
  const n = String(r.name || "").toLowerCase();
  if (/(bad|bath|wc|toilet|dusch|shower|bryggers|vaske|laundry|utility)/.test(n)) return "tiles";
  return "wood";
}

/** Small deterministic pseudo-random sequence, so the floors look the same on every render. */
function seeded(seed) {
  let x = seed >>> 0 || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** SVG patterns for the floor materials, in plan units (1 unit ≈ 1.2 cm). */
function floorPatterns(u, mode) {
  const n = mode === "night";
  const pat = (id, w, h, body) => `<pattern id="fl-${u}-${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern>`;
  const joint = n ? "rgba(0,0,0,0.38)" : "rgba(92,62,32,0.32)";
  const grain = n ? "rgba(0,0,0,0.16)" : "rgba(110,72,36,0.13)";
  const hi = n ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.16)";

  /** Rows of boards with staggered joints, each board its own shade, with grain. */
  const boards = (id, W, rowH, rows, minL, maxL, tones, seed) => {
    const rnd = seeded(seed);
    let body = "";
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      let x = -Math.round(rnd() * maxL);
      while (x < W) {
        const L = Math.round(minL + rnd() * (maxL - minL));
        const x0 = Math.max(0, x);
        const x1 = Math.min(W, x + L);
        if (x1 > x0) {
          const tone = tones[Math.floor(rnd() * tones.length)];
          body += `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${rowH}" fill="${tone}"/>`;
          // Grain: a few long, slightly wavy lines along the board.
          for (let g = 0; g < 3; g++) {
            const gy = y + rowH * (0.2 + 0.3 * g + rnd() * 0.12);
            const gx0 = x0 + rnd() * 10;
            const gx1 = x1 - rnd() * 10;
            if (gx1 - gx0 > 12) {
              const mid = (gx0 + gx1) / 2;
              body += `<path d="M${gx0.toFixed(1)} ${gy.toFixed(1)} Q${mid.toFixed(1)} ${(gy + (rnd() - 0.5) * 3).toFixed(1)} ${gx1.toFixed(1)} ${gy.toFixed(1)}" stroke="${grain}" stroke-width="0.7" fill="none"/>`;
            }
          }
          // A knot now and then.
          if (rnd() < 0.18) body += `<ellipse cx="${(x0 + (x1 - x0) * rnd()).toFixed(1)}" cy="${(y + rowH / 2).toFixed(1)}" rx="3.2" ry="1.3" fill="${grain}"/>`;
          if (x > 0 && x < W) body += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + rowH}" stroke="${joint}" stroke-width="1"/>`;
        }
        x += L;
      }
      body += `<line x1="0" y1="${y + 0.5}" x2="${W}" y2="${y + 0.5}" stroke="${hi}" stroke-width="1"/>`;
      body += `<line x1="0" y1="${y + rowH}" x2="${W}" y2="${y + rowH}" stroke="${joint}" stroke-width="1"/>`;
    }
    return pat(id, W, rowH * rows, body);
  };

  /** Square tiles with grout and a faint variation per tile. */
  const tiles = (id, S, tones, grout, seed, gw) => {
    const rnd = seeded(seed);
    let body = "";
    const k = 4;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) body += `<rect x="${i * S}" y="${j * S}" width="${S}" height="${S}" fill="${tones[Math.floor(rnd() * tones.length)]}"/><path d="M${i * S + 2} ${j * S + 2} H${i * S + S - 4}" stroke="${hi}" stroke-width="1.4"/>`;
    for (let i = 0; i <= k; i++) body += `<path d="M${i * S} 0 V${k * S} M0 ${i * S} H${k * S}" stroke="${grout}" stroke-width="${gw}"/>`;
    return pat(id, S * k, S * k, body);
  };

  const oak = n ? ["#5f4a37", "#594533", "#65503c", "#553f2e", "#5c4735"] : ["#d6b086", "#cfa87c", "#dbb991", "#c9a175", "#d3ad82", "#ddbf98"];
  const lam = n ? ["#6b604f", "#655a4a", "#706553"] : ["#e2cfae", "#dcc8a5", "#e6d5b6", "#d8c29e"];
  const herringbone = () => {
    // Blocks laid at 45°: draw the zigzag rows in a rotated pattern.
    const rnd = seeded(7);
    let body = "";
    const bw = 14;
    const bl = 56;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const t = oak[Math.floor(rnd() * oak.length)];
        body += `<rect x="${c * bl}" y="${r * bw}" width="${bl}" height="${bw}" fill="${t}" stroke="${joint}" stroke-width="0.8"/>`;
      }
    return `<pattern id="fl-${u}-herringbone" width="${bl * 4}" height="${bw * 4}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">${body}</pattern>`;
  };
  return [
    pat("carpet", 6, 6, `<rect width="6" height="6" fill="${n ? "#4f4b47" : "#cdc6bc"}"/><circle cx="1.5" cy="1.5" r="0.9" fill="${n ? "rgba(255,255,255,0.05)" : "rgba(90,70,50,0.10)"}"/><circle cx="4.5" cy="4.5" r="0.9" fill="${n ? "rgba(255,255,255,0.05)" : "rgba(90,70,50,0.10)"}"/>`),
    tiles("tiles", 26, n ? ["#57524c", "#524d48", "#5b5650"] : ["#eceef0", "#e8eaed", "#f0f1f3", "#e5e8eb"], n ? "#3e3a36" : "#c9ced5", 3, 1.6),
    tiles("klinker", 50, n ? ["#5a524b", "#554d46", "#5e5650"] : ["#cdbfae", "#c7b8a6", "#d3c6b6"], n ? "#3f3934" : "#a99a88", 5, 2.2),
    boards("wood", 360, 16, 6, 90, 210, oak, 11),
    herringbone(),
    boards("laminate", 400, 16, 4, 160, 260, lam, 13),
    (() => {
      // Dark marble in large tiles with light veins.
      const rnd = seeded(21), S = 66, k = 3;
      const tones = n ? ["#2b2a2b", "#302f30", "#272627"] : ["#4a494b", "#525153", "#424143"];
      let b = "";
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) {
          b += `<rect x="${i * S}" y="${j * S}" width="${S}" height="${S}" fill="${tones[Math.floor(rnd() * 3)]}"/>`;
          for (let v = 0; v < 6; v++) {
            const x = i * S + 4 + rnd() * (S - 34), y = j * S + 6 + rnd() * (S - 22), l = 12 + rnd() * 18;
            b += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q${(l * 0.4).toFixed(1)} ${(rnd() * 9 - 2).toFixed(1)} ${l.toFixed(1)} ${(rnd() * 11).toFixed(1)}" stroke="#d8d2ca" stroke-opacity="${(n ? 0.1 : 0.18) + rnd() * 0.16}" stroke-width="${(0.5 + rnd()).toFixed(1)}" fill="none"/>`;
          }
        }
      for (let i = 0; i <= k; i++) b += `<path d="M${i * S} 0 V${k * S} M0 ${i * S} H${k * S}" stroke="${n ? "#171617" : "#2c2b2c"}" stroke-width="1.2"/>`;
      return pat("marble", S * k, S * k, b);
    })(),
    pat("carpet_dark", 6, 6, `<rect width="6" height="6" fill="${n ? "#2b2826" : "#57514c"}"/><circle cx="1.5" cy="1.5" r="0.9" fill="rgba(255,255,255,0.06)"/><circle cx="4.5" cy="4.5" r="0.9" fill="rgba(0,0,0,0.14)"/>`),
    boards("greyoak", 360, 16, 6, 110, 240, n ? ["#51473d", "#4b4238", "#574c42", "#473e35"] : ["#ab9882", "#a28f79", "#b4a18b", "#998671"], 17),
    tiles("stone_light", 66, n ? ["#5b5855", "#585552", "#5e5b58"] : ["#c9c7c3", "#c6c4c0", "#cccac6"], n ? "#4a4744" : "#b3b0ab", 9, 1),
    tiles("slate", 50, n ? ["#33302f", "#373433", "#302d2c"] : ["#5e5a5a", "#645f5f", "#585454"], n ? "#211f1e" : "#474343", 9, 1.4),
    (() => {
      // White terrazzo with black flecks.
      const rnd = seeded(33);
      let b = `<rect width="90" height="90" fill="${n ? "#625d57" : "#e6e5e2"}"/>`;
      for (let i = 0; i < 230; i++) b += `<circle cx="${(1 + rnd() * 88).toFixed(1)}" cy="${(1 + rnd() * 88).toFixed(1)}" r="${(0.4 + rnd() * 0.8).toFixed(1)}" fill="${n ? "#25221f" : "#3a3a3c"}" fill-opacity="0.75"/>`;
      return pat("terrazzo", 90, 90, b);
    })(),
  ].join("");
}

/** Pieces that can be given another height (`height`); lamps, cars and flat or hanging pieces have their own. */
function hasHeight(f) {
  const s = FURNITURE[f.type];
  return !!s && s.z > 3 && f.type !== "toilet" && !["lamp", "car", "xmas", "outdoor", "climate", "flat", "down"].some((k) => s[k]);
}

function furnitureSize(f) {
  let spec = FURNITURE[f.type] || { w: 80, h: 60, z: 40 };
  if (Number(f.height) > 0 && hasHeight(f)) spec = { ...spec, z: Number(f.height) };
  return [Number(f.w) || spec.w, Number(f.h) || spec.h, spec];
}

/** Top-down drawing of one piece in local coordinates (0..w, 0..h); the back is at y = 0. */
function furnitureDrawing(type, w, h, q, part = "all") {
  const R = (x, y, ww, hh, fill, rx = 4, extra = "") =>
    `<rect x="${x}" y="${y}" width="${Math.max(0, ww)}" height="${Math.max(0, hh)}" rx="${rx}" fill="${fill}" stroke="${q.line}" stroke-width="1.5" ${extra}/>`;
  const L = (x1, y1, x2, y2, extra = "") => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${q.line}" stroke-width="1.5" ${extra}/>`;
  const C = (cx, cy, r, fill = "none") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${q.line}" stroke-width="1.5"/>`;
  const out = [];
  switch (type) {
    case "single_bed":
    case "double_bed": {
      const n = type === "double_bed" ? 2 : 1;
      out.push(R(0, 0, w, h, q.wood, 4));
      out.push(R(2, h * 0.05, w - 4, h * 0.95 - 2, q.linen, 6));
      const gap = 6;
      const pw = (w - 12 - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) out.push(R(6 + i * (pw + gap), h * 0.08, pw, h * 0.14, q.linen, 7, `stroke="${q.linenSide2}"`));
      out.push(R(3, h * 0.27, w - 6, h * 0.71, q.linen, 6, `stroke="${q.linenSide2}"`));
      out.push(L(3, h * 0.33, w - 3, h * 0.33, `stroke="${q.linenSide2}"`));
      out.push(`<rect x="2" y="${h * 0.7}" width="${w - 4}" height="${h * 0.16}" fill="${q.throw}"/>`);
      break;
    }
    case "sofa_2":
    case "sofa_3":
    case "garden_lounge":
    case "armchair": {
      const seats = type === "sofa_3" || type === "garden_lounge" ? 3 : type === "sofa_2" ? 2 : 1;
      const a = Math.min(16, w * 0.14);
      out.push(R(0, 0, w, h, q.accent, 10));
      out.push(R(0, 0, w, h * 0.28, q.accent, 8));
      out.push(R(0, 0, a, h, q.accent, 8));
      out.push(R(w - a, 0, a, h, q.accent, 8));
      const sw = (w - 2 * a - 3 * (seats - 1)) / seats;
      for (let i = 0; i < seats; i++) out.push(R(a + i * (sw + 3), h * 0.28, sw, h * 0.72 - 3, q.fur, 6));
      break;
    }
    case "sofa_corner": {
      const D = Math.min(75, w * 0.45, h * 0.45);
      const a = 14;
      out.push(R(0, 0, w, D, q.accent, 10));
      out.push(R(0, 0, D, h, q.accent, 10));
      out.push(R(0, 0, w, D * 0.28, q.accent, 8));
      out.push(R(0, 0, D * 0.28, h, q.accent, 8));
      out.push(R(w - a, 0, a, D, q.accent, 7));
      out.push(R(0, h - a, D, a, q.accent, 7));
      const x0 = D;
      const top = (w - a - x0 - 3) / 2;
      for (let i = 0; i < 2; i++) out.push(R(x0 + i * (top + 3), D * 0.28, top, D * 0.72 - 3, q.fur, 6));
      out.push(R(D * 0.28, D * 0.28, D * 0.72, D * 0.72, q.fur, 6));
      const y0 = D;
      const left = h - a - y0 - 3;
      out.push(R(D * 0.28, y0 + 3, D * 0.72 - 3, left, q.fur, 6));
      break;
    }
    case "sun_lounger": {
      out.push(R(0, 0, w, h, q.wood, 4));
      out.push(R(3, 3, w - 6, h * 0.3, q.fur, 6));
      out.push(R(3, h * 0.34, w - 6, h * 0.66 - 3, q.fur, 6));
      for (let i = 1; i < 4; i++) out.push(L(5, h * 0.34 + ((h * 0.66 - 3) * i) / 4, w - 5, h * 0.34 + ((h * 0.66 - 3) * i) / 4, `stroke-opacity="0.4"`));
      break;
    }
    case "parasol": {
      // Seen from above: an octagonal canopy with ribs to the middle.
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2;
      const pts = Array.from({ length: 8 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 4 + Math.PI / 8), cy + r * Math.sin((i * Math.PI) / 4 + Math.PI / 8)]);
      out.push(`<polygon points="${pts.map((pt) => pt.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="#efe6d2" fill-opacity="0.9" stroke="${q.line}" stroke-width="1.5"/>`);
      pts.forEach(([x, y]) => out.push(L(cx, cy, x.toFixed(1), y.toFixed(1), `stroke-opacity="0.45"`)));
      out.push(C(cx, cy, 4, q.leg));
      break;
    }
    case "garden_table":
    case "dining_table": {
      const c = 18;
      if (part !== "top") {
        const n = Math.max(1, Math.round((w - 2 * c) / 55));
        const cw = 30;
        const step = (w - 2 * c) / n;
        for (let i = 0; i < n; i++) {
          const x = c + step * i + (step - cw) / 2;
          out.push(R(x, 1, cw, c - 3, q.fur, 4));
          out.push(R(x, h - c + 2, cw, c - 3, q.fur, 4));
        }
        if (h - 2 * c >= 30) {
          out.push(R(1, h / 2 - 15, c - 3, 30, q.fur, 4));
          out.push(R(w - c + 2, h / 2 - 15, c - 3, 30, q.fur, 4));
        }
      }
      if (part !== "floor") out.push(R(c, c, w - 2 * c, h - 2 * c, q.wood, 4));
      break;
    }
    case "desk": {
      const dh = h - 42;
      if (part !== "top") {
        // Office chair: round seat, backrest and a five-star base hint.
        const cx = w / 2;
        const cy = dh + 22;
        out.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="${q.accent}" stroke="${q.line}" stroke-width="1.5"/>`);
        out.push(R(cx - 15, cy + 10, 30, 8, q.accent, 4));
        out.push(`<circle cx="${cx}" cy="${cy}" r="9" fill="${q.fur}" stroke="${q.line}" stroke-width="1.2"/>`);
      }
      if (part !== "floor") {
        out.push(R(0, 0, w, dh, q.wood, 3));
        out.push(R(w * 0.3, dh * 0.15, w * 0.4, dh * 0.12, q.metal, 2));
        out.push(R(w * 0.32, dh * 0.45, w * 0.36, dh * 0.22, q.fur, 2, 'stroke-opacity="0.8"'));
      }
      break;
    }
    case "washing_machine":
    case "dryer": {
      out.push(R(0, 0, w, h, q.fur, 5));
      out.push(R(3, 3, w - 6, h * 0.16, q.soft, 3));
      out.push(C(w * 0.78, h * 0.11, Math.max(1.5, w * 0.035), q.metal));
      const r = Math.min(w, h) * 0.3;
      out.push(C(w / 2, h * 0.58, r, q.metal));
      if (type === "washing_machine") out.push(C(w / 2, h * 0.58, r * 0.62, q.soft));
      else for (const dy of [-0.35, 0, 0.35]) out.push(L(w / 2 - r * 0.55, h * 0.58 + r * dy, w / 2 + r * 0.55, h * 0.58 + r * dy));
      break;
    }
    case "stairs": {
      // Steps run along the depth; the arrow points up the stairs (towards y = 0).
      out.push(R(0, 0, w, h, q.soft, 2));
      const n = Math.max(3, Math.round(h / 22));
      for (let i = 1; i < n; i++) out.push(L(0, (h / n) * i, w, (h / n) * i));
      out.push(`<line x1="${w / 2}" y1="${h - 8}" x2="${w / 2}" y2="12" stroke="${q.line}" stroke-width="2.5"/>`);
      out.push(`<polyline points="${w / 2 - 9},22 ${w / 2},10 ${w / 2 + 9},22" fill="none" stroke="${q.line}" stroke-width="2.5" stroke-linejoin="round"/>`);
      out.push(C(w / 2, h - 10, 4, q.line));
      break;
    }
    case "stairs_down": {
      // The top step is at y = 0; each step further on is darker (lower), the arrow points down.
      // A railing runs along both long sides and the far end.
      const n = Math.max(3, Math.round(h / 22));
      out.push(R(0, 0, w, h, q.soft, 2));
      for (let i = 0; i < n; i++) {
        out.push(`<rect x="0" y="${(h / n) * i}" width="${w}" height="${h / n}" fill="#000" fill-opacity="${(0.04 + (0.34 * i) / (n - 1)).toFixed(3)}"/>`);
        if (i) out.push(L(0, (h / n) * i, w, (h / n) * i));
      }
      out.push(`<polyline points="0,0 0,${h} ${w},${h} ${w},0" fill="none" stroke="${q.line}" stroke-width="4" stroke-linejoin="round"/>`);
      out.push(`<line x1="${w / 2}" y1="10" x2="${w / 2}" y2="${h - 12}" stroke="${q.fur}" stroke-width="2.5"/>`);
      out.push(`<polyline points="${w / 2 - 9},${h - 22} ${w / 2},${h - 10} ${w / 2 + 9},${h - 22}" fill="none" stroke="${q.fur}" stroke-width="2.5" stroke-linejoin="round"/>`);
      out.push(`<circle cx="${w / 2}" cy="10" r="4" fill="${q.fur}"/>`);
      break;
    }
    case "ac_grille":
      out.push(`<rect width="${w}" height="${h}" rx="1" fill="#2b2d30" stroke="#f4f5f6" stroke-width="2"/>`);
      for (const k of [0.2, 0.4, 0.6, 0.8]) out.push(`<path d="M2 ${h * k} H${w - 2}" stroke="#f4f5f6" stroke-width="1.6"/>`);
      break;
    case "ac_panel":
      out.push(`<rect width="${w}" height="${h}" rx="2" fill="#fbfbfa" stroke="#7d8289" stroke-width="1.5"/><rect x="${w * 0.2}" y="${h * 0.25}" width="${w * 0.6}" height="${h * 0.5}" fill="#3d5a50"/>`);
      break;
    case "air_conditioner": {
      // Seen from above: a white wall unit with its air outlet along the front.
      out.push(R(0, 0, w, h, "#f4f5f6", 5));
      out.push(L(w * 0.08, h - 4, w * 0.92, h - 4, `stroke-opacity="0.6"`));
      break;
    }
    case "radiator": {
      // Seen from above: a white panel with its fins.
      out.push(R(0, 0, w, h, "#eef0f2", 2));
      for (let x = 6; x < w - 3; x += 6) out.push(L(x, 1.5, x, h - 1.5, `stroke-opacity="0.45"`));
      break;
    }
    case "tv":
      // Seen from above: a thin dark panel; the screen faces y = h.
      out.push(R(0, 0, w, h, q.screen, 2));
      out.push(L(3, h - 1.5, w - 3, h - 1.5, `stroke="${q.screenEdge}"`));
      break;
    case "coffee_table":
      out.push(R(0, 0, w, h, q.wood, 8));
      out.push(R(5, 5, w - 10, h - 10, "none", 5, 'stroke-opacity="0.5"'));
      break;
    case "dresser":
      out.push(R(0, 0, w, h, q.wood, 3));
      out.push(L(2, h - 6, w - 2, h - 6));
      for (const fx of [0.25, 0.5, 0.75]) out.push(L(w * fx, h - 6, w * fx, h - 2, 'stroke-opacity="0.7"'));
      break;
    case "cabinet":
      out.push(R(0, 0, w, h, q.fur, 2));
      out.push(L(0, 0, w, h, 'stroke-opacity="0.45"'));
      out.push(L(w, 0, 0, h, 'stroke-opacity="0.45"'));
      out.push(L(w / 2, h - 8, w / 2, h));
      break;
    case "toilet":
      out.push(R(w * 0.08, 0, w * 0.84, h * 0.3, q.fur, 3));
      out.push(`<ellipse cx="${w / 2}" cy="${h * 0.63}" rx="${w * 0.44}" ry="${h * 0.36}" fill="${q.fur}" stroke="${q.line}" stroke-width="1.5"/>`);
      out.push(`<ellipse cx="${w / 2}" cy="${h * 0.66}" rx="${w * 0.27}" ry="${h * 0.22}" fill="${q.soft}" stroke="${q.line}" stroke-width="1.2"/>`);
      break;
    case "shower":
      out.push(R(0, 0, w, h, q.soft, 3));
      out.push(L(0, 0, w, h, 'stroke-opacity="0.35"'));
      out.push(L(w, 0, 0, h, 'stroke-opacity="0.35"'));
      out.push(C(w / 2, h / 2, Math.max(3, Math.min(w, h) * 0.06), q.metal));
      break;
    case "kitchen_counter": {
      out.push(R(0, 0, w, h, q.fur, 2));
      out.push(L(0, h - 4, w, h - 4, 'stroke-opacity="0.6"'));
      const sw = Math.min(55, w * 0.3);
      out.push(R(w * 0.12, h * 0.18, sw, h * 0.6, q.metal, 6));
      out.push(C(w * 0.12 + sw / 2, h * 0.1, 3, q.metal));
      if (w >= 120) {
        const hx = w * 0.12 + sw + Math.max(20, w * 0.12);
        const r = Math.min(9, h * 0.17);
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) out.push(C(hx + r + dx * (r * 2.6), h * 0.3 + dy * (r * 2.4), r));
      }
      break;
    }
    case "nightstand":
      out.push(R(0, 0, w, h, q.wood, 3));
      out.push(C(w / 2, h / 2, Math.min(w, h) * 0.3, q.linen));
      break;
    case "bathtub":
      out.push(R(0, 0, w, h, q.linen, 10));
      out.push(R(7, 7, w - 14, h - 14, q.water[0], 14, 'stroke-opacity="0.6"'));
      out.push(C(w / 2, h - 18, 2.5, q.metal));
      break;
    case "sink":
      if (part !== "top") out.push(R(0, 0, w, h, q.linen, 4));
      out.push(`<ellipse cx="${w / 2}" cy="${h * 0.56}" rx="${w * 0.32}" ry="${h * 0.3}" fill="${q.soft}" stroke="${q.line}" stroke-width="1.2"/>`);
      out.push(C(w / 2, h * 0.14, 2.5, q.metal));
      break;
    case "bookshelf": {
      out.push(R(0, 0, w, h, q.wood, 2));
      let x = 4;
      let k = 0;
      while (x < w - 8) {
        const bw = 3 + ((k * 7) % 5);
        if (k % 6 !== 5) out.push(`<rect x="${x}" y="4" width="${bw}" height="${h - 7}" fill="${q.book[k % 5]}"/>`);
        x += bw + 0.6;
        k++;
      }
      break;
    }
    case "crib":
      out.push(R(0, 0, w, h, q.wood, 2));
      out.push(R(4, 4, w - 8, h - 8, q.linen, 3));
      out.push(R(8, h * 0.5, w - 16, h * 0.4, q.accent, 4));
      break;
    case "plant":
      out.push(C(w / 2, h / 2, Math.min(w, h) * 0.32, q.pot));
      for (const [dx, dy, r, c] of [[-0.18, -0.12, 0.3, q.leaf2], [0.2, -0.05, 0.28, q.leaf], [0, 0.2, 0.27, q.leaf], [-0.05, -0.02, 0.22, q.leaf3]])
        out.push(`<circle cx="${w / 2 + dx * w}" cy="${h / 2 + dy * h}" r="${r * Math.min(w, h)}" fill="${c}" fill-opacity="0.95"/>`);
      break;
    case "shower_cabin":
      out.push(R(0, 0, w, h, q.linen, 3));
      out.push(L(0, 0, w, h, 'stroke-opacity="0.35"'));
      out.push(L(w, 0, 0, h, 'stroke-opacity="0.35"'));
      out.push(`<path d="M0 ${h - 1.5} H${w - 1.5} V0" fill="none" stroke="${q.glass[3]}" stroke-width="3"/>`);
      out.push(C(w / 2, 6, 3, q.metal));
      break;
    case "washbasin":
      out.push(R(0, 0, w, h, q.linen, 8));
      out.push(`<ellipse cx="${w / 2}" cy="${h * 0.58}" rx="${w * 0.34}" ry="${h * 0.3}" fill="${q.soft}" stroke="${q.line}" stroke-width="1.2"/>`);
      out.push(C(w / 2, h * 0.14, 2.5, q.metal));
      break;
    case "counter":
      out.push(R(0, 0, w, h, q.wood, 2));
      out.push(L(0, h - 4, w, h - 4, 'stroke-opacity="0.6"'));
      break;
    case "kitchen_island": {
      const o = Math.min(28, h * 0.3);
      out.push(R(0, 0, w, h, q.wood, 3));
      out.push(L(2, h - o, w - 2, h - o, 'stroke-dasharray="5 4" stroke-opacity="0.7"'));
      break;
    }
    case "bar_stool":
      out.push(`<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2 - 2}" fill="${q.fabric}" stroke="${q.line}" stroke-width="1.5"/>`);
      out.push(`<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2 - 7}" fill="none" stroke="${q.line}" stroke-width="1" stroke-opacity="0.6"/>`);
      break;
    case "fridge":
      out.push(R(0, 0, w, h, q.linen, 3));
      out.push(L(2, h - 4, w - 2, h - 4));
      out.push(L(w - 6, h - 4, w - 6, h, `stroke="${q.metal}" stroke-width="2.5"`));
      break;
    case "tv_bench":
      out.push(R(0, 0, w, h, q.wood, 2));
      for (const fx of [1 / 3, 2 / 3]) out.push(L(w * fx, h - 6, w * fx, h - 1, 'stroke-opacity="0.7"'));
      break;
    case "floor_lamp":
      out.push(`<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) * 0.42}" fill="${q.linen}" stroke="${q.line}" stroke-width="1.5"/>`);
      out.push(C(w / 2, h / 2, 2.5, q.leg));
      break;
    case "side_table":
    case "multigym":
      // Seen from above: the frame, the bar across it and the weight stack.
      out.push(R(18, 0, 6, h, q.metal, 1), R(w - 18, 0, 6, h, q.metal, 1), R(24, 0, w - 42, 6, q.metal, 1), R(24, h * 0.4, w - 42, 6, q.metal, 1));
      out.push(R(4, h * 0.62, w - 4, 4, q.metal, 2), R(5, h * 0.12, 12, h * 0.24, q.screen, 3), R(w - 38, 9, 17, h * 0.4 - 14, q.screen, 2));
      break;
    case "bench":
    case "desk_simple":
      out.push(R(0, 0, w, h, q.wood, 3));
      break;
    case "office_chair":
      out.push(`<circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.34}" fill="${q.fabric}" stroke="${q.line}" stroke-width="1.5"/>`);
      out.push(R(w / 2 - w * 0.32, h * 0.82, w * 0.64, h * 0.14, q.fabric, 4));
      break;
    case "rug":
      out.push(`<rect width="${w}" height="${h}" rx="3" fill="${q.rug}"/>`);
      out.push(`<rect x="6" y="6" width="${Math.max(0, w - 12)}" height="${Math.max(0, h - 12)}" rx="2" fill="none" stroke="${q.rugEdge}" stroke-width="3"/>`);
      out.push(`<rect x="14" y="14" width="${Math.max(0, w - 28)}" height="${Math.max(0, h - 28)}" fill="none" stroke="${q.rugEdge}" stroke-width="1" stroke-dasharray="4 3"/>`);
      break;
    default:
      out.push(R(0, 0, w, h, q.fur, 4));
  }
  return out.join("");
}

/** Convex hull (monotone chain) of plan points, used for soft cast shadows. */
function hull(points) {
  const p = points.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** 2D placement transform: x, y is the top-left corner before rotation; rotation is about the centre. */
function furnitureTransform(f, w, h) {
  return `translate(${f.x} ${f.y}) rotate(${Number(f.rotation) || 0} ${w / 2} ${h / 2})`;
}

/** World position of a local point of a piece. */
function furnitureLocalToWorld(f, w, h, lx, ly) {
  const a = ((Number(f.rotation) || 0) * Math.PI) / 180;
  const dx = lx - w / 2;
  const dy = ly - h / 2;
  return [f.x + w / 2 + dx * Math.cos(a) - dy * Math.sin(a), f.y + h / 2 + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** World corners of a piece (clockwise from its local top-left). */
/** The middle of a piece on the plan. */
function furnitureCenter(f) {
  const [w, h] = furnitureSize(f);
  return [f.x + w / 2, f.y + h / 2];
}

function furnitureCorners(f, w, h) {
  const a = ((Number(f.rotation) || 0) * Math.PI) / 180;
  const cx = f.x + w / 2;
  const cy = f.y + h / 2;
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([lx, ly]) => {
    const dx = lx - w / 2;
    const dy = ly - h / 2;
    return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
  });
}

/* ------------------------------------------------------------------ */
/* Shared renderer (used by the card and by the editor preview)         */
/* ------------------------------------------------------------------ */

const STYLES = `
  :host { display: block; }
  .qp { position: fixed; z-index: 9; width: 260px; max-width: calc(100vw - 16px); box-sizing: border-box; padding: 10px 12px 12px;
    border-radius: 16px; color: var(--primary-text-color); background: var(--gfp-qp-bg, color-mix(in srgb, var(--card-background-color, #fff) 82%, transparent));
    backdrop-filter: blur(18px) saturate(1.4); -webkit-backdrop-filter: blur(18px) saturate(1.4); box-shadow: 0 10px 34px rgba(0,0,0,.35);
    border: 1px solid color-mix(in srgb, var(--primary-text-color) 12%, transparent); font-size: 14px; display: flex; flex-direction: column; gap: 8px; }
  .qp.cam { width: min(560px, calc(100vw - 16px)); }
  .qp .qh { display: flex; align-items: center; gap: 8px; }
  .qp .qh b { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .qp .qst { opacity: .65; font-size: 12px; white-space: nowrap; }
  .qp button { font: inherit; border: 0; border-radius: 10px; padding: 8px 10px; cursor: pointer; color: inherit;
    background: color-mix(in srgb, var(--primary-text-color) 9%, transparent); display: inline-flex; align-items: center; gap: 6px; justify-content: center; }
  .qp button:disabled { opacity: .4; cursor: default; }
  .qp button.on { background: color-mix(in srgb, var(--state-light-active-color, #ffb300) 40%, transparent); }
  .qp .qx { background: none; padding: 4px 6px; opacity: .7; }
  .qp .qrow { display: flex; gap: 6px; flex-wrap: wrap; }
  .qp .qrow button { flex: 1; }
  .qp .qbig { width: 100%; padding: 10px; }
  .qp .qs { display: flex; align-items: center; gap: 8px; }
  .qp .qs input { flex: 1; accent-color: var(--primary-color); }
  .qp .qs input.ct { accent-color: #f5c46a; }
  .qp .qsw { display: flex; gap: 6px; }
  .qp .qsw button { width: 28px; height: 28px; padding: 0; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 2px rgba(255,255,255,.4); }
  .qp .qchips { display: flex; flex-wrap: wrap; gap: 6px; }
  .qp .qchip { font-size: 12px; padding: 6px 8px; max-width: 100%; }
  .qp .qchip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; }
  .qp .qsub { font-size: 12px; opacity: .7; margin-top: 2px; }
  .qp .qhint { font-size: 12px; opacity: .65; }
  .qp .qreads { display: flex; flex-wrap: wrap; gap: 4px 14px; }
  .qp .qread { display: inline-flex; align-items: center; gap: 4px; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; padding: 2px 0; cursor: pointer; }
  .qp .qread ha-icon { --mdc-icon-size: 18px; opacity: .75; }
  .qp .qlink { background: none; padding: 2px 0; opacity: .8; justify-content: flex-start; }
  .qp .qmore { background: none; opacity: .8; }
  .qp .qtemp { align-items: center; } .qp .qtemp b { font-size: 22px; flex: 1; text-align: center; }
  .qp .qcam { border-radius: 10px; overflow: hidden; background: #000; aspect-ratio: 16 / 9; display: flex; }
  .qp .qcam > * { width: 100%; height: 100%; object-fit: contain; }
  .qp ha-icon { --mdc-icon-size: 18px; }
  .kiosk { position: fixed; inset: 0; z-index: 8; display: flex; box-sizing: border-box; overflow: hidden;
    background: var(--gfp-kiosk-bg, var(--primary-background-color, #12151c)); color: var(--primary-text-color); font-family: var(--ha-font-family-body, Roboto, Helvetica, Arial, sans-serif); }
  .kiosk .kmain { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 22px 10px 16px 26px; box-sizing: border-box; }
  .kiosk .khead { display: flex; align-items: flex-end; gap: 18px; margin-bottom: 8px; }
  .kiosk .kclock { font-size: 64px; font-weight: 300; letter-spacing: -2px; line-height: 1; user-select: none; -webkit-user-select: none; }
  .kiosk .kdate { padding-bottom: 6px; color: var(--secondary-text-color); font-size: 17px; line-height: 1.35; }
  .kiosk .kdate ha-icon { --mdc-icon-size: 18px; vertical-align: -3px; }
  .kiosk .kfill { flex: 1; }
  .kiosk .khead .floorbar { margin-bottom: 6px; padding: 4px; border-radius: 999px; background: var(--card-background-color, rgba(127,127,127,.12)); }
  .kiosk .khead .floorbar button { font-size: 14px; padding: 8px 16px; }
  .kiosk .kbadge { margin-bottom: 10px; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; background: #ff9f0a; color: #2a1a00; }
  .kiosk .klock { margin-bottom: 6px; border: 0; cursor: pointer; width: 44px; height: 44px; border-radius: 50%; color: inherit;
    background: var(--card-background-color, rgba(127,127,127,.12)); display: inline-flex; align-items: center; justify-content: center; }
  .kiosk .klock.on { background: #ff9f0a; color: #2a1a00; }
  .kiosk .kplan { flex: 1; min-height: 0; container-type: size; display: flex; align-items: center; justify-content: center; position: relative; }
  .kiosk .kplan > ha-card { background: transparent; box-shadow: none; border: 0; --gfp-card-bg: transparent; --ha-card-background: transparent; --ha-card-box-shadow: none; --ha-card-border-width: 0; }
  .kiosk .kplan .toolbar { position: absolute; top: 0; right: 0; z-index: 2; }
  .kiosk .kside { width: 300px; flex: none; padding: 26px 26px 18px 6px; display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; overflow-y: auto; }
  .kiosk .ksec { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--secondary-text-color); font-weight: 700; margin-top: 8px; }
  .kiosk .kscenes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .kiosk .kscene { font: inherit; font-weight: 600; font-size: 15px; border: 0; cursor: pointer; color: inherit; padding: 16px 8px; border-radius: 18px;
    background: var(--card-background-color, rgba(127,127,127,.12)); display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .kiosk .kscene ha-icon { --mdc-icon-size: 28px; }
  .kiosk .kscene:active { transform: scale(.97); }
  .kiosk .kscene:disabled { opacity: .35; cursor: default; }
  .kiosk .kchip { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 16px; font-size: 15px; background: var(--card-background-color, rgba(127,127,127,.12)); }
  .kiosk .kchip i { width: 10px; height: 10px; border-radius: 50%; flex: none; }
  .kiosk .kchip span { flex: 1; min-width: 0; }
  .kiosk .kchip button { font: inherit; font-size: 13px; font-weight: 600; border: 0; border-radius: 999px; padding: 6px 12px; cursor: pointer;
    color: var(--card-background-color, #fff); background: var(--primary-text-color, #222); }
  .kiosk .kgrow { flex: 1; min-height: 6px; }
  .kiosk .kalarm { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px; border-radius: 18px; background: var(--card-background-color, rgba(127,127,127,.12)); }
  .kiosk .kalarm small { display: block; color: var(--secondary-text-color); font-size: 13px; }
  .kiosk .kalarm.trig { background: #ff3b30; color: #fff; }
  .kiosk .kalarm.trig small { color: #fff; }
  .kiosk .kalarm button { font: inherit; font-weight: 700; font-size: 13px; border: 0; border-radius: 999px; padding: 9px 14px; cursor: pointer;
    color: var(--card-background-color, #fff); background: var(--primary-text-color, #222); }
  .kiosk .kalert { position: absolute; inset: 0; z-index: 12; background: rgba(200,20,20,.94); color: #fff; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 14px; text-align: center; padding: 30px; cursor: pointer; animation: gfp-alert 1.2s ease-in-out infinite alternate; }
  .kiosk .kalert ha-icon { --mdc-icon-size: 96px; }
  .kiosk .kbell { position: absolute; inset: 0; z-index: 13; background: rgba(12,14,18,.94); color: #fff; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 16px; padding: 24px; cursor: pointer; }
  .kiosk .kbell b { font-size: 36px; }
  .kiosk .kbell span { font-size: 16px; opacity: .8; }
  .kiosk .kbell .kbcam { width: min(92vw, 1100px); max-height: 72vh; aspect-ratio: 16 / 9; border-radius: 18px; overflow: hidden; background: #000; box-shadow: 0 0 0 4px #ffcc00; }
  .kiosk .kbell .kbcam > * { width: 100%; height: 100%; object-fit: contain; display: block; }
  .kiosk .kalert b { font-size: 44px; }
  .kiosk .kalert span { font-size: 18px; opacity: .85; }
  @keyframes gfp-alert { from { background: rgba(200,20,20,.94); } to { background: rgba(150,10,10,.94); } }
  .kiosk .kdim { position: absolute; inset: 0; z-index: 11; background: rgba(0,0,0,.72); transition: opacity 1.5s; }
  .kiosk .kpin { position: absolute; inset: 0; z-index: 13; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; }
  .kiosk .kpad { width: 300px; padding: 22px; border-radius: 24px; background: var(--card-background-color, #222); display: flex; flex-direction: column; gap: 14px; align-items: center; }
  .kiosk .kpad b { font-size: 18px; }
  .kiosk .kpad .dots { display: flex; gap: 12px; height: 16px; }
  .kiosk .kpad .dots i { width: 14px; height: 14px; border-radius: 50%; background: var(--primary-text-color); opacity: .85; }
  .kiosk .kpad .err { color: #ff453a; font-size: 14px; min-height: 18px; }
  .kiosk .kpad .err.shake { animation: gfp-shake .35s; }
  @keyframes gfp-shake { 25% { transform: translateX(-8px); } 75% { transform: translateX(8px); } }
  .kiosk .kpad .keys { display: grid; grid-template-columns: repeat(3, 72px); gap: 12px; }
  .kiosk .kpad .keys button { font: inherit; font-size: 24px; height: 64px; border: 0; border-radius: 50%; cursor: pointer; color: inherit;
    background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
  .kiosk .kpad .keys button:active { background: color-mix(in srgb, var(--primary-text-color) 25%, transparent); }
  .kiosk .kpad .kcancel { font: inherit; border: 0; background: none; color: var(--secondary-text-color); cursor: pointer; padding: 6px; }
  .gtoast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 14; padding: 10px 16px; border-radius: 999px;
    background: rgba(20,24,34,.9); color: #fff; font-size: 14px; pointer-events: none; display: flex; align-items: center; gap: 8px; }
  .gtoast ha-icon { --mdc-icon-size: 18px; }
  @media (max-aspect-ratio: 1/1) {
    .kiosk { flex-direction: column; }
    ha-card.tlcard.tlkiosk { right: 24px; bottom: auto; top: 90px; }
    .kiosk .kside { width: auto; padding: 0 20px 18px; display: grid; grid-template-columns: 1fr 1fr; align-content: start; max-height: 42vh; }
    .kiosk .kside .ksec, .kiosk .kside .kscenes, .kiosk .kside .kgrow { grid-column: 1 / -1; }
    .kiosk .kscenes { grid-template-columns: repeat(4, 1fr); }
  }
  .qp, .gtoast { z-index: 14; }
  .dev .mnote { position: absolute; right: -11px; top: -11px; width: 22px; height: 22px; border-radius: 50%; background: #5ac8fa; color: #fff;
    display: flex; align-items: center; justify-content: center; cursor: grab; touch-action: none; box-shadow: 0 1px 4px rgba(0,0,0,.45); pointer-events: auto; }
  .dev .mnote ha-icon { --mdc-icon-size: 14px; --gfp-icon-size: 14px; color: #fff !important; filter: none; }
  .dev.mtarget { outline: 3px dashed #5ac8fa; outline-offset: 5px; border-radius: 50%; }
  .dev.mhover { outline-style: solid; outline-width: 4px; }
  .mghost { position: fixed; z-index: 15; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; background: #5ac8fa; color: #fff;
    display: flex; align-items: center; justify-content: center; pointer-events: none; box-shadow: 0 6px 18px rgba(0,0,0,.4); }
  .mghost ha-icon { --mdc-icon-size: 20px; }
  .carchip { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap; padding: 3px 8px; border-radius: 999px;
    font: 600 11px/1.2 var(--ha-font-family-body, Roboto, Arial, sans-serif); color: #fff; background: rgba(20,24,34,.78); box-shadow: 0 1px 4px rgba(0,0,0,.35); }
  .carchip.ch { background: rgba(30,140,70,.9); }
  .carchip.low { background: rgba(200,50,40,.9); }
  .qp .qcar { display: flex; align-items: baseline; gap: 10px; }
  .qp .qcar b { font-size: 26px; }
  .qp .qbar { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--primary-text-color) 15%, transparent); overflow: hidden; }
  .qp .qbar i { display: block; height: 100%; background: #34c759; border-radius: 3px; }
  .qp .qbar i.low { background: #ff453a; }
  .twk { animation: gfp-twk 1.6s ease-in-out infinite alternate; }
  @keyframes gfp-twk { from { opacity: 1; } to { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .twk { animation: none; } }
  .heatpulse { animation: gfp-heat 3.2s ease-in-out infinite alternate; }
  .spray { animation: gfp-spray 1.1s linear infinite; }
  @keyframes gfp-spray { to { stroke-dashoffset: -18; } }
  .flame { animation: gfp-flame .7s ease-in-out infinite alternate; }
  @keyframes gfp-flame { from { opacity: .75; } to { opacity: 1; } }
  @keyframes gfp-heat { from { opacity: .7; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .heatpulse, .spray, .flame { animation: none; } }
  .qp .qtemp b small { display: block; font-size: 11px; font-weight: 400; opacity: .65; }
  .qp .qtemp button { font-size: 22px; min-width: 52px; }
  .qp .qheat { color: #ff7a35; }
  .qp .qcool { color: #4fb3ff; }
  .room-hit.vacsel { fill: color-mix(in srgb, var(--primary-color, #03a9f4) 28%, transparent) !important; stroke: var(--primary-color, #03a9f4); stroke-width: 3; }
  ha-card { overflow: hidden; background: var(--gfp-card-bg, var(--ha-card-background, var(--card-background-color))); }
  .wrap { position: relative; width: 100%; user-select: none; -webkit-user-select: none; touch-action: manipulation; }
  .wrap svg.plan { display: block; width: 100%; height: auto; }
  .layer { position: absolute; inset: 0; pointer-events: none; }
  .wrap.turn.zoomed { touch-action: none; }
  .wrap.turn { touch-action: pan-y; overflow: hidden; cursor: grab; }
  .compass { position: absolute; left: 8px; bottom: 8px; pointer-events: none; line-height: 0; filter: drop-shadow(0 1px 2px rgba(0,0,0,.25)); }
  .compass .cbg { fill: rgba(255,255,255,.85); stroke: rgba(0,0,0,.12); }
  .compass .cs { fill: #9aa3b3; }
  .compass .ct { fill: #2e3442; }
  .compass.night .cbg { fill: rgba(30,36,52,.8); stroke: rgba(255,255,255,.15); }
  .compass.night .ct { fill: #fff; }
  .wrap.turn.dragging { cursor: grabbing; }
  .zoom { position: relative; width: 100%; height: 100%; transform-origin: 0 0; will-change: transform; }
  .resetbtn {
    border: 1px solid var(--divider-color, rgba(127,127,127,0.35)); border-radius: 999px; cursor: pointer;
    font: 600 12px/1 Helvetica, Arial, sans-serif; padding: 7px 10px; color: var(--primary-text-color, #2e3442);
    background: var(--secondary-background-color, rgba(127,127,127,0.12));
  }
  .toolbar .resetbtn + .viewbtn, .toolbar .floorbar + .resetbtn { margin-left: auto; }
  .toolbar .resetbtn + .viewbtn { margin-left: 0; }
  .dev {
    position: absolute; transform: translate(-50%, -50%);
    pointer-events: auto; cursor: pointer; line-height: 0;
    -webkit-tap-highlight-color: transparent;
  }
  .dev .prog {
    position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%;
    background: conic-gradient(#34c759 var(--p, 0deg), rgba(255,255,255,.22) 0);
    -webkit-mask: radial-gradient(circle, transparent 18px, #000 19px); mask: radial-gradient(circle, transparent 18px, #000 19px);
    filter: drop-shadow(0 1px 2px rgba(0,0,0,.55)); pointer-events: none;
  }
  .dev .ptime {
    position: absolute; left: 50%; top: 100%; transform: translate(-50%, 8px); white-space: nowrap;
    font: 600 11px/1.2 Helvetica, Arial, sans-serif; color: #fff; text-shadow: 0 0 3px rgba(0,0,0,.9), 0 1px 2px rgba(0,0,0,.7);
    pointer-events: none;
  }
  .dev ha-icon {
    --mdc-icon-size: var(--gfp-icon-size, 26px);
    filter: drop-shadow(0 1px 3px rgba(0,0,0,0.75));
    transition: color .4s ease, opacity .4s ease;
  }
  .dev.chip {
    line-height: normal; font-size: 12px; font-weight: 600; color: #fff;
    background: rgba(30,36,52,0.35); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    border: 1px solid rgba(255,255,255,0.3); border-radius: 10px; padding: 2px 8px;
    text-shadow: 0 1px 2px rgba(0,0,0,0.5); white-space: nowrap;
  }
  .dev.chip.mini {
    background: none; backdrop-filter: none; -webkit-backdrop-filter: none; border: 0; padding: 0 2px;
    font-size: 11px; color: color-mix(in srgb, var(--tc, #fff) 45%, #fff);
    text-shadow: 0 0 3px rgba(0,0,0,.85), 0 1px 2px rgba(0,0,0,.7);
  }
  .dev.unavailable ha-icon { opacity: .35; }
  .room-hit { cursor: pointer; }
  .pulse { animation: gfp-pulse 2s ease-in-out infinite; }
  .ring { animation: gfp-ring 1.8s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  @keyframes gfp-pulse { 0%,100% { opacity: 0; } 50% { opacity: 1; } }
  @keyframes gfp-ring { 0% { opacity: .9; transform: scale(.35); } 100% { opacity: 0; transform: scale(1); } }
  .glow { transition: opacity .6s ease; }
  .trail { stroke-dasharray: 2 10; animation: gfp-trail 1.2s linear infinite; }
  @keyframes gfp-trail { to { stroke-dashoffset: -24; } }
  .warn { padding: 12px 16px; color: var(--error-color, #db4437); }
  .gfp-body { display: contents; }
  .tlbtn { border: 1px solid var(--divider-color, rgba(127,127,127,0.35)); border-radius: 999px; cursor: pointer; width: 32px; height: 32px; padding: 0;
    display: inline-flex; align-items: center; justify-content: center; color: var(--primary-text-color, #2e3442);
    background: var(--secondary-background-color, rgba(127,127,127,0.12)); --mdc-icon-size: 18px; }
  .tlbtn.on { background: var(--primary-text-color, #2e3442); color: var(--card-background-color, var(--ha-card-background, #fff)); }
  .toolbar .tlbtn:first-child, .toolbar .floorbar + .tlbtn { margin-left: auto; }
  .toolbar .tlbtn + .viewbtn, .toolbar .tlbtn + .resetbtn { margin-left: 0; }
  .tlov { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .tlchip { position: absolute; transform: translate(-50%, -50%); pointer-events: none; white-space: nowrap;
    font: 700 12px/1 Helvetica, Arial, sans-serif; color: #fff; padding: 4px 7px; border-radius: 999px;
    background: rgba(30,36,52,.72); box-shadow: 0 1px 3px rgba(0,0,0,.3); }
  .tlchip.route { background: var(--c, #7f77dd); font-weight: 600; font-size: 11px; }
  .tlnote { position: absolute; left: 50%; top: 12px; transform: translateX(-50%); pointer-events: none; font: 600 12px/1.3 Helvetica, Arial, sans-serif;
    color: #fff; background: rgba(30,36,52,.72); padding: 6px 10px; border-radius: 10px; }
  ha-card.tlcard { display: block; margin-top: 8px; padding: 10px 12px 8px; font: 13px/1.35 var(--paper-font-body1_-_font-family, Roboto, Helvetica, Arial, sans-serif); }
  ha-card.tlcard.tlkiosk { position: fixed; left: 24px; right: 340px; bottom: 18px; z-index: 9; margin: 0; }
  ha-card.tlcard.tlkiosk .tllist { max-height: 130px; }
  .tlhead { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .tlhead button { font: inherit; cursor: pointer; color: var(--primary-text-color, #2e3442); }
  .tlplay, .tlx { border: 0; width: 34px; height: 34px; border-radius: 50%; padding: 0; display: inline-flex; align-items: center; justify-content: center;
    background: var(--secondary-background-color, rgba(127,127,127,0.12)); --mdc-icon-size: 20px; }
  .tlx { margin-left: auto; background: none; }
  .tlnow { font-weight: 700; font-size: 15px; min-width: 64px; font-variant-numeric: tabular-nums; }
  .tlcard.past .tlnow { color: var(--primary-color, #03a9f4); }
  .tlmodes { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; border: 1px solid var(--divider-color, rgba(127,127,127,0.35));
    background: var(--secondary-background-color, rgba(127,127,127,0.12)); }
  .tlmodes button { border: 0; background: none; border-radius: 999px; padding: 5px 9px; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; --mdc-icon-size: 15px; }
  .tlmodes button.on { background: var(--primary-text-color, #2e3442); color: var(--card-background-color, var(--ha-card-background, #fff)); }
  .tltrack { position: relative; margin-top: 8px; }
  .tlticks { position: relative; height: 8px; margin: 0 8px; }
  .tlticks i { position: absolute; top: 0; width: 2px; height: 8px; margin-left: -1px; border-radius: 1px; background: var(--secondary-text-color, #8a8f9a); opacity: .6; }
  .tlticks i.w { background: #e0a020; opacity: 1; }
  .tlrange { width: 100%; margin: 2px 0 0; accent-color: var(--primary-color, #03a9f4); }
  .tlaxis { display: flex; justify-content: space-between; font-size: 11px; color: var(--secondary-text-color, #8a8f9a); margin-top: -2px; }
  .tllist { max-height: 210px; overflow-y: auto; margin-top: 6px; border-top: 1px solid var(--divider-color, rgba(127,127,127,0.25)); }
  .tlev { display: flex; gap: 10px; width: 100%; text-align: left; border: 0; border-bottom: 1px solid var(--divider-color, rgba(127,127,127,0.15));
    background: none; font: inherit; color: var(--primary-text-color, #2e3442); padding: 7px 4px; cursor: pointer; }
  .tlev:hover { background: var(--secondary-background-color, rgba(127,127,127,0.08)); }
  .tlev.cur { background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent); }
  .tlev .tlt { color: var(--secondary-text-color, #8a8f9a); min-width: 72px; font-variant-numeric: tabular-nums; }
  .tlev .tln { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tlev .tls { color: var(--secondary-text-color, #8a8f9a); white-space: nowrap; }
  .tlev.w .tls { color: #c98a00; }
  .tlempty { padding: 12px 4px; color: var(--secondary-text-color, #8a8f9a); }
  .outer { position: relative; }
  /* Floor tabs and the 2D/3D switch sit in their own row above the plan, never over it. */
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 10px 4px; }
  .viewbtn {
    margin-left: auto; display: inline-flex; gap: 2px; padding: 3px;
    border: 1px solid var(--divider-color, rgba(127,127,127,0.35)); border-radius: 999px; cursor: pointer;
    font: 600 12px/1 Helvetica, Arial, sans-serif; background: var(--secondary-background-color, rgba(127,127,127,0.12));
  }
  .viewbtn span { padding: 5px 9px; border-radius: 999px; color: var(--primary-text-color, #2e3442); }
  .toolbar .viewbtn.wallbtn { margin-left: 0; cursor: default; }
  .wallbtn span { cursor: pointer; }
  .viewbtn span.on { background: var(--primary-text-color, #2e3442); color: var(--card-background-color, var(--ha-card-background, #fff)); }
  .floorbar {
    display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 3px; min-width: 0;
    border: 1px solid var(--divider-color, rgba(127,127,127,0.35)); border-radius: 18px;
    background: var(--secondary-background-color, rgba(127,127,127,0.12));
  }
  .floorbar button {
    position: relative; border: 0; background: transparent; color: var(--primary-text-color, #2e3442); cursor: pointer;
    font: 600 12px/1 Helvetica, Arial, sans-serif; padding: 6px 10px; border-radius: 999px;
  }
  .floorbar button.on { background: var(--primary-text-color, #2e3442); color: var(--card-background-color, var(--ha-card-background, #fff)); }
  .floorbar .dot { position: absolute; top: 3px; right: 3px; width: 7px; height: 7px; border-radius: 50%; }
  .floorbar .dot.lit { background: #ffc107; box-shadow: 0 0 6px #ffc107; }
  .floorbar .dot.motion { background: #7fd3ff; box-shadow: 0 0 6px #7fd3ff; animation: gfp-pulse 1.6s ease-in-out infinite; }
  .tvflick { animation: gfp-tvflick 5.3s steps(1, end) infinite; }
  .tvscreen { animation: gfp-tvscreen 5.3s steps(1, end) infinite; }
  .tvtint { opacity: 0; animation: gfp-tvtint 8.7s ease-in-out infinite; }
  @keyframes gfp-tvflick { 0% { opacity: 1 } 7% { opacity: .8 } 11% { opacity: .96 } 23% { opacity: .87 } 31% { opacity: 1 } 38% { opacity: .74 } 41% { opacity: .93 } 55% { opacity: .84 } 62% { opacity: 1 } 71% { opacity: .9 } 79% { opacity: .78 } 84% { opacity: .97 } 93% { opacity: .86 } }
  @keyframes gfp-tvscreen { 0% { filter: none } 7% { filter: brightness(.86) } 11% { filter: none } 23% { filter: brightness(.9) saturate(1.2) } 31% { filter: none } 38% { filter: brightness(.8) } 41% { filter: brightness(.95) } 55% { filter: brightness(.88) hue-rotate(-12deg) } 62% { filter: none } 79% { filter: brightness(.84) } 84% { filter: none } }
  @keyframes gfp-tvtint { 0%, 100% { opacity: 0 } 18% { opacity: .55 } 33% { opacity: .1 } 52% { opacity: .75 } 68% { opacity: .2 } 84% { opacity: .45 } }
  @media (prefers-reduced-motion: reduce) { .pulse, .ring, .tvflick, .tvscreen, .tvtint { animation: none; opacity: .6; } .tvflick, .tvscreen { opacity: 1; } .tvtint { opacity: 0; } }
`;

/**
 * How high a lamp hangs (plan units, ≈ 1.2 cm), from `light_height` or its icon:
 * ceiling lights high up, floor lamps at head height, table lamps low.
 * Decides how long the shadows of furniture in its light are.
 */
function lampHeight(d) {
  if (Number(d.light_height) > 0) return Number(d.light_height);
  const i = String(d.icon || "");
  if (/desk|table|bedside|night/.test(i)) return 75;
  if (/lamp|floor/.test(i) && !/ceiling|pendant|chandelier/.test(i)) return 130;
  return 200;
}

class Renderer {
  constructor(config, hass, opts = {}) {
    this.c = config;
    this.hass = hass;
    this.edit = !!opts.edit;
    this.is3d = !!opts.is3d;
    this.opts = opts;
    this.uid = opts.uid || Math.random().toString(36).slice(2, 8);
    // On the dashboard, nudge furniture out of walls and out of each other.
    // The editor shows the positions exactly as saved.
    if (!this.edit && config.avoid_overlap !== false && config.furniture && config.furniture.length)
      this.c = { ...config, furniture: this.resolveFurniture() };
  }

  /**
   * Moves each piece the shortest way out of walls and the pieces before it.
   * Shapes are the real parts (an L-sofa leaves its corner free), so a coffee
   * table in front of the sofa stays put. A piece that would have to move
   * further than 80 units is left where it is.
   */
  resolveFurniture() {
    const q = FURN_PALETTE.day;
    const t = (this.c.wall_width || 24) * 0.55;
    const obstacles = [];
    for (const sg of this.wallSegments()) {
      if (sg.kind === "gap") continue;
      const [ax, ay] = sg.a;
      const [bx, by] = sg.b;
      const th = (sg.thick || t) / 2;
      if (Math.abs(ax - bx) < 1) obstacles.push([ax - th, Math.min(ay, by), ax + th, Math.max(ay, by)]);
      else if (Math.abs(ay - by) < 1) obstacles.push([Math.min(ax, bx), ay - th, Math.max(ax, bx), ay + th]);
    }
    const wallCount = obstacles.length;
    const rectsOf = (f, dx, dy) => {
      const [w, h, spec] = furnitureSize(f);
      const parts = furniture3dParts(f.type, w, h, spec.z, q);
      // Parts high off the floor (an island's overhang, a lamp shade) may hang over other pieces.
      const boxes = parts ? parts.filter((p) => p[5] > 3 && p[4] < 40).map((p) => [p[0], p[1], p[2], p[3]]) : [[0, 0, w, h]];
      return boxes.map(([x0, y0, x1, y1]) => {
        const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
        const xs = pts.map((p) => p[0] + dx);
        const ys = pts.map((p) => p[1] + dy);
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      });
    };
    const out = [];
    for (const f0 of this.c.furniture) {
      const f = { ...f0 };
      const [w, h, fs] = furnitureSize(f);
      // Rugs lie under the furniture: never moved, never in the way.
      if (fs.flat || fs.fixed || (fs.lamp && fs.lamp !== "floor")) {
        out.push(f);
        continue;
      }
      // An air conditioner hangs above the furniture: only walls move it, and it is in nobody's way.
      const block = fs.ac ? obstacles.slice(0, wallCount) : obstacles;
      let dx = 0;
      let dy = 0;
      for (let it = 0; it < 16; it++) {
        const mine = rectsOf(f, dx, dy);
        let hit = null;
        for (const r of mine) {
          for (const o of block) {
            const ox = Math.min(r[2], o[2]) - Math.max(r[0], o[0]);
            const oy = Math.min(r[3], o[3]) - Math.max(r[1], o[1]);
            if (ox > 0.5 && oy > 0.5) {
              hit = { o, ox, oy };
              break;
            }
          }
          if (hit) break;
        }
        if (!hit) break;
        const [ocx, ocy] = [(hit.o[0] + hit.o[2]) / 2, (hit.o[1] + hit.o[3]) / 2];
        const [pcx, pcy] = [f.x + w / 2 + dx, f.y + h / 2 + dy];
        if (hit.ox < hit.oy) dx += (pcx >= ocx ? 1 : -1) * (hit.ox + 0.5);
        else dy += (pcy >= ocy ? 1 : -1) * (hit.oy + 0.5);
      }
      if (Math.abs(dx) + Math.abs(dy) <= 80) {
        f.x += dx;
        f.y += dy;
      }
      out.push(f);
      if (f.type !== "stairs_down" && !fs.ac) obstacles.push(...rectsOf(f, 0, 0));
    }
    return out;
  }

  mode() {
    const t = this.c.theme || "auto";
    if (t === "day" || t === "night") return t;
    const sun = this.hass && this.hass.states["sun.sun"];
    return sun && sun.state === "below_horizon" ? "night" : "day";
  }

  st(id) {
    return (this.hass && this.hass.states[id]) || undefined;
  }

  /** Sensor id with the live position for a device, or null. */
  trackSource(d) {
    if (this.edit || d.track === false || d.type === "label") return null;
    if (typeof d.track === "string") return d.track;
    if (!["vacuum", "lawn_mower"].includes(domainOf(d.entity))) return null;
    return findTracker(this.hass, d.entity);
  }

  /**
   * Live position of a tracked device in plan units: {x, y, trail, moving},
   * or null when there is none (no sensor, too few matching room names, or
   * the robot is on another floor).
   */
  tracked(d) {
    const id = this.trackSource(d);
    const s = id && this.st(id);
    if (!s || s.attributes.x == null || s.attributes.y == null) return null;
    const a = s.attributes;
    const cal = this.calFor(d, id, a);
    if (!cal) return null;
    const [x, y] = cal.apply([Number(a.x), Number(a.y)]);
    // Not on this floor: the point falls well outside every room.
    const near = this.c.rooms.some((r) => {
      if (r.points.length < 3) return false;
      const b = bbox(r.points);
      return x > b.minX - 60 && x < b.maxX + 60 && y > b.minY - 60 && y < b.maxY + 60;
    });
    if (!near) return null;
    const trail = d.trail === false || !a.moving ? [] : (a.path_tail || []).map((p) => cal.apply(p));
    return { x, y, trail, moving: !!a.moving };
  }

  /** Points in the robot's map units → plan units (null without a calibration). */
  calibrate(d, pts) {
    const id = this.trackSource(d);
    const s = id && this.st(id);
    const cal = s && this.calFor(d, id, s.attributes || {});
    return cal ? pts.map((p) => cal.apply(p)) : null;
  }

  /** The fit from the robot's map to this floor (cached), or null. */
  calFor(d, id, a) {
    const key = [id, a.map_version, JSON.stringify(d.room_map || {}), JSON.stringify(d.calibration || null),
      this.c.rooms.map((r) => r.name + r.points.length + (r.points[0] || []).join()).join("|")].join("#");
    let cal = TRACK_CACHE.get(key);
    if (!cal) {
      const pts = d.calibration && Array.isArray(d.calibration.points) ? d.calibration.points : null;
      cal = pts && pts.length >= 2
        ? { ok: true, ...fitSimilarity(pts.map((p) => [p[0], p[1]]), pts.map((p) => [p[2], p[3]])) }
        : calibrateRooms(a.rooms, this.c.rooms, d.room_map || {});
      TRACK_CACHE.set(key, cal);
    }
    return cal && cal.ok ? cal : null;
  }

  /** Where a device is drawn: its live position when tracked, else where it was placed. */
  devPos(d) {
    const t = this.tracked(d);
    return t ? [t.x, t.y] : [d.x, d.y];
  }

  roomOf(x, y) {
    return this.c.rooms.find((r) => r.points.length > 2 && pointInPolygon(x, y, r.points));
  }

  /**
   * Ceiling height for lamps (plan units, ≈ 1.2 cm): `ceiling_height`, default 190 (≈ 2.3 m).
   * The turnable 3D view cuts its walls low, so lamps there hang just above the
   * wall tops (`ceiling_height_3d`, default wall height + 35) and stay over their own room.
   */
  ceil() {
    if (this.is3d && !this.opts.persp) {
      const wallH = wallHeight(this.c, false);
      if (Number(this.c.ceiling_height_3d) > 0) return Number(this.c.ceiling_height_3d);
      // Full-height walls: lamps hang from the ceiling (the wall tops); low walls: as usual above them.
      return (this.c.view_3d || {}).walls === "full" ? wallH : (this.c.view_3d || {}).walls === "low" ? 105 : wallH + 35;
    }
    return Number(this.c.ceiling_height) > 0 ? Number(this.c.ceiling_height) : 190;
  }

  /** Top of the furniture a table lamp stands on (0 on the floor). */
  lampBase(f) {
    if (f.type === "led_strip") return { floor: 3, cabinet: 58, ceiling: this.ceil() - 4 }[f.strip_at || "cabinet"] ?? 58;
    if ((FURNITURE[f.type] || {}).lamp === "wall") return Number(f.mount) > 0 ? Number(f.mount) : this.wallH() * 0.72;
    if (f.type !== "table_lamp") return 0;
    const [w, h] = furnitureSize(f);
    const [cx, cy] = furnitureLocalToWorld(f, w, h, w / 2, h / 2);
    let top = 0;
    for (const o of this.c.furniture) {
      if (o === f) continue;
      const [ow, oh, os] = furnitureSize(o);
      if (os.flat || os.lamp || os.down || !(os.z > 0)) continue;
      if (pointInPolygon(cx, cy, furnitureCorners(o, ow, oh))) top = Math.max(top, os.z);
    }
    return top;
  }

  /** Wall height in plan units, as the 3D views draw it. */
  wallH() {
    return wallHeight(this.c, !!this.opts.persp || !this.is3d);
  }

  /** Is this glass wall piece a floor-to-ceiling window? */
  fullWindow(s) {
    const mx = (s.a[0] + s.b[0]) / 2;
    const my = (s.a[1] + s.b[1]) / 2;
    return this.c.doors.some((d) => {
      if (d.type !== "window" || !d.full) return false;
      const [x1, y1, x2, y2] = d.line;
      const dl = Math.hypot(x2 - x1, y2 - y1) || 1;
      const dist = Math.abs((mx - x1) * (y2 - y1) - (my - y1) * (x2 - x1)) / dl;
      const tt = ((mx - x1) * (x2 - x1) + (my - y1) * (y2 - y1)) / (dl * dl);
      return dist < (this.c.wall_width || 24) && tt > -0.05 && tt < 1.05;
    });
  }

  /** Top of the highest furniture under (x, y) and below height zMax (0 = the floor). */
  surfaceUnder(x, y, zMax = Infinity) {
    let top = 0;
    for (const o of this.c.furniture) {
      const [ow, oh, os] = furnitureSize(o);
      if (os.flat || os.lamp || os.down || !(os.z > 0) || os.z >= zMax) continue;
      let foot = furnitureCorners(o, ow, oh);
      if (os.inset) {
        const [l, t2, r2, b2] = os.inset;
        foot = [[l, t2], [ow - r2, t2], [ow - r2, oh - b2], [l, oh - b2]].map(([lx, ly]) => furnitureLocalToWorld(o, ow, oh, lx, ly));
      }
      if (pointInPolygon(x, y, foot)) top = Math.max(top, os.z);
    }
    return top;
  }

  /** A lamp's heads in plan coordinates: { x, y, z0, z1, r, beam }. */
  lampHeadsWorld(f) {
    const [w, h] = furnitureSize(f);
    return lampHeads(f, w, h, this.ceil(), this.lampBase(f)).map((hd) => {
      const [x, y] = furnitureLocalToWorld(f, w, h, hd.lx, hd.ly);
      return { ...hd, x, y };
    });
  }

  /** The light of a piece (lamp or LED strip): { on, rgb, level } or null without one. */
  pieceLight(f) {
    if (!f.light) return null;
    const s = this.st(f.light);
    const on = isOn(s);
    return { on, rgb: on ? lightColor(s) : null, level: on ? brightnessOf(s) : 0, s };
  }

  /** Which local edges of a piece its LED strip lights: [[x1, y1, x2, y2], …]. */
  ledEdges(f, w, h) {
    const sides = f.light_sides || (LED_FRONT.includes(f.type) ? "front" : "all");
    const E = { back: [0, 0, w, 0], right: [w, 0, w, h], front: [w, h, 0, h], left: [0, h, 0, 0] };
    if (sides === "all") return Object.values(E);
    return String(sides).split(/[ ,]+/).map((k) => E[k]).filter(Boolean);
  }

  /** Every light source that should glow: placed lights (and devices with glow: true). */
  glowSources() {
    const out = [];
    for (const d of this.c.devices) {
      const dom = domainOf(d.entity);
      const wants = d.glow === undefined ? dom === "light" : !!d.glow;
      if (!wants || d.type === "label") continue;
      const s = this.st(d.entity);
      if (!isOn(s)) continue;
      out.push({ x: d.x, y: d.y, rgb: lightColor(s, d.glow_color), level: brightnessOf(s), room: this.roomOf(d.x, d.y), z: lampHeight(d) });
    }
    // Lamps placed as furniture glow from each of their heads.
    for (const f of this.c.furniture) {
      if (!isLampPiece(f)) continue;
      const L = this.pieceLight(f);
      if (!L || !L.on) continue;
      const heads = this.lampHeadsWorld(f);
      // Outdoor wall lamps light the ground in front of the wall, away from the house.
      let outward = null;
      if ((FURNITURE[f.type] || {}).lamp === "wall") {
        const [fw, fh] = furnitureSize(f);
        const [ax, ay] = furnitureLocalToWorld(f, fw, fh, fw / 2, 0);
        const [bx, by] = furnitureLocalToWorld(f, fw, fh, fw / 2, fh);
        const l2 = Math.hypot(bx - ax, by - ay) || 1;
        outward = [(bx - ax) / l2, (by - ay) / l2];
      }
      heads.forEach((hd) => {
        out.push({
          out: outward,
          x: hd.x, y: hd.y, rgb: L.rgb, level: L.level * (heads.length > 1 ? 0.8 : 1), room: outward ? null : this.roomOf(hd.x, hd.y),
          z: Math.max(40, hd.z0), radK: (BEAM_RADIUS[hd.beam] || 1) * (heads.length > 2 ? 0.85 : 1), hard: hd.beam === "narrow",
        });
      });
    }
    // Room-level lights without a placed icon glow from the room centre.
    for (const r of this.c.rooms) {
      for (const id of [].concat(r.lights || [])) {
        const s = this.st(id);
        if (!isOn(s)) continue;
        const b = bbox(r.points);
        out.push({ x: b.cx, y: b.cy, rgb: lightColor(s), level: brightnessOf(s), room: r, z: 200 });
      }
    }
    return out;
  }

  /** Everything that lies flat on the floor, in plan coordinates. Shared by 2D and 3D. */
  parts() {
    const c = this.c;
    const p = PALETTE[this.mode()];
    const q = FURN_PALETTE[this.mode()];
    const u = this.uid;
    const glowStrength = c.glow_strength === undefined ? 1 : Number(c.glow_strength);
    const out = { defs: [], floor: [], ao: [], shadows: [], glow: [], tvlight: [], lamps: [], lampHits: [], pulses: [], labels: [], hits: [], furniture: [], furnitureFloor: [], rugs: [], openings: "", p, q };
    const shade = c.shading !== false;
    const ww = c.wall_width || 24;

    out.defs.push(`
      <linearGradient id="fs-${u}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="${this.mode() === "night" ? 0 : 0.14}"/>
        <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity="${this.mode() === "night" ? 0.12 : 0.06}"/>
      </linearGradient>
      <linearGradient id="f-${u}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${p.floorA}"/><stop offset="1" stop-color="${p.floorB}"/>
      </linearGradient>
      <filter id="sh-${u}" x="-10%" y="-10%" width="130%" height="130%">
        <feDropShadow dx="8" dy="10" stdDeviation="6" flood-color="#000" flood-opacity="${p.shadow}"/>
      </filter>
      <filter id="shw-${u}" x="-5%" y="-5%" width="110%" height="110%">
        <feDropShadow dx="1.5" dy="2.5" stdDeviation="1.8" flood-color="#000" flood-opacity="${(p.shadow * 0.5).toFixed(2)}"/>
      </filter>
      <filter id="ao-${u}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${(ww * 0.55).toFixed(1)}"/></filter>
      <filter id="cs-${u}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
      <filter id="ct-${u}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
      <filter id="ls-${u}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5"/></filter>
      <filter id="lb-${u}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
      <linearGradient id="sd-${u}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="${this.mode() === "night" ? 0.06 : 0.25}"/>
        <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity="${this.mode() === "night" ? 0.32 : 0.2}"/>
      </linearGradient>`);
    const floorAll = floorPatterns(u, this.mode());
    out.defs.push(floorAll);
    const floorOwn = new Set();
    {
      // Small screen-space textures for 3D furniture: woven fabric and wood grain.
      const n = this.mode() === "night";
      const ink = n ? "rgba(255,255,255,0.07)" : "rgba(40,50,70,0.09)";
      const grain = n ? "rgba(255,255,255,0.06)" : "rgba(90,60,30,0.12)";
      out.defs.push(`<pattern id="tx-${u}-fabric" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1.5" height="1.5" fill="${ink}"/><rect x="1.5" y="1.5" width="1.5" height="1.5" fill="${ink}"/></pattern>
        <pattern id="tx-${u}-wood" width="26" height="6" patternUnits="userSpaceOnUse"><path d="M0 1.5 H11 M14 1.5 H26 M4 4.5 H20" stroke="${grain}" stroke-width="0.8"/></pattern>`);
    }
    // TV light: white at night; by day a white glow vanishes on the light floor,
    // so it is tinted the blue of a lit screen to stay visible.
    const tvNight = this.mode() === "night";
    out.defs.push(`<linearGradient id="tvl-${u}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${tvNight ? "#fff" : "#6f9cff"}" stop-opacity="${tvNight ? 0.6 : 0.55}"/>
        <stop offset="0.45" stop-color="${tvNight ? "#eef4ff" : "#8fb3ff"}" stop-opacity="${tvNight ? 0.25 : 0.22}"/>
        <stop offset="1" stop-color="${tvNight ? "#eef4ff" : "#8fb3ff"}" stop-opacity="0"/>
      </linearGradient>`);
    out.defs.push(`<linearGradient id="tvw-${u}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffb070" stop-opacity="${tvNight ? 0.45 : 0.35}"/>
        <stop offset="0.5" stop-color="#ff9fd0" stop-opacity="${tvNight ? 0.15 : 0.1}"/>
        <stop offset="1" stop-color="#ff9fd0" stop-opacity="0"/>
      </linearGradient>`);
    out.defs.push(`<clipPath id="cpall-${u}">${c.rooms.filter((r) => r.points.length >= 3).map((r) => `<polygon points="${r.points.map((v) => v.join(",")).join(" ")}"/>`).join("")}</clipPath>`);

    c.rooms.forEach((r, i) => {
      if (r.points.length < 3) return;
      const pts = r.points.map((v) => v.join(",")).join(" ");
      out.defs.push(`<clipPath id="cp-${u}-${i}"><polygon points="${pts}"/></clipPath>`);
      // Walls are drawn separately (same geometry as in 3D), so floors get only a hairline.
      out.floor.push(`<polygon points="${pts}" fill="url(#f-${u})" stroke="${p.floorB}" stroke-width="1.5" stroke-linejoin="miter"/>`);
      const mat = roomFloor(r, c.floor_default);
      const own = isHex(r.floor_color) ? r.floor_color.toLowerCase() : null;
      if (own && !mat) out.floor.push(`<polygon points="${pts}" fill="${this.mode() === "night" ? hexMix(own, "#1c1814", 0.5) : own}" pointer-events="none"/>`);
      if (mat) {
        const id = own ? `${mat}-${own.slice(1)}` : mat;
        if (own && !floorOwn.has(id)) {
          floorOwn.add(id);
          out.defs.push(tintFloor(floorPattern(floorAll, u, mat), mat, own, this.mode()));
        }
        out.floor.push(`<polygon points="${pts}" fill="url(#fl-${u}-${id})" pointer-events="none"/>`);
        // A soft sheen across the floor, as if from the windows.
        out.floor.push(`<polygon points="${pts}" fill="url(#fs-${u})" pointer-events="none"/>`);
      }
      // Ambient occlusion: the floor darkens softly towards the walls.
      if (shade) out.ao.push(`<g clip-path="url(#cp-${u}-${i})"><polygon points="${pts}" fill="none" stroke="#000" stroke-width="${(ww * 2.2).toFixed(1)}" stroke-linejoin="round" filter="url(#ao-${u})"/></g>`);
    });

    out.openings = c.openings
      .map((o) => {
        const [x1, y1, x2, y2] = o.line;
        const w = o.width || (c.wall_width || 24) + 2;
        return (o.dashed === false ? "" : `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${p.dash}" stroke-width="2" stroke-dasharray="8 8"/>`);
      })
      .join("");

    // Readings in colour: each room's floor takes the colour of its temperature.
    if (c.readings === "color") {
      c.rooms.forEach((r) => {
        const rt = this.roomTemp(r);
        if (!rt) return;
        out.glow.push(`<polygon class="tempfloor" pointer-events="none" points="${r.points.map((pt) => pt.join(",")).join(" ")}" fill="${tempColor(rt.t, rt.unit)}" fill-opacity="0.26"/>`);
      });
    }

    // Floor heating: a warm tint over the whole room while it heats.
    c.rooms.forEach((r) => {
      if (!r.heating || !isHeating(this.st(r.heating)) || r.points.length < 3) return;
      out.glow.push(`<polygon class="heatfloor" pointer-events="none" points="${r.points.map((pt) => pt.join(",")).join(" ")}" fill="#ff7a35" fill-opacity="0.16"/>`);
    });

    // Furniture: drawn on the floor in 2D; in 3D only the floor part (chairs) stays flat.
    c.furniture.forEach((f) => {
      const [w, h] = furnitureSize(f);
      const t = furnitureTransform(f, w, h);
      if (f.type === "tv" && this.tvOn(f)) {
        // A soft white cone of light on the floor in front of the screen. It flickers
        // a little, and a warm tint comes and goes, as if something is playing.
        const L = Math.max(120, w * 1.4);
        const cone = `${w * 0.08},${h} ${w * 0.92},${h} ${w * 1.35},${h + L} ${-w * 0.35},${h + L}`;
        out.tvlight.push(`<g transform="${t}"><g class="tvflick"><polygon points="${cone}" fill="url(#tvl-${u})" filter="url(#cs-${u})"/></g>`
          + `<g class="tvtint"><polygon points="${cone}" fill="url(#tvw-${u})" filter="url(#cs-${u})"/></g></g>`);
      }
      if (/^(air_conditioner|ac_grille)$/.test(f.type) && f.entity && (isCooling(this.st(f.entity)) || isHeating(this.st(f.entity)))) {
        // Cold (or warm) air blowing into the room from the front of the unit.
        const cold = isCooling(this.st(f.entity));
        const R2 = Math.max(70, w);
        out.tvlight.push(`<g transform="${t}" pointer-events="none"><polygon class="heatpulse" points="${w * 0.1},${h} ${w * 0.9},${h} ${w / 2 + R2},${h + R2 * 1.1} ${w / 2 - R2},${h + R2 * 1.1}" fill="${cold ? "#4fb3ff" : "#ff6a2b"}" fill-opacity="0.26" filter="url(#cs-${u})"/></g>`);
      }
      if (f.type === "radiator" && f.entity && isHeating(this.st(f.entity))) {
        // Warm air in front of the radiator (the side y = h).
        const R2 = Math.max(60, w * 0.9);
        out.tvlight.push(`<g transform="${t}" pointer-events="none"><ellipse class="heatpulse" cx="${w / 2}" cy="${h + R2 * 0.35}" rx="${R2}" ry="${R2 * 0.55}" fill="#ff6a2b" fill-opacity="0.32" filter="url(#cs-${u})"/></g>`);
      }
      const fspec = FURNITURE[f.type] || {};
      if (fspec.xmas) {
        const on = !!(f.light && isOn(this.st(f.light)));
        if (!this.is3d) out.lamps.push(`<g transform="${t}">${this.xmas2d(f, w, h, on)}</g>`);
        if (!this.edit && f.light && !this.is3d) out.lampHits.push(this.lampHit2d(f, w, h));
        return;
      }
      if (fspec.outdoor) {
        // Live garden pieces, the parasol and the wood stove draw themselves (with their own light).
        if (!this.is3d) (fspec.outdoor === "parasol" ? out.furniture : out.lamps).push(`<g transform="${t}">${this.outdoor2d(f, w, h, q)}</g>`);
        if (!this.edit && (f.light || f.entity) && !this.is3d) out.lampHits.push(this.lampHit2d(f, w, h));
        return;
      }
      const L = this.pieceLight(f);
      if (L && !isLampPiece(f) && L.on && !fspec.flat) out.glow.push(this.ledGlow(f, w, h, L));
      if (!this.edit && f.light && (isLampPiece(f) || !fspec.flat) && !this.is3d) out.lampHits.push(this.lampHit2d(f, w, h));
      if (!this.edit && fspec.climate && f.entity && !this.is3d) out.lampHits.push(this.lampHit2d(f, w, h));
      if (fspec.lamp) {
        // Lamps are drawn as fixtures above the glow; in 3D they are built in svg3d.
        if (!this.is3d) out.lamps.push(`<g transform="${t}">${this.lamp2d(f, w, h, q, L)}</g>`);
        return;
      }
      if (f.type === "nightstand" && L && L.on && !this.is3d) out.lamps.push(`<g transform="${t}">${this.lamp2d(f, w, h, q, L)}</g>`);
      if (fspec.car) {
        if (!this.edit && (f.entity || f.charging) && !this.is3d) out.lampHits.push(this.lampHit2d(f, w, h));
        if (this.is3d) return;
        const home = this.carPresent(f);
        if (home && shade) out.shadows.push(`<g transform="translate(6 8)"><g transform="${t}"><rect width="${w}" height="${h}" rx="${h * 0.3}"/></g></g>`);
        out.furniture.push(`<g transform="${t}">${this.car2d(f, w, h, q, home)}</g>`);
        return;
      }
      if (fspec.flat) {
        // Rugs lie flat on the floor in both views, under everything else.
        (this.is3d ? out.furnitureFloor : out.rugs).push(`<g transform="${t}">${furnitureDrawing(f.type, w, h, furnTint(q, f, this.mode()))}</g>`);
      } else if (this.is3d) {
        // Chairs are built as real 3D parts (furniture3dParts), nothing lies flat.
      } else {
        const own = furnTint(q, f, this.mode());
        const bare = f.type === "bookshelf" && f.books === false ? { ...own, book: Array(5).fill(own.woodSide2) } : own;
        out.furniture.push(`<g transform="${t}">${furnitureDrawing(f.type, w, h, bare)}${pieceTop(f, w, h, own)}</g>`);
        const spec = FURNITURE[f.type] || {};
        if (shade && !spec.down && spec.z > 10) {
          // Seen from above, light from the upper left: a soft shadow down and to the right.
          const o = Math.min(14, spec.z * 0.09);
          out.shadows.push(`<g transform="translate(${o.toFixed(1)} ${(o * 1.3).toFixed(1)})"><g transform="${t}"><rect width="${w}" height="${h}" rx="6"/></g></g>`);
        }
      }
    });

    const night = this.mode() === "night";
    // Furniture that can block a lamp: footprint and height, from the pieces as drawn.
    const blockers = c.furniture
      .map((f) => {
        const [w, h, spec] = furnitureSize(f);
        if (spec.flat || spec.down || spec.tv || spec.lamp || spec.open || !(spec.z > 8)) return null;
        const corners = furnitureCorners(f, w, h);
        const cxf = corners.reduce((a2, p2) => a2 + p2[0], 0) / 4;
        const cyf = corners.reduce((a2, p2) => a2 + p2[1], 0) / 4;
        // Dining tables and desks: the top blocks the light, the floor under it is open
        // apart from the chairs, so use the inset table top only.
        let foot = corners;
        if (spec.inset) {
          const [l, t2, r2, b2] = spec.inset;
          foot = [[l, t2], [w - r2, t2], [w - r2, h - b2], [l, h - b2]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
        }
        return { foot, z: spec.z, room: this.roomOf(cxf, cyf) };
      })
      .filter(Boolean);
    this.glowSources().forEach((g, gi) => {
      const [r, gg, b] = g.rgb;
      const col = `rgb(${r},${gg},${b})`;
      // The hot centre of the pool is paler, as a lit floor washes out towards white.
      const mix = (k) => `rgb(${Math.round(r + (255 - r) * k)},${Math.round(gg + (255 - gg) * k)},${Math.round(b + (255 - b) * k)})`;
      const a = Math.min(0.95, 0.3 + 0.65 * g.level) * glowStrength;
      if (g.room) {
        const ri = c.rooms.indexOf(g.room);
        // A glow around the lamp itself, sized by brightness; the rest of the room stays dark.
        const rad = (c.glow_radius || 95) * (0.6 + 0.6 * g.level) * (g.radK || 1);
        const k = night ? 1.3 : 0.75;
        // Spots: a small pool with a crisp edge; other lamps fade out softly.
        const stops = g.hard
          ? [[0, mix(0.6), 1.2], [0.5, mix(0.3), 1], [0.78, col, 0.55], [0.92, col, 0.12], [1, col, 0]]
          : [[0, mix(0.55), 1.1], [0.15, mix(0.25), 0.9], [0.4, col, 0.5], [0.7, col, 0.16], [1, col, 0]];
        out.defs.push(`<radialGradient id="g-${u}-${gi}" gradientUnits="userSpaceOnUse" cx="${g.x}" cy="${g.y}" r="${rad.toFixed(1)}">
          ${stops.map(([o, sc, m]) => `<stop offset="${o}" stop-color="${sc}" stop-opacity="${Math.min(1, a * m * k).toFixed(3)}"/>`).join("")}</radialGradient>`);
        // Shadows: furniture in the glow blocks the light behind it, longer the
        // taller it is compared with the lamp. The piece itself stays lit.
        const H = g.z || 200;
        const shadows = [];
        const tops = [];
        for (const bl of blockers) {
          if (bl.room !== g.room) continue;
          const near = Math.min(...bl.foot.map(([x, y]) => Math.hypot(x - g.x, y - g.y)));
          if (near > rad) continue;
          if (pointInPolygon(g.x, g.y, bl.foot)) continue; // lamp above the piece: it lights it from above
          const zf = Math.min(bl.z, H * 0.92);
          const ext = bl.foot.map(([x, y]) => {
            const dx = x - g.x;
            const dy = y - g.y;
            const k2 = Math.min(rad * 2.5 / (Math.hypot(dx, dy) || 1), zf / (H - zf));
            return [x + dx * k2, y + dy * k2];
          });
          shadows.push(`<polygon points="${hull([...bl.foot, ...ext]).map((q2) => q2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}"/>`);
          tops.push(`<polygon points="${bl.foot.map((q2) => q2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}"/>`);
        }
        let mask = "";
        if (shadows.length && c.light_shadows !== false) {
          out.defs.push(`<mask id="gm-${u}-${gi}" maskUnits="userSpaceOnUse" x="${g.x - rad - 5}" y="${g.y - rad - 5}" width="${rad * 2 + 10}" height="${rad * 2 + 10}">
            <rect x="${g.x - rad - 5}" y="${g.y - rad - 5}" width="${rad * 2 + 10}" height="${rad * 2 + 10}" fill="#fff"/>
            <g fill="#000" fill-opacity="0.82" filter="url(#ls-${u})">${shadows.join("")}</g>
            <g fill="#fff">${tops.join("")}</g></mask>`);
          mask = ` mask="url(#gm-${u}-${gi})"`;
        }
        out.glow.push(`<g class="glow" clip-path="url(#cp-${u}-${ri})" style="mix-blend-mode:${night ? "screen" : "normal"}">
          <circle cx="${g.x}" cy="${g.y}" r="${rad.toFixed(1)}" fill="url(#g-${u}-${gi})"${mask}/></g>`);
      } else if (g.out) {
        // An outdoor wall lamp: a pool on the ground in front of the wall, never inside the house.
        const rad = (c.outdoor_glow_radius || 70) * (1.3 + 0.9 * g.level);
        const gx = g.x + g.out[0] * rad * 0.42;
        const gy = g.y + g.out[1] * rad * 0.42;
        if (!out._houseMask) {
          out._houseMask = true;
          const [W, H] = c.size;
          out.defs.push(`<mask id="hm-${u}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="${W + 4000}" height="${H + 4000}">
            <rect x="-2000" y="-2000" width="${W + 4000}" height="${H + 4000}" fill="#fff"/>${c.rooms.filter((r) => r.points.length > 2).map((r) => `<polygon points="${r.points.map((q2) => q2.join(",")).join(" ")}" fill="#000"/>`).join("")}</mask>`);
        }
        out.defs.push(`<radialGradient id="g-${u}-${gi}" gradientUnits="userSpaceOnUse" cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${rad.toFixed(1)}">
          <stop offset="0" stop-color="${mix(0.5)}" stop-opacity="${Math.min(1, a * (night ? 1.1 : 0.5)).toFixed(3)}"/>
          <stop offset="0.35" stop-color="${col}" stop-opacity="${(a * (night ? 0.55 : 0.25)).toFixed(3)}"/>
          <stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`);
        out.glow.push(`<g class="glow" mask="url(#hm-${u})" style="mix-blend-mode:${night ? "screen" : "normal"}"><circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${rad.toFixed(1)}" fill="url(#g-${u}-${gi})"/></g>`);
      } else {
        const rad = c.outdoor_glow_radius || 70;
        out.defs.push(`<radialGradient id="g-${u}-${gi}" gradientUnits="userSpaceOnUse" cx="${g.x}" cy="${g.y}" r="${rad}">
          <stop offset="0" stop-color="${col}" stop-opacity="${(a * 0.9).toFixed(3)}"/>
          <stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`);
        out.glow.push(`<circle class="glow" cx="${g.x}" cy="${g.y}" r="${rad}" fill="url(#g-${u}-${gi})"/>`);
      }
    });

    c.rooms.forEach((r, i) => {
      if (r.points.length < 3) return;
      const moving = r.motion.some((id) => isOn(this.st(id)));
      if (moving || (this.edit && this.c.preview_motion)) {
        const pts = r.points.map((v) => v.join(",")).join(" ");
        const col = c.motion_color || "#7fd3ff";
        out.pulses.push(`<g class="pulse"><polygon points="${pts}" fill="${col}" fill-opacity="0.32" stroke="${col}" stroke-width="6" stroke-opacity="0.9" clip-path="url(#cp-${u}-${i})"/></g>`);
      }
      if (r.name && r.show_name !== false && c.show_names !== false) {
        const bb = bbox(r.points);
        const [lx, ly] = r.label || [bb.cx, bb.cy];
        out.labels.push({ x: lx, y: ly, text: r.name });
      }
      // Every room can be tapped (its lights) and held (quick panel), with or without its own entity.
      if (!this.edit && r.points.length > 2) {
        const pts = r.points.map((v) => v.join(",")).join(" ");
        out.hits.push(`<polygon class="room-hit" data-room="${i}" points="${pts}" fill="transparent"/>`);
      }
    });

    // The doorbell rings: the bell and the door next to it pulse.
    if (!this.edit) {
      for (const d of c.devices) {
        if (!doorbellRang(this.hass, d)) continue;
        const col = "#ffcc00";
        out.pulses.push(`<circle class="pulse" cx="${d.x}" cy="${d.y}" r="34" fill="${col}" fill-opacity="0.45"/>`);
        out.pulses.push(`<circle class="ring" cx="${d.x}" cy="${d.y}" r="60" fill="none" stroke="${col}" stroke-width="6"/>`);
        let best = null;
        for (const dr of c.doors) {
          if (dr.type === "window") continue;
          const [x1, y1, x2, y2] = dr.line;
          const dist = Math.hypot((x1 + x2) / 2 - d.x, (y1 + y2) / 2 - d.y);
          if (dist < 160 && (!best || dist < best.dist)) best = { dist, line: dr.line };
        }
        if (best) {
          const [x1, y1, x2, y2] = best.line;
          out.pulses.push(`<line class="pulse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${(c.wall_width || 24) * 0.9}" stroke-linecap="round" pointer-events="none"/>`);
        }
      }
    }

    for (const d of c.devices) {
      const s = this.st(d.entity);
      if (!s) continue;
      const dom = domainOf(d.entity);
      if (!["vacuum", "lawn_mower"].includes(dom) && !d.ring_states) continue;
      const busy = (d.ring_states || BUSY_STATES).includes(s.state);
      const err = ERROR_STATES.includes(s.state);
      if (!busy && !err) continue;
      const col = err ? c.error_color || "#ff3b30" : c.ring_color || "#34c759";
      const tr = this.tracked(d);
      const [dx, dy] = tr ? [tr.x, tr.y] : [d.x, d.y];
      if (tr && tr.trail.length > 1) {
        const pts = tr.trail.map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" ");
        out.pulses.push(`<polyline class="trail" points="${pts}" fill="none" stroke="${col}" stroke-width="6" stroke-opacity="0.45" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`);
      }
      out.pulses.push(`<circle class="pulse" cx="${dx}" cy="${dy}" r="34" fill="${col}" fill-opacity="0.35"/>`);
      out.pulses.push(`<circle class="ring" cx="${dx}" cy="${dy}" r="55" fill="none" stroke="${col}" stroke-width="5"/>`);
    }

    [out.doorBack, out.doorFront] = this.doorsSvg(p);
    if (!this.edit) {
      c.doors.forEach((d, i) => {
        if (!d.sensor && !(d.type === "garage" && d.entity) && !d.cover) return;
        const [x1, y1, x2, y2] = d.line;
        out.hits.push(`<circle class="room-hit" data-door="${i}" cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" r="${Math.max(24, Math.hypot(x2 - x1, y2 - y1) / 2)}" fill="transparent"/>`);
      });
    }
    // Cameras: a soft cone showing what they see (direction, angle and range set per camera).
    c.devices.forEach((d, di) => {
      if (domainOf(d.entity) !== "camera" || d.fov === false) return;
      const dir = ((Number(d.direction) || 0) - 90) * (Math.PI / 180);
      const half = ((Number(d.fov_angle) || 90) / 2) * (Math.PI / 180);
      const R = Number(d.fov_range) || 220;
      const pts = [[d.x, d.y]];
      for (let k = 0; k <= 16; k++) {
        const an = dir - half + (2 * half * k) / 16;
        pts.push([d.x + Math.cos(an) * R, d.y + Math.sin(an) * R]);
      }
      const live = this.st(d.entity) && !["unavailable", "off"].includes(this.st(d.entity).state);
      out.defs.push(`<radialGradient id="fov-${u}-${di}" gradientUnits="userSpaceOnUse" cx="${d.x}" cy="${d.y}" r="${R}">
        <stop offset="0" stop-color="#5ab0ff" stop-opacity="${live ? 0.32 : 0.12}"/><stop offset="0.7" stop-color="#5ab0ff" stop-opacity="${live ? 0.12 : 0.05}"/><stop offset="1" stop-color="#5ab0ff" stop-opacity="0"/></radialGradient>`);
      out.glow.push(`<polygon points="${pts.map((q2) => q2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="url(#fov-${u}-${di})" stroke="#5ab0ff" stroke-opacity="${live ? 0.35 : 0.15}" stroke-width="1.5" stroke-dasharray="6 6" pointer-events="none"/>`);
    });
    return out;
  }

  /** Floor shading in plan coordinates: ambient occlusion along the walls, then cast shadows. */
  depthLayer(P, cast = P.shadows, contact = []) {
    if (this.c.shading === false) return "";
    const u = this.uid;
    return `<g pointer-events="none">
      <g opacity="${P.p.ao}">${P.ao.join("")}</g>
      <g clip-path="url(#cpall-${u})">
        <g opacity="${P.p.cast}" fill="#000" filter="url(#cs-${u})">${cast.join("")}</g>
        <g opacity="${(P.p.cast * 1.6).toFixed(2)}" fill="#000" filter="url(#ct-${u})">${contact.join("")}</g>
      </g></g>`;
  }

  labelSvg(x, y, text, p) {
    return `<text x="${x}" y="${y}" font-family="Helvetica,Arial,sans-serif" font-size="${this.c.label_size || 28}" font-weight="600" fill="${p.text}" text-anchor="middle" dominant-baseline="middle">${esc(text)}</text>`;
  }

  /** 2D walls: the same merged wall pieces as the 3D view, as filled bands drawn over the light. */
  walls2d(p) {
    const t = (this.c.wall_width || 24) * 0.55;
    return this.wallSegments()
      .filter((sg) => sg.kind !== "gap")
      .map((sg) => {
        const [ax, ay] = sg.a;
        const [bx, by] = sg.b;
        const L = Math.hypot(bx - ax, by - ay) || 1;
        const th = sg.thick || t;
        const nx = (-(by - ay) / L) * (th / 2);
        const ny = ((bx - ax) / L) * (th / 2);
        const pts = [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]].map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" ");
        return `<polygon points="${pts}" fill="${sg.kind === "glass" ? p.opening : p.wall}"/>`;
      })
      .join("");
  }

  svg() {
    if (this.is3d) return this.svg3d();
    const [W, H] = this.c.size;
    const P = this.parts();
    const u = this.uid;
    // Pulses only (robot rings go above the walls).
    const roomPulses = P.pulses.filter((x) => x.startsWith('<g class="pulse">'));
    const otherPulses = P.pulses.filter((x) => !x.startsWith('<g class="pulse">'));
    return `<svg class="plan" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <defs>${P.defs.join("")}</defs>
      <g filter="url(#sh-${u})">${P.floor.join("")}</g>
      <g pointer-events="none">${P.rugs.join("")}</g>
      ${this.depthLayer(P)}
      <g pointer-events="none">${P.furniture.join("")}</g>
      <g>${P.glow.join("")}</g>
      <g pointer-events="none">${P.tvlight.join("")}</g>
      <g pointer-events="none">${P.lamps.join("")}</g>
      <g>${roomPulses.join("")}</g>
      <g filter="url(#shw-${u})">${this.walls2d(P.p)}</g>
      ${P.openings}
      ${P.doorFront}
      <g>${otherPulses.join("")}</g>
      <g pointer-events="none">${P.labels.map((l) => this.labelSvg(l.x, l.y, l.text, P.p)).join("")}</g>
      <g>${P.hits.join("")}</g>
      <g>${P.lampHits.join("")}</g>
    </svg>`;
  }

  /* ---------- 3D (oblique "dollhouse" view) ---------- */

  /**
   * The 2D plan seen through a camera straight above its centre: walls and
   * furniture keep their height, so their tops lean out from the middle and
   * the inner sides of the walls show, like a photo taken from the ceiling.
   * Uses the same drawing code as 3D; only the projection differs.
   */
  viewPersp() {
    const [W, H] = this.c.size;
    const o = this.c.view_3d || {};
    const wallH = o.wall_height ?? 70;
    // Centre of the drawn rooms (not of the canvas), so the camera sits over the home.
    const all = this.c.rooms.flatMap((r) => r.points);
    const b = all.length ? bbox(all) : { cx: W / 2, cy: H / 2, w: W, h: H };
    const cx = b.cx;
    const cy = b.cy;
    const D = Math.max(b.w, b.h) * (Number(this.c.perspective_distance) || 1.7);
    const sc = (z) => D / (D - Math.min(z, D * 0.8));
    const proj = (x, y, z = 0) => {
      const k = sc(z);
      return [cx + (x - cx) * k, cy + (y - cy) * k];
    };
    const depth = (x, y) => -Math.hypot(x - cx, y - cy);
    const matrix = (z = 0) => {
      const k = sc(z);
      return `matrix(${k} 0 0 ${k} ${cx * (1 - k)} ${cy * (1 - k)})`;
    };
    const pts = [];
    this.c.rooms.forEach((r) => r.points.forEach(([x, y]) => pts.push(proj(x, y, 0), proj(x, y, wallH))));
    // Things outside the house (cars in the drive, lamps on the outer walls) stay in view.
    this.c.furniture.forEach((f) => {
      const [w, h, spec] = furnitureSize(f);
      furnitureCorners(f, w, h).forEach(([x, y]) => pts.push(proj(x, y, Math.min(spec.z || 0, wallH))));
    });
    this.c.devices.forEach((d) => pts.push(proj(d.x, d.y, 0)));
    if (!pts.length) pts.push([0, 0], [W, H]);
    const m = 40;
    const minX = Math.min(...pts.map((q) => q[0])) - m;
    const minY = Math.min(...pts.map((q) => q[1])) - m;
    const maxX = Math.max(...pts.map((q) => q[0])) + m;
    const maxY = Math.max(...pts.map((q) => q[1])) + m;
    // sin/cos describe the oblique view; here they only steer the fallback light direction.
    return { persp: true, cx, cy, proj, depth, matrix, wallH, sin: 0, cos: 1, s: 1, k: 1, vb: [minX, minY, maxX - minX, maxY - minY] };
  }

  view3d() {
    if (this._v3) return this._v3;
    if (this.opts.persp) return (this._v3 = this.viewPersp());
    const o = this.c.view_3d || {};
    const ang = ((this.opts.angle ?? o.angle ?? 30) * Math.PI) / 180;
    const s = o.tilt ?? 0.58; // vertical squash of the floor
    const k = Math.sqrt(Math.max(0.05, 1 - s * s)); // how much height shows
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const wallH = wallHeight(this.c, false);
    const proj = (x, y, z = 0) => [x * cos - y * sin, (x * sin + y * cos) * s - z * k];
    const depth = (x, y) => x * sin + y * cos;
    const matrix = (z = 0) => `matrix(${cos} ${sin * s} ${-sin} ${cos * s} 0 ${-z * k})`;
    // Bounding box of everything that will be drawn.
    const pts = [];
    this.c.rooms.forEach((r) => r.points.forEach(([x, y]) => pts.push(proj(x, y, 0), proj(x, y, wallH))));
    this.c.furniture.forEach((f) => {
      const [w, h, spec] = furnitureSize(f);
      furnitureCorners(f, w, h).forEach(([x, y]) => pts.push(proj(x, y, spec.z)));
    });
    this.c.devices.forEach((d) => pts.push(proj(d.x, d.y, 0)));
    if (!pts.length) pts.push([0, 0], [this.c.size[0], this.c.size[1]]);
    const m = 50;
    let minX = Math.min(...pts.map((q) => q[0])) - m;
    let minY = Math.min(...pts.map((q) => q[1])) - m;
    let maxX = Math.max(...pts.map((q) => q[0])) + m;
    let maxY = Math.max(...pts.map((q) => q[1])) + m;
    // Turned by the user: keep the card's shape from the default angle and
    // centre the turned house in it, so the card does not jump in height.
    const asp = this.opts.aspect;
    if (asp) {
      const w = maxX - minX;
      const h = maxY - minY;
      if (w / h < asp) {
        const nw = h * asp;
        minX -= (nw - w) / 2;
        maxX = minX + nw;
      } else {
        const nh = w / asp;
        minY -= (nh - h) / 2;
        maxY = minY + nh;
      }
    }
    this._v3 = { proj, depth, matrix, wallH, sin, cos, s, k, vb: [minX, minY, maxX - minX, maxY - minY] };
    return this._v3;
  }

  /** Wall pieces along every room edge, with openings and doors cut out and windows marked. */
  wallSegments(lintels = false) {
    const cut = [
      ...this.c.openings.map((o) => ({ line: o.line, kind: "gap" })),
      ...this.c.doors.map((d) => ({ line: d.line, kind: d.type === "window" ? "glass" : lintels && d.type !== "garage" ? "lintel" : "gap" })),
    ];
    const segs = [];
    const ww = this.c.wall_width || 24;
    const gapTol = ww + 12;
    for (const r of this.c.rooms) {
      const P = r.points;
      for (let i = 0; i < P.length; i++) {
        const [ax, ay] = P[i];
        const [bx, by] = P[(i + 1) % P.length];
        const dx = bx - ax;
        const dy = by - ay;
        const L = Math.hypot(dx, dy);
        if (L < 1) continue;
        const marks = [];
        for (const c of cut) {
          const [x1, y1, x2, y2] = c.line;
          const dist = (x, y) => Math.abs((x - ax) * dy - (y - ay) * dx) / L;
          // Cut the wall it sits in and the neighbouring room's parallel wall next to it.
          if (dist(x1, y1) > gapTol || dist(x2, y2) > gapTol) continue;
          let t1 = ((x1 - ax) * dx + (y1 - ay) * dy) / (L * L);
          let t2 = ((x2 - ax) * dx + (y2 - ay) * dy) / (L * L);
          if (t1 > t2) [t1, t2] = [t2, t1];
          t1 = Math.max(0, t1);
          t2 = Math.min(1, t2);
          if (t2 - t1 > 0.001) marks.push({ t1, t2, kind: c.kind });
        }
        marks.sort((a, b) => a.t1 - b.t1);
        let t = 0;
        const push = (t1, t2, kind) =>
          t2 - t1 > 0.001 && segs.push({ a: [ax + dx * t1, ay + dy * t1], b: [ax + dx * t2, ay + dy * t2], kind });
        for (const mk of marks) {
          if (mk.t1 > t) push(t, mk.t1, "wall");
          if (mk.kind === "glass" || mk.kind === "lintel") push(Math.max(t, mk.t1), mk.t2, mk.kind);
          t = Math.max(t, mk.t2);
        }
        push(t, 1, "wall");
      }
    }
    return this.mergeWalls(segs, gapTol);
  }

  /**
   * Neighbouring rooms each have their own wall, usually a few units apart.
   * In 3D that shows up as two thin walls with a slot between them, so
   * parallel axis-aligned walls that face each other are merged into one
   * solid wall that fills the space between them.
   */
  mergeWalls(segs, maxGap) {
    const t = (this.c.wall_width || 24) * 0.55;
    const out = [];
    const groups = { h: [], v: [] };
    for (const sg of segs) {
      const [ax, ay] = sg.a;
      const [bx, by] = sg.b;
      if (Math.abs(ay - by) < 0.5) groups.h.push({ pos: (ay + by) / 2, lo: Math.min(ax, bx), hi: Math.max(ax, bx), kind: sg.kind, thick: t });
      else if (Math.abs(ax - bx) < 0.5) groups.v.push({ pos: (ax + bx) / 2, lo: Math.min(ay, by), hi: Math.max(ay, by), kind: sg.kind, thick: t });
      else out.push(sg);
    }
    const rest = (it, lo, hi) => {
      const r = [];
      if (lo - it.lo > 1) r.push({ ...it, hi: lo });
      if (it.hi - hi > 1) r.push({ ...it, lo: hi });
      return r;
    };
    for (const key of ["h", "v"]) {
      let items = groups[key];
      for (let guard = 0; guard < 500; guard++) {
        let found = null;
        for (let i = 0; i < items.length && !found; i++) {
          for (let j = i + 1; j < items.length && !found; j++) {
            const A = items[i];
            const B = items[j];
            const lo = Math.max(A.lo, B.lo);
            const hi = Math.min(A.hi, B.hi);
            if (hi - lo <= 1) continue;
            const gap = Math.abs(A.pos - B.pos);
            if (gap <= 0.5 && A.kind === B.kind) found = { i, j, merged: { ...A, lo: Math.min(A.lo, B.lo), hi: Math.max(A.hi, B.hi) }, union: true };
            else if (gap > 0.5 && gap <= maxGap && A.thick === t && B.thick === t) {
              // Fill from the outer face of one wall to the outer face of the other.
              const top = Math.min(A.pos, B.pos) - t / 2;
              const bot = Math.max(A.pos, B.pos) + t / 2;
              // A door only goes through when both walls have it (else the wall stays, as before).
              const kind = A.kind === "glass" || B.kind === "glass" ? "glass" : A.kind === "lintel" && B.kind === "lintel" ? "lintel" : "wall";
              found = { i, j, merged: { pos: (top + bot) / 2, lo, hi, kind, thick: bot - top }, lo, hi };
            }
          }
        }
        if (!found) break;
        const { i, j, merged } = found;
        const A = items[i];
        const B = items[j];
        const next = items.filter((_, k) => k !== i && k !== j);
        if (!found.union) next.push(...rest(A, found.lo, found.hi), ...rest(B, found.lo, found.hi));
        next.push(merged);
        items = next;
      }
      groups[key] = items;
    }
    // Close corners and T-junctions: stretch each wall end into the wall it meets.
    for (const [key, other] of [["h", "v"], ["v", "h"]]) {
      const ext = groups[key].map((A) => {
        let lo = A.lo;
        let hi = A.hi;
        for (const B of groups[other]) {
          const reach = B.thick / 2 + A.thick / 2 + 4;
          if (A.pos < B.lo - reach || A.pos > B.hi + reach) continue;
          if (Math.abs(B.pos - A.lo) <= reach) lo = Math.min(lo, B.pos - B.thick / 2);
          if (Math.abs(B.pos - A.hi) <= reach) hi = Math.max(hi, B.pos + B.thick / 2);
        }
        return { ...A, lo, hi };
      });
      groups[key + "x"] = ext;
    }
    for (const key of ["h", "v"]) {
      for (const it of groups[key + "x"]) {
        const a = key === "h" ? [it.lo, it.pos] : [it.pos, it.lo];
        const b = key === "h" ? [it.hi, it.pos] : [it.pos, it.hi];
        out.push({ a, b, kind: it.kind, thick: it.thick });
      }
    }
    return out;
  }

  /** A box (prism) from a 2D footprint, between z0 and z1; returns visible faces. */
  prism(corners, z0, z1, colors, opts = {}) {
    const v = this.view3d();
    const faces = [];
    const n = corners.length;
    // Signed area tells the winding so outward normals point the right way.
    let area = 0;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = corners[i];
      const [x2, y2] = corners[(i + 1) % n];
      area += x1 * y2 - x2 * y1;
    }
    const sgn = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = corners[i];
      const [x2, y2] = corners[(i + 1) % n];
      const nx = (y2 - y1) * sgn;
      const ny = -(x2 - x1) * sgn;
      // Towards the viewer when > 0. From straight above, a side shows when it faces the middle.
      const facing = v.persp ? nx * (v.cx - (x1 + x2) / 2) + ny * (v.cy - (y1 + y2) / 2) : nx * v.sin + ny * v.cos;
      if (facing <= 0) continue;
      const lit = v.persp ? nx + ny * 0.6 < 0 : nx * v.cos - ny * v.sin < 0; // left-facing sides catch the light
      const q = [v.proj(x1, y1, z0), v.proj(x2, y2, z0), v.proj(x2, y2, z1), v.proj(x1, y1, z1)];
      const qp = q.map((c) => c.map((n2) => n2.toFixed(1)).join(",")).join(" ");
      faces.push(`<polygon points="${qp}" fill="${lit ? colors.side : colors.side2}" ${opts.sideExtra || ""} stroke="${colors.edge || "none"}" stroke-width="1"/>`);
      if (colors.tex) faces.push(`<polygon points="${qp}" fill="url(#tx-${this.uid}-${colors.tex})" pointer-events="none"/>`);
      // Height shading: a touch of light at the top edge, darker where the side meets the floor.
      if (this.c.shading !== false && !opts.flat && z1 - z0 > 8) faces.push(`<polygon points="${qp}" fill="url(#sd-${this.uid})" ${opts.sideExtra || ""}/>`);
      if (!opts.noLight) faces.push(this.sideLight(qp, x1, y1, x2, y2, nx, ny, z0, z1, opts.wall ? 1.7 : 1));
    }
    if (!opts.noTop) {
      const top = corners.map(([x, y]) => v.proj(x, y, z1));
      const tp = top.map((c) => c.map((n2) => n2.toFixed(1)).join(",")).join(" ");
      faces.push(`<polygon points="${tp}" fill="${colors.top}" ${opts.topExtra || ""} stroke="${colors.edge || "none"}" stroke-width="1"/>`);
      if (colors.tex) faces.push(`<polygon points="${tp}" fill="url(#tx-${this.uid}-${colors.tex})" pointer-events="none"/>`);
      if (!opts.noLight) faces.push(this.topLight(corners, z1));
    }
    return faces.join("");
  }

  /**
   * A solid whose bottom outline (at z0) narrows or widens to a top outline (at z1),
   * e.g. a car's glasshouse. Both outlines have the same number of corners.
   */
  loft(bot, top, z0, z1, colors, opts = {}) {
    const v = this.view3d();
    const n = bot.length;
    let area = 0;
    for (let i = 0; i < n; i++) area += bot[i][0] * bot[(i + 1) % n][1] - bot[(i + 1) % n][0] * bot[i][1];
    const sgn = area > 0 ? 1 : -1;
    const faces = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      // The face's direction from the middle of its bottom and top edges.
      const x1 = (bot[i][0] + top[i][0]) / 2;
      const y1 = (bot[i][1] + top[i][1]) / 2;
      const x2 = (bot[j][0] + top[j][0]) / 2;
      const y2 = (bot[j][1] + top[j][1]) / 2;
      const nx = (y2 - y1) * sgn;
      const ny = -(x2 - x1) * sgn;
      const facing = v.persp ? nx * (v.cx - (x1 + x2) / 2) + ny * (v.cy - (y1 + y2) / 2) : nx * v.sin + ny * v.cos;
      if (facing <= 0) continue;
      const lit = v.persp ? nx + ny * 0.6 < 0 : nx * v.cos - ny * v.sin < 0;
      const q = [v.proj(bot[i][0], bot[i][1], z0), v.proj(bot[j][0], bot[j][1], z0), v.proj(top[j][0], top[j][1], z1), v.proj(top[i][0], top[i][1], z1)];
      faces.push(`<polygon points="${q.map((c2) => c2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="${lit ? colors.side : colors.side2}" stroke="${colors.side2}" stroke-width="0.6"/>`);
    }
    if (!opts.noTop) faces.push(`<polygon points="${top.map(([x, y]) => v.proj(x, y, z1).map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="${colors.top}"/>`);
    return faces.join("");
  }

  /**
   * Real light in 3D. The lamps that glow on the floor also light the walls and
   * furniture of their own room: a side facing a lamp gets a pool of the lamp's
   * colour, strongest where it is closest and highest up (ceiling lights), and
   * falling off with distance and the angle to the lamp. Light never passes
   * through a wall into the next room. Filled in by svg3d (this._lamps).
   */
  sideLight(qp, x1, y1, x2, y2, nx, ny, z0, z1, reach = 1) {
    const lamps = this._lamps;
    if (!lamps || !lamps.length) return "";
    const v = this.view3d();
    const nl = Math.hypot(nx, ny) || 1;
    const ux = nx / nl;
    const uy = ny / nl;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const room = this.roomOf(mx + ux * 9, my + uy * 9);
    if (!room) return "";
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L2 = dx * dx + dy * dy || 1;
    let out = "";
    for (const g of lamps) {
      if (g.room !== room) continue;
      const t = Math.max(0, Math.min(1, ((g.x - x1) * dx + (g.y - y1) * dy) / L2));
      const cx = x1 + dx * t;
      const cy = y1 + dy * t;
      const d = Math.hypot(g.x - cx, g.y - cy);
      // Walls catch a lamp's light from further away than furniture does.
      const R = g.rad * reach;
      if (d > R) continue;
      const toward = ((g.x - cx) * ux + (g.y - cy) * uy) / (d || 1);
      if (d > 1 && toward <= 0) continue;
      const I = g.a * Math.pow(1 - d / R, reach > 1 ? 1.3 : 1.6) * (0.35 + 0.65 * (d > 1 ? toward : 1)) * this._lightGain;
      if (I < 0.02) continue;
      const id = `lf-${this.uid}-${this._lightDefs.length}`;
      // The brightest part of the face is level with the lamp (or at its top edge if the lamp is higher).
      const zl = g.z ? Math.max(z0, Math.min(z1, g.z * 0.8)) : z0 + (z1 - z0) * 0.72;
      const [sx, sy] = v.proj(cx, cy, zl);
      const r = Math.max(30, R * 0.65);
      this._lightDefs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(1)}">
        <stop offset="0" stop-color="${g.col}" stop-opacity="${Math.min(0.9, I).toFixed(3)}"/>
        <stop offset="0.6" stop-color="${g.col}" stop-opacity="${Math.min(0.9, I * 0.35).toFixed(3)}"/>
        <stop offset="1" stop-color="${g.col}" stop-opacity="0"/></radialGradient>`);
      out += `<polygon points="${qp}" fill="url(#${id})" style="mix-blend-mode:${this._lightBlend}" pointer-events="none"/>`;
    }
    return out;
  }

  /** The floor glow of the room's lamps, laid over a top surface at its own height. */
  topLight(corners, z) {
    const lamps = this._lamps;
    if (!lamps || !lamps.length) return "";
    const n = corners.length;
    const cx = corners.reduce((a, c) => a + c[0], 0) / n;
    const cy = corners.reduce((a, c) => a + c[1], 0) / n;
    const room = this.roomOf(cx, cy);
    if (!room) return "";
    const pts = corners.map((c) => c.map((n2) => n2.toFixed(1)).join(",")).join(" ");
    const v = this.view3d();
    let out = "";
    for (const g of lamps) {
      if (g.room !== room || Math.hypot(g.x - cx, g.y - cy) > g.rad * 1.1) continue;
      out += `<polygon points="${pts}" fill="url(#g-${this.uid}-${g.gi})" opacity="${(0.75 * this._lightGain).toFixed(2)}" style="mix-blend-mode:${this._lightBlend}" pointer-events="none"/>`;
    }
    return out ? `<g transform="${v.matrix(z)}">${out}</g>` : "";
  }

  /**
   * The sun as seen in the plan, from sun.sun (azimuth, elevation) and the
   * card's `north` (the plan direction of north, degrees clockwise from up).
   * Returns null at night, with the sun down or without sun.sun.
   */
  sunInfo() {
    if (this.mode() !== "day" || this.c.sun === false) return null;
    const s = this.st("sun.sun");
    const az = s && Number(s.attributes.azimuth);
    const el = s && Number(s.attributes.elevation);
    if (!s || isNaN(az) || isNaN(el) || el <= 1) return null;
    // The azimuth is measured clockwise from north, and north itself points
    // `north` degrees clockwise from up on the plan, so the two add up.
    const th = ((az + (Number(this.c.north) || 0)) * Math.PI) / 180;
    const toSun = [Math.sin(th), -Math.cos(th)];
    const len = Math.max(0.3, Math.min(1.6, 1 / Math.tan((el * Math.PI) / 180)));
    return { toSun, el, dir: [-toSun[0] * len, -toSun[1] * len] };
  }

  /**
   * Back-to-front order for the 3D boxes (walls and furniture). Sorting by the
   * centre point alone breaks for long walls: a wall along the whole front of
   * the house has its centre "behind" a cupboard near one end, so the cupboard
   * was painted over the wall. Instead every pair whose shadows can overlap on
   * screen is compared with a separating-axis test on the floor footprints:
   * the box on the viewer's side of the separating line goes last. The result
   * is a topological sort, with centre depth only as a tie-break.
   */
  /**
   * Paint order seen from straight above the centre. For two boxes split by a
   * line on the floor, the one on the camera's side of that line is in front.
   * Boxes whose screen outlines cannot overlap get no order.
   */
  paintOrderPersp(items) {
    const v = this.view3d();
    const n = items.length;
    const C = [v.cx, v.cy];
    const proj1 = (pts, [ax, ay]) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (const [x, y] of pts) {
        const d = x * ax + y * ay;
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      return [lo, hi];
    };
    const info = items.map((it) => {
      const f = it.foot || [];
      const zt = it.z ?? v.wallH;
      const sp = [];
      for (const [x, y] of f) sp.push(v.proj(x, y, 0), v.proj(x, y, zt));
      const xs = sp.map((p) => p[0]);
      const ys = sp.map((p) => p[1]);
      const ax = [];
      for (let i = 0; i < f.length; i++) {
        const [x1, y1] = f[i];
        const [x2, y2] = f[(i + 1) % f.length];
        const L = Math.hypot(x2 - x1, y2 - y1);
        if (L > 1e-6) ax.push([-(y2 - y1) / L, (x2 - x1) / L]);
      }
      const c = f.length ? [f.reduce((a, p) => a + p[0], 0) / f.length, f.reduce((a, p) => a + p[1], 0) / f.length] : C;
      return { f, ax, c, box: sp.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null };
    });
    const front = (A, B) => {
      if (!A.box || !B.box) return 0;
      if (A.box[2] <= B.box[0] + 0.5 || B.box[2] <= A.box[0] + 0.5 || A.box[3] <= B.box[1] + 0.5 || B.box[3] <= A.box[1] + 0.5) return 0;
      for (const ax of [...A.ax, ...B.ax]) {
        const [alo, ahi] = proj1(A.f, ax);
        const [blo, bhi] = proj1(B.f, ax);
        if (Math.min(ahi, bhi) - Math.max(alo, blo) <= 0.01) {
          const aPlus = alo >= bhi - 0.01;
          const sep = aPlus ? (alo + bhi) / 2 : (ahi + blo) / 2;
          const cam = C[0] * ax[0] + C[1] * ax[1];
          if (Math.abs(cam - sep) < 0.01) return 0;
          return aPlus === cam > sep ? 1 : -1;
        }
      }
      // Overlapping footprints: the one nearer the middle goes in front.
      const da = Math.hypot(A.c[0] - C[0], A.c[1] - C[1]);
      const db = Math.hypot(B.c[0] - C[0], B.c[1] - C[1]);
      return Math.abs(da - db) < 0.01 ? 0 : da < db ? 1 : -1;
    };
    const after = items.map(() => []);
    const indeg = new Array(n).fill(0);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const r = front(info[i], info[j]);
        if (r > 0) { after[j].push(i); indeg[i]++; }
        else if (r < 0) { after[i].push(j); indeg[j]++; }
      }
    const done = new Array(n).fill(false);
    const out = [];
    for (let k = 0; k < n; k++) {
      let pick = -1;
      for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (pick < 0 || items[i].d < items[pick].d)) pick = i;
      if (pick < 0) for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || items[i].d < items[pick].d)) pick = i;
      done[pick] = true;
      out.push(items[pick]);
      for (const m of after[pick]) indeg[m]--;
    }
    return out;
  }

  paintOrder(items) {
    const v = this.view3d();
    const vd = [v.sin, v.cos]; // plan direction towards the viewer
    const s0 = v.s;
    const k0 = v.k;
    const pd = [v.cos, -v.sin]; // plan direction of screen x
    const n = items.length;
    const proj = (pts, [ax, ay]) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (const [x, y] of pts) {
        const d = x * ax + y * ay;
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      return [lo, hi];
    };
    const axes = (pts) => {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        const L = Math.hypot(x2 - x1, y2 - y1);
        if (L > 1e-6) out.push([-(y2 - y1) / L, (x2 - x1) / L]);
      }
      return out;
    };
    if (v.persp) return this.paintOrderPersp(items);
    const info = items.map((it) => {
      const f = it.foot || [];
      const cx = f.reduce((a, p) => a + p[0], 0) / (f.length || 1);
      const cy = f.reduce((a, p) => a + p[1], 0) / (f.length || 1);
      // Screen-vertical extent of the whole box (floor to its top), so pieces
      // that are only level with each other on screen get no order at all.
      const zt = it.z ?? v.wallH;
      const sy = f.length ? proj(f, vd).map((d, k) => d * s0 - (k ? 0 : zt) * k0) : [0, 0];
      return { f, c: [cx, cy], ax: axes(f), sx: proj(f, pd), sy };
    });
    // front(i, j): +1 if i must be painted after j, -1 if before, 0 if independent.
    const front = (A, B) => {
      // Shadows side by side on screen: they cannot cover each other.
      if (A.sx[1] <= B.sx[0] + 0.5 || B.sx[1] <= A.sx[0] + 0.5) return 0;
      if (A.sy[1] <= B.sy[0] + 0.5 || B.sy[1] <= A.sy[0] + 0.5) return 0;
      let best = null;
      let shifted = null;
      for (const ax of [...A.ax, ...B.ax]) {
        const along = ax[0] * vd[0] + ax[1] * vd[1];
        if (Math.abs(along) < 1e-4) continue;
        const [alo, ahi] = proj(A.f, ax);
        const [blo, bhi] = proj(B.f, ax);
        const pen = Math.min(ahi, bhi) - Math.max(alo, blo);
        if (pen <= 0.01) {
          // Separated: A sits on the +ax side when alo >= bhi.
          const aPlus = alo >= bhi - 0.01;
          return (aPlus ? 1 : -1) * Math.sign(along);
        }
        // Touching/overlapping footprints (wall corners, furniture pushed into a wall).
        // Prefer an axis along which one box is clearly shifted past the other
        // (both its ends further along): at an L-shaped wall corner the short
        // wall sticks out of the long one, and that decides it. Comparing
        // centres alone could go either way there and form a cycle.
        const dlo = alo - blo;
        const dhi = ahi - bhi;
        if ((dlo >= -0.01 && dhi >= -0.01) || (dlo <= 0.01 && dhi <= 0.01)) {
          const shift = (dlo + dhi) / 2;
          // Weighted by how much that axis points at the viewer: when the house is
          // turned, the axis the viewer looks along decides, not the longest overhang.
          const score = Math.abs(shift * along);
          if (Math.abs(shift) > 0.5 && (!shifted || score > shifted.score)) shifted = { shift, along, score };
        }
        if (!best || pen < best.pen) best = { pen, ax, along };
      }
      if (shifted) return Math.sign(shifted.shift) * Math.sign(shifted.along);
      if (!best) return 0;
      const ca = A.c[0] * best.ax[0] + A.c[1] * best.ax[1];
      const cb = B.c[0] * best.ax[0] + B.c[1] * best.ax[1];
      if (Math.abs(ca - cb) < 0.01) return 0;
      return (ca > cb ? 1 : -1) * Math.sign(best.along);
    };
    const after = items.map(() => []); // after[j] = items that must come after j
    const indeg = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      if (!info[i].f.length) continue;
      for (let j = i + 1; j < n; j++) {
        if (!info[j].f.length) continue;
        const r = front(info[i], info[j]);
        if (r > 0) { after[j].push(i); indeg[i]++; }
        else if (r < 0) { after[i].push(j); indeg[j]++; }
      }
    }
    // Kahn's algorithm, always taking the ready item furthest back; if a cycle
    // remains (should not happen), fall back to the furthest-back item left.
    const done = new Array(n).fill(false);
    const out = [];
    for (let k = 0; k < n; k++) {
      let pick = -1;
      for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (pick < 0 || items[i].d < items[pick].d)) pick = i;
      if (pick < 0) for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || items[i].d < items[pick].d)) pick = i;
      done[pick] = true;
      out.push(items[pick]);
      for (const m of after[pick]) indeg[m]--;
    }
    return out;
  }

  /**
   * One piece of furniture built from several boxes (seat, back, legs...).
   * Boxes whose footprints overlap are stacked, so the lower one is drawn first;
   * the others are drawn back to front.
   */
  partsSvg(f, w, h, parts, q) {
    const v = this.view3d();
    const box = parts.map((p) => {
      const corners = [[p[0], p[1]], [p[2], p[1]], [p[2], p[3]], [p[0], p[3]]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const mid = furnitureLocalToWorld(f, w, h, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2);
      return { p, corners, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], d: v.depth(mid[0], mid[1]) };
    });
    // Screen footprint of each box (all eight corners), so only boxes that
    // can actually cover each other on screen get an order between them.
    box.forEach((bx) => {
      const sx = [];
      const sy = [];
      for (const [x, y] of bx.corners)
        for (const z of [bx.p[4], bx.p[5]]) {
          const [px, py] = v.proj(x, y, z);
          sx.push(px);
          sy.push(py);
        }
      bx.sx = [Math.min(...sx), Math.max(...sx)];
      bx.sy = [Math.min(...sy), Math.max(...sy)];
    });
    const E = 0.01;
    // before(a, b): a must be drawn before b. The boxes are axis-aligned and do
    // not interpenetrate, so a plane along x, y or z separates them. Whichever
    // separating plane is used, the box on the viewer's side of it is in front
    // whenever the two overlap on screen, so this is consistent and acyclic in
    // practice (the old mix of "stacked" and centre rules could form cycles,
    // which put the back chairs on top of the dining table).
    const before = (a, b) => {
      if (a.sx[1] <= b.sx[0] + 0.5 || b.sx[1] <= a.sx[0] + 0.5) return false;
      if (a.sy[1] <= b.sy[0] + 0.5 || b.sy[1] <= a.sy[0] + 0.5) return false;
      // Below: the viewer looks down, so the lower box is further away.
      if (a.p[5] <= b.p[4] + E) return true;
      if (b.p[5] <= a.p[4] + E) return false;
      // Side by side on the floor: the one further from the viewer first.
      if (v.persp) {
        // The camera is above (cx, cy): the box on the camera's side of the gap is in front.
        if (a.bb[2] <= b.bb[0] + E) return v.cx > (a.bb[2] + b.bb[0]) / 2;
        if (b.bb[2] <= a.bb[0] + E) return v.cx < (b.bb[2] + a.bb[0]) / 2;
        if (a.bb[3] <= b.bb[1] + E) return v.cy > (a.bb[3] + b.bb[1]) / 2;
        if (b.bb[3] <= a.bb[1] + E) return v.cy < (b.bb[3] + a.bb[1]) / 2;
        return a.d < b.d;
      }
      if (Math.abs(v.sin) > 1e-3) {
        if (a.bb[2] <= b.bb[0] + E) return v.sin > 0;
        if (b.bb[2] <= a.bb[0] + E) return v.sin < 0;
      }
      if (Math.abs(v.cos) > 1e-3) {
        if (a.bb[3] <= b.bb[1] + E) return v.cos > 0;
        if (b.bb[3] <= a.bb[1] + E) return v.cos < 0;
      }
      return a.d < b.d;
    };
    const n = box.length;
    const indeg = new Array(n).fill(0);
    const nxt = box.map(() => []);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (i !== j && before(box[i], box[j]) && !before(box[j], box[i])) {
          nxt[i].push(j);
          indeg[j]++;
        }
    const order = [];
    const ready = box.map((_, i) => i).filter((i) => !indeg[i]);
    while (ready.length) {
      ready.sort((a, b) => box[a].d - box[b].d);
      const i = ready.shift();
      order.push(i);
      for (const j of nxt[i]) if (!--indeg[j]) ready.push(j);
    }
    for (let i = 0; i < n; i++) if (!order.includes(i)) order.push(i);
    return order
      .map((i) => {
        const col = partColors(box[i].p[6], q);
        // Glass lets the room show through.
        const o = col.glass ? { sideExtra: 'fill-opacity="0.35"', topExtra: 'fill-opacity="0.45"', flat: true, noLight: true } : {};
        return this.prism(box[i].corners, box[i].p[4], box[i].p[5], col, o);
      })
      .join("");
  }

  /**
   * Stairs going down: an opening in the floor with the steps sinking into it.
   * Everything below the floor is clipped to the opening, so the floor in
   * front of it hides the near side, like looking down a real stairwell.
   */
  pit3d(f, w, h, spec, q, pits, defs, items) {
    const v = this.view3d();
    const u = this.uid;
    const D = Number(f.depth) || spec.depth || 110;
    const n = Math.max(3, Math.round(h / 22));
    const W = (lx, ly) => furnitureLocalToWorld(f, w, h, lx, ly);
    const P2 = (pts) => pts.map((c) => c.map((n2) => n2.toFixed(1)).join(",")).join(" ");
    const id = `pit-${u}-${this.c.furniture.indexOf(f)}`;
    const open = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => W(x, y));
    defs.push(`<clipPath id="${id}"><polygon points="${P2(open.map(([x, y]) => v.proj(x, y, 0)))}"/></clipPath>`);
    const dark = this.mode() === "night" ? 0.55 : 0.42;
    const out = [];
    // Shaft walls, far ones first.
    const edges = open.map((a, i) => [a, open[(i + 1) % 4]]).sort((A, B) => v.depth(...A[0]) + v.depth(...A[1]) - v.depth(...B[0]) - v.depth(...B[1]));
    out.push(`<polygon points="${P2(open.map(([x, y]) => v.proj(x, y, -D)))}" fill="${q.side2}"/>`);
    for (const [a, b] of edges) {
      const quad = [v.proj(a[0], a[1], 0), v.proj(b[0], b[1], 0), v.proj(b[0], b[1], -D), v.proj(a[0], a[1], -D)];
      out.push(`<polygon points="${P2(quad)}" fill="${q.side}" stroke="${q.line}" stroke-width="1"/><polygon points="${P2(quad)}" fill="#000" fill-opacity="${dark}"/>`);
    }
    // Steps: the first one is one riser below the floor at y = 0.
    const steps = [];
    for (let i = 0; i < n; i++) {
      const y1 = (h / n) * i;
      const y2 = (h / n) * (i + 1);
      const top = -(D / n) * (i + 1) + D / n / 2;
      const pts = [[0, y1], [w, y1], [w, y2], [0, y2]].map(([x, y]) => W(x, y));
      const mid = W(w / 2, (y1 + y2) / 2);
      const shade = `<polygon points="${P2(pts.map(([x, y]) => v.proj(x, y, top)))}" fill="#000" fill-opacity="${((dark * i) / (n - 1)).toFixed(3)}"/>`;
      steps.push({ d: v.depth(...mid), svg: this.prism(pts, -D, top, { top: q.soft, side: q.side, side2: q.side2, edge: q.line }, { flat: true }) + shade });
    }
    steps.sort((a, b) => a.d - b.d);
    out.push(...steps.map((st) => st.svg));
    pits.push(`<g clip-path="url(#${id})">${out.join("")}</g><polygon points="${P2(open.map(([x, y]) => v.proj(x, y, 0)))}" fill="none" stroke="${q.line}" stroke-width="1.5"/>`);
    // Glass railing on the two long sides and the far end.
    if (f.railing !== false) {
      const r = 3;
      const glass = { top: q.metal, side: q.metal, side2: q.metal, edge: q.line };
      const rails = [[[0, 0], [r, h]], [[w - r, 0], [w, h]], [[0, h - r], [w, h]]];
      for (const [[x1, y1], [x2, y2]] of rails) {
        const foot = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(([x, y]) => W(x, y));
        const c = W((x1 + x2) / 2, (y1 + y2) / 2);
        items.push({ d: v.depth(...c), foot, z: spec.z, svg: this.prism(foot, 0, spec.z, glass, { flat: true, sideExtra: 'fill-opacity="0.4"' }) });
      }
    }
  }

  /**
   * Sunlight through a window onto the floor: the window opening, from sill to
   * top, cast along the sun's direction into the room it faces, by day only
   * and only when the sun is on the outside of that wall.
   */
  sunPatch(s, th, sun, sd) {
    const [ax, ay] = s.a;
    const [bx, by] = s.b;
    const L = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / L;
    const ny = (bx - ax) / L;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const off = (s.thick || th) / 2 + 6;
    const inA = this.roomOf(mx + nx * off, my + ny * off);
    const inB = this.roomOf(mx - nx * off, my - ny * off);
    if (!!inA === !!inB) return ""; // inside wall or no room: no outside to shine from
    const sign = inA ? 1 : -1;
    const room = inA || inB;
    const ix = nx * sign;
    const iy = ny * sign;
    if (sun.toSun[0] * ix + sun.toSun[1] * iy >= 0) return ""; // the sun is on the room's side
    const v = this.view3d();
    const zs = this.fullWindow(s) ? 0 : v.wallH * 0.32;
    let zt = v.wallH * 0.92;
    // A blind on this window: a roller blind shortens the patch from the window top, slats dim it.
    const win = this.c.doors.find((d) => {
      if (d.type !== "window" || !d.cover) return false;
      const [x1, y1, x2, y2] = d.line;
      const dl = Math.hypot(x2 - x1, y2 - y1) || 1;
      const dist = Math.abs((mx - x1) * (y2 - y1) - (my - y1) * (x2 - x1)) / dl;
      const tt = ((mx - x1) * (x2 - x1) + (my - y1) * (y2 - y1)) / (dl * dl);
      return dist < (this.c.wall_width || 24) && tt > -0.05 && tt < 1.05;
    });
    let dim = 1;
    if (win) {
      const ci = coverInfo(this.st(win.cover));
      if (win.blind === "venetian") dim = 1 - this.blindBlock(win);
      else zt = zt - ci.closed * (zt - zs);
      if (zt - zs < 1 || dim < 0.04) return "";
    }
    const h = (s.thick || th) / 2;
    const a = [ax + ix * h, ay + iy * h];
    const b = [bx + ix * h, by + iy * h];
    const at = (p, z) => [p[0] + sd[0] * z, p[1] + sd[1] * z];
    const quad = [at(a, zs), at(b, zs), at(b, zt), at(a, zt)].map((c) => c.map((n2) => n2.toFixed(1)).join(",")).join(" ");
    const ri = this.c.rooms.indexOf(room);
    const op = Math.min(0.75, 0.4 + Math.sin((sun.el * Math.PI) / 180) * 0.6) * dim;
    return `<polygon points="${quad}" clip-path="url(#cp-${this.uid}-${ri})" fill="#ffd46e" fill-opacity="${op.toFixed(2)}"/>`;
  }

  /**
   * A potted plant: a tapered pot, then clusters of leaves as soft round
   * blobs at several heights, darker underneath and lit on top.
   */
  plant3d(f, w, h, z, q) {
    const v = this.view3d();
    const cx = f.x + w / 2;
    const cy = f.y + h / 2;
    const r = Math.min(w, h) / 2;
    const pr = r * 0.62;
    const pot = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pot.push([cx + Math.cos(a) * pr, cy + Math.sin(a) * pr]);
    }
    let svg = this.prism(pot, 0, z * 0.32, partColors("pot", q), { noLight: true });
    const rnd = seeded(Math.round(f.x * 31 + f.y * 17) || 3);
    const blobs = [];
    const N = 16;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      const a = rnd() * Math.PI * 2;
      // Widest a little above the pot, narrowing to the top.
      const d = rnd() * r * (0.85 - 0.5 * k);
      const zz = z * (0.36 + 0.64 * k);
      blobs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, z: zz, rr: r * (0.62 - 0.3 * k) * (0.85 + rnd() * 0.3), c: [q.leaf2, q.leaf, q.leaf3][i % 3] });
    }
    blobs.sort((a2, b2) => a2.z - b2.z || v.depth(a2.x, a2.y) - v.depth(b2.x, b2.y));
    for (const b2 of blobs) {
      const [sx, sy] = v.proj(b2.x, b2.y, b2.z);
      svg += `<ellipse cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" rx="${b2.rr.toFixed(1)}" ry="${(b2.rr * 0.8).toFixed(1)}" fill="${b2.c}"/>`;
      svg += `<ellipse cx="${(sx - b2.rr * 0.2).toFixed(1)}" cy="${(sy - b2.rr * 0.25).toFixed(1)}" rx="${(b2.rr * 0.55).toFixed(1)}" ry="${(b2.rr * 0.35).toFixed(1)}" fill="#fff" fill-opacity="${this.mode() === "night" ? 0.04 : 0.14}"/>`;
    }
    return svg;
  }

  svg3d() {
    const v = this.view3d();
    const P = this.parts();
    const u = this.uid;
    const night = this.mode() === "night";
    const c3 = this.c;
    const wallCol = night
      ? { top: "#7c746b", side: "#57514a", side2: "#4a4540", edge: "#3b3733" }
      : { top: "#ffffff", side: "#dfe4ee", side2: "#c9d0de", edge: "#b8c0cf" };
    const glassCol = { top: night ? "#6f8796" : "#cfe6f8", side: night ? "#3f5868" : "#9cc9ee", side2: night ? "#364d5c" : "#86b9e3", edge: "none" };
    const t = (this.c.wall_width || 24) * 0.55;
    const items = [];
    // Hanging, ceiling and table lamps are above the furniture and walls around
    // them: drawn after everything else, lowest first, so a bed never covers them.
    const overhead = [];
    const cast = [];
    const contact = [];
    const pits = [];
    const pitDefs = [];
    // Lamps that light walls and furniture (same radius and strength as the floor glow).
    const gs = c3.glow_strength === undefined ? 1 : Number(c3.glow_strength);
    // A wide blur for light cones, so they read as light in the air, not as a funnel.
    this._lightDefs = [`<filter id="cb-${this.uid}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${v.persp ? 4.5 : 3.5}"/></filter>`];
    this._lightGain = night ? 1 : 0.55;
    this._lightBlend = night ? "screen" : "normal";
    this._lamps = c3.light_3d === false ? [] : this.glowSources().map((g, gi) => {
      if (!g.room) return null;
      const bb = bbox(g.room.points);
      const [r0, g0, b0] = g.rgb;
      const pool = (c3.glow_radius || 95) * (0.6 + 0.6 * g.level) * (g.radK || 1);
      return { ...g, gi, col: `rgb(${r0},${g0},${b0})`, rad: pool * 1.2, a: Math.min(0.95, 0.3 + 0.65 * g.level) * gs };
    }).filter(Boolean);
    // Shadows follow the real sun by day; otherwise light from the upper left of the screen.
    const sun = this.sunInfo();
    const sd = sun ? sun.dir : v.persp ? [0.32, 0.42] : [v.cos * 0.5 + v.sin * 0.22, -v.sin * 0.5 + v.cos * 0.22];
    const sunPatches = [];
    const shadowOf = (foot, z) => {
      const pts = [...foot, ...foot.map(([x, y]) => [x + sd[0] * z, y + sd[1] * z])];
      return `<polygon points="${hull(pts).map((c) => c.map((n2) => n2.toFixed(1)).join(",")).join(" ")}"/>`;
    };

    // Full-height walls: windows and doors stop at a normal height with wall above them.
    const full = (this.c.view_3d || {}).walls === "full" && !v.persp;
    const fullH = fullWallHeight(this.c);
    for (const s of this.wallSegments(full)) {
      if (s.kind === "gap") continue;
      const [ax, ay] = s.a;
      const [bx, by] = s.b;
      const L = Math.hypot(bx - ax, by - ay);
      const th = s.thick || t;
      const nx = (-(by - ay) / L) * (th / 2);
      const ny = ((bx - ax) / L) * (th / 2);
      const foot = [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]];
      let svg;
      if (s.kind === "lintel") {
        // Above a door: wall from the top of the door frame (about 2.1 m) to the ceiling.
        const top = Math.min(v.wallH, fullH * 0.84);
        svg = v.wallH - top > 1 ? this.prism(foot, top, v.wallH, wallCol, { wall: true }) : "";
        if (!svg) continue;
      } else if (s.kind === "glass") {
        // Floor-to-ceiling windows have no sill; with full walls an ordinary window
        // runs from about 0.9 m to 2.15 m, with wall above it.
        const fw = this.fullWindow(s);
        const sill = fw ? 0 : full ? fullH * 0.36 : v.wallH * 0.32;
        const top = full && !fw ? Math.min(v.wallH, fullH * 0.86) : v.wallH;
        svg = this.prism(foot, 0, sill, wallCol) + this.prism(foot, sill, top, glassCol, { sideExtra: 'fill-opacity="0.45"', topExtra: 'fill-opacity="0.6"' })
          + (v.wallH - top > 1 ? this.prism(foot, top, v.wallH, wallCol, { wall: true }) : "");
      } else svg = this.prism(foot, 0, v.wallH, wallCol, { wall: true });
      if (s.kind !== "lintel") cast.push(shadowOf(foot, s.kind === "glass" ? (this.fullWindow(s) ? v.wallH * 0.08 : v.wallH * 0.45) : v.wallH));
      if (sun && s.kind === "glass") sunPatches.push(this.sunPatch(s, th, sun, sd));
      items.push({ d: v.depth((ax + bx) / 2, (ay + by) / 2), foot, z: v.wallH, svg });
    }
    items.push(...this.coverItems3d(t));

    const drawOne = (f) => {
      const q = furnTint(P.q, f, this.mode());
      const furnCol = { top: q.fur, side: q.side, side2: q.side2, edge: q.line };
      const [w, h, spec] = furnitureSize(f);
      const z = spec.z;
      const [cx, cy] = [f.x + w / 2, f.y + h / 2];
      if (spec.car) {
        items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z: this.carPresent(f) ? spec.z : 0, svg: this.car3d(f, w, h, q) });
        if (this.carPresent(f)) cast.push(shadowOf(furnitureCorners(f, w, h), spec.z * 0.5));
        return;
      }
      if (spec.xmas) {
        items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z: v.wallH, svg: this.xmas3d(f, w, h) });
        return;
      }
      if (spec.outdoor) {
        const o = this.outdoor3d(f, w, h, q);
        if (o.shadow) cast.push(shadowOf(o.shadow, o.shadowZ));
        if (o.svg) items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z: o.z, svg: o.svg });
        // Canopies (awning, parasol) are above the furniture under them.
        if (o.over) overhead.push({ d: v.depth(cx, cy), z: o.z, svg: o.over });
        return;
      }
      if (spec.lamp) {
        const lp = this.lamp3d(f, w, h, spec, q);
        // Hanging and ceiling lamps cast no shadow of their own on the floor.
        if (spec.lamp === "floor") cast.push(shadowOf(this.circ(cx, cy, Math.min(w, h) * 0.3, 8), z * 0.6));
        if (spec.lamp === "floor" || spec.lamp === "wall" || (spec.lamp === "strip" && f.strip_at !== "ceiling")) items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z: lp.z, svg: lp.svg });
        else overhead.push({ d: v.depth(cx, cy), z: lp.z, svg: lp.svg });
        return;
      }
      if (spec.down) {
        this.pit3d(f, w, h, spec, q, pits, pitDefs, items);
        return;
      }
      if (spec.flat) return;
      if (spec.plant) {
        cast.push(shadowOf(furnitureCorners(f, w, h), z * 0.8));
        items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z, svg: this.plant3d(f, w, h, z, q) });
        return;
      }
      // An open frame lets the light through: only a short shadow at its foot.
      if (!fixedUp(spec)) cast.push(shadowOf(furnitureCorners(f, w, h), spec.open ? 20 : z));
      if (!fixedUp(spec)) contact.push(`<polygon points="${furnitureCorners(f, w, h).map((c) => c.join(",")).join(" ")}"/>`);
      if (spec.stairs) {
        // Real steps: each band is a little higher than the one in front of it.
        const n = Math.max(3, Math.round(h / 22));
        const bands = [];
        for (let i = 0; i < n; i++) {
          const y1 = h - (h / n) * (i + 1);
          const y2 = h - (h / n) * i;
          const pts = [[0, y1], [w, y1], [w, y2], [0, y2]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
          const mid = furnitureLocalToWorld(f, w, h, w / 2, (y1 + y2) / 2);
          bands.push({ d: v.depth(mid[0], mid[1]), svg: this.prism(pts, 0, (z / n) * (i + 1), { top: q.soft, side: q.side, side2: q.side2, edge: q.line }) });
        }
        bands.sort((a, b) => a.d - b.d);
        items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z, svg: bands.map((b) => b.svg).join("") });
        return;
      }
      const parts = pieceParts(f, w, h, z, q);
      if (parts) {
        // The kitchen worktop keeps its sink and hob drawn on top.
        const top = f.type === "kitchen_counter" || f.type === "sink" ? `<g transform="${v.matrix(z)}"><g transform="${furnitureTransform(f, w, h)}">${furnitureDrawing(f.type, w, h, q, "top")}</g></g>` : "";
        // A nightstand's lamp with a light: the shade glows in the light's colour.
        let qp = q;
        const NL = f.type === "nightstand" && this.pieceLight(f);
        if (NL && NL.on) {
          parts.forEach((p2) => p2[6] === "linen" && (p2[6] = "lit"));
          qp = { ...q, lit: this.shadeColors(NL, q) };
        }
        items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z: Math.max(z, ...parts.map((p) => p[5])), svg: this.partsSvg(f, w, h, parts, qp) + top });
        return;
      }
      let corners = furnitureCorners(f, w, h);
      if (spec.inset) {
        const [l, t2, r2, b2] = spec.inset;
        corners = [[l, t2], [w - r2, t2], [w - r2, h - b2], [l, h - b2]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
      }
      if (spec.ac) {
        // A wall unit high up under the ceiling; blue-tinted while it cools.
        const st2 = f.entity && this.st(f.entity);
        const col = isCooling(st2) ? { top: "#e6f3ff", side: "#d3e9ff", side2: "#bcdcfb", edge: "#7aa6cf" } : isHeating(st2) ? { top: "#fff0e6", side: "#ffe0cc", side2: "#f6cdb2", edge: "#c99a7c" } : { top: "#f6f7f8", side: "#e6e8eb", side2: "#d5d8dc", edge: "#98a0a8" };
        const z1 = v.wallH * 0.95;
        const z0 = Math.max(0, z1 - Math.max(10, z));
        if (spec.ac === "panel") {
          const F = this.panelFace(f, w, h, v);
          const on = st2 && !["off", "unavailable", "unknown"].includes(st2.state);
          const lcd = isCooling(st2) ? "#8fd0ff" : isHeating(st2) ? "#ffb066" : on ? "#a9dfae" : "#8d9a8c";
          const ink = on ? "#1d2b33" : "#5d685d";
          const a = (st2 && st2.attributes) || {};
          const deg = on && a.temperature != null ? a.temperature : a.current_temperature;
          const btn = (x, y) => `<rect x="${x}" y="${y}" width="20" height="8" rx="3" fill="#e3e6e9" stroke="#b4bac0" stroke-width="1"/>`;
          const face = `<rect width="100" height="100" rx="7" fill="#fafafa" stroke="#8b9198" stroke-width="2"/><rect x="4" y="4" width="92" height="92" rx="5" fill="none" stroke="#e2e5e8" stroke-width="1.5"/>`
            + `<rect x="41" y="7" width="18" height="2.5" rx="1" fill="#9aa1a8"/><rect x="20" y="13" width="60" height="38" rx="2" fill="${lcd}" stroke="#4a5157" stroke-width="2"/>`
            + (deg != null ? `<text x="50" y="42" text-anchor="middle" font-family="Consolas,monospace" font-weight="700" font-size="28" fill="${ink}">${Math.round(deg)}°</text>` : "")
            + btn(9, 58) + btn(9, 70) + btn(9, 82) + btn(71, 58) + btn(71, 70) + btn(71, 82)
            + `<circle cx="50" cy="74" r="16" fill="#eceef0" stroke="#a5acb3" stroke-width="1.5"/><circle cx="50" cy="74" r="6.5" fill="#fff" stroke="#a5acb3" stroke-width="1.5"/>`;
          const white = { top: "#ffffff", side: "#e6e8ea", side2: "#d3d7da", edge: "#9aa1a8" };
          const plate = F.flat ? "" : this.prism(corners, F.zb, F.zt, white);
          overhead.push({ d: v.depth(cx, cy), z: F.zt, svg: `${plate}<g transform="${F.matrix}">${face}</g>` });
          return;
        }
        if (spec.ac === "grille") {
          // Flat slats in the ceiling, above everything in the room.
          const band = (a, b, z2, c) => this.prism([[0, a * h], [w, a * h], [w, b * h], [0, b * h]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly)), z1 - 2, z2, c);
          const dark = { top: "#2b2d30", side: "#2b2d30", side2: "#232528", edge: col.edge };
          overhead.push({ d: v.depth(cx, cy), z: z1, svg: band(0, 1, z1, dark) + [0.06, 0.26, 0.46, 0.66, 0.86].map((a) => band(a, a + 0.09, z1 + 0.5, col)).join("") });
          return;
        }
        // Drawn over the furniture standing under it, otherwise in its place among walls and furniture.
        const bb = (g) => {
          const c = furnitureCorners(g, ...furnitureSize(g));
          return [0, 1].flatMap((k) => [Math.min(...c.map((p2) => p2[k])), Math.max(...c.map((p2) => p2[k]))]);
        };
        const me = bb(f);
        const under = this.c.furniture.some((g) => {
          const gs = FURNITURE[g.type] || {};
          if (g === f || gs.flat || gs.lamp || gs.ac || gs.down) return false;
          const o = bb(g);
          return Math.min(me[1], o[1]) - Math.max(me[0], o[0]) > 1 && Math.min(me[3], o[3]) - Math.max(me[2], o[2]) > 1;
        });
        (under ? overhead : items).push({ d: v.depth(cx, cy), foot: corners, z: z1, svg: this.prism(corners, z0, z1, col) });
        return;
      }
      if (spec.radiator) {
        // Hangs a little above the floor; warm coloured while it heats.
        const hot = f.entity && isHeating(this.st(f.entity));
        const col = hot ? { top: "#ffd7bf", side: "#ffc29e", side2: "#f2ae86", edge: "#c98762" } : { top: "#f4f5f6", side: "#e2e4e7", side2: "#d0d3d8", edge: "#98a0a8" };
        items.push({ d: v.depth(cx, cy), foot: corners, z, svg: this.prism(corners, Math.min(12, z * 0.2), z, col) });
        return;
      }
      if (spec.tv) {
        const on = this.tvOn(f);
        // Lit: bright white-blue at night; by day a clear blue, as white would
        // read as just another white piece of furniture.
        const lit = this.mode() === "night" ? ["#dfe9ff", "#c9d8f5"] : ["#7fa9ff", "#6a95f0"];
        const scr = on ? { top: q.screen, side: lit[0], side2: lit[1], edge: q.screenEdge } : { top: q.screen, side: q.screen, side2: q.screen, edge: q.screenEdge };
        const scrSvg = this.prism(corners, 0, z, scr);
        items.push({ d: v.depth(cx, cy), foot: corners, z, svg: on ? `<g class="tvscreen">${scrSvg}</g>` : scrSvg });
        return;
      }
      const body = this.prism(corners, 0, z, furnCol, { noTop: true });
      const top = `<g transform="${v.matrix(z)}"><g transform="${furnitureTransform(f, w, h)}">${furnitureDrawing(f.type, w, h, q, "top")}</g></g>` + this.topLight(furnitureCorners(f, w, h), z);
      items.push({ d: v.depth(cx, cy), foot: furnitureCorners(f, w, h), z, svg: body + top });
    };
    this.c.furniture.forEach((f) => {
      const n0 = items.length;
      drawOne(f);
      // Light from the piece itself (nightstand lamp, LED strip) goes with its 3D body.
      const fx = this.furnFx3d(f);
      if (fx && items.length > n0) items[items.length - 1].svg += fx;
    });

    const ordered = this.paintOrder(items);
    const [vx, vy, vw, vh] = v.vb;
    const labels = P.labels
      .map((l) => {
        const [x, y] = v.proj(l.x, l.y, 0);
        return this.labelSvg(x, y, l.text, P.p);
      })
      .join("");
    return `<svg class="plan" viewBox="${vx} ${vy} ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
      <defs>${P.defs.join("")}${pitDefs.join("")}${this._lightDefs.join("")}</defs>
      <g transform="${v.matrix(0)}">
        <g filter="url(#sh-${u})">${P.floor.join("")}</g>
        <g pointer-events="none" filter="url(#ct-${u})">${sunPatches.join("")}</g>
        ${this.depthLayer(P, cast, contact)}
      </g>
      <g transform="${v.matrix(0)}">
        ${P.openings}
        <g pointer-events="none">${P.furnitureFloor.join("")}</g>
        <g>${P.glow.join("")}</g>
        <g pointer-events="none">${P.tvlight.join("")}</g>
      </g>
      <g pointer-events="none">${pits.join("")}</g>
      <g transform="${v.matrix(0)}">
        ${P.doorFront}
        <g>${P.pulses.join("")}</g>
        <g>${P.hits.join("")}</g>
      </g>
      <g pointer-events="none">${ordered.map((i) => i.svg).join("")}</g>
      <g pointer-events="none">${overhead.sort((a, b) => a.z - b.z || a.d - b.d).map((i) => i.svg).join("")}</g>
      <g>${this.lampHits3d()}</g>
      <g pointer-events="none" style="paint-order:stroke" stroke="${night ? "rgba(20,24,34,.55)" : "rgba(255,255,255,.75)"}" stroke-width="${((this.c.label_size || 28) * 5) / 28}">${labels}</g>
    </svg>`;
  }

  /**
   * A small compass in the corner of the plan, pointing to north as set with
   * `north`. In 3D it turns with the house. Shown when `north` is set, or
   * always with `compass: true`; `compass: false` hides it.
   */
  compassHtml() {
    const c = this.c;
    if (c.compass === false || (c.north === undefined && c.compass !== true)) return "";
    const N = ((Number(c.north) || 0) * Math.PI) / 180;
    const nx = Math.sin(N);
    const ny = -Math.cos(N);
    let deg = (Number(c.north) || 0);
    if (this.is3d) {
      const v = this.view3d();
      const [ax, ay] = v.proj(0, 0, 0);
      const [bx, by] = v.proj(nx * 100, ny * 100, 0);
      deg = (Math.atan2(bx - ax, -(by - ay)) * 180) / Math.PI;
    }
    const night = this.mode() === "night";
    return `<div class="compass ${night ? "night" : ""}" title="Nord"><svg viewBox="-24 -24 48 48" width="40" height="40">
      <circle r="22" class="cbg"/>
      <g transform="rotate(${deg.toFixed(1)})"><path d="M0 -11 L4.5 1.5 L0 -1 L-4.5 1.5 Z" fill="#e5484d"/><path d="M0 11 L4.5 1.5 L0 -1 L-4.5 1.5 Z" class="cs"/>
      <text y="-14.6" text-anchor="middle" dominant-baseline="central" font-family="Helvetica,Arial,sans-serif" font-size="7.5" font-weight="700" class="ct" transform="rotate(${(-deg).toFixed(1)} 0 -14.6)">N</text></g></svg></div>`;
  }

  /** Aspect ratio and position mapping for the HTML icon layer. */
  frame() {
    if (!this.is3d) {
      const [W, H] = this.c.size;
      return { ratio: `${W}/${H}`, pos: (x, y) => [(x / W) * 100, (y / H) * 100] };
    }
    const v = this.view3d();
    const [vx, vy, vw, vh] = v.vb;
    return {
      ratio: `${vw.toFixed(1)}/${vh.toFixed(1)}`,
      pos: (x, y) => {
        const [px, py] = v.proj(x, y, 0);
        return [((px - vx) / vw) * 100, ((py - vy) / vh) * 100];
      },
    };
  }

  /**
   * Doors and windows in architectural style. The first point of `line` is the
   * hinge; `swing` (1 or -1) picks the side of the wall the leaf opens to.
   * With a sensor the leaf is drawn open while the sensor is on, otherwise it
   * is drawn closed with a dashed arc that shows how it opens.
   */
  doorsSvg(p) {
    const back = [];
    const front = [];
    const night = this.mode() === "night";
    const wallW = this.c.wall_width || 24;
    const leafCol = night ? "#d5dbe8" : "#4a5366";
    const arcCol = night ? "#8a93a8" : "#9aa3b5";
    const openCol = this.c.door_open_color || "#ff9f0a";
    const glass = night ? "#7fb8e6" : "#5aa9e6";
    this.c.doors.forEach((d) => {
      const [x1, y1, x2, y2] = d.line;
      const L = Math.hypot(x2 - x1, y2 - y1);
      if (L < 2) return;
      const ux = (x2 - x1) / L;
      const uy = (y2 - y1) / L;
      const side = d.swing === -1 ? -1 : 1;
      const nx = -uy * side;
      const ny = ux * side;
      const s = d.sensor ? this.st(d.sensor) : null;
      const open = !!s && isOn(s);
      const isWin = d.type === "window";
      // Clear the wall where the door or window sits.
      back.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${p.opening}" stroke-width="${wallW + 2}"/>`);
      // Wall stubs (jambs) at both ends.
      [[x1, y1], [x2, y2]].forEach(([jx, jy]) =>
        back.push(`<line x1="${jx - (nx * wallW) / 2}" y1="${jy - (ny * wallW) / 2}" x2="${jx + (nx * wallW) / 2}" y2="${jy + (ny * wallW) / 2}" stroke="${p.wall === "#ffffff" ? "#c9d0de" : p.wall}" stroke-width="3"/>`)
      );
      if (d.type === "garage") {
        front.push(this.garage2d(d, wallW, leafCol, openCol));
        return;
      }
      if (isWin) {
        // Glass: two thin parallel lines in the wall.
        const o = wallW / 5;
        front.push(`<line x1="${x1 + nx * o}" y1="${y1 + ny * o}" x2="${x2 + nx * o}" y2="${y2 + ny * o}" stroke="${glass}" stroke-width="2.5"/>`);
        front.push(`<line x1="${x1 - nx * o}" y1="${y1 - ny * o}" x2="${x2 - nx * o}" y2="${y2 - ny * o}" stroke="${glass}" stroke-width="2.5"/>`);
        if (d.cover) front.push(this.blind2d(d, wallW));
        if (d.swing === 0) return; // fixed window
      }
      // One or two leaves. Each leaf: hinge h, closed tip c, open tip o.
      const leaves = d.leaves === 2 ? 2 : 1;
      const parts = [];
      if (leaves === 1) parts.push({ hx: x1, hy: y1, len: L, dir: 1 });
      else {
        parts.push({ hx: x1, hy: y1, len: L / 2, dir: 1 });
        parts.push({ hx: x2, hy: y2, len: L / 2, dir: -1 });
      }
      const col = open ? openCol : leafCol;
      const lw = isWin ? 3 : 4;
      parts.forEach(({ hx, hy, len, dir }) => {
        const cx = hx + ux * len * dir;
        const cy = hy + uy * len * dir;
        const ox = hx + nx * len;
        const oy = hy + ny * len;
        // Sweep direction: from closed tip to open tip around the hinge.
        const cross = (cx - hx) * (oy - hy) - (cy - hy) * (ox - hx);
        const sweep = cross > 0 ? 1 : 0;
        const arc = `M ${cx} ${cy} A ${len} ${len} 0 0 ${sweep} ${ox} ${oy}`;
        if (open) {
          front.push(`<path d="M ${hx} ${hy} L ${cx} ${cy} A ${len} ${len} 0 0 ${sweep} ${ox} ${oy} Z" fill="${openCol}" fill-opacity="0.14"/>`);
          front.push(`<path d="${arc}" fill="none" stroke="${openCol}" stroke-width="2"/>`);
          front.push(`<line class="leaf-open" x1="${hx}" y1="${hy}" x2="${ox}" y2="${oy}" stroke="${col}" stroke-width="${lw}" stroke-linecap="round"/>`);
        } else {
          front.push(`<path d="${arc}" fill="none" stroke="${arcCol}" stroke-width="1.6" stroke-dasharray="5 5"/>`);
          if (!isWin) front.push(`<line x1="${hx}" y1="${hy}" x2="${cx}" y2="${cy}" stroke="${col}" stroke-width="${lw}" stroke-linecap="round"/>`);
        }
        front.push(`<circle cx="${hx}" cy="${hy}" r="${isWin ? 3 : 4}" fill="${col}"/>`);
      });
    });
    return [back.join(""), front.join("")];
  }

  iconColor(d, s) {
    if (!s || s.state === "unavailable") return "var(--disabled-text-color, #9aa3b5)";
    if (d.color) return d.color;
    const dom = domainOf(d.entity);
    if (ERROR_STATES.includes(s.state)) return "var(--error-color, #ff5252)";
    if (!isOn(s)) return this.mode() === "night" ? "#c3cad8" : "var(--state-icon-color, #44739e)";
    if (dom === "light") {
      const [r, g, b] = lightColor(s);
      return `rgb(${r},${g},${b})`;
    }
    if (BUSY_STATES.includes(s.state)) return this.c.ring_color || "#34c759";
    return "var(--state-active-color, #ffc107)";
  }

  /** Battery, range and charging shown on each car that is at home. */
  carChipsHtml(fr) {
    if (this.edit) return "";
    return this.c.furniture
      .filter((f) => (FURNITURE[f.type] || {}).car && this.carPresent(f))
      .map((f) => {
        const ce = carEntities(this.hass, f);
        const b = ce.battery && this.st(ce.battery);
        const r = ce.range && this.st(ce.range);
        const ch = ce.charging && carCharging(this.st(ce.charging));
        const num = (s) => s && !isNaN(parseFloat(s.state));
        if (!num(b) && !num(r) && !ch) return "";
        const parts = [];
        if (num(b)) parts.push(`${Math.round(parseFloat(b.state))} %`);
        if (num(r)) parts.push(`${Math.round(parseFloat(r.state))} ${r.attributes.unit_of_measurement || "km"}`);
        const [w, h] = furnitureSize(f);
        const [lx, ty] = fr.pos(f.x + w / 2, f.y + h / 2);
        const lvl = num(b) ? parseFloat(b.state) : 100;
        return `<div class="carchip${ch ? " ch" : ""}${lvl <= 20 ? " low" : ""}" style="left:${lx.toFixed(3)}%;top:${ty.toFixed(3)}%">${ch ? "⚡ " : ""}${esc(parts.join(" · ") || tx("Lader"))}</div>`;
      })
      .join("");
  }

  devicesHtml() {
    const fr = this.frame();
    return this.carChipsHtml(fr) + this.c.devices
      .map((d, i) => {
        const s = this.st(d.entity);
        const [lx, ty] = fr.pos(...this.devPos(d));
        const left = lx.toFixed(3);
        const top = ty.toFixed(3);
        const una = !s || s.state === "unavailable" ? " unavailable" : "";
        if (d.type === "label") {
          // Colour mode: small text in the room's colour instead of a chip.
          const mini = this.c.readings === "color";
          const txt = [d.entity, d.entity2].filter(Boolean).map((id) => this.readingText(id, d, mini)).join(mini ? " · " : "  ·  ");
          if (mini) {
            const room = this.c.rooms.find((r) => r.points.length > 2 && pointInPolygon(d.x, d.y, r.points));
            const rt = room && this.roomTemp(room);
            const col = rt ? tempColor(rt.t, rt.unit) : "#fff";
            return `<div class="dev chip mini${una}" data-nt data-dev="${i}" style="left:${left}%;top:${top}%;--tc:${col}" title="${esc(d.name || (s && s.attributes.friendly_name) || d.entity)}">${esc(txt)}</div>`;
          }
          return `<div class="dev chip${una}" data-nt data-dev="${i}" style="left:${left}%;top:${top}%" title="${esc(d.name || (s && s.attributes.friendly_name) || d.entity)}">${esc(txt)}</div>`;
        }
        const icon = d.icon || (s && s.attributes.icon) || DEFAULT_ICONS[domainOf(d.entity)] || "mdi:help-circle-outline";
        const size = d.size ? `--gfp-icon-size:${d.size}px;` : "";
        // A speaker that plays and can be grouped (Sonos and others) gets a note to drag the music elsewhere.
        const note = !this.edit && canGroup(s) && s.state === "playing" ? `<span class="mnote" title="Træk tonen hen på en anden højttaler for at flytte musikken"><ha-icon icon="mdi:music-note"></ha-icon></span>` : "";
        // An appliance that reports its remaining time: a circle that fills up, and the minutes left.
        const rem = !this.edit && applianceRemaining(this.hass, d);
        const prog = rem ? `<span class="prog" style="--p:${(rem.frac * 360).toFixed(0)}deg"></span>${rem.min !== null ? `<span class="ptime" data-nt>${rem.min >= 60 ? `${Math.floor(rem.min / 60)}:${String(rem.min % 60).padStart(2, "0")}` : `${rem.min} min`}</span>` : ""}` : "";
        return `<div class="dev${una}" data-dev="${i}" style="left:${left}%;top:${top}%;${size}" title="${esc(d.name || (s && s.attributes.friendly_name) || d.entity)}">${prog}<ha-icon icon="${esc(icon)}" style="color:${this.iconColor(d, s)}"></ha-icon>${note}</div>`;
      })
      .join("");
  }

  /* ---------- Readings and room temperature ---------- */

  /**
   * The room's temperature: a reading placed in the room (its first or second
   * entity), else the current temperature of its floor heating, radiator or AC.
   */
  roomTemp(room) {
    if (!room || room.points.length < 3) return null;
    for (const d of this.c.devices) {
      if (d.type !== "label" || !pointInPolygon(d.x, d.y, room.points)) continue;
      for (const id of [d.entity, d.entity2]) {
        const s = this.st(id);
        if (isTempState(s) && !isNaN(parseFloat(s.state))) return { t: parseFloat(s.state), unit: s.attributes.unit_of_measurement };
      }
    }
    const climates = [room.heating, ...this.c.furniture.filter((f) => isRoomClimate(f) && pointInPolygon(...furnitureCenter(f), room.points)).map((f) => f.entity)];
    for (const id of climates) {
      const s = this.st(id);
      if (s && s.attributes.current_temperature !== undefined && s.attributes.current_temperature !== null) return { t: Number(s.attributes.current_temperature), unit: (this.hass && this.hass.config && this.hass.config.unit_system && this.hass.config.unit_system.temperature) || "°C" };
    }
    return null;
  }

  /**
   * The text of one entity in a reading. Small (colour mode): "22,4°" and "61%";
   * otherwise the state with its unit, prefix and suffix as before.
   */
  readingText(id, d, mini) {
    const s = this.st(id);
    if (!s) return "–";
    const unit = s.attributes.unit_of_measurement || "";
    const first = id === d.entity;
    let v = first && d.attribute ? s.attributes[d.attribute] : s.state;
    const n = parseFloat(v);
    if (mini && !isNaN(n) && !(first && d.attribute)) {
      const temp = isTempState(s);
      const dec = first && d.decimals !== undefined ? d.decimals : temp ? 1 : unit === "%" ? 0 : undefined;
      let num = dec === undefined ? String(n) : n.toFixed(dec);
      if (LANG === "da") num = num.replace(".", ",");
      return `${first ? d.prefix || "" : ""}${num}${temp ? "°" : unit === "%" ? "%" : unit ? " " + unit : ""}${first ? d.suffix || "" : ""}`;
    }
    if (!isNaN(parseFloat(v)) && first && d.decimals !== undefined) v = Number(v).toFixed(d.decimals);
    return first ? `${d.prefix || ""}${v}${d.attribute ? "" : unit ? " " + unit : ""}${d.suffix || ""}` : `${v}${unit ? " " + unit : ""}`;
  }

  /* ---------- Garage doors and blinds ---------- */

  /** The unit normal of a door's line pointing into the room (or garage) it belongs to. */
  doorInside(d, wallW) {
    const [x1, y1, x2, y2] = d.line;
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / L;
    const ny = (x2 - x1) / L;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const off = wallW / 2 + 8;
    if (this.roomOf(mx + nx * off, my + ny * off)) return [nx, ny];
    if (this.roomOf(mx - nx * off, my - ny * off)) return [-nx, -ny];
    return [nx, ny];
  }

  /** How much light a window's blind keeps out (0..1). */
  blindBlock(d) {
    if (!d || !d.cover) return 0;
    const ci = coverInfo(this.st(d.cover));
    return d.blind === "venetian" ? ci.closed * (0.25 + 0.75 * (1 - ci.tilt)) : ci.closed;
  }

  /** A garage door seen from above: the closed part as a bar in the wall, the open part as the panel under the ceiling. */
  garage2d(d, wallW, leafCol, openCol) {
    const [x1, y1, x2, y2] = d.line;
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / L;
    const uy = (y2 - y1) / L;
    const [ix, iy] = this.doorInside(d, wallW);
    const ci = coverInfo(d.entity ? this.st(d.entity) : null);
    const c = d.entity ? ci.closed : 1;
    const col = c > 0.98 ? leafCol : openCol;
    let svg = "";
    // The open part of the door lies under the ceiling inside, on its rails.
    if (c < 0.98) {
      const depth = Math.min(L * 0.95, 260) * (1 - c);
      const pts = [[x1, y1], [x2, y2], [x2 + ix * depth, y2 + iy * depth], [x1 + ix * depth, y1 + iy * depth]];
      svg += `<polygon points="${pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="${openCol}" fill-opacity="0.1" stroke="${openCol}" stroke-width="2" stroke-dasharray="7 5"/>`;
    }
    const bw = wallW * 0.5;
    svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${bw.toFixed(1)}" stroke-opacity="${(0.3 + 0.7 * c).toFixed(2)}"/>`;
    // Panel joints.
    for (let k = 1; k < 5; k++) {
      const px = x1 + ux * (L * k) / 5;
      const py = y1 + uy * (L * k) / 5;
      svg += `<line x1="${(px - ix * bw * 0.5).toFixed(1)}" y1="${(py - iy * bw * 0.5).toFixed(1)}" x2="${(px + ix * bw * 0.5).toFixed(1)}" y2="${(py + iy * bw * 0.5).toFixed(1)}" stroke="#000" stroke-opacity="0.25" stroke-width="1.2"/>`;
    }
    return svg;
  }

  /** A blind seen from above: a band on the room side of the window, filled as far as it is drawn down. */
  blind2d(d, wallW) {
    const [x1, y1, x2, y2] = d.line;
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / L;
    const uy = (y2 - y1) / L;
    const [ix, iy] = this.doorInside(d, wallW);
    const ci = coverInfo(this.st(d.cover));
    const night = this.mode() === "night";
    const fab = d.blind === "venetian" ? (night ? "#b9bec6" : "#d6dae0") : night ? "#cfc6b6" : "#e8dfcf";
    const o = wallW / 2 + 4;
    const a = [x1 + ix * o, y1 + iy * o];
    const b = [x2 + ix * o, y2 + iy * o];
    let svg = `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${fab}" stroke-opacity="0.35" stroke-width="5" stroke-linecap="round"/>`;
    if (ci.closed > 0.01) {
      const e = [a[0] + ux * L * ci.closed, a[1] + uy * L * ci.closed];
      svg += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" stroke="${fab}" stroke-width="5" stroke-linecap="round"/>`;
      if (d.blind === "venetian") {
        // Slats: across the band when open, along it when tilted shut.
        const ang = ci.tilt * (Math.PI / 2);
        const dx = (Math.cos(ang) * ux + Math.sin(ang) * ix) * 3;
        const dy = (Math.cos(ang) * uy + Math.sin(ang) * iy) * 3;
        for (let k = 3; k < L * ci.closed - 2; k += 5) {
          const cx = a[0] + ux * k;
          const cy = a[1] + uy * k;
          svg += `<line x1="${(cx - dx).toFixed(1)}" y1="${(cy - dy).toFixed(1)}" x2="${(cx + dx).toFixed(1)}" y2="${(cy + dy).toFixed(1)}" stroke="#000" stroke-opacity="0.3" stroke-width="1"/>`;
        }
      }
    }
    return svg;
  }

  /** Garage doors and blinds in 3D, as depth-sorted items. */
  coverItems3d(t) {
    const v = this.view3d();
    const night = this.mode() === "night";
    const items = [];
    const O = { noLight: true };
    const wallW = this.c.wall_width || 24;
    for (const d of this.c.doors) {
      const [x1, y1, x2, y2] = d.line;
      const L = Math.hypot(x2 - x1, y2 - y1);
      if (L < 2) continue;
      const [ix, iy] = this.doorInside(d, wallW);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      if (d.type === "garage") {
        const c = d.entity ? coverInfo(this.st(d.entity)).closed : 1;
        const Hd = v.wallH * 0.9;
        const k = t * 0.35;
        const foot = [[x1 + ix * k, y1 + iy * k], [x2 + ix * k, y2 + iy * k], [x2 - ix * k, y2 - iy * k], [x1 - ix * k, y1 - iy * k]];
        const pc = night ? "#9aa2b0" : "#c4cad3";
        const col = { top: pc, side: pc, side2: hexMix(pc, "#000000", 0.25), edge: "none" };
        const wl = night ? "#5b6170" : "#8a8f99";
        let svg = this.prism(foot.map(([x, y]) => [x, y]), Hd, v.wallH, { top: wl, side: wl, side2: hexMix(wl, "#000000", 0.25), edge: "none" }, O);
        if (c > 0.01) {
          const z0 = Hd * (1 - c);
          svg += this.prism(foot, z0, Hd, col, O);
          // Panel joints on both faces.
          for (let n = 1; n < 4; n++) {
            const z = Hd - (Hd * n) / 4;
            if (z < z0 + 1) continue;
            for (const sgn of [1, -1]) {
              const [ax, ay] = v.proj(x1 + ix * k * sgn * 1.02, y1 + iy * k * sgn * 1.02, z);
              const [bx, by] = v.proj(x2 + ix * k * sgn * 1.02, y2 + iy * k * sgn * 1.02, z);
              svg += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#000" stroke-opacity="0.18" stroke-width="1"/>`;
            }
          }
        }
        items.push({ d: v.depth(mx, my), foot, z: v.wallH, svg });
      } else if (d.type === "window" && d.cover) {
        const ci = coverInfo(this.st(d.cover));
        if (ci.closed < 0.01) continue;
        const fullW = (this.c.view_3d || {}).walls === "full" && !v.persp;
        const zs = d.full ? 0 : fullW ? fullWallHeight(this.c) * 0.36 : v.wallH * 0.32;
        const zt = fullW && !d.full ? Math.min(v.wallH, fullWallHeight(this.c) * 0.86) * 0.97 : v.wallH * 0.92;
        const zb = zt - ci.closed * (zt - zs);
        const o = t / 2 + 1.5;
        const q = (z0, z1) => [[x1, y1, z0], [x2, y2, z0], [x2, y2, z1], [x1, y1, z1]].map(([x, y, z]) => v.proj(x + ix * o, y + iy * o, z));
        const P = (pts) => pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ");
        let svg;
        if (d.blind === "venetian") {
          const sc = night ? "#a9aeb6" : "#dfe2e6";
          const n = Math.max(2, Math.round((zt - zb) / 3.2));
          const gap = (zt - zb) / n;
          // Each slat shows more face the more it is tilted shut.
          const th2 = gap * (0.3 + 0.7 * (1 - ci.tilt));
          svg = "";
          for (let s2 = 0; s2 < n; s2++) {
            const z1 = zt - s2 * gap;
            svg += `<polygon points="${P(q(z1 - th2, z1))}" fill="${sc}" stroke="#000" stroke-opacity="0.15" stroke-width="0.5"/>`;
          }
        } else {
          const fc = night ? "#c9c0b0" : "#ece4d4";
          svg = `<polygon points="${P(q(zb, zt))}" fill="${fc}" stroke="${hexMix(fc, "#000000", 0.3)}" stroke-width="0.8"/>`
            + `<polygon points="${P(q(zb, zb + 1.2))}" fill="${hexMix(fc, "#000000", 0.35)}"/>`;
        }
        // Inside the room, just behind the glass.
        const fd = [[x1 + ix * o, y1 + iy * o], [x2 + ix * o, y2 + iy * o], [x2 + ix * (o + 1), y2 + iy * (o + 1)], [x1 + ix * (o + 1), y1 + iy * (o + 1)]];
        items.push({ d: v.depth(mx + ix * o, my + iy * o), foot: fd, z: zt, svg });
      }
    }
    return items;
  }

  /* ---------- Garden, terrace and the wood stove ---------- */

  /** Is the piece's own entity active (heater on, sprinkler running, stove burning)? */
  outdoorOn(f) {
    const spec = FURNITURE[f.type] || {};
    const s = this.st(f.light || f.entity);
    if (!s) return false;
    if (spec.outdoor === "bin") return binDue(s);
    if (spec.outdoor === "stove") {
      // A stove thermometer: burning above the threshold (default 45 °C); a thermostat: while it heats.
      if (domainOf(f.entity) === "climate") return isHeating(s);
      const n = parseFloat(s.state);
      if (!isNaN(n) && s.attributes.unit_of_measurement) return n > (f.threshold === undefined ? 45 : Number(f.threshold));
    }
    return isOn(s) || s.state === "open";
  }

  /** How far out an awning is (0 = in its cassette, 1 = all the way), from its cover. */
  awningOut(f) {
    if (!f.entity) return 1;
    const s = this.st(f.entity);
    return s ? 1 - coverInfo(s).closed : 0;
  }

  /** An awning in 3D: up on the wall at the back (y = 0), sloping down as it comes out. */
  awningGeom(f, w, h) {
    const v = this.view3d();
    const zTop = Math.max(40, v.wallH * 0.92);
    const reach = Math.max(6, h * this.awningOut(f));
    return { zTop, reach, drop: reach * 0.28 };
  }

  outdoor2d(f, w, h, q) {
    const spec = FURNITURE[f.type] || {};
    const on = this.outdoorOn(f);
    const u = this.uid;
    switch (spec.outdoor) {
      case "parasol":
        return furnitureDrawing(f.type, w, h, q);
      case "heater": {
        const r = Math.min(w, h) / 2;
        const glow = on ? `<circle class="heatpulse" cx="${w / 2}" cy="${h / 2}" r="${(r * 5.5).toFixed(1)}" fill="#ff6a2b" fill-opacity="0.3" filter="url(#cs-${u})" pointer-events="none"/>` : "";
        return glow + `<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="#c9ced4" stroke="${q.line}" stroke-width="1.5"/>`
          + `<circle cx="${w / 2}" cy="${h / 2}" r="${(r * 0.35).toFixed(1)}" fill="${on ? "#ff5a1f" : "#8d939a"}" ${on ? 'class="flame"' : ""}/>`;
      }
      case "awning": {
        // Stripes across the canvas, as far out as it reaches; the cassette along the wall.
        const reach = Math.max(6, h * this.awningOut(f));
        const n = Math.max(4, Math.round(w / 16));
        let svg = "";
        for (let i = 0; i < n; i++) svg += `<rect x="${((w * i) / n).toFixed(1)}" y="0" width="${(w / n + 0.3).toFixed(1)}" height="${reach.toFixed(1)}" fill="${i % 2 ? "#f1ece0" : "#4f7a8f"}" fill-opacity="0.92"/>`;
        return svg + `<rect x="0" y="0" width="${w}" height="${reach.toFixed(1)}" fill="none" stroke="${q.line}" stroke-width="1.5"/>`
          + `<rect x="0" y="0" width="${w}" height="6" rx="2" fill="#d5d8dc" stroke="${q.line}" stroke-width="1.2"/>`;
      }
      case "sprinkler": {
        const r = Math.min(w, h) / 2;
        let svg = "";
        if (on) {
          svg += `<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="#4fb3ff" fill-opacity="0.16" pointer-events="none"/>`;
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            svg += `<line class="spray" x1="${w / 2}" y1="${h / 2}" x2="${(w / 2 + r * 0.95 * Math.cos(a)).toFixed(1)}" y2="${(h / 2 + r * 0.95 * Math.sin(a)).toFixed(1)}" stroke="#7cc8ff" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3 6" pointer-events="none"/>`;
          }
        } else svg += `<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="none" stroke="#4fb3ff" stroke-opacity="0.35" stroke-width="1.2" stroke-dasharray="4 6" pointer-events="none"/>`;
        return svg + `<circle cx="${w / 2}" cy="${h / 2}" r="6" fill="#2f3a44" stroke="${q.line}" stroke-width="1.2"/>`;
      }
      case "bin": {
        // The lid from above (hinge and wheels at the back, y = 0); an amber glow when it should go out.
        const glow = on ? `<circle class="pulse" cx="${w / 2}" cy="${h / 2}" r="${(Math.max(w, h) * 0.95).toFixed(1)}" fill="#ffb020" fill-opacity="0.45" pointer-events="none"/><circle class="ring" cx="${w / 2}" cy="${h / 2}" r="${(Math.max(w, h) * 1.25).toFixed(1)}" fill="none" stroke="#ffb020" stroke-width="3" pointer-events="none"/>` : "";
        if (spec.box) return glow + `<rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${spec.lid}" stroke="${q.line}" stroke-width="1.5"/><rect x="${w * 0.3}" y="${h * 0.42}" width="${w * 0.4}" height="${h * 0.16}" rx="2" fill="#000" fill-opacity="0.25"/>`;
        return glow + `<rect x="2" y="0" width="${w - 4}" height="${h}" rx="4" fill="#3a3d42" stroke="${q.line}" stroke-width="1.5"/>`
          + `<rect x="0" y="${h * 0.12}" width="${w}" height="${h * 0.88}" rx="5" fill="${spec.lid}" stroke="${q.line}" stroke-width="1.5"/>`
          + `<rect x="${w * 0.2}" y="${h - 6}" width="${w * 0.6}" height="4" rx="2" fill="#000" fill-opacity="0.3"/>`
          + `<rect x="1" y="0" width="7" height="${h * 0.12}" rx="2" fill="#1b1c1f"/><rect x="${w - 8}" y="0" width="7" height="${h * 0.12}" rx="2" fill="#1b1c1f"/>`;
      }
      case "stove": {
        // Dark body, the glass at the front (y = h) and the flue at the back.
        const glow = on ? `<ellipse class="heatpulse" cx="${w / 2}" cy="${h + 30}" rx="${(w * 1.6).toFixed(1)}" ry="${(w * 1.1).toFixed(1)}" fill="#ff7a2b" fill-opacity="0.3" filter="url(#cs-${u})" pointer-events="none"/>` : "";
        return glow + `<rect x="0" y="0" width="${w}" height="${h}" rx="4" fill="#2e3034" stroke="${q.line}" stroke-width="1.5"/>`
          + `<circle cx="${w / 2}" cy="${(h * 0.32).toFixed(1)}" r="${(Math.min(w, h) * 0.18).toFixed(1)}" fill="#45484e"/>`
          + `<rect x="${w * 0.15}" y="${h - 7}" width="${w * 0.7}" height="5" rx="2" fill="${on ? "#ff8a2a" : "#4a4e55"}" ${on ? 'class="flame"' : ""}/>`;
      }
    }
    return "";
  }

  /** 3D: { svg, z, shadow, shadowZ } for the outdoor pieces and the stove. */
  outdoor3d(f, w, h, q) {
    const v = this.view3d();
    const spec = FURNITURE[f.type] || {};
    const on = this.outdoorOn(f);
    const W = (lx, ly) => furnitureLocalToWorld(f, w, h, lx, ly);
    const box = (x0, y0, x1, y1, z0, z1, col) => this.prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([lx, ly]) => W(lx, ly)), z0, z1, col);
    const poly = (pts, extra) => `<polygon points="${pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" ${extra}/>`;
    const ring = (cx, cy, r, zz, n = 16) => Array.from({ length: n }, (_, i) => v.proj(...W(cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)), zz));
    const metal = { top: "#d4d8dd", side: "#b3b9c0", side2: "#949aa2", edge: "none" };
    const dark = { top: "#3a3d42", side: "#2b2d31", side2: "#1f2124", edge: "none" };
    const u = this.uid;
    const cx = w / 2;
    const cy = h / 2;
    // The 2D view's camera hangs low: tall pieces are kept to about the wall height there.
    const z = v.persp ? Math.min(spec.z, v.wallH * 1.2) : spec.z;
    switch (spec.outdoor) {
      case "parasol": {
        // A pole and a shallow octagonal canopy, light from above.
        const svg = box(cx - 2.5, cy - 2.5, cx + 2.5, cy + 2.5, 0, z, metal);
        const r = Math.min(w, h) / 2;
        const rim = Array.from({ length: 8 }, (_, i) => W(cx + r * Math.cos((i * Math.PI) / 4 + Math.PI / 8), cy + r * Math.sin((i * Math.PI) / 4 + Math.PI / 8)));
        const apex = v.proj(...W(cx, cy), z + 18);
        const tri = rim.map((pt, i) => {
          const nx = rim[(i + 1) % 8];
          const mid = [(pt[0] + nx[0]) / 2, (pt[1] + nx[1]) / 2];
          return { d: v.depth(...mid), svg: poly([v.proj(...pt, z - 8), v.proj(...nx, z - 8), apex], `fill="${i % 2 ? "#efe6d2" : "#e4d9c1"}" stroke="#c9bb9c" stroke-width="0.8"`) };
        });
        const over = `<g opacity="0.88">${tri.sort((a, b) => a.d - b.d).map((t2) => t2.svg).join("")}</g>`;
        return { svg, over, z: z + 18, shadow: rim, shadowZ: z * 0.25 };
      }
      case "heater": {
        let svg = "";
        if (on) svg += poly(ring(cx, cy, Math.min(w, h) * 2.6, 0, 24), `class="heatpulse" fill="#ff6a2b" fill-opacity="0.28" filter="url(#cs-${u})" pointer-events="none"`);
        svg += box(cx - w * 0.32, cy - h * 0.32, cx + w * 0.32, cy + h * 0.32, 0, 6, dark);
        svg += box(cx - 2.5, cy - 2.5, cx + 2.5, cy + 2.5, 6, z - 30, metal);
        // The burner glows red under the hood while it is on.
        svg += box(cx - 6, cy - 6, cx + 6, cy + 6, z - 30, z - 12, on ? { top: "#ff8a3d", side: "#ff5a1f", side2: "#e0451a", edge: "none" } : dark);
        svg += poly(ring(cx, cy, Math.min(w, h) / 2, z - 10), `fill="${metal.side}" stroke="${metal.side2}" stroke-width="0.8"`);
        svg += poly(ring(cx, cy, Math.min(w, h) / 2 - 3, z - 6), `fill="${metal.top}"`);
        return { svg, z, shadow: furnitureCorners(f, w, h), shadowZ: z * 0.2 };
      }
      case "awning": {
        const a = this.awningGeom(f, w, h);
        const n = Math.max(4, Math.round(w / 16));
        let svg = "";
        for (let i = 0; i < n; i++) {
          const x0 = (w * i) / n;
          const x1 = (w * (i + 1)) / n;
          const col = i % 2 ? "#f1ece0" : "#4f7a8f";
          svg += poly([v.proj(...W(x0, 0), a.zTop), v.proj(...W(x1, 0), a.zTop), v.proj(...W(x1, a.reach), a.zTop - a.drop), v.proj(...W(x0, a.reach), a.zTop - a.drop)], `fill="${col}"`);
          // The valance hanging from the front edge.
          if (a.reach > 10) svg += poly([v.proj(...W(x0, a.reach), a.zTop - a.drop), v.proj(...W(x1, a.reach), a.zTop - a.drop), v.proj(...W(x1, a.reach), a.zTop - a.drop - 8), v.proj(...W(x0, a.reach), a.zTop - a.drop - 8)], `fill="${col}" fill-opacity="0.9"`);
        }
        svg += box(0, 0, w, 5, a.zTop - 5, a.zTop + 2, metal);
        const shade = [W(0, 0), W(w, 0), W(w, a.reach), W(0, a.reach)];
        return { svg: "", over: `<g opacity="0.85">${svg}</g>`, z: a.zTop + 2, shadow: a.reach > 10 ? shade : null, shadowZ: a.zTop * 0.25 };
      }
      case "sprinkler": {
        const r = Math.min(w, h) / 2;
        let svg = "";
        if (on) {
          svg += poly(ring(cx, cy, r, 0, 28), `fill="#4fb3ff" fill-opacity="0.16" pointer-events="none"`);
          for (let i = 0; i < 6; i++) {
            const ang = (i * Math.PI) / 3;
            const pts = [];
            for (let k = 0; k <= 10; k++) {
              const t2 = k / 10;
              pts.push(v.proj(...W(cx + r * 0.95 * t2 * Math.cos(ang), cy + r * 0.95 * t2 * Math.sin(ang)), 6 + 34 * t2 * (1 - t2) * 1.6));
            }
            svg += `<polyline class="spray" points="${pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="#7cc8ff" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 6" pointer-events="none"/>`;
          }
        } else svg += poly(ring(cx, cy, r, 0, 28), `fill="none" stroke="#4fb3ff" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="4 6" pointer-events="none"`);
        svg += box(cx - 3, cy - 3, cx + 3, cy + 3, 0, 6, dark);
        return { svg, z: 6 };
      }
      case "bin": {
        let svg = "";
        if (on) svg += poly(ring(cx, cy, Math.max(w, h) * 1.1, 0, 24), `class="pulse" fill="#ffb020" fill-opacity="0.45" pointer-events="none"`);
        const lidCol = (c0) => {
          const m = /^#(..)(..)(..)$/.exec(c0);
          const sh = (k) => "#" + m.slice(1).map((x) => Math.round(parseInt(x, 16) * k).toString(16).padStart(2, "0")).join("");
          return { top: c0, side: sh(0.85), side2: sh(0.7), edge: "none" };
        };
        if (spec.box) {
          svg += box(0, 0, w, h, 0, z - 4, lidCol(spec.lid)) + box(-1, -1, w + 1, h + 1, z - 4, z, lidCol(spec.lid));
          return { svg, z, shadow: furnitureCorners(f, w, h), shadowZ: z };
        }
        // Wheels at the back, the body, and the lid in the bin's colour on top.
        svg += box(1, 0, 8, 10, 0, 10, { top: "#1b1c1f", side: "#25262a", side2: "#141518", edge: "none" }) + box(w - 8, 0, w - 1, 10, 0, 10, { top: "#1b1c1f", side: "#25262a", side2: "#141518", edge: "none" });
        svg += box(3, 2, w - 3, h - 2, 3, z - 6, dark);
        svg += box(1, 0, w - 1, h, z - 6, z, lidCol(spec.lid));
        return { svg, z, shadow: furnitureCorners(f, w, h), shadowZ: z };
      }
      case "stove": {
        let svg = "";
        if (on) svg += poly(ring(cx, h + 26, w * 1.3, 0, 24), `class="heatpulse" fill="#ff7a2b" fill-opacity="0.3" filter="url(#cs-${u})" pointer-events="none"`);
        const body = z * 0.72;
        svg += box(0, 0, w, h, 0, body, dark);
        // Flue from the top to the ceiling (or a short stub with low walls).
        const flueTop = v.wallH > body + 10 ? v.wallH : body + 18;
        svg += box(cx - 6, h * 0.25 - 6, cx + 6, h * 0.25 + 6, body, flueTop, dark);
        // The glass door at the front: fire while it burns.
        const g = [[w * 0.18, h + 0.6, 10], [w * 0.82, h + 0.6, 10], [w * 0.82, h + 0.6, body * 0.75], [w * 0.18, h + 0.6, body * 0.75]].map(([lx, ly, zz]) => v.proj(...W(lx, ly), zz));
        svg += poly(g, on ? `fill="#ff8a2a" class="flame"` : `fill="#4a4e55"`);
        return { svg, z: flueTop, shadow: furnitureCorners(f, w, h), shadowZ: body };
      }
    }
    return { svg: "", z: 0 };
  }

  /* ---------- Christmas lights ---------- */

  /** Bulb positions along a string (local x), and for icicles how far each drop hangs. */
  xmasBulbs(f, w) {
    const icicle = (FURNITURE[f.type] || {}).xmas === "icicle";
    const step = icicle ? 9 : 11;
    const n = Math.max(2, Math.floor(w / step));
    return Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) * w) / n, drop: icicle ? 6 + ((i * 7) % 5) * 4 : 0, i }));
  }

  /** Twinkling warm-white bulbs; staggered so they never blink together. */
  xmasBulb(x, y, r, on, i) {
    if (!on) return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.8).toFixed(1)}" fill="#6b6658"/>`;
    const d = ((i * 0.37) % 1.6).toFixed(2);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 3).toFixed(1)}" fill="#ffcf8a" fill-opacity="0.28" class="twk" style="animation-delay:-${d}s"/>`
      + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff1d6" class="twk" style="animation-delay:-${d}s"/>`;
  }

  /** Seen from above: the wire with its bulbs (icicles hang out from the wall towards y = h). */
  xmas2d(f, w, h, on) {
    // Warm light on the ground in front of the string (outside the house, so not in the room glow).
    let svg = on ? `<line x1="4" y1="${h + 14}" x2="${w - 4}" y2="${h + 14}" stroke="#ffc878" stroke-width="30" stroke-opacity="0.22" stroke-linecap="round" filter="url(#cs-${this.uid})" pointer-events="none"/>` : "";
    svg += `<line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="#2f3a2c" stroke-width="1.4"/>`;
    for (const b of this.xmasBulbs(f, w)) {
      const len = b.drop * 0.6;
      if (len) svg += `<line x1="${b.x}" y1="${h / 2}" x2="${b.x}" y2="${h / 2 + len}" stroke="#2f3a2c" stroke-width="0.8"/>`;
      svg += this.xmasBulb(b.x, h / 2 + len, 2.2, on, b.i);
    }
    return svg;
  }

  /** In 3D the string hangs in soft swags under the eaves; icicles drop down from it. */
  xmas3d(f, w, h) {
    const v = this.view3d();
    const on = !!(f.light && isOn(this.st(f.light)));
    const zTop = v.wallH * 0.97;
    const P = (lx, z) => v.proj(...furnitureLocalToWorld(f, w, h, lx, h / 2), z);
    const bulbs = this.xmasBulbs(f, w);
    const sag = (lx) => zTop - Math.abs(Math.sin((lx / w) * Math.PI * Math.max(1, Math.round(w / 70)))) * 4;
    const pts = [];
    for (let k = 0; k <= 40; k++) pts.push(P((w * k) / 40, sag((w * k) / 40)));
    let svg = "";
    if (on) {
      // Warm light on the ground in front of the wall.
      const g0 = v.proj(...furnitureLocalToWorld(f, w, h, 4, h + 18), 0);
      const g1 = v.proj(...furnitureLocalToWorld(f, w, h, w - 4, h + 18), 0);
      svg += `<line x1="${g0[0].toFixed(1)}" y1="${g0[1].toFixed(1)}" x2="${g1[0].toFixed(1)}" y2="${g1[1].toFixed(1)}" stroke="#ffc878" stroke-width="26" stroke-opacity="0.22" stroke-linecap="round" filter="url(#cs-${this.uid})" pointer-events="none"/>`;
    }
    svg += `<polyline points="${pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="#2f3a2c" stroke-width="1.2"/>`;
    for (const b of bulbs) {
      const z0 = sag(b.x);
      if (b.drop) {
        const [ax, ay] = P(b.x, z0);
        const [bx, by] = P(b.x, z0 - b.drop);
        svg += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#2f3a2c" stroke-width="0.8"/>`;
        for (const k of [0.5, 1]) {
          const [px, py] = P(b.x, z0 - b.drop * k);
          svg += this.xmasBulb(px, py, 1.8, on, b.i * 2 + k * 2);
        }
      } else {
        const [px, py] = P(b.x, z0 - 1.5);
        svg += this.xmasBulb(px, py, 2, on, b.i);
      }
    }
    return svg;
  }

  /* ---------- Cars ---------- */

  /** Is the car at home (shown) — from its `entity`; without one it is always there. */
  carPresent(f) {
    return !f.entity || carHome(this.st(f.entity));
  }

  /** The paint colour of a car (hex). */
  carColor(f) {
    return (CAR_COLORS[f.color] || CAR_COLORS.white)[1];
  }

  /** A car seen from above, front to the right; a dashed outline when it is away. */
  car2d(f, w, h, q, home) {
    const kind = (FURNITURE[f.type] || {}).car;
    const night = this.mode() === "night";
    if (!home) {
      return `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${h * 0.3}" fill="none" stroke="${night ? "#8a93a8" : "#9aa3b5"}" stroke-width="2.5" stroke-dasharray="10 8"/>`;
    }
    const c = this.carColor(f);
    const dk = hexMix(c, "#000000", 0.35);
    const lt = hexMix(c, "#ffffff", 0.25);
    const glass = night ? "#1d2430" : "#2b3442";
    const S = carShape(kind);
    const cab = S.cab;
    const roof = S.top;
    const wheel = (x0, y0) => `<rect x="${x0}" y="${y0}" width="${w * 0.12}" height="9" rx="3" fill="#1b1c1f"/>`;
    let svg = [w * 0.14, w * 0.74].map((x0) => wheel(x0, -2) + wheel(x0, h - 7)).join("");
    svg += `<rect x="3" y="4" width="${w - 6}" height="${h - 8}" rx="${h * 0.32}" fill="${c}" stroke="${dk}" stroke-width="1.5"/>`;
    // Bonnet and boot lines, glass all round the cabin, and the roof.
    svg += `<path d="M ${w * 0.93} ${h * 0.2} Q ${w * 0.985} ${h / 2} ${w * 0.93} ${h * 0.8}" fill="none" stroke="${dk}" stroke-width="1.2" stroke-opacity="0.6"/>`;
    svg += `<rect x="${w * cab[0]}" y="${h * 0.1}" width="${w * (cab[1] - cab[0])}" height="${h * 0.8}" rx="${h * 0.22}" fill="${glass}"/>`;
    svg += `<rect x="${w * roof[0]}" y="${h * 0.14}" width="${w * (roof[1] - roof[0])}" height="${h * 0.72}" rx="${h * 0.16}" fill="${c}"/>`;
    svg += `<rect x="${w * roof[0] + 6}" y="${h * 0.22}" width="${w * (roof[1] - roof[0]) - 12}" height="${h * 0.12}" rx="4" fill="${lt}" fill-opacity="0.55"/>`;
    if (S.rails) svg += [0.17, 0.83].map((k) => `<rect x="${w * roof[0] + 4}" y="${h * k - 2}" width="${w * (roof[1] - roof[0]) - 8}" height="4" rx="2" fill="#2a2c30"/>`).join("");
    // A panoramic glass roof on the electric shapes.
    if (S.clad) svg += `<rect x="${w * roof[0] + 10}" y="${h * 0.3}" width="${w * (roof[1] - roof[0]) - 20}" height="${h * 0.4}" rx="${h * 0.08}" fill="${glass}" fill-opacity="0.8"/>`;
    // Mirrors, a light bar across the front and one across the rear.
    svg += [[-6, 0.06], [h - 2, 0]].map(([y]) => `<rect x="${w * (cab[1] - 0.06)}" y="${y}" width="16" height="8" rx="3" fill="${c}" stroke="${dk}" stroke-width="1"/>`).join("");
    svg += `<rect x="${w - 8}" y="${h * 0.12}" width="5" height="${h * 0.76}" rx="2" fill="#f4efe0"/>`;
    svg += `<rect x="3" y="${h * 0.1}" width="5" height="${h * 0.8}" rx="2" fill="#b3262d"/>`;
    if (f.charging && carCharging(this.st(f.charging))) svg += this.chargeGlow(w * 0.07, 6);
    return svg;
  }

  /** A pulsing green glow at a car's charge port. */
  chargeGlow(x, y) {
    return `<g class="pulse"><circle cx="${x}" cy="${y}" r="16" fill="#34c759" fill-opacity="0.35"/></g><circle cx="${x}" cy="${y}" r="5" fill="#6dff8a" stroke="#1e7a34" stroke-width="1.5"/>`;
  }

  /** A car in 3D, or its dashed parking space when it is away. */
  car3d(f, w, h, q) {
    const v = this.view3d();
    const kind = (FURNITURE[f.type] || {}).car;
    if (!this.carPresent(f)) {
      const pts = furnitureCorners(f, w, h).map(([x, y]) => v.proj(x, y, 0));
      return `<polygon points="${pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${this.mode() === "night" ? "#8a93a8" : "#9aa3b5"}" stroke-width="2" stroke-dasharray="9 7"/>`;
    }
    const c = this.carColor(f);
    const S = carShape(kind);
    const body = { top: hexMix(c, "#ffffff", 0.16), side: c, side2: hexMix(c, "#000000", 0.26), edge: hexMix(c, "#000000", 0.4) };
    const lower = { top: c, side: hexMix(c, "#000000", 0.1), side2: hexMix(c, "#000000", 0.36), edge: "none" };
    const glass = { top: "#3b4858", side: "#5d6d82", side2: "#2a3542", edge: "none" };
    const clad = { top: "#2a2c30", side: "#323438", side2: "#1d1f22", edge: "none" };
    const O = { noLight: true };
    const W = (lx, ly) => furnitureLocalToWorld(f, w, h, lx, ly);
    const P = (lx, ly, z) => v.proj(...W(lx, ly), z);
    const pts = (arr) => arr.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ");
    const poly = (arr, fill, extra = "") => `<polygon points="${pts(arr)}" fill="${fill}" ${extra}/>`;
    // A rounded outline in local coordinates, each corner with its own height (zf of local x).
    const ring = (x0, y0, x1, y1, r, zf) => {
      const out = [];
      const cs = [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]];
      for (const [cx2, cy2, a0] of cs) for (let k = 0; k <= 3; k++) {
        const an = ((a0 + k * 30) * Math.PI) / 180;
        const lx = cx2 + Math.cos(an) * r;
        out.push([...W(lx, cy2 + Math.sin(an) * r), typeof zf === "function" ? zf(lx) : zf]);
      }
      return out;
    };
    // The sides between two rings (same corner count), front faces only; then the top ring as a lid.
    // Front faces are found from their winding on screen, so sloping glass (windscreen, rear window)
    // is right from every angle, also straight from above.
    const area2 = (q) => q.reduce((acc, p2, i) => acc + p2[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * p2[1], 0);
    const shell = (a, b, col, lid) => {
      const n = a.length;
      let pa = 0;
      for (let i = 0; i < n; i++) pa += a[i][0] * a[(i + 1) % n][1] - a[(i + 1) % n][0] * a[i][1];
      const sgn = pa > 0 ? 1 : -1;
      const quads = [];
      let best = -Infinity;
      let ref = 1;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        const q = [a[i], a[k], b[k], b[i]].map(([x, y, z]) => v.proj(x, y, z));
        const x1 = (a[i][0] + b[i][0]) / 2, y1 = (a[i][1] + b[i][1]) / 2, x2 = (a[k][0] + b[k][0]) / 2, y2 = (a[k][1] + b[k][1]) / 2;
        const nx = (y2 - y1) * sgn, ny = -(x2 - x1) * sgn;
        const L2 = Math.hypot(nx, ny) || 1;
        // The face that points most towards the viewer is surely seen: its winding is the reference.
        const score = (v.persp ? nx * (v.cx - (x1 + x2) / 2) + ny * (v.cy - (y1 + y2) / 2) : nx * v.sin + ny * v.cos) / L2;
        const ar = area2(q);
        if (score > best && Math.abs(ar) > 1e-3) { best = score; ref = Math.sign(ar); }
        const lit = v.persp ? nx + ny * 0.6 < 0 : nx * v.cos - ny * v.sin < 0;
        quads.push({ q, ar, lit });
      }
      let out = "";
      for (const { q, ar, lit } of quads) {
        if (Math.sign(ar) !== ref || Math.abs(ar) < 0.5) continue;
        out += poly(q, lit ? col.side : col.side2, `stroke="${lit ? col.side : col.side2}" stroke-width="0.7"`);
      }
      if (lid) out += poly(b.map(([x, y, z]) => v.proj(x, y, z)), col.top);
      return out;
    };
    // Is the side of the car with this local outward normal turned towards the viewer?
    const [ox, oy] = W(w / 2, h / 2);
    const faces = (nxl, nyl, lx, ly) => {
      const [px, py] = W(w / 2 + nxl, h / 2 + nyl);
      const nx = px - ox, ny = py - oy;
      const [wx, wy] = W(lx, ly);
      return v.persp ? nx * (v.cx - wx) + ny * (v.cy - wy) > 0 : nx * v.sin + ny * v.cos > 0;
    };
    const { b0, belt, roof: rz, R } = S;
    const xa = w * S.cab[1];
    // The body line: full height at the cabin, sloping down over the bonnet (and a little to a sedan's boot).
    const shoulder = (lx) => (lx > xa ? belt - (S.hood * (lx - xa)) / (w - xa) : lx < w * S.cab[0] && S.trunk ? belt - S.trunk : belt);
    const wheelsX = [w * 0.17 + R * 0.2, w * 0.81];
    // A wheel: tyre, rim and hub on the outer face (axis across the car).
    const wheel = (lx, out) => {
      const yo = out < 0 ? -1 : h + 1;
      const yi = out < 0 ? 16 : h - 16;
      const N = 16;
      const disc = (y, r) => Array.from({ length: N }, (_, k) => P(lx + Math.cos((k / N) * Math.PI * 2) * r, y, R + Math.sin((k / N) * Math.PI * 2) * r));
      const a = disc(yi, R);
      const b = disc(yo, R);
      let svg2 = poly(a, "#141518");
      for (let k = 0; k < N; k++) svg2 += poly([a[k], a[(k + 1) % N], b[(k + 1) % N], b[k]], "#1c1d20");
      if (!faces(0, out, lx, out < 0 ? 0 : h)) return svg2;
      svg2 += poly(b, "#232427");
      svg2 += poly(disc(yo + (out < 0 ? -0.5 : 0.5), R * 0.64), "#a9afb7", `stroke="#6f757d" stroke-width="0.8"`);
      // Five spokes' worth of shadow keeps the rim from looking like a plate.
      const spk = Array.from({ length: 5 }, (_, k) => {
        const an = (k / 5) * Math.PI * 2 + 0.3;
        const p0 = P(lx, yo + out, R);
        const p1 = P(lx + Math.cos(an) * R * 0.6, yo + out, R + Math.sin(an) * R * 0.6);
        return `<line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${p1[0].toFixed(1)}" y2="${p1[1].toFixed(1)}" stroke="#7c828a" stroke-width="2.2"/>`;
      }).join("");
      return svg2 + spk + poly(disc(yo + out, R * 0.18), "#3a3d42");
    };
    let svg = "";
    // Wheels on the far side go behind the body.
    for (const out of [-1, 1]) if (!faces(0, out, w / 2, out < 0 ? 0 : h)) for (const lx of wheelsX) svg += wheel(lx, out);
    // Body: dark trim along the sills, a lower body bulging out to the widest point, then the shoulder with the bonnet.
    const r0 = h * 0.26;
    const sill = ring(8, 9, w - 8, h - 9, r0, b0);
    const waist = ring(2, 2, w - 2, h - 2, h * 0.3, (lx) => Math.min(shoulder(lx) - 10, b0 + (belt - b0) * 0.55));
    const top = ring(5, 5, w - 5, h - 5, h * 0.28, shoulder);
    svg += shell(sill, waist, S.clad ? clad : lower, false);
    svg += shell(waist, top, body, true);
    // Wheel arches on the near side, then those wheels.
    for (const out of [-1, 1]) if (faces(0, out, w / 2, out < 0 ? 0 : h)) for (const lx of wheelsX) {
      const ya = out < 0 ? 1.5 : h - 1.5;
      const arch = Array.from({ length: 11 }, (_, k) => P(lx + Math.cos((k / 10) * Math.PI) * (R + 5), ya, R + Math.sin((k / 10) * Math.PI) * (R + 5)));
      svg += poly(arch, S.clad ? "#1f2124" : hexMix(c, "#000000", 0.55)) + wheel(lx, out);
    }
    // Lights: slim lamps on the nose, a bar across the rear, following the rounded corners; only on the end that is seen.
    const rT = h * 0.28;
    const edgeX = (y, front) => {
      const dy = y < 5 + rT ? 5 + rT - y : y > h - 5 - rT ? y - (h - 5 - rT) : 0;
      const off = rT - Math.sqrt(Math.max(0, rT * rT - dy * dy)) - 0.6;
      return front ? w - 5 - off : 5 + off;
    };
    const lampBand = (y0, y1, front, za, zb, fill, stroke) => {
      const ys = Array.from({ length: 7 }, (_, k) => y0 + ((y1 - y0) * k) / 6);
      const upper = ys.map((y) => P(edgeX(y, front), y, za));
      const lowerB = ys.slice().reverse().map((y) => P(edgeX(y, front), y, zb));
      return poly([...upper, ...lowerB], fill, `stroke="${stroke}" stroke-width="0.6"`);
    };
    if (faces(1, 0, w, h / 2)) {
      const zl = shoulder(w - 5) - 6;
      svg += lampBand(12, h * 0.34, true, zl, zl - 5, "#f7f3e8", "#cfc9b8") + lampBand(h * 0.66, h - 12, true, zl, zl - 5, "#f7f3e8", "#cfc9b8");
      svg += lampBand(h * 0.34, h * 0.66, true, zl - 1.5, zl - 3, "#e9e4d6", "#e9e4d6");
    } else {
      const zl = shoulder(5) - 8;
      svg += lampBand(10, h - 10, false, zl, zl - 5, "#b3262d", "#7d1a1f");
    }
    // The glasshouse as one tapering piece, with body-coloured pillars, then the roof.
    const gBase = ring(w * S.cab[0], 11, xa, h - 11, h * 0.2, (lx) => shoulder(lx));
    const gTop = ring(w * S.top[0], 19, w * S.top[1], h - 19, h * 0.14, rz);
    svg += shell(gBase, gTop, glass, false);
    for (const out of [-1, 1]) if (faces(0, out, w / 2, out < 0 ? 0 : h)) {
      const yb = out < 0 ? 11 : h - 11;
      const yt = out < 0 ? 19 : h - 19;
      // B pillar in the middle of the side glass, and the C pillar at the back.
      // Black trim along the bottom of the side windows.
      const tr0 = P(w * S.cab[0] + 6, yb, belt + 1.5);
      const tr1 = P(xa - 6, yb, belt + 1.5);
      svg += `<line x1="${tr0[0].toFixed(1)}" y1="${tr0[1].toFixed(1)}" x2="${tr1[0].toFixed(1)}" y2="${tr1[1].toFixed(1)}" stroke="#15171a" stroke-width="2" stroke-linecap="round"/>`;
      for (const [k, wd] of S.top[0] - S.cab[0] > 0.1 ? [[0.5, 7]] : [[0.5, 7], [0.06, 12]]) {
        const xb = w * (S.cab[0] + (xa / w - S.cab[0]) * k);
        const xt = w * (S.top[0] + (S.top[1] - S.top[0]) * k);
        svg += poly([P(xb, yb, belt), P(xb + wd, yb, belt), P(xt + wd * 0.8, yt, rz), P(xt, yt, rz)], hexMix(c, "#000000", 0.18));
      }
    }
    const roofRing = ring(w * S.top[0] + 1, 19, w * S.top[1] - 1, h - 19, h * 0.14, rz + 3);
    svg += shell(ring(w * S.top[0] + 1, 19, w * S.top[1] - 1, h - 19, h * 0.14, rz), roofRing, body, true);
    if (S.clad) svg += poly(ring(w * S.top[0] + 12, h * 0.3, w * S.top[1] - 12, h * 0.7, h * 0.07, rz + 3.2).map(([x, y, z]) => v.proj(x, y, z)), "#222a35");
    if (S.rails) for (const [y0, y1] of [[21, 25], [h - 25, h - 21]]) svg += this.prism(ring(w * (S.top[0] + 0.02), y0, w * (S.top[1] - 0.02), y1, 1.5, 0).map(([x, y]) => [x, y]), rz + 3, rz + 6, clad, O);
    // Door mirrors on the side that is seen.
    for (const out of [-1, 1]) if (faces(0, out, xa, out < 0 ? 0 : h)) {
      const y0 = out < 0 ? -7 : h - 3;
      const y1 = out < 0 ? 3 : h + 7;
      svg += shell(ring(xa - 22, y0, xa - 8, y1, 2, belt + 4), ring(xa - 22, y0, xa - 8, y1, 2, belt + 14), body, true);
    }
    if (f.charging && carCharging(this.st(f.charging))) {
      // The charge port sits at the left rear: drawn only when that side is seen.
      if (faces(0, -1, w * 0.07, 0)) {
        const [px, py] = v.proj(...furnitureLocalToWorld(f, w, h, w * 0.07, 2), S.belt - 12);
        svg += this.chargeGlow(px, py);
      }
    }
    return svg;
  }

  /* ---------- Lamps and LED strips placed as furniture ---------- */

  /** Colours of a lamp shade lit from inside (or plain linen when off). */
  shadeColors(L, q) {
    return L && L.on
      ? { top: paler(L.rgb, 0.6), side: paler(L.rgb, 0.45), side2: paler(L.rgb, 0.3), edge: "none" }
      : { top: q.linen, side: q.linenSide, side2: q.linenSide2, edge: q.line };
  }

  /** The glow of an LED strip under a piece: a bright line along its lit edges and a soft wash on the floor. */
  ledGlow(f, w, h, L) {
    const u = this.uid;
    const i = this.c.furniture.indexOf(f);
    const night = this.mode() === "night";
    const col = `rgb(${L.rgb.join(",")})`;
    const a = (0.35 + 0.65 * L.level) * (night ? 1 : 0.8);
    const line = (off) => this.ledEdges(f, w, h).map(([x1, y1, x2, y2]) => {
      // Outward normal of the edge, so the light lies on the floor beside the piece.
      const L2 = Math.hypot(x2 - x1, y2 - y1) || 1;
      let nx = -(y2 - y1) / L2;
      let ny = (x2 - x1) / L2;
      if (nx * ((x1 + x2) / 2 - w / 2) + ny * ((y1 + y2) / 2 - h / 2) < 0) [nx, ny] = [-nx, -ny];
      return `M${(x1 + nx * off).toFixed(1)} ${(y1 + ny * off).toFixed(1)} L${(x2 + nx * off).toFixed(1)} ${(y2 + ny * off).toFixed(1)}`;
    }).join(" ");
    const pad = 90;
    return `<g class="glow" clip-path="url(#cpall-${u})" style="mix-blend-mode:${night ? "screen" : "normal"}">
      <mask id="lm-${u}-${i}" maskUnits="userSpaceOnUse" x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}">
        <rect x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}" fill="#fff"/><rect width="${w}" height="${h}" fill="#000"/></mask>
      <g transform="${furnitureTransform(f, w, h)}"><g mask="url(#lm-${u}-${i})">
        <path d="${line(16)}" stroke="${col}" stroke-width="34" stroke-opacity="${(a * 0.5).toFixed(3)}" stroke-linecap="round" fill="none" filter="url(#lb-${u})"/>
        <path d="${line(3)}" stroke="${paler(L.rgb, 0.35)}" stroke-width="5" stroke-opacity="${Math.min(1, a).toFixed(3)}" stroke-linecap="round" fill="none" filter="url(#ct-${u})"/>
      </g></g></g>`;
  }

  /** Tap target for a lamp or LED piece in the 2D plan. */
  lampHit2d(f, w, h) {
    const i = this.c.furniture.indexOf(f);
    let shapes;
    if (isLampPiece(f)) {
      shapes = lampHeads(f, w, h, this.ceil(), this.lampBase(f)).map((hd) => `<circle cx="${hd.lx}" cy="${hd.ly}" r="${Math.max(18, hd.r + 8)}"/>`).join("");
      if (f.type === "spot_rail" || f.type === "pendant_cluster") shapes += `<rect x="-6" y="-6" width="${w + 12}" height="${h + 12}"/>`;
    } else if ((FURNITURE[f.type] || {}).xmas) shapes = `<rect x="-10" y="-16" width="${w + 20}" height="${h + 32}"/>`;
    else if (f.type === "ac_panel") shapes = `<rect x="-10" y="-14" width="${w + 20}" height="${h + 28}"/>`;
    else shapes = `<rect x="-6" y="-6" width="${w + 12}" height="${h + 12}"/>`;
    return `<g class="room-hit" data-lamp="${i}" fill="transparent" transform="${furnitureTransform(f, w, h)}">${shapes}</g>`;
  }

  /**
   * A lamp shade drawn solid, as a body of revolution: dome, globe, drum (lamp shade)
   * or disc (flush ceiling lamp). `proj(x, y, z)` maps to screen; the same code draws the
   * flat plan (proj drops z) and the 3D views. Lit translucent shades (opal, paper,
   * fabric) glow through; woven and slatted shades show the bulb between fibres or slats.
   * Gradients and patterns go into `defs`.
   */
  shadeBody(proj, x, y, z0, z1, R, shape, shade, fin, L, defs) {
    const id = `sb-${this.uid}-${(this._sid = (this._sid || 0) + 1)}`;
    const on = !!(L && L.on);
    const prof = {
      dome: (t) => R * (0.14 + 0.86 * Math.sqrt(Math.max(0, 1 - t * t))),
      globe: (t) => R * Math.max(0.16, Math.sin(Math.PI * (0.05 + 0.9 * t))),
      drum: (t) => R * (1 - 0.2 * t),
      disc: (t) => R * (1 - 0.06 * t),
    }[shape];
    const T = shape === "globe" ? [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1] : [0, 0.25, 0.5, 0.75, 1];
    const N = 28;
    const ring = (t, rk = 1) => Array.from({ length: N }, (_, k) => {
      const ang = (k / N) * Math.PI * 2;
      const r = prof(t) * rk;
      return proj(x + Math.cos(ang) * r, y + Math.sin(ang) * r, z0 + (z1 - z0) * t);
    });
    const P = (pts) => pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ");
    const sil = hull(T.flatMap((t) => ring(t)));
    const [cx, cy] = proj(x, y, (z0 + z1) / 2);
    const sR = Math.max(2, ...sil.map(([px, py]) => Math.hypot(px - cx, py - cy)));
    const rgb = on ? L.rgb : null;
    const lhex = on ? `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}` : fin;
    const translucent = ["opal", "paper", "fabric"].includes(shade);
    const open = shade === "woven" || shade === "slats";
    const grad = (stops, fx = 0.32, fy = 0.28) => {
      const gid = `${id}-${defs.length}`;
      defs.push(`<radialGradient id="${gid}" cx="0.5" cy="0.5" r="0.55" fx="${fx}" fy="${fy}">${stops.map(([o, c, op = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op}"/>`).join("")}</radialGradient>`);
      return `url(#${gid})`;
    };
    let base;
    if (open) base = on ? grad([[0, "#ffffff"], [0.3, paler(rgb, 0.65)], [1, hexMix(fin, "#000000", 0.35)]], 0.5, 0.5) : grad([[0, "#5a4a3a"], [1, "#221c16"]], 0.5, 0.5);
    else if (translucent && on) base = grad([[0, "#ffffff"], [0.5, hexMix(hexMix(lhex, "#ffffff", 0.8), fin, 0.15)], [1, hexMix(hexMix(lhex, "#ffffff", 0.45), fin, 0.3)]], 0.45, 0.42);
    else {
      // The outside of a shade is lit by the room, not by its own bulb: in a dark room it is dim.
      const amb = this.mode() === "night" ? 0.42 : 0.08;
      const f2 = hexMix(fin, "#000000", amb);
      base = grad([[0, hexMix(f2, "#ffffff", 0.35)], [0.55, f2], [1, hexMix(f2, "#000000", 0.4)]]);
    }
    let svg = `<polygon points="${P(sil)}" fill="${base}"/>`;
    // A bulb glowing between the fibres or slats.
    if (open) {
      const bulb = on ? grad([[0, "#ffffff"], [0.5, paler(rgb, 0.8)], [1, paler(rgb, 0.4), 0]], 0.5, 0.5) : grad([[0, "#9a948a"], [1, "#4a463f", 0]], 0.5, 0.5);
      svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(sR * 0.42).toFixed(1)}" fill="${bulb}"/>`;
    }
    const dark = hexMix(fin, "#000000", 0.45);
    if (shade === "woven") {
      const st = Math.max(2.4, sR / 6);
      const pid = `${id}-w`;
      defs.push(`<pattern id="${pid}" patternUnits="userSpaceOnUse" width="${st.toFixed(1)}" height="${st.toFixed(1)}" patternTransform="rotate(45 ${cx.toFixed(1)} ${cy.toFixed(1)})">
        <rect width="${st.toFixed(1)}" height="${(st * 0.42).toFixed(1)}" fill="${fin}"/><rect width="${(st * 0.42).toFixed(1)}" height="${st.toFixed(1)}" fill="${hexMix(fin, "#000000", 0.12)}"/></pattern>`);
      svg += `<polygon points="${P(sil)}" fill="url(#${pid})"/>`;
      // Woven bands where the tiers meet.
      for (const t of shape === "globe" ? [0.2, 0.5, 0.8] : [0.05, 0.55]) svg += `<polygon points="${P(ring(t))}" fill="none" stroke="${dark}" stroke-width="${Math.max(0.8, sR * 0.05).toFixed(1)}" stroke-opacity="0.7"/>`;
    } else if (shade === "slats") {
      const n = 14;
      const wd = Math.max(1.1, sR * 0.12);
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2;
        const pts = T.map((t) => proj(x + Math.cos(ang) * prof(t), y + Math.sin(ang) * prof(t), z0 + (z1 - z0) * t));
        svg += `<polyline points="${P(pts)}" fill="none" stroke="${fin}" stroke-width="${wd.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      svg += `<polygon points="${P(ring(T[T.length - 1]))}" fill="${dark}"/>`;
    } else if (shade === "paper") {
      for (let k = 1; k < 9; k++) svg += `<polygon points="${P(ring(k / 9))}" fill="none" stroke="${dark}" stroke-width="0.7" stroke-opacity="${on ? 0.25 : 0.35}"/>`;
    } else if (shade === "fabric") {
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const pts = [0, 1].map((t) => proj(x + Math.cos(ang) * prof(t), y + Math.sin(ang) * prof(t), z0 + (z1 - z0) * t));
        svg += `<polyline points="${P(pts)}" fill="none" stroke="${dark}" stroke-width="0.6" stroke-opacity="0.14"/>`;
      }
    }
    // Volume: darker towards the edge, away from the light (upper left).
    svg += `<polygon points="${P(sil)}" fill="${grad([[0, "#000", 0], [0.6, "#000", 0.06], [1, "#000", on && (translucent || open) ? 0.16 : 0.38]])}"/>`;
    if (shade === "smooth" || shade === "opal") {
      svg += `<ellipse cx="${(cx - sR * 0.32).toFixed(1)}" cy="${(cy - sR * 0.36).toFixed(1)}" rx="${(sR * 0.3).toFixed(1)}" ry="${(sR * 0.16).toFixed(1)}" transform="rotate(-30 ${(cx - sR * 0.32).toFixed(1)} ${(cy - sR * 0.36).toFixed(1)})" fill="#fff" fill-opacity="${on ? 0.3 : 0.5}"/>`;
    }
    // Light spilling out under the shade warms its lower edge.
    if (on && !translucent) {
      const [bx, by] = proj(x, y, z0);
      const [tx, ty] = proj(x, y, z1);
      if (Math.hypot(tx - bx, ty - by) < sR * 0.6) {
        // Seen from above: the light shows as a warm edge all round the shade.
        svg += `<polygon points="${P(sil)}" fill="${grad([[0, "#000", 0], [0.72, paler(rgb, 0.4), 0], [0.93, paler(rgb, 0.5), 0.4], [1, paler(rgb, 0.5), 0.2]], 0.5, 0.5)}"/>`;
      } else {
        const gid = `${id}-u`;
        defs.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}">
          <stop offset="0" stop-color="${paler(rgb, 0.5)}" stop-opacity="0.6"/><stop offset="0.35" stop-color="${paler(rgb, 0.3)}" stop-opacity="0.18"/><stop offset="1" stop-color="${paler(rgb, 0.3)}" stop-opacity="0"/></linearGradient>`);
        svg += `<polygon points="${P(sil)}" fill="url(#${gid})"/>`;
      }
    }
    // The open rim at the bottom: a thin edge, glowing where the light leaves the shade.
    // Seen from the side only its near half shows; the far half is behind the shade.
    if (shape === "dome" || shape === "drum") {
      const [bx, by] = proj(x, y, z0);
      const [tx, ty] = proj(x, y, z1);
      const dl = Math.hypot(tx - bx, ty - by);
      const r0 = ring(0);
      const r0b = ring(0, 0.93);
      const near = (pts) => {
        if (dl < sR * 0.12) return [pts.concat([pts[0]])];
        // Points on the far side of the rim are hidden; cut the ring into visible runs.
        const vis = pts.map(([px, py]) => ((px - bx) * (tx - bx) + (py - by) * (ty - by)) / dl <= sR * 0.05);
        const start = vis.findIndex((v2, k) => !v2 && vis[(k + 1) % vis.length]);
        if (start < 0) return vis.every(Boolean) ? [pts.concat([pts[0]])] : [];
        const runs = [];
        let cur = [];
        for (let k = 1; k <= pts.length; k++) {
          const j = (start + k) % pts.length;
          if (vis[j]) cur.push(pts[j]);
          else if (cur.length) {
            runs.push(cur);
            cur = [];
          }
        }
        if (cur.length) runs.push(cur);
        return runs;
      };
      const line = (pts, attrs) => near(pts).map((run) => `<polyline points="${P(run)}" fill="none" stroke-linecap="round" ${attrs}/>`).join("");
      if (on) svg += line(r0, `stroke="${paler(rgb, 0.4)}" stroke-width="${Math.max(2.5, sR * 0.14).toFixed(1)}" stroke-opacity="0.45" filter="url(#ct-${this.uid})"`);
      svg += line(r0, `stroke="${on ? paler(rgb, 0.7) : hexMix(fin, "#ffffff", 0.2)}" stroke-width="${on ? 1.5 : 1.1}" stroke-opacity="${on ? 1 : 0.7}"`)
        + line(r0b, `stroke="${dark}" stroke-width="0.8" stroke-opacity="0.5"`);
    }
    svg += `<polygon points="${P(sil)}" fill="none" stroke="${dark}" stroke-width="0.7" stroke-opacity="0.55"/>`;
    return svg;
  }

  /** A lamp seen from above (local coordinates), with a halo when it is on. */
  lamp2d(f, w, h, q, L) {
    const u = this.uid;
    const i = this.c.furniture.indexOf(f);
    const on = !!(L && L.on);
    const night = this.mode() === "night";
    const gid = `lh-${u}-${i}`;
    const defs = [];
    if (on) {
      const a = 0.45 + 0.5 * L.level;
      defs.push(`<radialGradient id="${gid}"><stop offset="0" stop-color="${paler(L.rgb, 0.7)}" stop-opacity="${Math.min(1, a * (night ? 1 : 0.85)).toFixed(3)}"/>
        <stop offset="0.35" stop-color="rgb(${L.rgb.join(",")})" stop-opacity="${(a * 0.45).toFixed(3)}"/>
        <stop offset="1" stop-color="rgb(${L.rgb.join(",")})" stop-opacity="0"/></radialGradient>`);
    }
    const blend = `style="mix-blend-mode:${night ? "screen" : "normal"}"`;
    const halo = (x, y, R) => (on ? `<circle cx="${x}" cy="${y}" r="${R.toFixed(1)}" fill="url(#${gid})" ${blend}/>` : "");
    const fin = lampFinish(f);
    const shade = lampShade(f);
    const flat = (x, y) => [x, y];
    const body = (hd, shape) => this.shadeBody(flat, hd.lx, hd.ly, hd.z0, hd.z1, hd.r, shape, shade, fin, L, defs);
    const ln = `stroke="${hexMix(fin, "#000000", 0.5)}" stroke-width="1"`;
    const lens = on ? "#fff" : "#3a3a3a";
    const heads = lampHeads(f, w, h, this.ceil(), this.lampBase(f));
    const spotHead = (hd, k = 2.6) => halo(hd.lx, hd.ly, hd.r * k)
      + `<circle cx="${hd.lx}" cy="${hd.ly}" r="${hd.r}" fill="${fin}" ${ln}/><circle cx="${hd.lx}" cy="${hd.ly}" r="${(hd.r * 0.55).toFixed(1)}" fill="${lens}"/>`;
    const cordC = "#1e1e20";
    let svg = "";
    switch (f.type) {
      case "ceiling_flush":
        svg = halo(heads[0].lx, heads[0].ly, heads[0].r * 2.1) + body(heads[0], "disc");
        break;
      case "spot":
        svg = spotHead(heads[0]);
        break;
      case "led_strip": {
        // One even line of light: a wide soft wash and a bright core.
        const col = on ? `rgb(${L.rgb.join(",")})` : "#55575c";
        if (on) svg += [[26, 0.16], [12, 0.3]].map(([sw, op]) => `<line x1="2" y1="${h / 2}" x2="${w - 2}" y2="${h / 2}" stroke="${col}" stroke-width="${sw}" stroke-opacity="${(op * (0.5 + L.level)).toFixed(2)}" stroke-linecap="round" ${blend}/>`).join("");
        svg += `<rect x="0" y="${h / 2 - 2}" width="${w}" height="4" rx="2" fill="${on ? paler(L.rgb, 0.75) : fin}" ${ln}/>`;
        break;
      }
      case "spot_rail":
        svg = heads.map((hd) => halo(hd.lx, hd.ly, hd.r * 3)).join("")
          + `<rect x="0" y="${h / 2 - 2}" width="${w}" height="4" rx="2" fill="${fin}" ${ln}/>` + heads.map((hd) => spotHead(hd, 0)).join("");
        break;
      case "pendant_bar":
        svg = heads.map((hd) => halo(hd.lx, hd.ly, hd.r * 2.2)).join("")
          + `<rect x="2" y="${h / 2 - 1.5}" width="${w - 4}" height="3" rx="1.5" fill="${cordC}"/>` + heads.map((hd) => body(hd, pendantShape(f))).join("");
        break;
      case "pendant_cluster":
        svg = heads.map((hd) => halo(hd.lx, hd.ly, hd.r * 2.4)).join("")
          + heads.map((hd) => `<line x1="${w / 2}" y1="${h / 2}" x2="${hd.lx}" y2="${hd.ly}" stroke="${cordC}" stroke-width="1"/>`).join("")
          + `<circle cx="${w / 2}" cy="${h / 2}" r="5" fill="${cordC}"/>` + heads.map((hd) => body(hd, pendantShape(f))).join("");
        break;
      case "pendant_dome":
      case "pendant_globe":
        svg = halo(heads[0].lx, heads[0].ly, heads[0].r * (f.type === "pendant_globe" ? 2.4 : 1.9)) + body(heads[0], pendantShape(f));
        break;
      case "wall_updown":
      case "wall_lantern": {
        // Seen from above: a small fitting on the wall, with its glass lit when on.
        const hd = heads[0];
        const dk = hexMix(fin, "#000000", 0.35);
        svg = halo(w / 2, h, Math.max(w, h) * 2.2)
          + `<rect x="${w * 0.3}" y="0" width="${w * 0.4}" height="${h * 0.3}" fill="${dk}"/>`
          + (f.type === "wall_lantern"
            ? `<rect x="1" y="${h * 0.25}" width="${w - 2}" height="${h * 0.72}" rx="1.5" fill="${dk}"/><rect x="3" y="${h * 0.33}" width="${w - 6}" height="${h * 0.56}" fill="${on ? paler(L.rgb, 0.7) : "#3b4048"}"/>`
            : `<circle cx="${hd.lx}" cy="${hd.ly}" r="${hd.r}" fill="${fin}" ${ln}/><circle cx="${hd.lx}" cy="${hd.ly}" r="${(hd.r * 0.55).toFixed(1)}" fill="${on ? paler(L.rgb, 0.75) : "#3b4048"}"/>`);
        break;
      }
      default:
        // Floor lamp, table lamp and the lamp on a nightstand: a drum shade seen from above.
        svg = halo(heads[0].lx, heads[0].ly, heads[0].r * 2.4) + body(heads[0], "drum");
        break;
    }
    return (defs.length ? `<defs>${defs.join("")}</defs>` : "") + svg;
  }

  /** A circle of plan points around (x, y). */
  circ(x, y, r, n = 14) {
    return Array.from({ length: n }, (_, k) => [x + Math.cos((k / n) * Math.PI * 2) * r, y + Math.sin((k / n) * Math.PI * 2) * r]);
  }

  /** A soft cone of light in 3D, from a ring at zA to a ring at zB, fading towards zB. */
  cone3d(x, y, zA, rA, zB, rB, col, a, soft = false) {
    const v = this.view3d();
    const pts = [];
    for (let k = 0; k < 18; k++) {
      const t = (k / 18) * Math.PI * 2;
      pts.push(v.proj(x + Math.cos(t) * rA, y + Math.sin(t) * rA, zA), v.proj(x + Math.cos(t) * rB, y + Math.sin(t) * rB, zB));
    }
    const hp = hull(pts);
    const [ax, ay] = v.proj(x, y, zA);
    const [bx, by] = v.proj(x, y, zB);
    const id = `lc-${this.uid}-${this._lightDefs.length}`;
    // Light thins out with distance from the lamp: fast at first, then slowly.
    const stops = [[0, 1], [0.12, 0.72], [0.35, 0.4], [0.65, 0.18], [1, 0.05]]
      .map(([o, m]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${Math.min(0.9, a * m).toFixed(3)}"/>`).join("");
    if (Math.hypot(bx - ax, by - ay) < 3) {
      // Seen straight along the beam: a round pool instead of a cone.
      const R = Math.max(...hp.map(([px, py]) => Math.hypot(px - ax, py - ay)));
      this._lightDefs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="${R.toFixed(1)}">${stops}</radialGradient>`);
    } else {
      this._lightDefs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}">${stops}</linearGradient>`);
    }
    return `<polygon points="${hp.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="url(#${id})" filter="url(#${soft ? "cb" : "ct"}-${this.uid})" style="mix-blend-mode:${this._lightBlend}"/>`;
  }

  /** A round glow on screen around a point in 3D (the light right at a bulb or shade). */
  halo3d(x, y, z, R, rgb, a) {
    const v = this.view3d();
    const [sx, sy] = v.proj(x, y, z);
    const [ex, ey] = v.proj(x + R, y, z);
    const sr = Math.max(4, Math.hypot(ex - sx, ey - sy));
    const id = `lo-${this.uid}-${this._lightDefs.length}`;
    this._lightDefs.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${paler(rgb, 0.75)}" stop-opacity="${Math.min(1, a).toFixed(3)}"/>
      <stop offset="0.4" stop-color="rgb(${rgb.join(",")})" stop-opacity="${(a * 0.4).toFixed(3)}"/><stop offset="1" stop-color="rgb(${rgb.join(",")})" stop-opacity="0"/></radialGradient>`);
    return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${sr.toFixed(1)}" fill="url(#${id})" style="mix-blend-mode:${this._lightBlend}"/>`;
  }

  /** The beams of a lit lamp: down to the floor (or table), and up for floor and table lamps. */
  lampBeams3d(f, L, heads) {
    if (!L || !L.on) return { back: "", front: "" };
    const night = this.mode() === "night";
    const col = `rgb(${L.rgb.join(",")})`;
    const a = (0.2 + 0.45 * L.level) * (night ? 1 : 0.7);
    let back = "";
    let front = "";
    const v = this.view3d();
    for (const hd of heads) {
      const { x, y, z0, z1, r, beam } = hd;
      // The beam ends on what is under the lamp: a table top, a nightstand or the floor.
      const floorZ = f.type === "table_lamp" ? this.lampBase(f) : f.type === "nightstand" ? (FURNITURE.nightstand.z || 48) : this.surfaceUnder(x, y, z0);
      const rB = { wide: 78, narrow: 22, down: Math.max(40, r * 2.2), all: 62, updown: Math.max(26, r * 2.4) }[beam] || 40;
      const rA = Math.max(2, r * (beam === "narrow" ? 0.6 : 0.9));
      const k = beam === "narrow" ? 1.15 : beam === "all" ? 0.7 : 1;
      // Two layers: a faint wide one for the air around the beam, a brighter core.
      back += this.cone3d(x, y, z0, rA * 1.1, floorZ, rB * 1.3, col, a * k * 0.35, true)
        + this.cone3d(x, y, z0, rA * 0.85, floorZ, rB * 0.8, col, a * k * 0.75, true);
      // Where the beam lands: a bright spot with a soft edge.
      const [sx, sy] = v.proj(x, y, floorZ);
      const [ex, ey] = v.proj(x + rB * 0.75, y, floorZ);
      const [fx, fy] = v.proj(x, y + rB * 0.75, floorZ);
      const sid = `ls-${this.uid}-${this._lightDefs.length}`;
      this._lightDefs.push(`<radialGradient id="${sid}"><stop offset="0" stop-color="${paler(L.rgb, 0.6)}" stop-opacity="${Math.min(0.85, a * k * 1.3).toFixed(3)}"/>
        <stop offset="0.55" stop-color="${col}" stop-opacity="${(a * k * 0.5).toFixed(3)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`);
      const rx = Math.hypot(ex - sx, ey - sy);
      const ry = Math.hypot(fx - sx, fy - sy);
      const ang = (Math.atan2(ey - sy, ex - sx) * 180) / Math.PI;
      back += `<ellipse cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${ang.toFixed(1)} ${sx.toFixed(1)} ${sy.toFixed(1)})" fill="url(#${sid})" style="mix-blend-mode:${this._lightBlend}"/>`;
      if (beam === "updown" || beam === "all") front += this.cone3d(x, y, z1, r * 0.85, z1 + (beam === "all" ? 40 : 55), r * 2.6, col, a * 0.65, true);
      // The glow right at the lamp: around a globe or lamp shade, but under a shade that only lights downwards.
      const halo = this.halo3d(x, y, beam === "updown" || beam === "all" ? (z0 + z1) / 2 : z0, Math.max(10, r * (beam === "narrow" ? 2.2 : 1.6)), L.rgb, a * 1.6);
      if (beam === "updown" || beam === "all") front += halo;
      else back += halo;
    }
    return { back, front };
  }

  /**
   * The light of an outdoor wall lamp on its own wall: a fan of light up the wall
   * (op/ned only) and one down to the ground, widening away from the lamp.
   */
  wallWash3d(f, w, h, L, hd) {
    if (!L || !L.on) return { back: "", front: "" };
    const v = this.view3d();
    const night = this.mode() === "night";
    const col = `rgb(${L.rgb.join(",")})`;
    const a = (0.35 + 0.55 * L.level) * (night ? 1 : 0.45);
    const wallH = this.wallH();
    const fan = (zA, zB, spread, k) => {
      const wp = (lx, z) => v.proj(...furnitureLocalToWorld(f, w, h, lx, -0.5), z);
      const pts = [wp(w * 0.2, zA), wp(w * 0.8, zA), wp(w + spread, zB), wp(-spread, zB)];
      const [ax, ay] = wp(w / 2, zA);
      const [bx, by] = wp(w / 2, zB);
      const id = `ww-${this.uid}-${this._lightDefs.length}`;
      this._lightDefs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}">
        <stop offset="0" stop-color="${paler(L.rgb, 0.5)}" stop-opacity="${Math.min(0.95, a * k).toFixed(3)}"/><stop offset="0.45" stop-color="${col}" stop-opacity="${(a * k * 0.4).toFixed(3)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>`);
      return `<polygon points="${pts.map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}" fill="url(#${id})" filter="url(#cb-${this.uid})" style="mix-blend-mode:${this._lightBlend}"/>`;
    };
    const down = fan(hd.z0, 0, 34, 1);
    const up = hd.beam === "updown" ? fan(hd.z1, wallH, 24, 0.9) : fan(hd.z1, Math.min(wallH, hd.z1 + 14), 10, 0.25);
    return { back: down + up, front: "" };
  }

  /** A lamp built in 3D: fixture, cord, and its beams when it is on. */
  lamp3d(f, w, h, spec, q) {
    const v = this.view3d();
    const L = this.pieceLight(f);
    const on = !!(L && L.on);
    const heads = this.lampHeadsWorld(f);
    const ceil = this.ceil();
    const fin = lampFinish(f);
    const shade = lampShade(f);
    const proj = (x, y, z) => v.proj(x, y, z);
    const defs = this._lightDefs;
    const body = (hd, shape) => this.shadeBody(proj, hd.x, hd.y, hd.z0, hd.z1, hd.r, shape, shade, fin, L, defs);
    const metal = { top: fin, side: hexMix(fin, "#000000", 0.15), side2: hexMix(fin, "#000000", 0.35), edge: "none" };
    const lens = on ? { top: fin, side: paler(L.rgb, 0.5), side2: paler(L.rgb, 0.35), edge: "none" } : metal;
    const cordC = this.mode() === "night" ? "#55555c" : "#2a2a2e";
    const cord = (x, y, z0, z1) => {
      const [ax, ay] = v.proj(x, y, z0);
      const [bx, by] = v.proj(x, y, z1);
      return `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${cordC}" stroke-width="1.4" stroke-linecap="round"/>`;
    };
    // A small ceiling cup where a pendant's cord meets the ceiling.
    const canopy = (x, y) => this.prism(this.circ(x, y, 5, 12), ceil - 2.5, ceil, { top: hexMix(fin, "#000000", 0.2), side: fin, side2: hexMix(fin, "#000000", 0.35), edge: "none" }, { noLight: true });
    const wallLamp = spec.lamp === "wall";
    const { back, front } = wallLamp ? this.wallWash3d(f, w, h, L, heads[0]) : this.lampBeams3d(f, L, heads);
    let mid = "";
    const O = { noLight: true };
    switch (f.type) {
      case "ceiling_flush":
        for (const hd of heads) mid += body(hd, "disc");
        break;
      case "wall_updown":
      case "wall_lantern": {
        const hd = heads[0];
        const dk = { top: hexMix(fin, "#000000", 0.3), side: hexMix(fin, "#000000", 0.15), side2: hexMix(fin, "#000000", 0.4), edge: "none" };
        const glassC = on ? { top: paler(L.rgb, 0.75), side: paler(L.rgb, 0.65), side2: paler(L.rgb, 0.5), edge: "none" } : { top: "#4a5059", side: "#5a616b", side2: "#3b4048", edge: "none" };
        const bracket = [[w * 0.3, 0], [w * 0.7, 0], [w * 0.7, h * 0.4], [w * 0.3, h * 0.4]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
        mid += this.prism(bracket, hd.z0 + 2, hd.z1 - 2, dk, O);
        if (f.type === "wall_updown") {
          mid += this.prism(this.circ(hd.x, hd.y, hd.r, 14), hd.z0, hd.z1, { top: fin, side: hexMix(fin, "#000000", 0.1), side2: hexMix(fin, "#000000", 0.35), edge: "none" }, O);
          if (on) mid += this.halo3d(hd.x, hd.y, hd.z1, hd.r * 1.6, L.rgb, 0.9) + this.halo3d(hd.x, hd.y, hd.z0, hd.r * 1.6, L.rgb, 0.9);
        } else {
          const box = (k, z0, z1, col) => this.prism([[w * k, h * k * 0.6], [w * (1 - k), h * k * 0.6], [w * (1 - k), h], [w * k, h]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly)), z0, z1, col, O);
          mid += box(0.12, hd.z0, hd.z0 + 2, dk) + box(0.18, hd.z0 + 2, hd.z1 - 2, glassC) + box(0.05, hd.z1 - 2, hd.z1 + 1.5, dk);
          if (on) mid += this.halo3d(hd.x, hd.y, (hd.z0 + hd.z1) / 2, hd.r * 2, L.rgb, 0.8);
        }
        break;
      }
      case "spot":
        for (const hd of heads) mid += this.prism(this.circ(hd.x, hd.y, hd.r, 10), hd.z0, hd.z1, lens, O);
        break;
      case "led_strip": {
        const z0 = heads[0].z0;
        const strip = [[0, h / 2 - 2], [w, h / 2 - 2], [w, h / 2 + 2], [0, h / 2 + 2]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
        if (on) {
          const [a1, b1] = [v.proj(...furnitureLocalToWorld(f, w, h, 2, h / 2), z0 + 1), v.proj(...furnitureLocalToWorld(f, w, h, w - 2, h / 2), z0 + 1)];
          const ln2 = (sw, op) => `<line x1="${a1[0].toFixed(1)}" y1="${a1[1].toFixed(1)}" x2="${b1[0].toFixed(1)}" y2="${b1[1].toFixed(1)}" stroke="rgb(${L.rgb.join(",")})" stroke-width="${sw}" stroke-opacity="${op}" stroke-linecap="round" style="mix-blend-mode:screen"/>`;
          mid += ln2(16, (0.12 + 0.2 * L.level).toFixed(2)) + ln2(7, (0.25 + 0.3 * L.level).toFixed(2));
        }
        mid += this.prism(strip, z0, z0 + 2, on ? { top: paler(L.rgb, 0.8), side: paler(L.rgb, 0.6), side2: paler(L.rgb, 0.45), edge: "none" } : metal, O);
        break;
      }
      case "spot_rail": {
        const rail = [[0, h / 2 - 2], [w, h / 2 - 2], [w, h / 2 + 2], [0, h / 2 + 2]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
        mid += this.prism(rail, ceil - 4, ceil, metal, O);
        for (const hd of heads) mid += cord(hd.x, hd.y, hd.z1, ceil - 4) + this.prism(this.circ(hd.x, hd.y, hd.r, 10), hd.z0, hd.z1, lens, O);
        break;
      }
      case "pendant_bar": {
        // A thin rod on two cords, with a shade hanging from it per light.
        const zr = Math.max(...heads.map((hd) => hd.z1)) + 8;
        const ends = [[3, h / 2], [w - 3, h / 2]].map(([lx, ly]) => furnitureLocalToWorld(f, w, h, lx, ly));
        const [a1, b1] = [v.proj(...ends[0], zr), v.proj(...ends[1], zr)];
        mid += ends.map(([ex, ey]) => canopy(ex, ey) + cord(ex, ey, zr, ceil)).join("")
          + `<line x1="${a1[0].toFixed(1)}" y1="${a1[1].toFixed(1)}" x2="${b1[0].toFixed(1)}" y2="${b1[1].toFixed(1)}" stroke="${cordC}" stroke-width="2.4" stroke-linecap="round"/>`;
        for (const hd of [...heads].sort((p1, p2) => v.depth(p1.x, p1.y) - v.depth(p2.x, p2.y))) mid += cord(hd.x, hd.y, hd.z1, zr) + body(hd, pendantShape(f));
        break;
      }
      case "pendant_dome":
      case "pendant_globe":
      case "pendant_cluster":
        if (f.type === "pendant_cluster") {
          const [cx, cy] = furnitureLocalToWorld(f, w, h, w / 2, h / 2);
          mid += this.prism(this.circ(cx, cy, 6, 10), ceil - 3, ceil, { top: cordC, side: cordC, side2: "#000", edge: "none" }, O);
        }
        for (const hd of [...heads].sort((p1, p2) => p1.z1 - p2.z1)) mid += (f.type === "pendant_cluster" ? "" : canopy(hd.x, hd.y)) + cord(hd.x, hd.y, hd.z1, ceil) + body(hd, pendantShape(f));
        break;
      case "floor_lamp":
      case "table_lamp": {
        // Round base, thin pole and a solid drum shade.
        const hd = heads[0];
        const b = f.type === "table_lamp" ? this.lampBase(f) : 0;
        const legC = hexMix(fin === LAMP_FINISH.white[1] ? "#2b2b2d" : fin, "#000000", 0.1);
        const leg = { top: legC, side: legC, side2: hexMix(legC, "#000000", 0.3), edge: "none" };
        const rb = f.type === "table_lamp" ? Math.min(6, hd.r * 0.6) : Math.min(11, hd.r * 0.7);
        mid += this.prism(this.circ(hd.x, hd.y, rb, 12), b, b + 2, leg, O)
          + this.prism(this.circ(hd.x, hd.y, 1.4, 6), b + 2, hd.z0, leg, O)
          + body(hd, "drum");
        break;
      }
      default:
        break;
    }
    const top = Math.max(...heads.map((hd) => hd.z1), spec.lamp === "ceiling" || spec.lamp === "hang" ? ceil : 0, wallLamp ? this.wallH() : 0);
    return { svg: `<g>${back}${mid}${front}</g>`, z: top };
  }

  /** Extra 3D light on a normal piece: the lamp on a nightstand, or an LED strip along its foot. */
  furnFx3d(f) {
    const L = this.pieceLight(f);
    if (!L || !L.on) return "";
    const [w, h, spec] = furnitureSize(f);
    if (spec.lamp || spec.flat) return "";
    if (f.type === "nightstand") {
      const { back, front } = this.lampBeams3d(f, L, this.lampHeadsWorld(f));
      return back + front;
    }
    const v = this.view3d();
    const night = this.mode() === "night";
    const a = (0.4 + 0.6 * L.level) * (night ? 1 : 0.8);
    let out = "";
    for (const [x1, y1, x2, y2] of this.ledEdges(f, w, h)) {
      const [ax, ay] = v.proj(...furnitureLocalToWorld(f, w, h, x1, y1), 3);
      const [bx, by] = v.proj(...furnitureLocalToWorld(f, w, h, x2, y2), 3);
      const d = `M${ax.toFixed(1)} ${ay.toFixed(1)} L${bx.toFixed(1)} ${by.toFixed(1)}`;
      out += `<path d="${d}" stroke="rgb(${L.rgb.join(",")})" stroke-width="9" stroke-opacity="${(a * 0.6).toFixed(3)}" filter="url(#ct-${this.uid})" style="mix-blend-mode:${this._lightBlend}" fill="none"/>`
        + `<path d="${d}" stroke="${paler(L.rgb, 0.45)}" stroke-width="2.2" stroke-opacity="${Math.min(1, a).toFixed(3)}" stroke-linecap="round" fill="none"/>`;
    }
    return out;
  }

  /** The controller's face on the side towards the viewer: upright on the wall, flat when seen from above. */
  panelFace(f, w, h, v) {
    const zt = v.wallH + 8, zb = zt - w;
    const at = (lx, ly, z2) => v.proj(...furnitureLocalToWorld(f, w, h, lx, ly), z2);
    const dep = (ly) => v.depth(...furnitureLocalToWorld(f, w, h, w / 2, ly));
    const y0 = dep(h) >= dep(0) ? h : 0;
    let A = at(0, y0, zt), B = at(w, y0, zt), C = at(0, y0, zb);
    if (A[0] > B[0]) { [A, B] = [B, A]; C = at(w, y0, zb); }
    const det = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]));
    const [mx, my] = at(w / 2, h / 2, zt);
    const flat = det < w * w * 0.15 && Math.abs(C[1] - A[1]) < w * 0.35;
    if (flat) { const s = w * 0.5; A = [mx - s, my - s]; B = [mx + s, my - s]; C = [mx - s, my + s]; }
    const n = (x) => x.toFixed(4);
    const e = [B[0] - A[0], B[1] - A[1]], g = [C[0] - A[0], C[1] - A[1]];
    const pad = 0.15;
    const pt = (a, b) => [A[0] + e[0] * a + g[0] * b, A[1] + e[1] * a + g[1] * b];
    return { zt, zb, flat, matrix: `matrix(${n(e[0] / 100)} ${n(e[1] / 100)} ${n(g[0] / 100)} ${n(g[1] / 100)} ${n(A[0])} ${n(A[1])})`, pts: [pt(-pad, -pad), pt(1 + pad, -pad), pt(1 + pad, 1 + pad), pt(-pad, 1 + pad)] };
  }

  /** Tap targets for lamps and LED pieces in 3D, drawn where they appear on screen. */
  lampHits3d() {
    if (this.edit) return "";
    const v = this.view3d();
    let out = "";
    this.c.furniture.forEach((f, i) => {
      const [w, h, spec] = furnitureSize(f);
      if (!f.light && !(spec.car && (f.entity || f.charging)) && !(spec.climate && f.entity) && !(spec.xmas && f.light) && !(spec.outdoor && f.entity)) return;
      if (spec.flat) return;
      const pts = [];
      if (isLampPiece(f)) {
        for (const hd of this.lampHeadsWorld(f)) {
          const R = Math.max(14, hd.r + 6);
          for (const z of [hd.z0, hd.z1]) this.circ(hd.x, hd.y, R, 10).forEach(([x, y]) => pts.push(v.proj(x, y, z)));
        }
      } else if (spec.outdoor === "awning") {
        // The canvas, from the wall out to where it reaches now.
        const a = this.awningGeom(f, w, h);
        [[0, 0], [w, 0], [w, a.reach], [0, a.reach]].forEach(([lx, ly]) => {
          const [x, y] = furnitureLocalToWorld(f, w, h, lx, ly);
          pts.push(v.proj(x, y, a.zTop + 4), v.proj(x, y, a.zTop - a.drop - 10));
        });
      } else if (spec.outdoor === "sprinkler") {
        furnitureCorners(f, w, h).forEach(([x, y]) => pts.push(v.proj(x, y, 0), v.proj(x, y, 10)));
      } else if (spec.xmas) {
        // The lights hang up at the eaves: a generous band around them there.
        const zTop = v.wallH * 0.97;
        [[-14, -14], [w + 14, -14], [w + 14, h + 14], [-14, h + 14]].forEach(([lx, ly]) => {
          const [x, y] = furnitureLocalToWorld(f, w, h, lx, ly);
          pts.push(v.proj(x, y, zTop + 6), v.proj(x, y, zTop - 30));
        });
      } else if (spec.ac === "panel") {
        pts.push(...this.panelFace(f, w, h, v).pts);
      } else if (spec.ac) {
        // Hangs up on the wall: the target belongs there, not on the floor below it.
        const zTop = v.wallH * 0.95;
        [[-5, -5], [w + 5, -5], [w + 5, h + 5], [-5, h + 5]].forEach(([lx, ly]) => {
          const [x, y] = furnitureLocalToWorld(f, w, h, lx, ly);
          pts.push(v.proj(x, y, zTop + 2), v.proj(x, y, Math.max(0, zTop - (spec.ac === "grille" ? spec.z : Math.max(10, spec.z)))));
        });
      } else furnitureCorners(f, w, h).forEach(([x, y]) => pts.push(v.proj(x, y, 0), v.proj(x, y, spec.z)));
      out += `<polygon class="room-hit" data-lamp="${i}" fill="transparent" points="${hull(pts).map((p2) => p2.map((n2) => n2.toFixed(1)).join(",")).join(" ")}"/>`;
    });
    return out;
  }

  /**
   * A TV is "on" when its entity uses more than standby: a power sensor above
   * `threshold` watts (default 5), or a media player / switch that is on.
   */
  tvOn(f) {
    if (!f.entity) return false;
    const s = this.st(f.entity);
    if (!s) return false;
    const n = parseFloat(s.state);
    if (!isNaN(n)) return n > (f.threshold === undefined ? 5 : Number(f.threshold));
    return ["on", "playing", "paused", "idle", "buffering"].includes(s.state);
  }

  /** A compact signature of the states the card depends on, to skip needless re-renders. */
  /** The real entities this floor is drawn from (also read by the timeline). */
  entityIds() {
    return [...this.sigIds()].filter((id) => !id.startsWith("~"));
  }

  sigIds() {
    const ids = new Set(["sun.sun"]);
    this.c.furniture.forEach((f) => {
      if (f.entity) ids.add(f.entity);
      // Bins light up at set times of day, not only when their sensor changes.
      if ((FURNITURE[f.type] || {}).outdoor === "bin" && f.entity) ids.add(`~bin${f.entity}${binDue(this.st(f.entity))}`);
      if (f.light) ids.add(f.light);
      if (f.charging) ids.add(f.charging);
      if ((FURNITURE[f.type] || {}).car) {
        const ce = carEntities(this.hass, f);
        [ce.battery, ce.range, ce.charging].forEach((id) => id && ids.add(id));
      }
    });
    this.c.devices.forEach((d) => {
      ids.add(d.entity);
      if (d.entity2) ids.add(d.entity2);
      if (doorbellEvents(this.hass, d).length) ids.add(`~bell${d.entity}${doorbellRang(this.hass, d)}`);
      const rem = applianceRemaining(this.hass, d);
      if (rem) {
        if (rem.id) ids.add(rem.id);
        ids.add(`~${rem.min}~${rem.frac.toFixed(2)}`);
      }
      const t = this.trackSource(d);
      if (t) ids.add(t);
    });
    this.c.rooms.forEach((r) => {
      r.motion.forEach((m) => ids.add(m));
      [].concat(r.lights || []).forEach((l) => ids.add(l));
      if (r.entity) ids.add(r.entity);
      if (r.heating) ids.add(r.heating);
    });
    this.c.doors.forEach((d) => [d.sensor, d.entity, d.cover].forEach((e) => e && ids.add(e)));
    return ids;
  }

  signature() {
    const ids = this.sigIds();
    let sig = "";
    for (const id of ids) {
      const s = this.st(id);
      if (!s) {
        sig += `${id}:-|`;
        continue;
      }
      const a = s.attributes || {};
      sig += `${id}:${s.state}:${a.brightness}:${a.rgb_color}:${a.color_temp_kelvin}:${a.unit_of_measurement}:${a.x}:${a.y}:${a.map_version}:${a.moving}:${a.current_position}:${a.current_tilt_position}:${a.hvac_action}:${a.temperature}:${a.current_temperature}|`;
    }
    return sig;
  }
}

/* ------------------------------------------------------------------ */
/* Action handling                                                      */
/* ------------------------------------------------------------------ */

/**
 * The lights a room tap switches: the room's own light or switch, its `lights`,
 * and every placed device that glows (lights, and devices with glow: true)
 * whose icon stands in the room.
 */
function roomLights(fv, room) {
  const ids = [];
  const add = (id) => id && !ids.includes(id) && ids.push(id);
  if (["light", "switch"].includes(domainOf(room.entity))) add(room.entity);
  [].concat(room.lights || []).forEach(add);
  for (const d of fv.devices) {
    if (d.type === "label" || !d.entity) continue;
    const glows = d.glow === undefined ? domainOf(d.entity) === "light" : !!d.glow;
    if (!glows) continue;
    const home = fv.rooms.find((r) => r.points.length > 2 && pointInPolygon(d.x, d.y, r.points));
    if (home === room) add(d.entity);
  }
  // Lamps and LED strips placed as furniture.
  for (const f of fv.furniture || []) {
    if (!f.light) continue;
    const [w, h] = furnitureSize(f);
    const [x, y] = furnitureLocalToWorld(f, w, h, w / 2, h / 2);
    const home = fv.rooms.find((r) => r.points.length > 2 && pointInPolygon(x, y, r.points));
    if (home === room) add(f.light);
  }
  return ids;
}

function defaultTap(entity) {
  const dom = domainOf(entity);
  if (["light", "switch", "fan", "input_boolean", "lock", "cover"].includes(dom)) return { action: "toggle" };
  if (["scene", "script"].includes(dom)) return { action: "perform-action", perform_action: `${dom}.turn_on`, target: { entity_id: entity } };
  return { action: "more-info" };
}

function bindPressRaw(el, onTap, onHold, onDouble) {
  let timer = null;
  let held = false;
  let lastTap = 0;
  let single = null;
  let startX = 0;
  let startY = 0;
  el.addEventListener("pointerdown", (ev) => {
    held = false;
    startX = ev.clientX;
    startY = ev.clientY;
    timer = setTimeout(() => {
      held = true;
      onHold && onHold({ x: startX, y: startY });
    }, 500);
  });
  const cancel = () => clearTimeout(timer);
  el.addEventListener("pointermove", (ev) => {
    if (Math.abs(ev.clientX - startX) > 8 || Math.abs(ev.clientY - startY) > 8) cancel();
  });
  el.addEventListener("pointerleave", cancel);
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("pointerup", () => {
    cancel();
    if (held) return;
    const now = Date.now();
    if (onDouble && now - lastTap < 250) {
      clearTimeout(single);
      lastTap = 0;
      onDouble();
      return;
    }
    lastTap = now;
    if (onDouble) single = setTimeout(onTap, 250);
    else onTap();
  });
  el.addEventListener("contextmenu", (ev) => ev.preventDefault());
}

/* ------------------------------------------------------------------ */
/* The card                                                             */
/* ------------------------------------------------------------------ */

class GlowFloorplanCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._sig = "";
    this._uid = Math.random().toString(36).slice(2, 8);
  }

  static getConfigElement() {
    return document.createElement(EDITOR_TAG);
  }

  static getStubConfig() {
    return {
      size: [600, 400],
      rooms: [
        { name: "Stue", points: [[40, 40], [340, 40], [340, 360], [40, 360]], motion: [] },
        { name: "Køkken", points: [[360, 40], [560, 40], [560, 220], [360, 220]], motion: [] },
      ],
      devices: [],
      openings: [],
    };
  }

  setConfig(config) {
    if (!config) throw new Error(tx("Ugyldig konfiguration"));
    this._raw = config;
    this._layout = null;
    clearTimeout(this._sharedT);
    this._sharedFails = 0;
    this._layoutError = null;
    if (config.layout_from) {
      this._config = normalizeConfig({ ...config, rooms: [], devices: [] });
      this._loadShared();
    } else {
      this._config = normalizeConfig(config);
    }
    this._sig = "";
    this._render(true);
  }

  async _loadShared() {
    if (!this._hass) return;
    clearTimeout(this._sharedT);
    const raw = this._raw;
    const src = raw.layout_from;
    const urlPath = typeof src === "string" ? src : src.dashboard;
    try {
      const lv = await this._hass.callWS({ type: "lovelace/config", url_path: urlPath === "default" ? null : urlPath });
      const found = findCard(lv, (c) => c.type === `custom:${CARD_TAG}` && !c.layout_from);
      if (!found) throw new Error(tx("Fandt ingen {card} i {path}", { card: CARD_TAG, path: urlPath }));
      if (raw !== this._raw) return; // the card got a new configuration meanwhile
      const { layout_from, type, ...local } = this._raw;
      this._config = normalizeConfig({ ...found, ...local });
      this._layoutError = null;
      this._sharedFails = 0;
    } catch (e) {
      if (raw !== this._raw) return;
      this._layoutError = e.message || String(e);
      // Home Assistant may be restarting: try again after 5, 10, 20, 40 and then every 60 seconds.
      this._sharedFails = (this._sharedFails || 0) + 1;
      if (this.isConnected) this._sharedT = setTimeout(() => this._loadShared(), Math.min(60000, 5000 * 2 ** (this._sharedFails - 1)));
    }
    this._loading = false;
    this._sig = "";
    this._render(true);
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first && this._raw && this._raw.layout_from && !this._loading) {
      this._loading = true;
      this._loadShared();
    }
    this._render(false);
    setLang(this._config, hass);
    if (this._kiosk) this._renderKioskSide();
    // A doorbell ring is shown for RING_MS: draw again when it ends.
    const rang = this._config.floors.flatMap((f) => f.devices).map((d) => doorbellRang(this._hass, d)).filter(Boolean);
    clearTimeout(this._ringT);
    if (rang.length) {
      this._ringT = setTimeout(() => {
        this._render(true);
        if (this._kiosk) this._renderKioskSide();
      }, Math.max(...rang) + RING_MS - Date.now() + 250);
    }
    // Keep an open quick panel live (not while a slider is being dragged).
    if (this._qp && this._qpEl && this._qpEl.isConnected) this._renderQuick();
  }

  connectedCallback() {
    if (this._config && this._hass) {
      this._sig = "";
      this._render(true);
      if (this._layoutError && this._raw.layout_from) this._loadShared();
    }
  }

  disconnectedCallback() {
    clearTimeout(this._sharedT);
    this._kioskStop();
    this._closeQuick();
    if (this._tl) this._tlStop();
  }

  getCardSize() {
    const [W, H] = (this._config && this._config.size) || [850, 1250];
    return Math.max(3, Math.round((H / W) * 8));
  }

  getGridOptions() {
    return { columns: "full", min_columns: 6 };
  }

  _viewKey() {
    return `glow-floorplan-view:${location.pathname}`;
  }

  _currentView() {
    if (this._view) return this._view;
    let saved = null;
    try {
      saved = window.localStorage.getItem(this._viewKey());
    } catch (e) {
      /* storage can be unavailable */
    }
    this._view = saved || (this._config.view === "3d" ? "3d" : "2d");
    return this._view;
  }

  /** Wall height in 3D: "low", "" (half) or "full" — the viewer's own pick, else the config's. */
  _wallMode() {
    if (this._walls === undefined) {
      let saved = null;
      try {
        saved = window.localStorage.getItem(`glow-floorplan-walls:${location.pathname}`);
      } catch (e) {
        /* ignore */
      }
      this._walls = saved !== null ? saved : (this._config.view_3d || {}).walls || "";
    }
    return ["low", "full"].includes(this._walls) ? this._walls : "";
  }

  _setWalls(mode) {
    this._walls = mode;
    try {
      window.localStorage.setItem(`glow-floorplan-walls:${location.pathname}`, mode);
    } catch (e) {
      /* ignore */
    }
    this._render(true);
  }

  _toggleView() {
    this._view = this._currentView() === "3d" ? "2d" : "3d";
    try {
      window.localStorage.setItem(this._viewKey(), this._view);
    } catch (e) {
      /* ignore */
    }
    this._render(true);
  }

  _floorKey() {
    return `glow-floorplan-floor:${location.pathname}`;
  }

  _currentFloor() {
    const c = this._config;
    if (this._floor === undefined) {
      // Opens on the chosen standard floor; remember_floor: true reopens the last one used instead.
      let saved = null;
      if (c.remember_floor)
        try {
          saved = window.localStorage.getItem(this._floorKey());
        } catch (e) {
          /* ignore */
        }
      const byName = saved !== null ? c.floors.findIndex((f) => f.name === saved) : -1;
      this._floor = byName >= 0 ? byName : floorIndexOf(c, c.default_floor);
    }
    return Math.max(0, Math.min(c.floors.length - 1, this._floor));
  }

  _setFloor(i) {
    this._floor = i;
    try {
      window.localStorage.setItem(this._floorKey(), this._config.floors[i].name);
    } catch (e) {
      /* ignore */
    }
    this._render(true);
  }

  /** Light on / motion on per floor, for the little dots on the floor buttons. */
  _floorActivity(i) {
    const f = this._config.floors[i];
    const vh = this._viewHass();
    const st = (id) => vh.states[id];
    const lit = f.devices.some((d) => (d.glow === undefined ? domainOf(d.entity) === "light" : d.glow) && isOn(st(d.entity)))
      || f.furniture.some((p) => p.light && isOn(st(p.light)));
    const motion = f.rooms.some((r) => r.motion.some((m) => isOn(st(m))));
    return { lit, motion };
  }

  /** The renderer for the current floor, view and turn angle. */
  _makeRenderer() {
    const view = this._config.view_toggle === false ? (this._config.view === "3d" ? "3d" : "2d") : this._currentView();
    const fi = this._currentFloor();
    this._fv = floorView(this._config, fi);
    // The wall height picked under the plan (Lav / Halv / Fuld) overrides view_3d.walls.
    const wm = this._wallMode();
    if (((this._fv.view_3d || {}).walls || "") !== wm) {
      const o = { ...(this._fv.view_3d || {}) };
      wm ? (o.walls = wm) : delete o.walls;
      this._fv = { ...this._fv, view_3d: o };
    }
    const is3d = view === "3d";
    const turnable = is3d && (this._config.view_3d || {}).interactive !== false;
    const angle = turnable ? this._turnAngle() : null;
    // 2D on the dashboard is seen through a camera above the middle (perspective_2d: false for flat).
    const persp = !is3d && this._config.perspective_2d !== false;
    let ropts = { uid: this._uid, is3d: is3d || persp, persp };
    if (angle !== null) {
      const base = new Renderer(this._fv, this._viewHass(), { is3d }).view3d().vb;
      ropts = { ...ropts, angle, aspect: base[2] / base[3] };
    }
    return { r: new Renderer(this._fv, this._viewHass(), ropts), view, fi, turnable, angle };
  }

  _render(force) {
    if (!this._config || !this._hass) return;
    setLang(this._config, this._hass);
    if (this._turning) return; // redrawn when the gesture ends
    const { r, view, fi, turnable, angle } = this._makeRenderer();
    let sig = LANG + view + fi + this._wallMode() + (angle === null ? "" : angle.toFixed(1)) + r.signature();
    if (this._kioskOn()) sig += `|kiosk${this._guest() ? "G" : ""}`;
    if (this._config.floors.length > 1)
      this._config.floors.forEach((_, i) => i !== fi && (sig += new Renderer(floorView(this._config, i), this._viewHass()).signature()));
    if (this._tl && !this._tlAllowed()) this._tlClose(true);
    if (this._tl) sig += `|tl${this._tl.mode}${this._tl.loading ? "L" : ""}${this._tl.t === null ? "" : "P"}`;
    if (this._tlAllowed()) sig += "|tlb";
    if (!force && sig === this._sig) return;
    this._sig = sig;
    const fr = r.frame();
    const err = this._layoutError ? `<div class="warn">${esc(this._layoutError)}</div>` : "";
    const title = this._config.title ? `<h1 class="card-header">${esc(this._config.title)}</h1>` : "";
    const changed = turnable && (angle !== null || (this._zoom && this._zoom.z > 1.01));
    const reset = changed ? `<button class="resetbtn" title="Nulstil drejning og zoom">⟲</button>` : "";
    const wm = this._wallMode();
    const walls = view !== "3d" || this._config.wall_toggle === false ? "" :
      `<div class="viewbtn wallbtn" title="Væghøjde i 3D">${[["low", "Lav"], ["", "Halv"], ["full", "Fuld"]].map(([k2, t2]) => `<span role="button" data-walls="${k2}" class="${wm === k2 ? "on" : ""}">${t2}</span>`).join("")}</div>`;
    const toggle = (this._config.view_toggle === false ? "" :
      `<button class="viewbtn" title="Skift mellem 2D og 3D"><span class="${view === "2d" ? "on" : ""}">2D</span><span class="${view === "3d" ? "on" : ""}">3D</span></button>`) + walls;
    const floors = this._config.floors.length < 2 ? "" :
      `<div class="floorbar" data-nt>${this._config.floors.map((f, i) => {
        const a = i === fi ? { lit: false, motion: false } : this._floorActivity(i);
        const dot = a.motion ? `<i class="dot motion"></i>` : a.lit ? `<i class="dot lit"></i>` : "";
        return `<button data-floor="${i}" class="${i === fi ? "on" : ""}">${esc(f.name)}${dot}</button>`;
      }).join("")}</div>`;
    const kiosk = this._kioskOn();
    const tlb = this._tlButton();
    const plan = (bar, style) => `<div class="outer">
          ${bar ? `<div class="toolbar">${bar}</div>` : ""}
          <div class="wrap${turnable ? " turn" : ""}${turnable && this._zoom && this._zoom.z > 1.01 ? " zoomed" : ""}" style="aspect-ratio:${fr.ratio}${style || ""}">
            <div class="zoom" style="${this._zoomCss(turnable)}">
              ${r.svg()}
              ${this._tlOverlay(r, fr)}
              <div class="layer">${r.devicesHtml()}</div>
            </div>
            ${r.compassHtml()}
          </div>
        </div>`;
    if (kiosk) {
      // Kiosk: the plan fills the screen next to a side panel; Home Assistant's own sidebar and header are hidden.
      const [rw, rh] = String(fr.ratio).split("/").map(Number);
      const guestCfg = this._config.guest_entity && this._config.guest_pin_hash;
      const guest = this._guest();
      this._body().innerHTML = `<style>${STYLES}</style>
        <div class="kiosk">
          <div class="kmain">
            <div class="khead">
              <div class="kclock" title="Hold i 3 sekunder for at forlade kioskvisningen"></div><div class="kdate"></div>
              <span class="kfill"></span>
              ${guest ? `<span class="kbadge">Gæstetilstand</span>` : ""}
              ${floors}
              ${guestCfg ? `<button class="klock ${guest ? "on" : ""}" title="Gæstetilstand"><ha-icon icon="${guest ? "mdi:account-lock" : "mdi:account-lock-open-outline"}"></ha-icon></button>` : ""}
            </div>
            <div class="kplan"><ha-card>${err}${plan(tlb + reset + toggle, `;width:min(100cqw, calc(100cqh * ${(rw / rh).toFixed(4)}))`)}</ha-card></div>
          </div>
          <div class="kside"></div>
        </div>`;
      localize(this._body());
      this._kSideSig = "";
      this._kioskStart();
      this._renderKioskSide();
      this._kioskClock();
    } else {
      if (this._kiosk) this._kioskStop();
      this._body().innerHTML = `<style>${STYLES}</style>
      <ha-card>${title}${err}
        ${plan(floors || toggle || reset || tlb ? `${floors}${tlb}${reset}${toggle}` : "")}
      </ha-card>`;
      localize(this._body());
    }
    const tb = this.shadowRoot.querySelector(".tlbtn");
    if (tb) tb.addEventListener("click", () => (this._tl ? this._tlClose() : this._tlOpen()));
    if (this._tl && this._tlEl) this._tlEl.classList.toggle("tlkiosk", kiosk);
    this.shadowRoot.querySelectorAll(".floorbar button").forEach((b) => b.addEventListener("click", () => this._setFloor(Number(b.dataset.floor))));
    const btn = this.shadowRoot.querySelector("button.viewbtn");
    if (btn) btn.addEventListener("click", () => this._toggleView());
    this.shadowRoot.querySelectorAll(".wallbtn [data-walls]").forEach((sp) => sp.addEventListener("click", () => this._setWalls(sp.dataset.walls)));
    const rb = this.shadowRoot.querySelector(".resetbtn");
    if (rb) rb.addEventListener("click", () => this._resetTurn());
    if (turnable) this._bindTurn(this.shadowRoot.querySelector(".wrap"));
    this._bind();
    if (kiosk) this._bindKiosk();
    if (this._qp) this._renderQuick();
  }

  /** The redrawn part of the card; the timeline panel next to it stays put. */
  _body() {
    if (!this._bodyEl || this._bodyEl.parentNode !== this.shadowRoot) {
      this.shadowRoot.innerHTML = "";
      this._bodyEl = document.createElement("div");
      this._bodyEl.className = "gfp-body";
      this.shadowRoot.appendChild(this._bodyEl);
      if (this._tlEl) this.shadowRoot.appendChild(this._tlEl);
    }
    return this._bodyEl;
  }

  /* ---------- Turn and zoom in 3D ---------- */

  _turnKey() {
    return `glow-floorplan-angle:${location.pathname}`;
  }

  /** The angle the user turned the 3D view to, or null for the configured one. */
  _turnAngle() {
    if (this._angle === undefined) {
      this._angle = null;
      try {
        const v = window.localStorage.getItem(this._turnKey());
        if (v !== null && !isNaN(Number(v))) this._angle = Number(v);
      } catch (e) {
        /* ignore */
      }
    }
    return this._angle;
  }

  _zoomCss(on) {
    const z = on && this._zoom ? this._zoom : { z: 1, tx: 0, ty: 0 };
    return z.z > 1.001 ? `transform:translate(${z.tx.toFixed(1)}px,${z.ty.toFixed(1)}px) scale(${z.z.toFixed(3)})` : "";
  }

  _resetTurn() {
    this._angle = null;
    this._zoom = null;
    try {
      window.localStorage.removeItem(this._turnKey());
    } catch (e) {
      /* ignore */
    }
    this._render(true);
  }

  /** Keeps the zoomed plan covering the frame: no empty edge can be dragged in. */
  _clampZoom(W, H) {
    const z = this._zoom;
    z.z = Math.max(1, Math.min(4, z.z));
    z.tx = Math.min(0, Math.max(W * (1 - z.z), z.tx));
    z.ty = Math.min(0, Math.max(H * (1 - z.z), z.ty));
  }

  /**
   * One finger (or the mouse) dragged sideways turns the house; two fingers
   * pinch to zoom, move to pan and twist to turn. A vertical swipe still
   * scrolls the page. Zoomed in, one finger (or the mouse) moves the plan
   * instead, and Shift + drag turns it. Ctrl + wheel (and a trackpad pinch) zooms on desktop.
   * The angle is remembered per dashboard; the ⟲ button resets it.
   */
  _bindTurn(wrap) {
    if (!wrap) return;
    const pts = new Map();
    let g = null;
    const zoomEl = () => wrap.querySelector(".zoom");
    const applyZoom = () => {
      const el = zoomEl();
      if (el) el.style.transform = this._zoomCss(true).replace("transform:", "");
      wrap.classList.toggle("zoomed", !!this._zoom && this._zoom.z > 1.01);
    };
    const defAngle = () => {
      const o = this._config.view_3d || {};
      return o.angle ?? 30;
    };
    // While turning only the plan inside the frame is redrawn, so the frame
    // keeps the pointer and the gesture is not interrupted.
    const redraw = () => {
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => {
        this._raf = 0;
        const el = zoomEl();
        if (!el) return;
        const { r } = this._makeRenderer();
        el.innerHTML = `${r.svg()}<div class="layer">${r.devicesHtml()}</div>`;
        const cp = wrap.querySelector(".compass");
        if (cp) cp.outerHTML = r.compassHtml();
        this._bind();
      });
    };
    const mid = () => {
      const [a, b] = [...pts.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, t: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    // Samsung Internet zooms the page on a pinch whatever touch-action says: claim those touches.
    const claim = (ev) => {
      if (ev.cancelable && (ev.touches.length > 1 || (ev.type === "touchmove" && wrap.classList.contains("zoomed")))) ev.preventDefault();
    };
    wrap.addEventListener("touchstart", claim, { passive: false });
    wrap.addEventListener("touchmove", claim, { passive: false });
    wrap.addEventListener("pointerdown", (ev) => {
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const rect = wrap.getBoundingClientRect();
      if (!this._zoom) this._zoom = { z: 1, tx: 0, ty: 0 };
      const base = { angle: this._angle ?? defAngle(), zoom: { ...this._zoom }, rect };
      if (pts.size === 1) g = { kind: "maybe", x0: ev.clientX, y0: ev.clientY, ...base };
      else if (pts.size === 2) {
        const m = mid();
        g = { kind: "pinch", m0: m, ...base };
        this._turning = true;
        for (const id of pts.keys())
          try {
            wrap.setPointerCapture(id);
          } catch (e) {
            /* ignore */
          }
      }
    });
    wrap.addEventListener("pointermove", (ev) => {
      if (!pts.has(ev.pointerId) || !g) return;
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (g.kind === "maybe") {
        const dx = ev.clientX - g.x0;
        const dy = ev.clientY - g.y0;
        if (g.zoom.z > 1.01 && !ev.shiftKey) {
          if (Math.hypot(dx, dy) > 6) {
            g.kind = "pan";
            this._turning = true;
            wrap.classList.add("dragging");
            try {
              wrap.setPointerCapture(ev.pointerId);
            } catch (e) {
              /* ignore */
            }
          }
        } else if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          g.kind = "turn";
          this._turning = true;
          wrap.classList.add("dragging");
          try {
            wrap.setPointerCapture(ev.pointerId);
          } catch (e) {
            /* ignore */
          }
        } else if (Math.abs(dy) > 10) g.kind = "scroll";
      }
      if (g.kind === "pan") {
        this._gestureAt = Date.now();
        this._zoom = { z: g.zoom.z, tx: g.zoom.tx + ev.clientX - g.x0, ty: g.zoom.ty + ev.clientY - g.y0 };
        this._clampZoom(g.rect.width, g.rect.height);
        applyZoom();
      } else if (g.kind === "turn") {
        this._gestureAt = Date.now();
        this._angle = (((g.angle + (ev.clientX - g.x0) * 0.45) % 360) + 360) % 360;
        redraw();
      } else if (g.kind === "pinch" && pts.size === 2) {
        this._gestureAt = Date.now();
        const m = mid();
        const z0 = g.zoom;
        const nz = Math.max(1, Math.min(4, z0.z * (m.d / g.m0.d)));
        // Keep the point under the fingers' midpoint where it is.
        const px = (g.m0.x - g.rect.left - z0.tx) / z0.z;
        const py = (g.m0.y - g.rect.top - z0.ty) / z0.z;
        this._zoom = { z: nz, tx: m.x - g.rect.left - px * nz, ty: m.y - g.rect.top - py * nz };
        this._clampZoom(g.rect.width, g.rect.height);
        applyZoom();
        const twist = ((m.t - g.m0.t) * 180) / Math.PI;
        if (Math.abs(twist) > 4) {
          this._angle = (((g.angle - twist) % 360) + 360) % 360;
          redraw();
        }
      }
    });
    const end = (ev) => {
      if (!pts.has(ev.pointerId)) return;
      pts.delete(ev.pointerId);
      if (g && (g.kind === "turn" || g.kind === "pinch" || g.kind === "pan")) this._gestureAt = Date.now();
      if (pts.size) {
        if (g && g.kind === "pinch") {
          // One finger left: it goes on moving the plan when zoomed in, but never turns it.
          const [pt] = [...pts.values()];
          g = this._zoom.z > 1.01 ? { kind: "pan", x0: pt.x, y0: pt.y, zoom: { ...this._zoom }, rect: g.rect } : { kind: "done" };
        }
        return;
      }
      wrap.classList.remove("dragging");
      const wasTurning = this._turning;
      this._turning = false;
      g = null;
      if (!wasTurning) return;
      cancelAnimationFrame(this._raf);
      this._raf = 0;
      try {
        if (this._angle !== null) window.localStorage.setItem(this._turnKey(), String(Math.round(this._angle)));
      } catch (e) {
        /* ignore */
      }
      this._sig = "";
      this._render(true); // also shows the reset button
    };
    wrap.addEventListener("pointerup", end);
    wrap.addEventListener("pointercancel", end);
    wrap.addEventListener(
      "wheel",
      (ev) => {
        if (!ev.ctrlKey) return; // plain wheel scrolls the page
        ev.preventDefault();
        const rect = wrap.getBoundingClientRect();
        const z0 = this._zoom || { z: 1, tx: 0, ty: 0 };
        const nz = Math.max(1, Math.min(4, z0.z * Math.exp(-ev.deltaY * 0.0025)));
        const px = (ev.clientX - rect.left - z0.tx) / z0.z;
        const py = (ev.clientY - rect.top - z0.ty) / z0.z;
        this._zoom = { z: nz, tx: ev.clientX - rect.left - px * nz, ty: ev.clientY - rect.top - py * nz };
        this._clampZoom(rect.width, rect.height);
        applyZoom();
        clearTimeout(this._wheelT);
        this._wheelT = setTimeout(() => {
          this._sig = "";
          this._render(true);
        }, 400);
      },
      { passive: false }
    );
  }

  _bind() {
    const root = this.shadowRoot;
    // A tap right after turning or zooming is the end of that gesture, not a tap.
    const bindPress = (el, tap, hold, dbl) => {
      const ok = () => !this._gestureAt || Date.now() - this._gestureAt > 350;
      bindPressRaw(el, () => ok() && tap(), hold && ((pt) => ok() && hold(pt)), dbl && (() => ok() && dbl()));
    };
    // Hold opens the quick panel on the plan unless a hold_action is set.
    const holdOr = (cfg, own, spec) => (pt) => (own ? this._act(cfg, "hold") : this._openQuick(spec, pt));
    root.querySelectorAll(".dev").forEach((el) => {
      const d = this._fv.devices[Number(el.dataset.dev)];
      if (!d) return;
      const cfg = {
        entity: d.entity,
        tap_action: d.tap_action || (d.type === "label" ? { action: "more-info" } : defaultTap(d.entity)),
        hold_action: d.hold_action || { action: "more-info" },
        double_tap_action: d.double_tap_action,
      };
      const cam = domainOf(d.entity) === "camera" && !d.tap_action;
      if (d.type !== "label" && !this._allowed(d.entity)) return bindPress(el, () => this._locked(), () => this._locked());
      bindPress(
        el,
        cam ? () => this._openQuick({ kind: "camera", entity: d.entity }) : () => this._act(cfg, "tap"),
        d.type === "label" ? () => this._act(cfg, "hold") : holdOr(cfg, d.hold_action, { kind: cam ? "camera" : "entity", entity: d.entity }),
        d.double_tap_action ? () => this._act(cfg, "double_tap") : null
      );
    });
    root.querySelectorAll(".room-hit[data-lamp]").forEach((el) => {
      const f = this._fv.furniture[Number(el.dataset.lamp)];
      // Lamps switch their light; a car opens the details of its entity (or charger).
      const ent = f && (f.light || f.entity || f.charging);
      if (!ent) return;
      if (!this._allowed(ent)) return bindPress(el, () => this._locked(), () => this._locked());
      const cfg = {
        entity: ent,
        tap_action: f.tap_action || (f.light ? defaultTap(f.light) : ["awning", "sprinkler"].includes((FURNITURE[f.type] || {}).outdoor) ? { action: "toggle" } : { action: "more-info" }),
        hold_action: f.hold_action || { action: "more-info" },
        double_tap_action: f.double_tap_action,
      };
      const isCar = (FURNITURE[f.type] || {}).car;
      const spec = isCar ? { kind: "car", furn: Number(el.dataset.lamp) } : { kind: "entity", entity: ent };
      bindPress(el, () => this._act(cfg, "tap"), holdOr(cfg, f.hold_action, spec), f.double_tap_action ? () => this._act(cfg, "double_tap") : null);
    });
    root.querySelectorAll(".room-hit[data-door]").forEach((el) => {
      const d = this._fv.doors[Number(el.dataset.door)];
      if (!d) return;
      // A garage door or blind opens and closes on a tap (hold: details); a door sensor shows its details.
      const motor = (d.type === "garage" && d.entity) || d.cover;
      const ent = motor || d.sensor;
      if (!ent) return;
      if (motor && !this._allowed(motor, d.type === "garage" ? "garage" : null)) return bindPress(el, () => this._locked(), null);
      const cfg = { entity: ent, tap_action: d.tap_action || (motor ? defaultTap(motor) : { action: "more-info" }), hold_action: d.hold_action || { action: "more-info" } };
      bindPress(el, () => this._act(cfg, "tap"), motor ? holdOr(cfg, d.hold_action, { kind: "entity", entity: ent }) : null);
    });
    this._bindMusic();
    root.querySelectorAll(".room-hit[data-room]").forEach((el) => {
      const ri = Number(el.dataset.room);
      const room = this._fv.rooms[ri];
      if (!room) return;
      // Picking rooms for the vacuum: a tap adds or removes the room.
      if (this._vacSel) {
        if (this._vacSel.rooms.has(ri)) el.classList.add("vacsel");
        bindPress(el, () => this._toggleVacRoom(ri), null);
        return;
      }
      const lights = room.tap_action || room.tap_devices === false ? [] : roomLights(this._fv, room);
      const cfg = {
        entity: room.entity || lights[0],
        tap_action: room.tap_action || defaultTap(room.entity),
        hold_action: room.hold_action || { action: "more-info" },
      };
      // Without its own tap_action a room switches every light placed in it as one:
      // all off when any is on, otherwise all on. Moving a lamp to another room moves it along.
      let tap = lights.length ? () => this._toggleAll(lights) : () => this._act(cfg, "tap");
      if (this._guest() && (lights.length ? !this._allowed("light.x") : !this._allowed(cfg.entity))) tap = () => this._locked();
      bindPress(el, tap, holdOr(cfg, room.hold_action, { kind: "room", room: ri }));
    });
  }


  /* ---------- Music: drag the note from one speaker to another ---------- */

  _bindMusic() {
    this.shadowRoot.querySelectorAll(".mnote").forEach((n) => n.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this._dragMusic(ev, n);
    }));
  }

  _dragMusic(ev, note) {
    const dev = note.closest(".dev");
    const d = dev && this._fv.devices[Number(dev.dataset.dev)];
    if (!d) return;
    const src = d.entity;
    if (!this._allowed(src)) return this._locked();
    const root = this.shadowRoot;
    const targets = [...root.querySelectorAll(".dev")].filter((el) => {
      const t = this._fv.devices[Number(el.dataset.dev)];
      return t && t.entity !== src && canGroup(this._hass.states[t.entity]);
    });
    if (!targets.length) return this._toast("mdi:speaker-off", tx("Ingen andre højttalere at flytte til"));
    targets.forEach((el) => el.classList.add("mtarget"));
    const ghost = document.createElement("div");
    ghost.className = "mghost";
    ghost.innerHTML = `<ha-icon icon="mdi:music-note"></ha-icon>`;
    root.appendChild(ghost);
    let hover = null;
    const move = (e) => {
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;
      // The nearest speaker within reach of the finger.
      let best = null;
      let bd = 48;
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        const dd = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY);
        if (dd < bd) { bd = dd; best = el; }
      }
      if (hover !== best) {
        if (hover) hover.classList.remove("mhover");
        hover = best;
        if (hover) hover.classList.add("mhover");
      }
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      ghost.remove();
      targets.forEach((el) => el.classList.remove("mtarget", "mhover"));
      this._gestureAt = Date.now();
      if (hover) this._moveMusic(src, this._fv.devices[Number(hover.dataset.dev)].entity);
    };
    move(ev);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  /** Moves what plays: the target joins the group, then the old speaker leaves it (the music carries on). */
  async _moveMusic(src, dst) {
    const h = this._hass;
    const name = (h.states[dst] && h.states[dst].attributes.friendly_name) || dst;
    this._toast("mdi:music-note", tx("Musikken flyttes til {name}", { name }));
    try {
      await h.callService("media_player", "join", { entity_id: src, group_members: [dst] });
      setTimeout(() => h.callService("media_player", "unjoin", { entity_id: src }), 1500);
    } catch (e) {
      this._toast("mdi:alert", tx("Kunne ikke flytte musikken: {err}", { err: (e && e.message) || e }));
    }
  }

  /* ---------- Quick panel: control things right on the plan ---------- */

  /** Open the quick panel: spec = {kind: "entity", entity} | {kind: "room", room} | {kind: "camera", entity}. */
  _openQuick(spec, pt) {
    this._qp = { ...spec, x: pt ? pt.x : null, y: pt ? pt.y : null };
    if (!this._qpOutside) {
      // A tap anywhere outside the panel closes it.
      this._qpOutside = (ev) => {
        if (!this._qp || !this._qpEl) return;
        // While picking rooms for the vacuum, taps on the plan pick rooms.
        if (this._qp.kind === "vacsel") return;
        if (ev.composedPath().includes(this._qpEl)) return;
        this._closeQuick();
      };
      this._qpEsc = (ev) => ev.key === "Escape" && this._closeQuick();
    }
    setTimeout(() => {
      window.addEventListener("pointerdown", this._qpOutside, true);
      window.addEventListener("keydown", this._qpEsc);
    }, 0);
    this._renderQuick(true);
  }

  _closeQuick() {
    this._qp = null;
    if (this._qpEl) this._qpEl.remove();
    if (this._qpOutside) {
      window.removeEventListener("pointerdown", this._qpOutside, true);
      window.removeEventListener("keydown", this._qpEsc);
    }
  }

  _renderQuick(place) {
    if (!this._qp || !this._hass) return;
    if (this._qpDrag) return;
    const el = this._qpEl || (this._qpEl = document.createElement("div"));
    // The camera stream stays put; everything else is redrawn with live states.
    if (this._qp.kind === "camera" && el.isConnected && !place) return;
    el.className = `qp${this._qp.kind === "camera" ? " cam" : ""}`;
    setLang(this._config, this._hass);
    el.innerHTML = this._quickHtml();
    localize(el);
    if (!el.isConnected) this.shadowRoot.appendChild(el);
    if (this._qp.kind === "camera") this._mountStream(el.querySelector(".qcam"), this._qp.entity);
    if (place || !el.style.left) {
      const w = el.offsetWidth || 260;
      const h = el.offsetHeight || 200;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let x = this._qp.x;
      let y = this._qp.y;
      if (x === null || this._qp.kind === "camera" || this._qp.kind === "vacsel") {
        const r = this.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = this._qp.kind === "vacsel" ? Math.min(vh, r.bottom) - 4 : r.top + Math.min(r.height, vh) / 2;
      }
      el.style.left = `${Math.max(8, Math.min(vw - w - 8, x - w / 2))}px`;
      el.style.top = `${Math.max(8, Math.min(vh - h - 8, y - h - 18 < 8 ? y + 18 : y - h - 18))}px`;
    }
    this._wireQuick(el);
  }

  /** A live camera picture: Home Assistant's own stream element when there is one, else the MJPEG proxy. */
  _mountStream(box, id) {
    if (!box) return;
    const st = this._hass.states[id];
    if (!st) return;
    if (customElements.get("ha-camera-stream")) {
      const s2 = document.createElement("ha-camera-stream");
      s2.hass = this._hass;
      s2.stateObj = st;
      s2.muted = true;
      s2.controls = false;
      s2.allowExoPlayer = true;
      box.appendChild(s2);
      return;
    }
    const img = document.createElement("img");
    img.alt = st.attributes.friendly_name || id;
    img.src = `/api/camera_proxy_stream/${id}?token=${encodeURIComponent(st.attributes.access_token || "")}`;
    box.appendChild(img);
  }

  /** The vacuum rooms (robot room ids) that make up a plan room, from every vacuum on this floor. */
  _vacFor(ri) {
    const fv = this._fv;
    const room = fv.rooms[ri];
    const out = [];
    if (!room) return out;
    for (const d of fv.devices) {
      if (domainOf(d.entity) !== "vacuum") continue;
      const sensor = typeof d.track === "string" ? d.track : findTracker(this._hass, d.entity);
      const a = sensor && this._hass.states[sensor] && this._hass.states[sensor].attributes;
      if (!a || !Array.isArray(a.rooms)) continue;
      const map = d.room_map || {};
      let ids = a.rooms.filter((v) => canonRoom(map[v.name] || map[v.id] || v.name) === canonRoom(room.name)).map((v) => v.id);
      if (!ids.length) {
        // No name match: the robot rooms whose centre lies in this plan room.
        const cal = calibrateRooms(a.rooms, fv.rooms, map);
        if (cal.ok) ids = a.rooms.filter((v) => Array.isArray(v.center) && pointInPolygon(...cal.apply(v.center), room.points)).map((v) => v.id);
      }
      if (ids.length) out.push({ sensor, vacuum: d.entity, ids });
    }
    return out;
  }

  _canClean() {
    const sv = this._hass.services && this._hass.services.glow_vacuum_map;
    return !!(sv && sv.clean_rooms);
  }

  _cleanRooms(sensor, ids, mode) {
    this._hass.callService("glow_vacuum_map", "clean_rooms", { entity_id: sensor, rooms: ids, mode });
  }

  _toggleVacRoom(ri) {
    const vs = this._vacSel;
    if (!vs) return;
    if (vs.rooms.has(ri)) vs.rooms.delete(ri);
    else if (this._vacFor(ri).some((v) => v.sensor === vs.sensor)) vs.rooms.add(ri);
    this._sig = "";
    this._render(true);
  }

  _startVacSel(ri, sensor) {
    this._vacSel = { sensor, rooms: new Set([ri]) };
    this._qp = { kind: "vacsel", x: null, y: null };
    this._sig = "";
    this._render(true);
    this._renderQuick(true);
  }

  _quickHtml() {
    const q = this._qp;
    const h = this._hass;
    const ic = (i) => `<ha-icon icon="${i}"></ha-icon>`;
    const close = `<button class="qx" data-q="close" title="Luk">✕</button>`;
    // Guests get no details dialog (it leads on to history and settings).
    const more = (id) => (id && !this._guest() ? `<button class="qmore" data-q="more" data-e="${esc(id)}">Detaljer</button>` : "");
    const name = (id) => (h.states[id] && h.states[id].attributes.friendly_name) || id;
    const stateTxt = (id) => {
      const st = h.states[id];
      if (!st) return "ukendt";
      const u = st.attributes.unit_of_measurement;
      return `${st.state}${u ? ` ${u}` : ""}`;
    };
    if (q.kind === "camera") {
      return `<div class="qh"><b data-nt>${esc(name(q.entity))}</b>${close}</div><div class="qcam"></div><div class="qrow">${more(q.entity)}</div>`;
    }
    if (q.kind === "car") {
      const f = this._fv.furniture[q.furn];
      if (!f) return close;
      const ce = carEntities(h, f);
      const s2 = (id) => id && h.states[id];
      const num = (id) => s2(id) && !isNaN(parseFloat(s2(id).state)) ? parseFloat(s2(id).state) : null;
      const title = f.name || (s2(f.entity) && s2(f.entity).attributes.friendly_name) || (FURNITURE[f.type] || {}).name || "Bil";
      let html = `<div class="qh"><b data-nt>${esc(title)}</b>${f.entity ? `<span class="qst" data-nt>${this.carHomeText(f)}</span>` : ""}${close}</div>`;
      const bat = num(ce.battery);
      const rng = num(ce.range);
      if (bat !== null || rng !== null) {
        html += `<div class="qcar">${bat !== null ? `<b>${Math.round(bat)} %</b>` : ""}${rng !== null ? `<span>${Math.round(rng)} ${esc(s2(ce.range).attributes.unit_of_measurement || "km")}</span>` : ""}</div>`;
        if (bat !== null) html += `<div class="qbar"><i class="${bat <= 20 ? "low" : ""}" style="width:${Math.max(2, Math.min(100, bat))}%"></i></div>`;
      }
      if (ce.charging && s2(ce.charging)) {
        const ch = carCharging(s2(ce.charging));
        const txt = ch ? tx("Lader") : domainOf(ce.charging) === "binary_sensor" ? tx("Lader ikke") : stateTxt(ce.charging);
        html += `<div class="qhint" data-nt>${ch ? "⚡ " : ""}${esc(txt)}</div>`;
      }
      const cabin = ce.cabin ? num(ce.cabin) : ce.climate && s2(ce.climate) ? s2(ce.climate).attributes.current_temperature : null;
      if (cabin !== null && cabin !== undefined) html += `<div class="qhint">${tx("Kabine {t}°", { t: fmtTemp(cabin) })}</div>`;
      if (ce.climate && s2(ce.climate) && this._allowed(ce.climate)) {
        const on = s2(ce.climate).state !== "off";
        html += `<div class="qsub">Klima</div>${this._thermoHtml(ce.climate, false).replace(/<div class="qrow"><button data-q="hvac"[\s\S]*$/, "")}
          <div class="qrow"><button class="${on ? "on" : ""}" data-q="carclim" data-e="${esc(ce.climate)}">${ic(on ? "mdi:fan-off" : "mdi:fan")} ${on ? "Stop klima" : "Start klima"}</button></div>`;
      }
      if (ce.defrost && s2(ce.defrost) && this._allowed(ce.defrost)) {
        const dom2 = domainOf(ce.defrost);
        const on = dom2 !== "button" && isOn(s2(ce.defrost));
        html += `<div class="qrow"><button class="${on ? "on" : ""}" data-q="defrost" data-e="${esc(ce.defrost)}">${ic("mdi:car-defrost-front")} ${on ? "Afisning kører" : "Afis ruder"}</button></div>`;
      }
      const extra = ce.controls.filter((id) => s2(id) && this._allowed(id));
      if (extra.length) html += `<div class="qchips">${extra.map((id) => `<button class="qchip ${isOn(s2(id)) ? "on" : ""}" data-q="sub" data-e="${esc(id)}">${ic(s2(id).attributes.icon || DEFAULT_ICONS[domainOf(id)] || "mdi:car")}<span data-nt>${esc(name(id))}</span></button>`).join("")}</div>`;
      return html + `<div class="qrow">${more(f.entity || ce.battery)}</div>`;
    }
    if (q.kind === "vacsel") {
      const vs = this._vacSel;
      const names = [...vs.rooms].map((i) => (this._fv.rooms[i] || {}).name).filter(Boolean);
      return `<div class="qh"><b data-nt>${tx("Støvsug")} ${names.length ? esc(names.join(", ")) : tx("– vælg rum")}</b>${close}</div>
        <div class="qhint">Tryk på rummene på kortet for at vælge flere.</div>
        <div class="qrow">${["vacuum", "mop", "both"].map((m) => `<button data-q="clean" data-v="${m}" ${names.length ? "" : "disabled"}>${{ vacuum: "Støvsug", mop: "Mop", both: "Begge" }[m]}</button>`).join("")}</div>`;
    }
    if (q.kind === "room") {
      const room = this._fv.rooms[q.room];
      if (!room) return close;
      const lights = roomLights(this._fv, room);
      const on = lights.filter((id) => isOn(h.states[id]));
      let html = `<div class="qh"><b data-nt>${esc(room.name)}</b>${close}</div>`;
      // The room's readings (temperature, humidity …), each value with its own icon.
      const reads = [];
      for (const d of this._fv.devices) {
        if (d.type !== "label" || !pointInPolygon(d.x, d.y, room.points)) continue;
        for (const id of [d.entity, d.entity2]) {
          const s2 = id && h.states[id];
          if (!s2 || reads.some((r2) => r2.id === id)) continue;
          const dc = s2.attributes.device_class;
          const icon = s2.attributes.icon || { temperature: "mdi:thermometer", humidity: "mdi:water-percent", carbon_dioxide: "mdi:molecule-co2", illuminance: "mdi:brightness-5", pm25: "mdi:blur", pressure: "mdi:gauge" }[dc] || (isTempState(s2) ? "mdi:thermometer" : "mdi:gauge");
          const val = h.formatEntityState ? h.formatEntityState(s2) : `${s2.state}${s2.attributes.unit_of_measurement ? ` ${s2.attributes.unit_of_measurement}` : ""}`;
          // A tap shows the history (not for guests).
          const tag = this._guest() ? "span" : "button";
          reads.push({ id, html: `<${tag} class="qread" ${tag === "button" ? `data-q="more" data-e="${esc(id)}"` : ""} title="${esc(s2.attributes.friendly_name || id)}">${ic(icon)}<span data-nt>${esc(val)}</span></${tag}>` });
        }
      }
      if (reads.length) html += `<div class="qreads">${reads.map((r2) => r2.html).join("")}</div>`;
      if (lights.length && this._allowed("light.x")) {
        const bri = on.length ? Math.round(on.reduce((a2, id) => a2 + (h.states[id].attributes.brightness || 255), 0) / on.length / 2.55) : 0;
        html += `<div class="qrow"><button class="qbig ${on.length ? "on" : ""}" data-q="toggle-all">${ic("mdi:lightbulb-group")} ${on.length ? tx("{n} af {m} tændt", { n: on.length, m: lights.length }) : tx("Lys slukket")}</button></div>
          <label class="qs">${ic("mdi:brightness-6")}<input type="range" min="1" max="100" value="${bri || 1}" data-q="bri" data-e="${esc(lights.join(","))}"></label>`;
      }
      // Everything else placed in the room: a tap on a chip opens its own controls.
      const inRoom = this._fv.devices.filter((d) => d.type !== "label" && d.entity && domainOf(d.entity) !== "climate" && !lights.includes(d.entity) && pointInPolygon(d.x, d.y, room.points) && this._allowed(d.entity));
      if (inRoom.length) {
        html += `<div class="qchips">${inRoom.map((d) => `<button class="qchip ${isOn(h.states[d.entity]) ? "on" : ""}" data-q="sub" data-e="${esc(d.entity)}">${ic(d.icon || (h.states[d.entity] && h.states[d.entity].attributes.icon) || DEFAULT_ICONS[domainOf(d.entity)] || "mdi:help-circle-outline")}<span data-nt>${esc(name(d.entity))}</span></button>`).join("")}</div>`;
      }
      // Floor heating and the radiators in the room: − set point +.
      const thermos = [room.heating, ...this._fv.furniture.filter((f) => isRoomClimate(f) && pointInPolygon(...furnitureCenter(f), room.points)).map((f) => f.entity),
        ...this._fv.devices.filter((d) => d.type !== "label" && domainOf(d.entity) === "climate" && pointInPolygon(d.x, d.y, room.points)).map((d) => d.entity)]
        .filter((id, i, arr) => id && arr.indexOf(id) === i && h.states[id] && this._allowed(id));
      thermos.forEach((id) => (html += this._thermoHtml(id, true)));
      const vac = this._allowed("vacuum.x") ? this._vacFor(q.room) : [];
      if (vac.length) {
        if (this._canClean()) {
          html += `<div class="qsub">Robotstøvsuger</div><div class="qrow">${["vacuum", "mop", "both"].map((m) => `<button data-q="clean1" data-v="${m}">${{ vacuum: "Støvsug", mop: "Mop", both: "Begge" }[m]}</button>`).join("")}</div>
            <div class="qrow"><button class="qlink" data-q="multi">+ Vælg flere rum</button></div>`;
        } else html += `<div class="qhint">Opdater Glow Vacuum Map for at støvsuge rummet herfra.</div>`;
      }
      return html + (room.entity ? `<div class="qrow">${more(room.entity)}</div>` : "");
    }
    // A single entity.
    const id = q.entity;
    const st = h.states[id];
    const dom = domainOf(id);
    const a = (st && st.attributes) || {};
    let html = `<div class="qh"><b data-nt>${esc(name(id))}</b><span class="qst" data-nt>${esc(stateTxt(id))}</span>${close}</div>`;
    if (dom === "light") {
      const modes = a.supported_color_modes || [];
      html += `<div class="qrow"><button class="qbig ${isOn(st) ? "on" : ""}" data-q="toggle">${ic("mdi:lightbulb")} ${isOn(st) ? "Sluk" : "Tænd"}</button></div>`;
      if (!(modes.length === 1 && modes[0] === "onoff")) html += `<label class="qs">${ic("mdi:brightness-6")}<input type="range" min="1" max="100" value="${a.brightness ? Math.round(a.brightness / 2.55) : 1}" data-q="bri" data-e="${esc(id)}"></label>`;
      if (modes.includes("color_temp")) {
        const lo = a.min_color_temp_kelvin || 2000;
        const hi = a.max_color_temp_kelvin || 6500;
        html += `<label class="qs">${ic("mdi:thermometer")}<input class="ct" type="range" min="${lo}" max="${hi}" step="50" value="${a.color_temp_kelvin || Math.round((lo + hi) / 2)}" data-q="ct" data-e="${esc(id)}"></label>`;
      }
      if (modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m))) {
        const sw = [[255, 147, 41], [255, 60, 40], [255, 200, 40], [60, 200, 90], [40, 120, 255], [150, 70, 255], [255, 80, 170]];
        html += `<div class="qsw">${sw.map((c) => `<button data-q="rgb" data-v="${c.join(",")}" style="background:rgb(${c.join(",")})"></button>`).join("")}</div>`;
      }
    } else if (dom === "cover") {
      if (a.current_position !== undefined) html += `<label class="qs">${ic("mdi:arrow-up-down")}<input type="range" min="0" max="100" value="${a.current_position}" data-q="pos" data-e="${esc(id)}"></label>`;
      if (a.current_tilt_position !== undefined) html += `<label class="qs">${ic("mdi:blinds-horizontal")}<input type="range" min="0" max="100" value="${a.current_tilt_position}" data-q="tilt" data-e="${esc(id)}"></label>`;
      html += `<div class="qrow">${[["open_cover", "mdi:arrow-up"], ["stop_cover", "mdi:stop"], ["close_cover", "mdi:arrow-down"]].map(([sv, i]) => `<button data-q="svc" data-v="cover.${sv}">${ic(i)}</button>`).join("")}</div>`;
    } else if (dom === "climate") {
      html += this._thermoHtml(id, false);
    } else if (dom === "media_player") {
      html += `<div class="qrow">${[["media_previous_track", "mdi:skip-previous"], ["media_play_pause", st && st.state === "playing" ? "mdi:pause" : "mdi:play"], ["media_next_track", "mdi:skip-next"]].map(([sv, i]) => `<button data-q="svc" data-v="media_player.${sv}">${ic(i)}</button>`).join("")}</div>`;
      if (a.volume_level !== undefined) html += `<label class="qs">${ic("mdi:volume-high")}<input type="range" min="0" max="100" value="${Math.round(a.volume_level * 100)}" data-q="vol" data-e="${esc(id)}"></label>`;
    } else if (dom === "vacuum" || dom === "lawn_mower") {
      const v = dom === "vacuum" ? [["start", "mdi:play", "Start"], ["pause", "mdi:pause", "Pause"], ["return_to_base", "mdi:home", "Hjem"]] : [["start_mowing", "mdi:play", "Start"], ["pause", "mdi:pause", "Pause"], ["dock", "mdi:home", "Hjem"]];
      html += `<div class="qrow">${v.map(([sv, i, t]) => `<button data-q="svc" data-v="${dom}.${sv}">${ic(i)} ${t}</button>`).join("")}</div>`;
    } else if (["switch", "input_boolean", "fan", "automation", "siren", "humidifier"].includes(dom)) {
      html += `<div class="qrow"><button class="qbig ${isOn(st) ? "on" : ""}" data-q="toggle">${ic("mdi:power")} ${isOn(st) ? "Sluk" : "Tænd"}</button></div>`;
    } else if (["lock"].includes(dom)) {
      html += `<div class="qrow"><button data-q="svc" data-v="lock.${st && st.state === "locked" ? "unlock" : "lock"}">${ic(st && st.state === "locked" ? "mdi:lock-open" : "mdi:lock")} ${st && st.state === "locked" ? "Lås op" : "Lås"}</button></div>`;
    } else if (["scene", "script", "button", "input_button"].includes(dom)) {
      html += `<div class="qrow"><button class="qbig" data-q="svc" data-v="${dom === "script" ? "script.turn_on" : dom === "scene" ? "scene.turn_on" : `${dom}.press`}">${ic("mdi:play")} Kør</button></div>`;
    }
    return html + `<div class="qrow">${more(id)}</div>`;
  }

  _wireQuick(el) {
    const h = this._hass;
    const q = this._qp;
    const call = (dom, sv, data) => h.callService(dom, sv, data);
    el.querySelectorAll("[data-q]").forEach((b) => {
      const k = b.dataset.q;
      const ids = () => (b.dataset.e || q.entity || "").split(",").filter(Boolean);
      if (b.tagName === "INPUT") {
        // Sliders: don't redraw the panel under the finger; send the value when let go.
        b.addEventListener("pointerdown", () => (this._qpDrag = true));
        const done = () => {
          this._qpDrag = false;
          const v = Number(b.value);
          if (k === "bri") call("light", "turn_on", { entity_id: ids(), brightness_pct: v });
          if (k === "ct") call("light", "turn_on", { entity_id: ids(), color_temp_kelvin: v });
          if (k === "pos") call("cover", "set_cover_position", { entity_id: ids(), position: v });
          if (k === "tilt") call("cover", "set_cover_tilt_position", { entity_id: ids(), tilt_position: v });
          if (k === "vol") call("media_player", "volume_set", { entity_id: ids(), volume_level: v / 100 });
        };
        b.addEventListener("change", done);
        b.addEventListener("pointercancel", () => (this._qpDrag = false));
        return;
      }
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (k === "close") return this._closeQuick();
        if (k === "more") {
          const id = b.dataset.e;
          this._closeQuick();
          return fireEvent(this, "hass-more-info", { entityId: id });
        }
        if (k === "toggle") return call("homeassistant", "toggle", { entity_id: q.entity });
        if (k === "toggle-all") {
          const room = this._fv.rooms[q.room];
          return this._toggleAll(roomLights(this._fv, room));
        }
        if (k === "rgb") return call("light", "turn_on", { entity_id: q.entity, rgb_color: b.dataset.v.split(",").map(Number) });
        if (k === "svc") {
          const [dom, sv] = b.dataset.v.split(".");
          return call(dom, sv, { entity_id: q.entity });
        }
        if (k === "temp") return this._stepTemp(b.dataset.e || q.entity, Number(b.dataset.v));
        if (k === "carclim") {
          const id = b.dataset.e;
          return call("climate", (h.states[id] || {}).state === "off" ? "turn_on" : "turn_off", { entity_id: id });
        }
        if (k === "defrost") {
          const id = b.dataset.e;
          const dom2 = domainOf(id);
          if (dom2 === "button" || dom2 === "input_button") return call(dom2, "press", { entity_id: id });
          if (dom2 === "script") return call("script", "turn_on", { entity_id: id });
          return call("homeassistant", "toggle", { entity_id: id });
        }
        if (k === "hvac") return call("climate", "set_hvac_mode", { entity_id: b.dataset.e || q.entity, hvac_mode: b.dataset.v });
        if (k === "sub") return this._openQuick({ kind: "entity", entity: b.dataset.e }, { x: ev.clientX, y: ev.clientY });
        if (k === "clean1") {
          const v = this._vacFor(q.room)[0];
          if (v) this._cleanRooms(v.sensor, v.ids, b.dataset.v);
          return this._closeQuick();
        }
        if (k === "multi") {
          const v = this._vacFor(q.room)[0];
          if (v) this._startVacSel(q.room, v.sensor);
          return;
        }
        if (k === "clean") {
          const vs = this._vacSel;
          const ids2 = [...new Set([...vs.rooms].flatMap((ri) => (this._vacFor(ri).find((v) => v.sensor === vs.sensor) || { ids: [] }).ids))];
          if (ids2.length) this._cleanRooms(vs.sensor, ids2, b.dataset.v);
          this._vacSel = null;
          this._closeQuick();
          this._sig = "";
          return this._render(true);
        }
      });
    });
    if (q.kind === "vacsel") {
      // Closing the room picker ends the picking.
      const x = el.querySelector('[data-q="close"]');
      if (x) x.addEventListener("click", () => {
        this._vacSel = null;
        this._sig = "";
        this._render(true);
      });
    }
  }

  /** − set point + for a thermostat, in steps of 0.5 °C. */
  _thermoHtml(id, titled) {
    const st = this._hass.states[id];
    if (!st) return "";
    const a = st.attributes;
    const p = this._tempPending && this._tempPending.id === id && Date.now() - this._tempPending.at < 5000 ? this._tempPending.t : a.temperature;
    const name = a.friendly_name || id;
    const heat = isHeating(st);
    const cool = isCooling(st);
    const MODES = { off: "Fra", heat: "Varme", cool: "Køl", heat_cool: "Auto", auto: "Auto", dry: "Affugt", fan_only: "Blæser" };
    const modes = (a.hvac_modes || []).filter((m2) => MODES[m2]);
    const modeRow = !titled && modes.length > 1 ? `<div class="qrow">${modes.map((m2) => `<button data-q="hvac" data-v="${m2}" data-e="${esc(id)}" class="${st.state === m2 ? "on" : ""}">${MODES[m2]}</button>`).join("")}</div>` : "";
    return (titled ? `<div class="qsub"><span data-nt>${esc(name)}</span>${heat ? ` <span class="qheat">· ${tx("varmer")}</span>` : cool ? ` <span class="qcool">· ${tx("køler")}</span>` : ""}</div>` : "")
      + `<div class="qrow qtemp"><button data-q="temp" data-v="-0.5" data-e="${esc(id)}">−</button><b data-nt>${fmtTemp(p)}°<small>${a.current_temperature !== undefined ? tx("nu {t}°", { t: fmtTemp(a.current_temperature) }) : ""}${!titled && heat ? ` · ${tx("varmer")}` : ""}${!titled && cool ? ` · ${tx("køler")}` : ""}</small></b><button data-q="temp" data-v="0.5" data-e="${esc(id)}">+</button></div>` + modeRow;
  }

  /** Several quick taps add up; the new set point is sent once the tapping stops. */
  _stepTemp(id, delta) {
    const st = this._hass.states[id];
    if (!st) return;
    const a = st.attributes;
    const cur = this._tempPending && this._tempPending.id === id && Date.now() - this._tempPending.at < 5000 ? this._tempPending.t : Number(a.temperature) || 20;
    let t = Math.round((cur + delta) * 2) / 2;
    if (a.min_temp !== undefined) t = Math.max(Number(a.min_temp), t);
    if (a.max_temp !== undefined) t = Math.min(Number(a.max_temp), t);
    this._tempPending = { id, t, at: Date.now() };
    clearTimeout(this._tempT);
    this._tempT = setTimeout(() => this._hass.callService("climate", "set_temperature", { entity_id: id, temperature: t }), 700);
    this._renderQuick();
  }

  carHomeText(f) {
    const s2 = this._hass.states[f.entity];
    if (!s2) return "";
    return carHome(s2) ? tx("Hjemme") : esc((this._hass.formatEntityState && this._hass.formatEntityState(s2)) || tx("Væk"));
  }

  _toggleAll(ids) {
    const anyOn = ids.some((id) => isOn(this._hass.states[id]));
    this._hass.callService("homeassistant", anyOn ? "turn_off" : "turn_on", { entity_id: ids });
  }

  /* ---------- Kiosk ---------- */

  /** Inside the card editor (or its preview) the kiosk never takes over the screen. */
  _inEditor() {
    if (this.preview || this.editMode) return true;
    if (/[?&]edit=1/.test(location.search)) return true;
    let n = this;
    for (let i = 0; i < 12 && n; i++) {
      const t = (n.tagName || "").toLowerCase();
      if (t.includes("preview") || t.includes("edit-card") || t.includes("card-editor")) return true;
      n = n.parentElement || (n.getRootNode && n.getRootNode().host);
    }
    return false;
  }

  /** kiosk: true = only with ?kiosk in the address; "always" = on this card everywhere. */
  _kioskOn() {
    const k = this._config && this._config.kiosk;
    if (!k || this._kioskLeft || this._inEditor()) return false;
    if (k === "always") return true;
    return new URLSearchParams(location.search).has("kiosk");
  }

  /** Guest mode: only in the kiosk, while its switch is on. */
  _guest() {
    const g = this._config && this._config.guest_entity;
    return !!(g && this._hass && this._kioskOn() && isOn(this._hass.states[g]));
  }

  /** May this entity be used right now (always, except in guest mode)? */
  _allowed(entity, kind) {
    if (!this._guest()) return true;
    const allow = Array.isArray(this._config.guest_allow) ? this._config.guest_allow : GUEST_DEFAULT;
    return allow.includes(kind || domainOf(entity));
  }

  _locked() {
    this._toast("mdi:lock", tx("Låst i gæstetilstand"));
  }

  _toast(icon, text) {
    let t = this.shadowRoot.querySelector(".gtoast");
    if (!t) {
      t = document.createElement("div");
      t.className = "gtoast";
      this.shadowRoot.appendChild(t);
    }
    t.innerHTML = `<ha-icon icon="${icon}"></ha-icon>${esc(text)}`;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.remove(), 2200);
  }

  _kioskStart() {
    if (this._kiosk) return;
    this._kiosk = true;
    this._kTouch = Date.now();
    this._kDismissed = this._kDismissed || new Set();
    this._kTimer = setInterval(() => this._kioskTick(), 5000);
    this._kTouchFn = () => this._kioskTouched();
    this.shadowRoot.addEventListener("pointerdown", this._kTouchFn, true);
    this._kioskChrome(true);
    // Home Assistant's sidebar and header are built after the card at first load.
    setTimeout(() => this._kiosk && this._kioskChrome(true), 1500);
  }

  _kioskStop() {
    if (!this._kiosk) return;
    this._kiosk = false;
    clearInterval(this._kTimer);
    if (this._kTouchFn) this.shadowRoot.removeEventListener("pointerdown", this._kTouchFn, true);
    this._kioskChrome(false);
  }

  /** Hides (or shows again) Home Assistant's own sidebar and header. */
  _kioskChrome(on) {
    (this._kStyles || []).forEach((st) => st.remove());
    this._kStyles = [];
    if (!on) return;
    const ha = document.querySelector("home-assistant");
    if (!ha || !ha.shadowRoot) return;
    for (const r of deepRoots(ha.shadowRoot)) {
      const css = [];
      if (r.querySelector("ha-sidebar")) css.push("ha-sidebar { display: none !important; }");
      if (r.querySelector(".mdc-drawer")) css.push(".mdc-drawer { display: none !important; } .mdc-drawer-app-content { margin-left: 0 !important; padding-left: 0 !important; }");
      if (r.querySelector("hui-view, hui-view-container, #view") && r.querySelector(".header, app-header"))
        css.push(".header, app-header { display: none !important; } #view { padding-top: 0 !important; }");
      if (!css.length) continue;
      const st = document.createElement("style");
      st.dataset.glowKiosk = "1";
      st.textContent = css.join("\n");
      r.appendChild(st);
      this._kStyles.push(st);
    }
  }

  _kioskTouched() {
    this._kTouch = Date.now();
    this._kReset = false;
    const dim = this.shadowRoot.querySelector(".kdim");
    if (dim) dim.remove();
  }

  _kioskTick() {
    if (!this._kiosk) return;
    this._kioskClock();
    const idle = (Number(this._config.kiosk_idle) || 60) * 1000;
    const away = Date.now() - this._kTouch;
    if (away > idle && !this._kReset) this._kioskReset();
    // Dim at night when nobody uses it; the first touch only wakes it.
    const night = this._hass && this._hass.states["sun.sun"] && this._hass.states["sun.sun"].state === "below_horizon";
    const k = this.shadowRoot.querySelector(".kiosk");
    if (k && this._config.kiosk_dim !== false && night && away > idle * 2 && !k.querySelector(".kdim, .kalert, .kpin")) {
      const d = document.createElement("div");
      d.className = "kdim";
      d.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); this._kioskTouched(); }, true);
      k.appendChild(d);
    }
  }

  /** Back to the overview after a while: panels closed, standard floor, no turn or zoom. */
  _kioskReset() {
    this._kReset = true;
    this._closeQuick();
    this._tlClose(true);
    this._vacSel = null;
    const pin = this.shadowRoot.querySelector(".kpin");
    if (pin) pin.remove();
    this._floor = floorIndexOf(this._config, this._config.default_floor);
    this._angle = null;
    this._zoom = null;
    this._sig = "";
    this._render(true);
  }

  _kioskClock() {
    const c = this.shadowRoot.querySelector(".kclock");
    const d = this.shadowRoot.querySelector(".kdate");
    if (!c || !d) return;
    const now = new Date();
    const lang = (this._hass && this._hass.locale && this._hass.locale.language) || "da";
    c.textContent = now.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    let date = now.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" });
    date = date.charAt(0).toUpperCase() + date.slice(1);
    const wid = this._config.kiosk_weather || Object.keys(this._hass.states).find((k) => k.startsWith("weather."));
    const w = wid && this._hass.states[wid];
    let line = "";
    if (w) {
      const [icon, txt] = WEATHER[w.state] || ["mdi:weather-cloudy", w.state];
      const t = w.attributes.temperature;
      line = `<br><ha-icon icon="${icon}"></ha-icon> ${t !== undefined ? `${Math.round(t)}° · ` : ""}${esc(tx(txt))}`;
    }
    const html = `${esc(date)}${line}`;
    if (d.innerHTML !== html) d.innerHTML = html;
  }

  /** What is going on right now, for the side panel. */
  _kioskStatus() {
    const h = this._hass;
    const c = this._config;
    const st = (id) => h.states[id];
    const name = (id) => (st(id) && st(id).attributes.friendly_name) || id;
    const out = [];
    const lights = new Set();
    const doors = [];
    const robots = [];
    const media = [];
    for (const f of c.floors) {
      for (const p2 of f.furniture) {
        const bs = FURNITURE[p2.type] || {};
        if (bs.outdoor !== "bin" || !p2.entity || !binDue(st(p2.entity))) continue;
        out.push({ color: "#ffb020", text: tx(pickupDays(st(p2.entity)) === 0 ? "{name} tømmes i dag" : "{name} skal ud i aften", { name: tx(bs.short) }) });
      }
      for (const d of f.devices) {
        const dom = domainOf(d.entity);
        if (dom === "light" && isOn(st(d.entity))) lights.add(d.entity);
        if ((dom === "vacuum" || dom === "lawn_mower") && st(d.entity) && ["cleaning", "mowing", "returning"].includes(st(d.entity).state)) robots.push(d);
        if (dom === "media_player" && st(d.entity) && st(d.entity).state === "playing") media.push(d.entity);
      }
      for (const p of f.furniture) if (p.light && domainOf(p.light) === "light" && isOn(st(p.light))) lights.add(p.light);
      for (const d of f.doors) if (d.sensor && isOn(st(d.sensor))) doors.push(d.sensor);
    }
    if (lights.size)
      out.push({ color: "#ffc857", text: tx("{n} lys tændt", { n: lights.size }), btn: this._allowed("light.x") ? tx("Sluk") : "", act: "lightsoff", ids: [...lights] });
    const open = [...new Set(doors)];
    if (open.length > 2) out.push({ color: "#ff453a", text: tx("{n} døre og vinduer er åbne", { n: open.length }) });
    else open.forEach((id) => out.push({ color: "#ff453a", text: tx("{name} er åben", { name: name(id) }) }));
    for (const d of robots) {
      const tr = typeof d.track === "string" ? d.track : findTracker(h, d.entity);
      const room = tr && st(tr) && !["unknown", "unavailable"].includes(st(tr).state) ? st(tr).state : "";
      out.push({ color: "#34c759", text: tx(st(d.entity).state === "returning" ? "{name} kører hjem" : "{name} kører", { name: name(d.entity) }) + (room ? ` · ${room}` : "") });
    }
    media.forEach((id) => out.push({ color: "#5ac8fa", text: tx("{name} spiller", { name: name(id) }) }));
    for (const id of listOf(c.kiosk_status)) {
      const s2 = st(id);
      if (!s2) continue;
      const val = h.formatEntityState ? h.formatEntityState(s2) : `${s2.state}${s2.attributes.unit_of_measurement ? ` ${s2.attributes.unit_of_measurement}` : ""}`;
      out.push({ color: "#8a93a8", text: `${name(id)} · ${val}` });
    }
    if (!out.length) out.push({ color: "#8a93a8", text: tx("Alt er roligt") });
    return out;
  }

  _renderKioskSide() {
    const side = this.shadowRoot.querySelector(".kside");
    if (!side || !this._hass) return;
    const h = this._hass;
    const c = this._config;
    const name = (id) => (h.states[id] && h.states[id].attributes.friendly_name) || id;
    let html = "";
    const scenes = listOf(c.kiosk_scenes).filter((id) => h.states[id]);
    if (scenes.length) {
      html += `<div class="ksec">Scener</div><div class="kscenes">${scenes.map((id) => {
        const icon = h.states[id].attributes.icon || (domainOf(id) === "script" ? "mdi:script-text-play" : "mdi:palette");
        return `<button class="kscene" data-k="scene" data-e="${esc(id)}" ${this._allowed(id) ? "" : "disabled"}><ha-icon icon="${esc(icon)}"></ha-icon><span data-nt>${esc(name(id))}</span></button>`;
      }).join("")}</div>`;
    }
    const status = this._kioskStatus();
    html += `<div class="ksec">Lige nu</div>${status.map((x, i) => `<div class="kchip"><i style="background:${x.color};box-shadow:0 0 8px ${x.color}"></i><span data-nt>${esc(x.text)}</span>${x.btn ? `<button data-k="status" data-i="${i}">${esc(x.btn)}</button>` : ""}</div>`).join("")}`;
    html += `<div class="kgrow"></div>`;
    const aid = c.kiosk_alarm === false || c.kiosk_alarm_mode === "off" ? null : c.kiosk_alarm || Object.keys(h.states).find((k) => k.startsWith("alarm_control_panel."));
    const a = aid && h.states[aid];
    if (a) {
      const disarmed = a.state === "disarmed";
      // "Kun visning": the state is shown, but there is no button to arm or disarm.
      const btn = this._guest() || c.kiosk_alarm_mode === "view" ? "" : `<button data-k="alarm">${disarmed ? "Tilkobl" : "Frakobl"}</button>`;
      html += `<div class="kalarm ${a.state === "triggered" ? "trig" : ""}"><div><b data-nt>${esc(name(aid))}</b><small>${esc(tx(ALARM_STATES[a.state] || a.state))}</small></div>${btn}</div>`;
    }
    // Alerts fill the screen until they are tapped away (or go off again).
    const alerts = listOf(c.kiosk_alerts).filter((id) => h.states[id]);
    alerts.forEach((id) => !isOn(h.states[id]) && this._kDismissed.delete(id));
    const alert = alerts.find((id) => isOn(h.states[id]) && !this._kDismissed.has(id));
    // Someone rang: the camera picture fills the screen for RING_MS, or until tapped away.
    this._kBellSeen = this._kBellSeen || new Set();
    let bell = null;
    for (const f of c.floors) for (const d of f.devices) {
      const t = doorbellRang(h, d);
      if (t && !this._kBellSeen.has(`${d.entity}@${t}`) && (!bell || t > bell.t)) bell = { d, t };
    }
    const sig = html + "|" + (alert || "") + "|" + (bell ? `${bell.d.entity}@${bell.t}` : "");
    if (sig === this._kSideSig) return;
    this._kSideSig = sig;
    this._kStatus = status;
    side.innerHTML = html;
    localize(side);
    side.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => this._kioskAction(b, aid)));
    const k = this.shadowRoot.querySelector(".kiosk");
    const old = k.querySelector(".kalert");
    if (old) old.remove();
    if (alert) {
      const el = document.createElement("div");
      el.className = "kalert";
      el.innerHTML = `<ha-icon icon="${esc(h.states[alert].attributes.icon || "mdi:alert")}"></ha-icon><b data-nt>${esc(name(alert))}</b><span>${tx("Tryk for at lukke")}</span>`;
      el.addEventListener("click", () => {
        this._kDismissed.add(alert);
        this._kSideSig = "";
        this._renderKioskSide();
      });
      k.appendChild(el);
      this._kioskTouched();
    }
    const oldBell = k.querySelector(".kbell");
    if (oldBell) oldBell.remove();
    if (bell) {
      const el = document.createElement("div");
      el.className = "kbell";
      const cam = domainOf(bell.d.entity) === "camera" ? bell.d.entity : bell.d.camera;
      el.innerHTML = `<b>${tx("Der ringes på døren")}</b><div class="kbcam"></div><span>${tx("Tryk for at lukke")}</span>`;
      if (cam) this._mountStream(el.querySelector(".kbcam"), cam);
      el.addEventListener("click", () => {
        this._kBellSeen.add(`${bell.d.entity}@${bell.t}`);
        this._kSideSig = "";
        this._renderKioskSide();
      });
      k.appendChild(el);
      this._kioskTouched();
    }
  }

  _kioskAction(b, aid) {
    const h = this._hass;
    const k = b.dataset.k;
    if (k === "scene") {
      const id = b.dataset.e;
      if (!this._allowed(id)) return this._locked();
      return h.callService(domainOf(id), "turn_on", { entity_id: id });
    }
    if (k === "status") {
      const x = (this._kStatus || [])[Number(b.dataset.i)];
      if (x && x.act === "lightsoff") h.callService("light", "turn_off", { entity_id: x.ids });
      return;
    }
    if (k === "alarm") {
      if (this._guest()) return this._locked();
      const a = h.states[aid];
      if (!a) return;
      // A panel that wants a code gets Home Assistant's own dialog for it.
      const needCode = a.state === "disarmed" ? a.attributes.code_arm_required && a.attributes.code_format : a.attributes.code_format;
      if (needCode) return fireEvent(this, "hass-more-info", { entityId: aid });
      return h.callService("alarm_control_panel", a.state === "disarmed" ? "alarm_arm_away" : "alarm_disarm", { entity_id: aid });
    }
  }

  _bindKiosk() {
    const root = this.shadowRoot;
    const lock = root.querySelector(".klock");
    if (lock) lock.addEventListener("click", () => this._openPin());
    // Hold the clock for 3 seconds to leave the kiosk (asks for the PIN when there is one).
    const clock = root.querySelector(".kclock");
    if (clock) {
      let t = 0;
      const stop = () => clearTimeout(t);
      clock.addEventListener("pointerdown", () => {
        stop();
        t = setTimeout(() => (this._config.guest_pin_hash ? this._openPin("leave") : this._leaveKiosk()), 3000);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach((e) => clock.addEventListener(e, stop));
    }
  }

  _leaveKiosk() {
    this._kioskLeft = true;
    this._kioskStop();
    this._sig = "";
    this._render(true);
  }

  /** A keypad for the guest PIN: switch guest mode on/off (or leave the kiosk). */
  _openPin(purpose = "guest") {
    const k = this.shadowRoot.querySelector(".kiosk");
    if (!k || k.querySelector(".kpin")) return;
    const on = this._guest();
    const title = tx(purpose === "leave" ? "Forlad kioskvisning" : on ? "Slå gæstetilstand fra" : "Slå gæstetilstand til");
    const el = document.createElement("div");
    el.className = "kpin";
    el.innerHTML = `<div class="kpad"><b>${title}</b><div class="dots"></div><div class="err"></div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-n="${n}">${n}</button>`).join("")}<button data-n="back">⌫</button><button data-n="0">0</button><button data-n="ok">✓</button></div>
      <button class="kcancel">${tx("Annullér")}</button></div>`;
    k.appendChild(el);
    let code = "";
    const dots = el.querySelector(".dots");
    const err = el.querySelector(".err");
    const draw = () => (dots.innerHTML = "<i></i>".repeat(code.length));
    const close = () => el.remove();
    el.querySelector(".kcancel").addEventListener("click", close);
    el.addEventListener("click", (ev) => ev.target === el && close());
    const check = () => {
      const now = Date.now();
      if (this._pinLock && now < this._pinLock) {
        err.textContent = tx("Vent {n} sekunder", { n: Math.ceil((this._pinLock - now) / 1000) });
        return;
      }
      if (pinHash(code) !== this._config.guest_pin_hash) {
        this._pinFails = (this._pinFails || 0) + 1;
        code = "";
        draw();
        err.textContent = tx("Forkert kode");
        err.classList.remove("shake");
        void err.offsetWidth;
        err.classList.add("shake");
        if (this._pinFails >= 5) {
          this._pinFails = 0;
          this._pinLock = now + 30000;
        }
        return;
      }
      this._pinFails = 0;
      close();
      if (purpose === "leave") return this._leaveKiosk();
      const g = this._config.guest_entity;
      this._hass.callService("homeassistant", on ? "turn_off" : "turn_on", { entity_id: g });
      this._toast(on ? "mdi:account-lock-open-outline" : "mdi:account-lock", tx(on ? "Gæstetilstand er slået fra" : "Gæstetilstand er slået til"));
    };
    el.querySelectorAll("[data-n]").forEach((b) => b.addEventListener("click", () => {
      const n = b.dataset.n;
      if (n === "back") code = code.slice(0, -1);
      else if (n === "ok") return check();
      else if (code.length < 8) code += n;
      err.textContent = "";
      draw();
    }));
  }

  _act(cfg, action) {
    const a = cfg[`${action}_action`];
    if (!a || a.action === "none") return;
    // Toggle locally for snappy feedback is left to HA; use the standard action pipeline.
    fireEvent(this, "hass-action", { config: cfg, action });
  }
}

function findCard(node, pred) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = findCard(n, pred);
      if (f) return f;
    }
    return null;
  }
  if (node.type && pred(node)) return node;
  for (const k of ["views", "sections", "cards", "card", "elements"]) {
    if (node[k]) {
      const f = findCard(node[k], pred);
      if (f) return f;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Visual editor with drag and drop                                     */
/* ------------------------------------------------------------------ */

const EDITOR_STYLES = `
  ${STYLES}
  .ed { display: flex; flex-direction: column; gap: 12px; }
  .bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .seg { display: inline-flex; border: 1px solid var(--divider-color, #ccc); border-radius: 10px; overflow: hidden; }
  .seg button { border: 0; border-radius: 0; border-right: 1px solid var(--divider-color, #ccc); }
  .seg button:last-child { border-right: 0; }
  .bar button, .panel button {
    font: inherit; font-size: 13px; border: 1px solid var(--divider-color, #ccc); background: var(--card-background-color, #fff);
    color: var(--primary-text-color); border-radius: 8px; padding: 6px 10px; cursor: pointer;
  }
  .seg button { border: 0; border-radius: 0; border-right: 1px solid var(--divider-color, #ccc); }
  .bar button.on { background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); }
  .bar button.danger, .panel button.danger { color: var(--error-color, #db4437); }
  .hint { font-size: 12px; color: var(--secondary-text-color); }
  .klist { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .klist input { flex: 1 1 160px; min-width: 0; }
  .kchipx { display: inline-flex; align-items: center; gap: 2px; padding: 2px 2px 2px 10px; border-radius: 14px; background: rgba(127,127,127,.16); font-size: 13px; }
  .kchipx button { border: 0; background: none; color: inherit; cursor: pointer; font-size: 16px; line-height: 1; padding: 2px 6px; border-radius: 10px; }
  .kchipx button:hover { background: rgba(127,127,127,.25); }
  .stage { position: relative; border-radius: 12px; overflow: hidden; border: 1px dashed var(--divider-color, #ccc); touch-action: none; }
  .stage .dev { cursor: grab; outline: none; }
  .stage .dev.sel { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 3px; border-radius: 50%; }
  .stage .dev.chip.sel { border-radius: 10px; }
  .stage.dragging, .stage.dragging * { cursor: grabbing !important; }
  .handle { fill: #fff; stroke: var(--primary-color, #03a9f4); stroke-width: 3; cursor: grab; }
  .handle.label { fill: var(--primary-color, #03a9f4); }
  .handle.mid { fill: var(--primary-color, #03a9f4); stroke: #fff; }
  .handle.hinge { fill: #ff9f0a; stroke: #fff; }
  .furn-hit { fill: transparent; cursor: move; }
  .furn-sel { fill: rgba(3,169,244,0.08); stroke: var(--primary-color, #03a9f4); stroke-width: 3; stroke-dasharray: 8 5; pointer-events: none; }
  .bar select { font: inherit; font-size: 13px; border: 1px solid var(--divider-color, #ccc); border-radius: 8px; padding: 6px 8px;
    background: var(--card-background-color, #fff); color: var(--primary-text-color); }
  .room-outline { fill: none; stroke: var(--primary-color, #03a9f4); stroke-width: 3; stroke-dasharray: 10 6; pointer-events: none; }
  .room-pick { fill: transparent; cursor: pointer; }
  .room-pick.sel { fill: rgba(3,169,244,0.06); cursor: move; }
  .op-hit { stroke: transparent; stroke-width: 34; cursor: pointer; }
  .op-line { stroke: var(--primary-color, #03a9f4); stroke-width: 5; stroke-linecap: round; opacity: .45; pointer-events: none; }
  .op-line.sel { opacity: 1; stroke-width: 6; }
  .guide { stroke: #ff4081; stroke-width: 2; stroke-dasharray: 6 5; pointer-events: none; }
  .panel { display: grid; grid-template-columns: 110px 1fr; gap: 8px 10px; align-items: center;
    padding: 12px; border-radius: 12px; background: var(--secondary-background-color, #f5f5f5); }
  .panel h3 { grid-column: 1 / -1; margin: 0; font-size: 15px; }
  .panel label { font-size: 13px; color: var(--secondary-text-color); }
  .panel input, .panel select {
    font: inherit; font-size: 13px; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--divider-color, #ccc);
    background: var(--card-background-color, #fff); color: var(--primary-text-color); width: 100%; box-sizing: border-box;
  }
  .panel input[type=checkbox] { width: auto; }
  .panel .colourrow { display: flex; align-items: center; gap: 8px; }
  .panel .colourrow input[type=color] { width: 56px; height: 32px; padding: 2px; cursor: pointer; }
  .panel .row { grid-column: 1 / -1; display: flex; gap: 6px; flex-wrap: wrap; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
`;

const HINTS = {
  devices: "Træk ikonerne på plads. Klik på et ikon for at ændre det. En lampe lyser det rum op, den står i.",
  rooms: "Klik på et rum og træk det for at flytte det (ikonerne i rummet følger med). Træk i hjørnerne – de snapper vandret og lodret. Den blå prik flytter navnet. Hold Alt for at flytte frit.",
  openings: "En åbning fjerner væggen mellem to rum. Træk i enderne – de snapper til væggene og til 90°. Den udfyldte prik i midten flytter hele åbningen. Hold Alt for at flytte frit.",
  furniture: "Vælg et møbel i listen for at tilføje det. Træk det på plads – det snapper til væggene. Træk i den blå prik for at ændre størrelsen, og drej det i panelet. Hold Alt for at flytte frit.",
  doors: "Tegn døre og vinduer i væggene. Træk i enderne (de snapper til væggene) – den første ende er hængslet. Vælg en sensor, så vises døren åben, når sensoren melder åben.",
};

/** The furniture list for the editor, grouped, filtered by a search text (name or type). */
function furnitureOptions(search) {
  const q = String(search || "").trim().toLowerCase();
  const hit = (k) => !q || FURNITURE[k].name.toLowerCase().includes(q) || k.replace(/_/g, " ").includes(q);
  const listed = new Set(FURNITURE_GROUPS.flatMap(([, ks]) => ks));
  const groups = [...FURNITURE_GROUPS, ["Andet", Object.keys(FURNITURE).filter((k) => !listed.has(k))]];
  let n = 0;
  const html = groups
    .map(([label, ks]) => {
      const opts = ks.filter((k) => FURNITURE[k] && hit(k));
      n += opts.length;
      return opts.length ? `<optgroup label="${esc(label)}">${opts.map((k) => `<option value="${k}">${esc(FURNITURE[k].name)}</option>`).join("")}</optgroup>` : "";
    })
    .join("");
  return `<option value="">${q ? (n ? tx("{n} fundet …", { n }) : tx("Intet fundet")) : tx("+ Møbel eller lampe …")}</option>${html}`;
}

/* ------------------------------------------------------------------ */
/* Build a floor from a robot vacuum's map (Glow Vacuum Map)            */
/* ------------------------------------------------------------------ */

/**
 * Rooms for a floor from the rooms a vacuum map reports ({ id, name, bbox: [x0, y0, x1, y1] } in mm).
 * Where frames overlap, the smallest room gets the area, so the rooms tile without
 * overlapping (big rooms become L shapes). Real scale: 1 plan unit = 12 mm.
 * `rot` turns the map clockwise in steps of 90°, `mirror` flips it left-right.
 * Returns [{ id, name, points }] in plan units, not yet moved onto the canvas.
 */
function vacuumFloorRooms(vacRooms, { rot = 0, mirror = false, cell = 50, unit = 12 } = {}) {
  const rooms = (vacRooms || []).filter((r) => r && Array.isArray(r.bbox) && r.bbox.length === 4)
    .map((r) => {
      const [a, b, c, d] = r.bbox.map(Number);
      return { id: r.id, name: r.name || `Rum ${r.id}`, x0: Math.min(a, c), y0: Math.min(b, d), x1: Math.max(a, c), y1: Math.max(b, d) };
    })
    .filter((r) => r.x1 - r.x0 > cell && r.y1 - r.y0 > cell);
  if (!rooms.length) return [];
  const minX = Math.min(...rooms.map((r) => r.x0));
  const minY = Math.min(...rooms.map((r) => r.y0));
  const nx = Math.ceil((Math.max(...rooms.map((r) => r.x1)) - minX) / cell);
  const ny = Math.ceil((Math.max(...rooms.map((r) => r.y1)) - minY) / cell);
  // Each cell goes to the smallest room whose frame holds its centre.
  const order = rooms.map((r, i) => i).sort((i, j) => (rooms[i].x1 - rooms[i].x0) * (rooms[i].y1 - rooms[i].y0) - (rooms[j].x1 - rooms[j].x0) * (rooms[j].y1 - rooms[j].y0));
  const owner = new Int16Array(nx * ny).fill(-1);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = minX + (i + 0.5) * cell;
      const y = minY + (j + 0.5) * cell;
      for (const k of order) {
        const r = rooms[k];
        if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) {
          owner[j * nx + i] = k;
          break;
        }
      }
    }
  // Map mm to plan units: the map's y points up, the plan's down; then mirror and turn.
  const tf = (x, y) => {
    let px = x / unit;
    let py = -y / unit;
    if (mirror) px = -px;
    for (let t = 0; t < (((rot / 90) % 4) + 4) % 4; t++) [px, py] = [-py, px];
    return [Math.round(px), Math.round(py)];
  };
  const out = [];
  rooms.forEach((r, k) => {
    // Largest 4-connected piece of the room's cells.
    const seen = new Uint8Array(nx * ny);
    let best = [];
    for (let s0 = 0; s0 < nx * ny; s0++) {
      if (owner[s0] !== k || seen[s0]) continue;
      const comp = [];
      const stack = [s0];
      seen[s0] = 1;
      while (stack.length) {
        const c = stack.pop();
        comp.push(c);
        const i = c % nx;
        const j = (c - i) / nx;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const i2 = i + di;
          const j2 = j + dj;
          if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
          const c2 = j2 * nx + i2;
          if (owner[c2] === k && !seen[c2]) {
            seen[c2] = 1;
            stack.push(c2);
          }
        }
      }
      if (comp.length > best.length) best = comp;
    }
    if (best.length < 4) return;
    const inside = new Set(best);
    const has = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && inside.has(j * nx + i);
    // Boundary edges of the piece, each with the room on the same side, chained into loops.
    const next = new Map();
    const addE = (a, b) => (next.get(a.join()) || next.set(a.join(), []).get(a.join())).push(b);
    for (const c of best) {
      const i = c % nx;
      const j = (c - i) / nx;
      if (!has(i, j - 1)) addE([i, j], [i + 1, j]);
      if (!has(i + 1, j)) addE([i + 1, j], [i + 1, j + 1]);
      if (!has(i, j + 1)) addE([i + 1, j + 1], [i, j + 1]);
      if (!has(i - 1, j)) addE([i, j + 1], [i, j]);
    }
    let loop = null;
    let loopArea = 0;
    while (next.size) {
      const startKey = next.keys().next().value;
      const pts = [];
      let key = startKey;
      for (let guard = 0; guard < 200000; guard++) {
        const list = next.get(key);
        if (!list) break;
        const b = list.pop();
        if (!list.length) next.delete(key);
        pts.push(key.split(",").map(Number));
        key = b.join();
        if (key === startKey) break;
      }
      let area = 0;
      for (let q = 0; q < pts.length; q++) {
        const [x1, y1] = pts[q];
        const [x2, y2] = pts[(q + 1) % pts.length];
        area += x1 * y2 - x2 * y1;
      }
      if (Math.abs(area) > loopArea) {
        loopArea = Math.abs(area);
        loop = pts;
      }
    }
    if (!loop) return;
    // Drop points in the middle of straight runs.
    const simple = loop.filter((p, q) => {
      const a = loop[(q - 1 + loop.length) % loop.length];
      const b = loop[(q + 1) % loop.length];
      return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) !== 0;
    });
    const points = simple.map(([i, j]) => tf(minX + i * cell, minY + j * cell));
    out.push({ id: r.id, name: r.name, points });
  });
  return out;
}

class GlowFloorplanCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._mode = "devices"; // devices | rooms | openings
    this._sel = null; // {kind:'dev'|'room'|'op', i}
    this._uid = Math.random().toString(36).slice(2, 8);
    this._raf = 0;
  }

  connectedCallback() {
    this._onKey = (e) => this._key(e);
    window.addEventListener("keydown", this._onKey);
  }

  disconnectedCallback() {
    window.removeEventListener("keydown", this._onKey);
  }

  /** Ctrl/Cmd+C copies the selected item, Ctrl/Cmd+V pastes a copy next to it (also on another floor). */
  _key(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !this.isConnected || !this._config) return;
    const k = e.key.toLowerCase();
    if (k !== "c" && k !== "v") return;
    // Leave normal copy and paste alone while typing in a field or with text selected.
    const t = e.composedPath()[0];
    if (t && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable)) return;
    if (k === "c" && String(window.getSelection && window.getSelection()).trim()) return;
    const COLL = { dev: "devices", room: "rooms", op: "openings", door: "doors", furn: "furniture" };
    if (k === "c") {
      const s = this._sel;
      if (!s || !COLL[s.kind]) return;
      const item = this._config[COLL[s.kind]][s.i];
      if (!item) return;
      GlowFloorplanCardEditor._clip = { kind: s.kind, mode: this._mode, item: clone(item) };
      e.preventDefault();
      return;
    }
    const clip = GlowFloorplanCardEditor._clip;
    if (!clip) return;
    e.preventDefault();
    const it = clone(clip.item);
    const off = 30;
    if (clip.kind === "room") {
      it.points = it.points.map(([x, y]) => [x + off, y + off]);
      if (it.label) it.label = [it.label[0] + off, it.label[1] + off];
      if (it.name) it.name = `${it.name} (kopi)`;
      delete it.id;
    } else if (clip.kind === "op" || clip.kind === "door") {
      it.line = it.line.map((n) => n + off);
    } else {
      it.x += off;
      it.y += off;
    }
    // Paste again and the next copy lands a step further on.
    clip.item = clone(it);
    const coll = this._config[COLL[clip.kind]];
    coll.push(it);
    this._sel = { kind: clip.kind, i: coll.length - 1 };
    this._mode = clip.mode;
    this._emit();
    this._render();
  }

  setConfig(config) {
    this._raw = config;
    if (this._dragging) return;
    // Home Assistant hands every change we send back to us, sometimes late. A config we
    // sent ourselves is already what we show: rebuilding the editor then would close an
    // open dropdown and, for an older echo, throw away the changes made since.
    const sig = JSON.stringify(config);
    if (this._sent && this._sent.includes(sig)) return;
    this._sent = [];
    this._full = normalizeConfig(config);
    if (this._floorIdx === undefined) this._floorIdx = floorIndexOf(this._full, this._full.default_floor);
    this._floorIdx = Math.max(0, Math.min(this._full.floors.length - 1, this._floorIdx));
    this._config = floorView(this._full, this._floorIdx);
    this._render();
  }

  /** Copy card-wide settings edited on the floor view back to the full config. */
  _syncGlobals() {
    for (const [k, v] of Object.entries(this._config)) if (!FLOOR_KEYS.includes(k) && k !== "floors") this._full[k] = v;
    for (const k of Object.keys(this._full)) if (!FLOOR_KEYS.includes(k) && k !== "floors" && !(k in this._config)) delete this._full[k];
  }

  _switchFloor(i) {
    this._syncGlobals();
    this._floorIdx = Math.max(0, Math.min(this._full.floors.length - 1, i));
    this._config = floorView(this._full, this._floorIdx);
    this._sel = null;
    this._confirmDel = false;
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._render();
  }

  _emit() {
    if (this._config.layout_from) {
      // A card that borrows its plan keeps only its own settings: never write rooms or floors into it.
      const out = {};
      for (const [k, v] of Object.entries(this._config)) if (!FLOOR_KEYS.includes(k) && !["floors", "size"].includes(k)) out[k] = clone(v);
      if (this._raw && this._raw.size) out.size = clone(this._raw.size);
      for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
      out.type = (this._raw && this._raw.type) || `custom:${CARD_TAG}`;
      this._send(out);
      return;
    }
    this._syncGlobals();
    const out = {};
    for (const [k, v] of Object.entries(this._full)) if (!FLOOR_KEYS.includes(k) && k !== "floors") out[k] = clone(v);
    const floors = this._full.floors.map(cleanFloor);
    if (floors.length === 1 && !(this._raw && this._raw.floors)) {
      // Keep the simple single-plan format.
      const { name, ...rest } = floors[0];
      Object.assign(out, rest);
      if (name && name !== "Stueetage") out.floor_name = name;
      else delete out.floor_name;
    } else {
      out.floors = floors;
      delete out.floor_name;
    }
    out.type = (this._raw && this._raw.type) || `custom:${CARD_TAG}`;
    this._send(out);
  }

  /** Send the config to Home Assistant and remember it, so its echo does not rebuild the editor. */
  _send(out) {
    this._sent = [...(this._sent || []).slice(-19), JSON.stringify(out)];
    fireEvent(this, "config-changed", { config: out });
  }

  _entityOptions(filter) {
    if (!this._hass) return "";
    return Object.keys(this._hass.states)
      .filter((id) => !filter || filter(id))
      .sort()
      .map((id) => `<option value="${id}">${esc(this._hass.states[id].attributes.friendly_name || "")}</option>`)
      .join("");
  }


  /** Position sensors from Glow Vacuum Map that report rooms (vacuum_entity + rooms with bbox). */
  _vacSources() {
    if (!this._hass) return [];
    return Object.entries(this._hass.states)
      .filter(([id, e]) => id.startsWith("sensor.") && e.attributes && e.attributes.vacuum_entity && Array.isArray(e.attributes.rooms) && e.attributes.rooms.some((r) => r && Array.isArray(r.bbox)))
      .map(([id, e]) => ({ id, name: e.attributes.friendly_name || id, n: e.attributes.rooms.length }));
  }

  /**
   * On an empty floor (or one holding only rooms built from the vacuum map):
   * build the floor's rooms from a vacuum map, in real size.
   */
  _vacPanel() {
    const c = this._config;
    const built = c.rooms.length && c.rooms.every((r) => r.vacuum_room !== undefined) && !c.furniture.length && !c.doors.length && !c.openings.length;
    if (c.rooms.length && !built) return "";
    const src = this._vacSources();
    if (!src.length) {
      return built ? "" : `<div class="hint">${tx("Tom etage. Har du <b>Glow Vacuum Map</b>, kan etagen bygges ud fra støvsugerens kort med rigtige størrelser.")}</div>`;
    }
    const last = this._vacLast || {};
    return `<div class="panel">
      <h3>${built ? "Byg igen fra støvsugerkort" : "Byg etagen fra støvsugerkort"}</h3>
      ${src.length > 1 ? `<label>Kort</label><select data-vac="src" data-nt>${src.map((x) => `<option value="${esc(x.id)}" ${last.src === x.id ? "selected" : ""}>${esc(x.name)} (${tx("{n} rum", { n: x.n })})</option>`).join("")}</select>` : `<label>Kort</label><span class="hint" data-nt>${esc(src[0].name)} – ${tx("{n} rum", { n: src[0].n })}</span><input type="hidden" data-vac="src" value="${esc(src[0].id)}">`}
      <label>Drejning</label><select data-vac="rot">${[0, 90, 180, 270].map((r) => `<option value="${r}" ${(last.rot || 0) === r ? "selected" : ""}>${r}°</option>`).join("")}</select>
      <label>Spejlvend</label><input data-vac="mirror" type="checkbox" ${last.mirror ? "checked" : ""}>
      <div class="row"><button data-vac="build">${built ? "Byg igen" : "Byg etage"}</button></div>
      <div class="hint" style="grid-column:1/-1" data-nt>${tx("Rummene bygges i rigtig størrelse ud fra støvsugerens rum-rammer. Hvor rammerne overlapper, får det mindste rum pladsen. Ret bagefter væggene til under <b>Rum</b>.")} ${built ? tx("Så længe etagen kun har de byggede rum, kan du bygge igen med en anden drejning.") : ""}</div>
    </div>`;
  }

  _buildFromVacuum(srcId, rot, mirror) {
    const st = this._hass && this._hass.states[srcId];
    if (!st) return;
    this._vacLast = { src: srcId, rot, mirror };
    const rooms = vacuumFloorRooms(st.attributes.rooms, { rot, mirror });
    if (!rooms.length) return;
    const c = this._config;
    const pts = rooms.flatMap((r) => r.points);
    const m = 60;
    const minX = Math.min(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1]));
    const w = Math.max(...pts.map((p) => p[0])) - minX;
    const h = Math.max(...pts.map((p) => p[1])) - minY;
    // Real size: the canvas grows when the home does not fit (it never shrinks).
    const up = (v) => Math.ceil(v / 50) * 50;
    c.size = [Math.max(c.size[0], up(w + 2 * m)), Math.max(c.size[1], up(h + 2 * m))];
    const ox = Math.round((c.size[0] - w) / 2) - minX;
    const oy = Math.round((c.size[1] - h) / 2) - minY;
    c.rooms.splice(0, c.rooms.length, ...rooms.map((r) => ({
      name: r.name,
      points: r.points.map(([x, y]) => [x + ox, y + oy]),
      motion: [],
      vacuum_room: r.id,
    })));
    this._sel = null;
    this._emit();
    this._render();
  }

  /* ---------- rendering ---------- */

  _render() {
    if (!this._config) return;
    setLang(this._config, this._hass);
    if (this._config.layout_from) {
      const src = typeof this._config.layout_from === "string" ? this._config.layout_from : this._config.layout_from.dashboard;
      this.shadowRoot.innerHTML = `<style>${EDITOR_STYLES}</style><div class="ed"><div class="hint">
        Dette kort henter sin plantegning fra <b>${esc(src)}</b>. Rediger plantegningen dér – ændringer vises automatisk her.
        Brug kodeeditoren for at fjerne <code>layout_from</code>.</div></div>`;
      if (LANG !== "da") this.shadowRoot.querySelector(".hint").innerHTML = tx("Dette kort henter sin plantegning fra <b>{src}</b>. Rediger plantegningen dér – ændringer vises automatisk her. Brug kodeeditoren for at fjerne <code>layout_from</code>.", { src: esc(src) });
      // This card's own settings: language, kiosk view and guest mode.
      const box = document.createElement("div");
      box.innerHTML = `<div class="panel" style="margin-top:8px"><label>Sprog</label><select data-g="language">${[["", "Automatisk (Home Assistants sprog)"], ["da", "Dansk"], ["en", "English"]].map(([v2, t2]) => `<option value="${v2}" ${(this._config.language || "") === v2 ? "selected" : ""}>${t2}</option>`).join("")}</select></div>
        ${this._kioskPanel()}
        <datalist id="ents">${this._entityOptions()}</datalist>
        <datalist id="scene-ents">${this._entityOptions((id) => /^(scene|script)\./.test(id))}</datalist>
        <datalist id="weather-ents">${this._entityOptions((id) => id.startsWith("weather."))}</datalist>
        <datalist id="alarm-ents">${this._entityOptions((id) => id.startsWith("alarm_control_panel."))}</datalist>
        <datalist id="guest-ents">${this._entityOptions((id) => /^(input_boolean|switch)\./.test(id))}</datalist>
        <datalist id="motion-ents">${this._entityOptions((id) => id.startsWith("binary_sensor."))}</datalist>`;
      this.shadowRoot.querySelector(".ed").appendChild(box);
      box.querySelectorAll("[data-g]").forEach((inp) => inp.addEventListener("change", () => this._globalField(inp.dataset.g, inp)));
      this._wireListChips(box);
      localize(box);
      return;
    }
    const [W, H] = this._config.size;
    const m = this._mode;
    const add = {
      devices: `<button data-act="add-dev">+ Enhed</button><button data-act="add-label">+ Måling</button>`,
      rooms: `${this._areaTotal() ? `<button data-act="area-all" title="Sætter alle enheder fra Home Assistants områder ind i de rum, der hedder det samme (eller er koblet til området)">${tx("+ Enheder fra områder ({n})", { n: this._areaTotal() })}</button>` : ""}<button data-act="add-room">+ Rum</button>`,
      openings: `<button data-act="add-op">+ Åbning</button>`,
      doors: `<button data-act="add-door">+ Dør</button><button data-act="add-window">+ Vindue</button>`,
      furniture: `<input class="furnsearch" type="search" placeholder="Søg møbel eller lampe …" style="width:170px;font:inherit;font-size:13px;padding:6px 8px;border-radius:8px;border:1px solid var(--divider-color,#ccc);background:var(--card-background-color,#fff);color:var(--primary-text-color)"><select class="addfurn">${furnitureOptions("")}</select>`,
    }[m];
    this.shadowRoot.innerHTML = `<style>${EDITOR_STYLES}</style>
      <div class="ed">
        <div class="bar">
          <div class="seg">
            <button data-mode="devices" class="${m === "devices" ? "on" : ""}">Enheder</button>
            <button data-mode="rooms" class="${m === "rooms" ? "on" : ""}">Rum</button>
            <button data-mode="openings" class="${m === "openings" ? "on" : ""}">Åbninger</button>
            <button data-mode="doors" class="${m === "doors" ? "on" : ""}">Døre &amp; vinduer</button>
            <button data-mode="furniture" class="${m === "furniture" ? "on" : ""}">Møbler</button>
          </div>
          <span style="flex:1"></span>${add}
        </div>
        <div class="bar">
          <span class="hint">Etage</span>
          <select class="floorsel" data-nt>${this._full.floors.map((f, i) => `<option value="${i}" ${i === this._floorIdx ? "selected" : ""}>${i === floorIndexOf(this._config, this._config.default_floor) && this._full.floors.length > 1 ? "★ " : ""}${esc(f.name)}</option>`).join("")}</select>
          <input class="floorname" value="${esc(this._full.floors[this._floorIdx].name)}" title="Navn på etagen" style="width:110px;font:inherit;font-size:13px;padding:6px 8px;border-radius:8px;border:1px solid var(--divider-color,#ccc);background:var(--card-background-color,#fff);color:var(--primary-text-color)">
          ${this._full.floors.length > 1 ? `<button data-act="floor-left" title="Flyt etagen til venstre">◀</button><button data-act="floor-right" title="Flyt etagen til højre">▶</button>` : ""}
          ${this._full.floors.length > 1 ? `<button data-act="default-floor" class="${floorIndexOf(this._config, this._config.default_floor) === this._floorIdx ? "on" : ""}" title="Etagen der vises, når plantegningen åbnes">★ Standard</button>` : ""}
          <button data-act="add-floor">+ Etage</button>
          ${this._full.floors.length > 1 ? `<button data-act="del-floor" class="danger">${tx(this._confirmDel ? "Bekræft: slet etage" : "Slet etage")}</button>` : ""}
        </div>
        <div class="hint">${HINTS[m]}</div>
        ${this._vacPanel()}
        <div class="stage"></div>
        <div class="panelwrap">${this._panel()}</div>
        <details><summary class="hint">Kortindstillinger</summary>
          <div class="panel" style="margin-top:8px">
            <label>Sprog</label><select data-g="language">${[["", "Automatisk (Home Assistants sprog)"], ["da", "Dansk"], ["en", "English"]].map(([v2, t2]) => `<option value="${v2}" ${(this._config.language || "") === v2 ? "selected" : ""}>${t2}</option>`).join("")}</select>
            <label>Titel</label><input data-g="title" value="${esc(this._config.title || "")}">
            <label>Størrelse</label><div class="grid2"><input data-g="w" type="number" value="${W}"><input data-g="h" type="number" value="${H}"></div>
            <label>Tema</label><select data-g="theme">
              ${["auto", "day", "night"].map((t) => `<option value="${t}" ${(this._config.theme || "auto") === t ? "selected" : ""}>${{ auto: "Auto (sol)", day: "Dag", night: "Nat" }[t]}</option>`).join("")}
            </select>
            <label>Glødstyrke</label><input data-g="glow_strength" type="range" min="0" max="1.5" step="0.05" value="${this._config.glow_strength ?? 1}">
            <label>Test bevægelse</label><input data-g="preview_motion" type="checkbox" ${this._config.preview_motion ? "checked" : ""}>
            <label>Nord</label><div class="grid2"><select data-g="north">${[[0, "Op"], [90, "Højre"], [180, "Ned"], [270, "Venstre"]].map(([v, t]) => `<option value="${v}" ${Number(this._config.north || 0) === v ? "selected" : ""}>${t}</option>`).join("")}</select><span class="hint">Hvor nord vender på tegningen (solen i 3D)</span></div>
            <label>Sol i 3D</label><input data-g="sun" type="checkbox" ${this._config.sun === false ? "" : "checked"}>
            <label>Målinger</label><div class="grid2"><select data-g="readings">${[["", "Som skilte"], ["color", "Farve på rummet + lille tal"]].map(([v2, t2]) => `<option value="${v2}" ${(this._config.readings || "") === v2 ? "selected" : ""}>${t2}</option>`).join("")}</select><span class="hint">Farve: gulvet bliver blåt (koldt), grønt (20–23°) eller orange (varmt)</span></div>
            <label>Lys på vægge</label><input data-g="light_3d" type="checkbox" ${this._config.light_3d === false ? "" : "checked"}>
            <label>Tidslinje</label><div class="grid2"><input data-g="timeline" type="checkbox" ${this._config.timeline === false ? "" : "checked"}><span class="hint">Tidslinjen viser de sidste 24 timer under plantegningen</span></div>
          </div>
        </details>
        ${this._kioskPanel()}
        <datalist id="ents">${this._entityOptions()}</datalist>
        <datalist id="cover-ents">${this._entityOptions((id) => /^(cover|switch)\./.test(id))}</datalist>
        <datalist id="light-ents">${this._entityOptions((id) => /^(light|switch)\./.test(id))}</datalist>
        <datalist id="climate-ents">${this._entityOptions((id) => id.startsWith("climate."))}</datalist>
        <datalist id="scene-ents">${this._entityOptions((id) => /^(scene|script)\./.test(id))}</datalist>
        <datalist id="weather-ents">${this._entityOptions((id) => id.startsWith("weather."))}</datalist>
        <datalist id="alarm-ents">${this._entityOptions((id) => id.startsWith("alarm_control_panel."))}</datalist>
        <datalist id="guest-ents">${this._entityOptions((id) => /^(input_boolean|switch)\./.test(id))}</datalist>
        <datalist id="motion-ents">${this._entityOptions((id) => id.startsWith("binary_sensor."))}</datalist>
      </div>`;
    const root = this.shadowRoot;
    root.querySelectorAll("[data-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        this._mode = b.dataset.mode;
        this._sel = null;
        this._render();
      })
    );
    root.querySelectorAll(".bar [data-act]").forEach((b) => b.addEventListener("click", () => this._action(b.dataset.act)));
    const fsel = root.querySelector(".floorsel");
    if (fsel) fsel.addEventListener("change", () => this._switchFloor(Number(fsel.value)));
    const fname = root.querySelector(".floorname");
    if (fname)
      fname.addEventListener("change", () => {
        const f = this._full.floors[this._floorIdx];
        const old = f.name;
        f.name = fname.value.trim() || old;
        if (this._config.default_floor === old) this._config.default_floor = f.name;
        this._emit();
        this._render();
      });
    const vb = root.querySelector('[data-vac="build"]');
    if (vb) vb.addEventListener("click", () => this._buildFromVacuum(
      (root.querySelector('[data-vac="src"]') || {}).value,
      Number((root.querySelector('[data-vac="rot"]') || {}).value) || 0,
      !!(root.querySelector('[data-vac="mirror"]') || {}).checked,
    ));
    const addf = root.querySelector(".addfurn");
    if (addf) addf.addEventListener("change", () => addf.value && this._addFurniture(addf.value));
    const fsearch = root.querySelector(".furnsearch");
    if (fsearch && addf) {
      fsearch.addEventListener("input", () => {
        addf.innerHTML = furnitureOptions(fsearch.value);
        localize(addf);
        // Several matches: open the list so one can be picked right away.
        if (addf.options.length > 1 && fsearch.value.trim()) addf.size = Math.min(8, addf.options.length);
        else addf.removeAttribute("size");
      });
      fsearch.addEventListener("keydown", (ev) => {
        // Enter adds the first match.
        if (ev.key !== "Enter") return;
        const first = [...addf.options].find((o) => o.value);
        if (first) this._addFurniture(first.value);
      });
    }
    root.querySelectorAll("[data-g]").forEach((inp) => inp.addEventListener("change", () => this._globalField(inp.dataset.g, inp)));
    this._wireListChips(root);
    localize(root);
    this._wirePanel();
    this._renderStage();
  }

  _renderPanel() {
    const wrap = this.shadowRoot.querySelector(".panelwrap");
    // Replacing a focused field can fire its change again, which would redraw
    // the panel while it is being replaced: that inner redraw is not needed.
    if (!wrap || this._panelBusy) return;
    this._panelBusy = true;
    try {
      setLang(this._config, this._hass);
      wrap.innerHTML = this._panel();
      localize(wrap);
      this._wirePanel();
    } finally {
      this._panelBusy = false;
    }
  }

  /** Make Home Assistant load its own editor pickers (ha-icon-picker etc.). */
  async _loadPickers() {
    if (customElements.get("ha-icon-picker") || this._pickerLoading) return;
    this._pickerLoading = true;
    try {
      if (window.loadCardHelpers) {
        const helpers = await window.loadCardHelpers();
        const card = await helpers.createCardElement({ type: "entities", entities: [] });
        if (card && card.constructor.getConfigElement) await card.constructor.getConfigElement();
      }
      await Promise.race([customElements.whenDefined("ha-icon-picker"), new Promise((r) => setTimeout(r, 3000))]);
    } catch (e) {
      /* fall back to the plain text field */
    }
    if (customElements.get("ha-icon-picker")) this._renderPanel();
  }

  _mountIconPicker(root) {
    const slot = root.querySelector(".iconslot");
    if (!slot || !this._sel || this._sel.kind !== "dev") return;
    if (!customElements.get("ha-icon-picker")) {
      this._loadPickers();
      return;
    }
    const d = this._config.devices[this._sel.i];
    const st = this._hass && this._hass.states[d.entity];
    const picker = document.createElement("ha-icon-picker");
    picker.hass = this._hass;
    picker.value = d.icon || "";
    picker.placeholder = (st && st.attributes.icon) || DEFAULT_ICONS[domainOf(d.entity)] || "mdi:lamp";
    picker.style.display = "block";
    picker.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const v = (ev.detail && ev.detail.value) || "";
      v ? (d.icon = v) : delete d.icon;
      this._emit();
      this._renderStage();
    });
    slot.replaceChildren(picker);
  }

  _wirePanel() {
    const root = this.shadowRoot.querySelector(".panelwrap");
    if (!root) return;
    this._mountIconPicker(root);
    root.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => this._action(b.dataset.act)));
    root.querySelectorAll("[data-d]").forEach((inp) => inp.addEventListener("change", () => this._devField(inp.dataset.d, inp)));
    root.querySelectorAll("[data-r]").forEach((inp) => inp.addEventListener("change", () => this._roomField(inp.dataset.r, inp)));
    root.querySelectorAll("[data-o]").forEach((inp) => inp.addEventListener("change", () => this._opField(inp.dataset.o, inp)));
    root.querySelectorAll("[data-w]").forEach((inp) => inp.addEventListener("change", () => this._doorField(inp.dataset.w, inp)));
    root.querySelectorAll("[data-clear-floor]").forEach((b) => b.addEventListener("click", () => this._roomField("floor_color", { value: "" })));
    root.querySelectorAll("[data-clear]").forEach((b) => b.addEventListener("click", () => this._furnField(b.dataset.clear, { value: "" })));
    root.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener("change", () => this._furnField(inp.dataset.f, inp)));
    root.querySelectorAll("[data-area]").forEach((b) => b.addEventListener("click", () => {
      const ri = this._sel && this._sel.i;
      const room = this._config.rooms[ri];
      if (!room) return;
      const ids = b.dataset.area === "all" ? areaSuggestions(this._hass, this._full, roomArea(this._hass, room)).map((x) => x.id) : [b.dataset.e];
      this._addFromArea(ri, ids);
      this._emit();
      this._renderPanel();
      this._renderStage();
    }));
  }

  _overlay() {
    const c = this._config;
    const s = this._sel;
    let out = "";
    if (this._mode === "rooms") {
      // Unselected rooms first, the selected one last so it sits on top.
      const order = c.rooms.map((_, i) => i).filter((i) => !(s && s.kind === "room" && s.i === i));
      if (s && s.kind === "room" && c.rooms[s.i]) order.push(s.i);
      for (const i of order) {
        const room = c.rooms[i];
        if (!room || room.points.length < 3) continue;
        const pts = room.points.map((p) => p.join(",")).join(" ");
        const sel = s && s.kind === "room" && s.i === i;
        out += `<polygon class="room-pick${sel ? " sel" : ""}" data-pick="${i}" points="${pts}"/>`;
        if (sel) {
          out += `<polygon class="room-outline" points="${pts}"/>`;
          out += room.points.map((p, vi) => `<circle class="handle" data-room="${i}" data-v="${vi}" cx="${p[0]}" cy="${p[1]}" r="13"/>`).join("");
          const bb = bbox(room.points);
          const [lx, ly] = room.label || [bb.cx, bb.cy];
          out += `<circle class="handle label" data-room="${i}" data-v="label" cx="${lx}" cy="${ly + 24}" r="9"/>`;
        }
      }
    }
    if (this._mode === "openings" || this._mode === "doors") {
      const coll = this._mode;
      const kind = coll === "doors" ? "door" : "op";
      c[coll].forEach((o, i) => {
        const [x1, y1, x2, y2] = o.line;
        const sel = s && s.kind === kind && s.i === i;
        out += `<line class="op-line${sel ? " sel" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
        out += `<line class="op-hit" data-coll="${coll}" data-op="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
        if (sel) {
          out += `<circle class="handle${coll === "doors" ? " hinge" : ""}" data-coll="${coll}" data-op="${i}" data-end="0" cx="${x1}" cy="${y1}" r="13"/>`;
          out += `<circle class="handle" data-coll="${coll}" data-op="${i}" data-end="1" cx="${x2}" cy="${y2}" r="13"/>`;
          out += `<circle class="handle mid" data-coll="${coll}" data-op="${i}" data-end="mid" cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" r="11"/>`;
        }
      });
    }
    if (this._mode === "furniture") {
      c.furniture.forEach((f, i) => {
        const [w, h] = furnitureSize(f);
        const sel = s && s.kind === "furn" && s.i === i;
        out += `<g transform="${furnitureTransform(f, w, h)}"><rect class="furn-hit" data-furn="${i}" x="0" y="0" width="${w}" height="${h}"/>`;
        if (sel) out += `<rect class="furn-sel" x="-3" y="-3" width="${w + 6}" height="${h + 6}" rx="4"/><circle class="handle" data-furn-resize="${i}" cx="${w}" cy="${h}" r="12"/>`;
        out += `</g>`;
      });
    }
    const g = (this._guides || [])
      .map(([x1, y1, x2, y2]) => `<line class="guide" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`)
      .join("");
    return `<g class="ovl">${out}</g><g>${g}</g>`;
  }

  _renderStage() {
    const stage = this.shadowRoot.querySelector(".stage");
    if (!stage) return;
    const hass = this._hass || { states: {} };
    const r = new Renderer(this._config, hass, { edit: true, uid: this._uid });
    const [W, H] = this._config.size;
    const svg = r.svg().replace(/<\/svg>\s*$/, `${this._overlay()}</svg>`);
    stage.innerHTML = `<div class="wrap" style="aspect-ratio:${W}/${H}">${svg}<div class="layer">${r.devicesHtml()}</div></div>`;
    stage.classList.toggle("dragging", !!this._dragging);
    this._wireStage(stage);
  }

  _scheduleStage() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      this._renderStage();
    });
  }

  /* ---------- geometry helpers ---------- */

  _toUnits(ev, snapGrid = true) {
    const svg = this.shadowRoot.querySelector(".stage svg");
    const rect = svg.getBoundingClientRect();
    const [W, H] = this._config.size;
    let x = ((ev.clientX - rect.left) / rect.width) * W;
    let y = ((ev.clientY - rect.top) / rect.height) * H;
    if (snapGrid) {
      const g = this._config.snap || 5;
      x = Math.round(x / g) * g;
      y = Math.round(y / g) * g;
    }
    return [x, y];
  }

  /** Snap tolerance in canvas units, equal to ~10 screen pixels. */
  _tol() {
    const svg = this.shadowRoot.querySelector(".stage svg");
    const w = svg ? svg.getBoundingClientRect().width || 400 : 400;
    return (10 * this._config.size[0]) / w;
  }

  /** All corner points except the ones excluded. */
  _corners(excludeRoom, excludeVertex) {
    const pts = [];
    this._config.rooms.forEach((r, ri) =>
      r.points.forEach((p, vi) => {
        if (ri === excludeRoom && (excludeVertex === undefined || excludeVertex === vi)) return;
        pts.push({ p, near: false });
      })
    );
    return pts;
  }

  /**
   * Align x and y with reference points. Preferred refs (the neighbours of a
   * corner) win over other refs at the same distance. Returns guides to draw.
   */
  _align(x, y, preferred, others) {
    const tol = this._tol();
    let bx = null;
    let by = null;
    const tryX = (p, bonus) => {
      const d = Math.abs(p[0] - x) - bonus;
      if (Math.abs(p[0] - x) <= tol && (!bx || d < bx.d)) bx = { v: p[0], d, p };
    };
    const tryY = (p, bonus) => {
      const d = Math.abs(p[1] - y) - bonus;
      if (Math.abs(p[1] - y) <= tol && (!by || d < by.d)) by = { v: p[1], d, p };
    };
    preferred.forEach((p) => {
      tryX(p, tol / 2);
      tryY(p, tol / 2);
    });
    others.forEach((p) => {
      tryX(p, 0);
      tryY(p, 0);
    });
    const guides = [];
    if (bx) x = bx.v;
    if (by) y = by.v;
    if (bx) guides.push([x, Math.min(y, bx.p[1]) - 30, x, Math.max(y, bx.p[1]) + 30]);
    if (by) guides.push([Math.min(x, by.p[0]) - 30, y, Math.max(x, by.p[0]) + 30, y]);
    return { x, y, guides };
  }

  /** Pull a point onto the nearest wall (room edge) within tolerance. */
  _onWall(x, y) {
    const tol = this._tol();
    let best = null;
    for (const r of this._config.rooms) {
      const pts = r.points;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
        const px = ax + t * dx;
        const py = ay + t * dy;
        const d = Math.hypot(px - x, py - y);
        if (d <= tol && (!best || d < best.d)) best = { x: px, y: py, d, horiz: Math.abs(dy) < Math.abs(dx) };
      }
    }
    return best;
  }

  /* ---------- wiring the stage ---------- */

  _wireStage(stage) {
    const c = this._config;
    const s = this._sel;

    stage.querySelectorAll(".dev").forEach((el) => {
      const i = Number(el.dataset.dev);
      if (s && s.kind === "dev" && s.i === i) el.classList.add("sel");
      if (this._mode !== "devices") {
        el.style.pointerEvents = "none";
        return;
      }
      el.addEventListener("pointerdown", (ev) => {
        const d = c.devices[i];
        const [sx, sy] = [d.x, d.y];
        const [px, py] = this._toUnits(ev, false);
        this._startDrag(ev, {
          onMove: (e) => {
            const [x, y] = this._toUnits(e, false);
            const g = c.snap || 5;
            d.x = Math.round((sx + x - px) / g) * g;
            d.y = Math.round((sy + y - py) / g) * g;
          },
          onEnd: () => (this._sel = { kind: "dev", i }),
        });
      });
    });

    // Rooms: select, drag whole room, drag corners and label.
    stage.querySelectorAll(".room-pick").forEach((el) => {
      const i = Number(el.dataset.pick);
      el.addEventListener("pointerdown", (ev) => {
        const room = c.rooms[i];
        const start = room.points.map((p) => [...p]);
        const label = room.label ? [...room.label] : null;
        // Devices standing in the room move with it.
        const riders = c.devices.filter((d) => pointInPolygon(d.x, d.y, start)).map((d) => ({ d, x: d.x, y: d.y }));
        const [px, py] = this._toUnits(ev, false);
        const others = this._corners(i).map((o) => o.p);
        this._startDrag(ev, {
          onMove: (e) => {
            const [x, y] = this._toUnits(e, false);
            let dx = x - px;
            let dy = y - py;
            const g = c.snap || 5;
            dx = Math.round(dx / g) * g;
            dy = Math.round(dy / g) * g;
            this._guides = [];
            if (!e.altKey) {
              // Snap so that any corner of this room lines up with another room's corner.
              const tol = this._tol();
              let bx = null;
              let by = null;
              for (const p of start) {
                for (const o of others) {
                  const ddx = o[0] - (p[0] + dx);
                  const ddy = o[1] - (p[1] + dy);
                  if (Math.abs(ddx) <= tol && (!bx || Math.abs(ddx) < Math.abs(bx.v))) bx = { v: ddx, o, p };
                  if (Math.abs(ddy) <= tol && (!by || Math.abs(ddy) < Math.abs(by.v))) by = { v: ddy, o, p };
                }
              }
              if (bx) dx += bx.v;
              if (by) dy += by.v;
              if (bx) this._guides.push([bx.o[0], Math.min(bx.o[1], bx.p[1] + dy) - 30, bx.o[0], Math.max(bx.o[1], bx.p[1] + dy) + 30]);
              if (by) this._guides.push([Math.min(by.o[0], by.p[0] + dx) - 30, by.o[1], Math.max(by.o[0], by.p[0] + dx) + 30, by.o[1]]);
            }
            room.points = start.map((p) => [p[0] + dx, p[1] + dy]);
            if (label) room.label = [label[0] + dx, label[1] + dy];
            riders.forEach((r) => {
              r.d.x = r.x + dx;
              r.d.y = r.y + dy;
            });
          },
          onEnd: () => {
            this._sel = { kind: "room", i };
            this._lastRoom = i;
          },
        });
      });
    });

    stage.querySelectorAll(".handle[data-room]").forEach((el) => {
      const ri = Number(el.dataset.room);
      const v = el.dataset.v;
      el.addEventListener("pointerdown", (ev) => {
        const room = c.rooms[ri];
        this._startDrag(ev, {
          onMove: (e) => {
            let [x, y] = this._toUnits(e);
            this._guides = [];
            if (v === "label") {
              room.label = [x, y - 24];
              return;
            }
            const vi = Number(v);
            const n = room.points.length;
            if (!e.altKey) {
              const neighbours = [room.points[(vi - 1 + n) % n], room.points[(vi + 1) % n]];
              const others = this._corners(ri, vi)
                .map((o) => o.p)
                .filter((p) => !neighbours.includes(p));
              const a = this._align(x, y, neighbours, others);
              x = a.x;
              y = a.y;
              this._guides = a.guides;
            }
            room.points[vi] = [x, y];
            this._lastVertex = vi;
          },
          onEnd: () => {},
        });
      });
    });

    // Furniture: move (snapping to walls) and resize from the bottom-right corner.
    stage.querySelectorAll(".furn-hit").forEach((el) => {
      const i = Number(el.dataset.furn);
      el.addEventListener("pointerdown", (ev) => {
        const f = c.furniture[i];
        const [sx, sy] = [f.x, f.y];
        const [px, py] = this._toUnits(ev, false);
        this._startDrag(ev, {
          onMove: (e) => {
            const [x, y] = this._toUnits(e, false);
            const g = c.snap || 5;
            f.x = Math.round((sx + x - px) / g) * g;
            f.y = Math.round((sy + y - py) / g) * g;
            this._guides = [];
            if (!e.altKey) this._snapFurniture(f);
          },
          onEnd: () => (this._sel = { kind: "furn", i }),
        });
      });
    });
    stage.querySelectorAll("[data-furn-resize]").forEach((el) => {
      const i = Number(el.dataset.furnResize);
      el.addEventListener("pointerdown", (ev) => {
        const f = c.furniture[i];
        const [w0, h0] = furnitureSize(f);
        const [ox, oy] = furnitureCorners(f, w0, h0)[0];
        const a = ((Number(f.rotation) || 0) * Math.PI) / 180;
        this._startDrag(ev, {
          onMove: (e) => {
            const [x, y] = this._toUnits(e, false);
            const g = c.snap || 5;
            const lx = (x - ox) * Math.cos(a) + (y - oy) * Math.sin(a);
            const ly = -(x - ox) * Math.sin(a) + (y - oy) * Math.cos(a);
            const w = Math.max(15, Math.round(lx / g) * g);
            const h = Math.max(15, Math.round(ly / g) * g);
            const cx = ox + (w / 2) * Math.cos(a) - (h / 2) * Math.sin(a);
            const cy = oy + (w / 2) * Math.sin(a) + (h / 2) * Math.cos(a);
            f.w = w;
            f.h = h;
            f.x = Math.round(cx - w / 2);
            f.y = Math.round(cy - h / 2);
          },
          onEnd: () => (this._sel = { kind: "furn", i }),
        });
      });
    });

    // Openings: select, drag ends (snap to walls and 90°) or the middle.
    stage.querySelectorAll(".op-hit").forEach((el) => {
      const i = Number(el.dataset.op);
      el.addEventListener("pointerdown", (ev) => this._dragOpening(ev, i, "mid", el.dataset.coll));
    });
    stage.querySelectorAll(".handle[data-op]").forEach((el) => {
      el.addEventListener("pointerdown", (ev) => this._dragOpening(ev, Number(el.dataset.op), el.dataset.end, el.dataset.coll));
    });
  }

  _dragOpening(ev, i, end, coll = "openings") {
    const c = this._config;
    const o = c[coll][i];
    const start = [...o.line];
    const [px, py] = this._toUnits(ev, false);
    const corners = this._corners(-1).map((q) => q.p);
    this._startDrag(ev, {
      onMove: (e) => {
        this._guides = [];
        if (end === "mid") {
          let [x, y] = this._toUnits(e, false);
          const g = c.snap || 5;
          let dx = Math.round((x - px) / g) * g;
          let dy = Math.round((y - py) / g) * g;
          let a = [start[0] + dx, start[1] + dy];
          let b = [start[2] + dx, start[3] + dy];
          if (!e.altKey) {
            // Keep it on a wall: snap the midpoint onto the nearest wall.
            const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const w = this._onWall(mid[0], mid[1]);
            if (w) {
              const ox = w.x - mid[0];
              const oy = w.y - mid[1];
              a = [a[0] + (w.horiz ? 0 : ox), a[1] + (w.horiz ? oy : 0)];
              b = [b[0] + (w.horiz ? 0 : ox), b[1] + (w.horiz ? oy : 0)];
            }
          }
          o.line = [a[0], a[1], b[0], b[1]].map((n) => Math.round(n));
          return;
        }
        let [x, y] = this._toUnits(e);
        const other = end === "0" ? [o.line[2], o.line[3]] : [o.line[0], o.line[1]];
        if (!e.altKey) {
          const w = this._onWall(x, y);
          if (w) {
            x = w.x;
            y = w.y;
          }
          const al = this._align(x, y, [other], corners);
          // On a wall only the free axis is aligned; off a wall both are.
          if (w && w.horiz) x = al.x;
          else if (w) y = al.y;
          else {
            x = al.x;
            y = al.y;
          }
          this._guides = al.guides;
        }
        x = Math.round(x);
        y = Math.round(y);
        if (end === "0") o.line = [x, y, o.line[2], o.line[3]];
        else o.line = [o.line[0], o.line[1], x, y];
      },
      onEnd: () => (this._sel = { kind: coll === "doors" ? "door" : "op", i }),
    });
  }

  /** Push a piece of furniture against the nearest inner wall face (axis aligned). */
  _snapFurniture(f) {
    const [w, h] = furnitureSize(f);
    const pts = furnitureCorners(f, w, h);
    const minX = Math.min(...pts.map((p) => p[0]));
    const maxX = Math.max(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1]));
    const maxY = Math.max(...pts.map((p) => p[1]));
    const half = (this._config.wall_width || 24) / 2;
    const tol = this._tol() * 1.5;
    let bx = null;
    let by = null;
    for (const r of this._config.rooms) {
      const P = r.points;
      for (let i = 0; i < P.length; i++) {
        const [ax, ay] = P[i];
        const [cx, cy] = P[(i + 1) % P.length];
        if (Math.abs(ax - cx) < 1) {
          // vertical wall: only if the piece overlaps it vertically
          if (maxY < Math.min(ay, cy) || minY > Math.max(ay, cy)) continue;
          for (const face of [ax - half, ax + half])
            for (const edge of [minX, maxX]) {
              const d = face - edge;
              if (Math.abs(d) <= tol && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, x: face, y1: Math.min(ay, cy), y2: Math.max(ay, cy) };
            }
        } else if (Math.abs(ay - cy) < 1) {
          if (maxX < Math.min(ax, cx) || minX > Math.max(ax, cx)) continue;
          for (const face of [ay - half, ay + half])
            for (const edge of [minY, maxY]) {
              const d = face - edge;
              if (Math.abs(d) <= tol && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, y: face, x1: Math.min(ax, cx), x2: Math.max(ax, cx) };
            }
        }
      }
    }
    if (bx) {
      f.x += bx.d;
      this._guides.push([bx.x, bx.y1, bx.x, bx.y2]);
    }
    if (by) {
      f.y += by.d;
      this._guides.push([by.x1, by.y, by.x2, by.y]);
    }
  }

  _addFurniture(type) {
    const c = this._config;
    const spec = FURNITURE[type];
    // Drop it in the middle of the selected room, the first room, or the plan.
    const [W, H] = c.size;
    let cx = W / 2;
    let cy = H / 2;
    const room = (this._lastRoom !== undefined && c.rooms[this._lastRoom]) || c.rooms[0];
    if (room && room.points.length > 2) {
      const bb = bbox(room.points);
      cx = bb.cx;
      cy = bb.cy;
    }
    c.furniture.push({ type, x: Math.round(cx - spec.w / 2), y: Math.round(cy - spec.h / 2) });
    this._sel = { kind: "furn", i: c.furniture.length - 1 };
    this._emit();
    this._render();
  }

  /** What the card finds by itself for a car field (shown greyed in the editor). */
  _carGuess(f, key) {
    if (!this._hass) return "";
    const { [key]: _skip, ...rest } = f;
    return carEntities(this._hass, rest)[key] || "";
  }

  /** The options of a piece: books, hob and sink, screens, printer, shelves. */
  _optionFields(f) {
    const sel = (key, label, opts, now) => `<label>${label}</label><select data-f="${key}">${opts.map(([v, t2]) => `<option value="${v}" ${String(v) === String(now) ? "selected" : ""}>${t2}</option>`).join("")}</select>`;
    // A position along the piece; one set by hand in the YAML stays in the list.
    const at = (key, label) => {
      const opts = [["", "Ingen"], ["0.25", "Til venstre"], ["0.5", "I midten"], ["0.75", "Til højre"]];
      if (f[key] !== undefined && !opts.some(([v]) => v === String(f[key]))) opts.push([f[key], `${Math.round(f[key] * 100)} %`]);
      return sel(key, label, opts, f[key] ?? "");
    };
    const check = (key, label) => `<label>${label}</label><input type="checkbox" data-f="${key}" ${f[key] ? "checked" : ""}>`;
    if (f.type === "bookshelf") return sel("books", "Indhold", [["", "Bøger"], ["files", "Mapper"], ["none", "Tom"]], f.books === false ? "none" : f.books || "");
    if (f.type === "counter" || f.type === "kitchen_island") return at("hob", "Kogeplade") + at("sink", "Vask");
    if (f.type === "tv_bench") return check("media_wall", "Reolvæg med skærm");
    if (f.type === "desk") {
      const now = Array.isArray(f.screens) ? f.screens.join() : "";
      const opts = [["", "Standard"], ["none", "Ingen"], ["0.5", "1"], ["0.3,0.7", "2"], ["0.2,0.5,0.8", "3"]];
      if (now && !opts.some(([v]) => v === now)) opts.push([now, `${f.screens.length} (${f.screens.map((k) => `${Math.round(k * 100)} %`).join(", ")})`]);
      return sel("screens", "Skærme", opts, Array.isArray(f.screens) && !f.screens.length ? "none" : now) + at("printer", "Printer") + check("hutch", "Hylde ovenpå");
    }
    return "";
  }

  /** Colour pickers for a piece; colours already used in the home are offered first. */
  _colourFields(f) {
    const fields = furnColourFields(f);
    if (!fields.length) return "";
    const floors = this._full && this._full.floors ? this._full.floors : [this._config];
    const used = [...new Set(floors.flatMap((fl) => (fl.furniture || []).flatMap((x) => [x.color, x.color2])).filter(isHex).map((c) => c.toLowerCase()))].slice(0, 24);
    return `<datalist id="furn-colours">${used.map((c) => `<option value="${c}"></option>`).join("")}</datalist>` + fields
      .map(([k, label, part]) => `<label>${label}</label><div class="colourrow"><input type="color" list="furn-colours" data-f="${k}" value="${isHex(f[k]) ? f[k] : FURN_PALETTE.day[part]}">${isHex(f[k])
        ? `<span class="hint" data-nt>${esc(f[k])}</span><button data-clear="${k}" title="Brug standardfarven">✕</button>` : `<span class="hint">Standardfarve</span>`}</div>`).join("");
  }

  _furnField(key, inp) {
    const f = this._config.furniture[this._sel.i];
    const [w, h] = furnitureSize(f);
    const cx = f.x + w / 2;
    const cy = f.y + h / 2;
    if (key === "type") {
      // A car's colour is a name, other pieces have a hex colour: never carry one over to the other.
      if (!!(FURNITURE[f.type] || {}).car !== !!(FURNITURE[inp.value] || {}).car) delete f.color;
      f.type = inp.value;
      delete f.w;
      delete f.h;
      for (const k2 of ["height", "books", "hob", "sink", "screens", "printer", "media_wall", "hutch"]) delete f[k2];
    }
    if (key === "w") inp.value ? (f.w = Math.max(10, Number(inp.value))) : delete f.w;
    if (key === "h") inp.value ? (f.h = Math.max(10, Number(inp.value))) : delete f.h;
    if (key === "height") Number(inp.value) > 0 ? (f.height = Number(inp.value)) : delete f.height;
    if (key === "rotation") Number(inp.value) ? (f.rotation = Number(inp.value)) : delete f.rotation;
    if (key === "entity") inp.value.trim() ? (f.entity = inp.value.trim()) : delete f.entity;
    if (key === "threshold") inp.value === "" ? delete f.threshold : (f.threshold = Number(inp.value));
    if (key === "light") inp.value.trim() ? (f.light = inp.value.trim()) : delete f.light;
    if (key === "light_sides") inp.value === "auto" ? delete f.light_sides : (f.light_sides = inp.value);
    if (key === "hang") Number(inp.value) > 0 ? (f.hang = Number(inp.value)) : delete f.hang;
    if (key === "shade") inp.value ? (f.shade = inp.value) : delete f.shade;
    if (key === "color") inp.value && inp.value !== "white" ? (f.color = inp.value) : delete f.color;
    if (key === "books") inp.value ? (f.books = inp.value === "none" ? false : inp.value) : delete f.books;
    if (["hob", "sink", "printer"].includes(key)) inp.value === "" ? delete f[key] : (f[key] = Number(inp.value));
    if (key === "screens") inp.value === "" ? delete f.screens : (f.screens = inp.value === "none" ? [] : inp.value.split(",").map(Number));
    if (key === "media_wall" || key === "hutch") inp.checked ? (f[key] = true) : delete f[key];
    if (key === "color2") inp.value ? (f.color2 = inp.value) : delete f.color2;
    if (key === "strip_at") inp.value === "cabinet" ? delete f.strip_at : (f.strip_at = inp.value);
    if (key === "charging") inp.value.trim() ? (f.charging = inp.value.trim()) : delete f.charging;
    for (const k2 of ["battery", "range", "climate", "defrost"]) if (key === k2) inp.value.trim() ? (f[k2] = inp.value.trim()) : delete f[k2];
    if (key === "controls") listOf(inp.value).length ? (f.controls = listOf(inp.value)) : delete f.controls;
    if (key === "finish") inp.value ? (f.finish = inp.value) : delete f.finish;
    // Keep the centre in place when the size changes.
    const [nw, nh] = furnitureSize(f);
    f.x = Math.round(cx - nw / 2);
    f.y = Math.round(cy - nh / 2);
    this._emit();
    this._renderStage();
    if (key === "type" || key === "light" || key === "color" || key === "color2") this._renderPanel();
  }

  /** Window-level drag so the stage can be re-rendered live while dragging. */
  _startDrag(ev, { onMove, onEnd }) {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const sx = ev.clientX;
    const sy = ev.clientY;
    let moved = false;
    const move = (e) => {
      if (!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) < 4) return;
      if (!moved) {
        moved = true;
        this._dragging = true;
      }
      onMove(e);
      this._scheduleStage();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      this._dragging = false;
      this._guides = [];
      const prev = JSON.stringify(this._sel);
      onEnd();
      if (moved) this._emit();
      this._renderStage();
      if (moved || JSON.stringify(this._sel) !== prev) this._renderPanel();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  /* ---------- side panel ---------- */

  _panel() {
    const s = this._sel;
    if (!s) return "";
    if (s.kind === "dev") {
      const d = this._config.devices[s.i];
      if (!d) return "";
      const tap = (d.tap_action && d.tap_action.action) || "auto";
      return `<div class="panel">
        <h3>${d.type === "label" ? "Måling" : "Enhed"}</h3>
        <label>Entitet</label><input data-d="entity" list="ents" value="${esc(d.entity || "")}">
        ${d.type === "label" ? `<label>Entitet 2</label><input data-d="entity2" list="ents" placeholder="fx sensor.fugtighed_bad (valgfri)" value="${esc(d.entity2 || "")}">` : `<label>Ikon</label><div class="iconslot"><input data-d="icon" placeholder="mdi:lamp" value="${esc(d.icon || "")}"></div>`}
        <label>Tryk</label><select data-d="tap">
          ${[["auto", "Automatisk"], ["toggle", "Tænd/sluk"], ["more-info", "Vis detaljer"], ["navigate", "Gå til side"], ["none", "Ingen"]]
            .map(([v, t]) => `<option value="${v}" ${tap === v ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        ${d.type !== "label" && (domainOf(d.entity) === "camera" || d.ring) ? `<label>Ringer</label><input data-d="ring" list="ents" placeholder="${esc(doorbellEvents(this._hass, { entity: d.entity }).join(", ") || "event.dorklokke_ring (valgfri)")}" value="${esc(listOf(d.ring).join(", "))}">
        <div class="hint" style="grid-column:1/-1">Når der ringes, pulserer klokken og døren ved siden af, og kiosken viser kamerabilledet i 30 sek. (eller til man trykker). Tomt felt = dørklokkens egne hændelser findes selv.</div>` : ""}
        ${d.type === "label" || domainOf(d.entity) === "camera" ? "" : `<label>Restid</label><input data-d="remaining" list="ents" placeholder="${esc((applianceRemaining(this._hass, { ...d, remaining: undefined }) || {}).id || "Findes selv, hvis maskinen melder den")}" value="${esc(d.remaining || "")}">`}
        ${tap === "navigate" ? `<label>Sti</label><input data-d="nav" placeholder="/dashboard/side" value="${esc((d.tap_action && d.tap_action.navigation_path) || "")}">` : ""}
        ${d.type === "label" ? "" : `<label>Gløder</label><select data-d="glow">
          ${[["auto", "Automatisk (lamper)"], ["true", "Ja"], ["false", "Nej"]].map(([v, t]) => `<option value="${v}" ${String(d.glow === undefined ? "auto" : d.glow) === v ? "selected" : ""}>${t}</option>`).join("")}
        </select>`}
        ${domainOf(d.entity) === "camera" ? `<label>Synsfelt</label><select data-d="fov"><option value="true" ${d.fov === false ? "" : "selected"}>Vis kegle</option><option value="false" ${d.fov === false ? "selected" : ""}>Skjul</option></select>
        <label>Retning</label><div class="grid2"><input data-d="direction" type="number" step="15" placeholder="0" value="${d.direction ?? ""}"><span class="hint">° (0 = op, 90 = højre)</span></div>
        <label>Vinkel / længde</label><div class="grid2"><input data-d="fov_angle" type="number" step="5" placeholder="90" value="${d.fov_angle ?? ""}"><input data-d="fov_range" type="number" step="10" placeholder="220" value="${d.fov_range ?? ""}"></div>
        <div class="hint" style="grid-column:1/-1">Tryk på kameraet på kortet viser live-billede; hold for hurtigpanel.</div>` : ""}
        <label>Position</label><div class="grid2"><input data-d="x" type="number" value="${Math.round(d.x)}"><input data-d="y" type="number" value="${Math.round(d.y)}"></div>
        <div class="row"><button class="danger" data-act="del-dev">Slet</button><button data-act="dup-dev">Kopiér</button><button data-act="deselect">Luk</button></div>
      </div>`;
    }
    if (s.kind === "furn") {
      const f = this._config.furniture[s.i];
      if (!f) return "";
      const [w, h] = furnitureSize(f);
      const rot = ((Number(f.rotation) || 0) % 360 + 360) % 360;
      return `<div class="panel">
        <h3>Møbel</h3>
        <label>Type</label><select data-f="type">${furnitureOptions("").replace(/<option value="">[^<]*<\/option>/, "").replace(`value="${f.type}"`, `value="${f.type}" selected`)}</select>
        <label>Størrelse</label><div class="grid2"><input data-f="w" type="number" title="Bredde" value="${w}"><input data-f="h" type="number" title="Dybde" value="${h}"></div>
        ${hasHeight(f) ? `<label>Højde</label><div class="grid2"><input data-f="height" type="number" step="5" min="5" placeholder="${FURNITURE[f.type].z}" value="${f.height ?? ""}"><span class="hint">1 enhed ≈ 1,2 cm</span></div>` : ""}
        ${f.type === "tv" ? `<label>Enhed</label><input data-f="entity" list="ents" placeholder="sensor.fjernsyn_power (valgfri)" value="${esc(f.entity || "")}">
        <label>Standby under</label><div class="grid2"><input data-f="threshold" type="number" step="0.5" placeholder="5" value="${f.threshold === undefined ? "" : f.threshold}"><span class="hint">W – over det lyser skærmen</span></div>` : ""}
        ${(() => {
          const spec = FURNITURE[f.type] || {};
          if (spec.flat || spec.down || spec.stairs) return "";
          if (spec.car) {
            return `<label>Farve</label><select data-f="color">${Object.entries(CAR_COLORS).map(([k, [t2]]) => `<option value="${k}" ${(f.color || "white") === k ? "selected" : ""}>${t2}</option>`).join("")}</select>
              <label>Hjemme/væk</label><input data-f="entity" list="ents" placeholder="device_tracker.bil eller person.daniel (valgfri)" value="${esc(f.entity || "")}">
              <label>Lader</label><input data-f="charging" list="ents" placeholder="binary_sensor.bil_lader (valgfri)" value="${esc(f.charging || "")}">
              <label>Batteri</label><input data-f="battery" list="ents" placeholder="${esc(this._carGuess(f, "battery") || "sensor.bil_batteri (findes selv)")}" value="${esc(f.battery || "")}">
              <label>Rækkevidde</label><input data-f="range" list="ents" placeholder="${esc(this._carGuess(f, "range") || "sensor.bil_raekkevidde (findes selv)")}" value="${esc(f.range || "")}">
              <label>Klima</label><input data-f="climate" list="climate-ents" placeholder="${esc(this._carGuess(f, "climate") || "climate.bil (findes selv)")}" value="${esc(f.climate || "")}">
              <label>Afisning</label><input data-f="defrost" list="ents" placeholder="${esc(this._carGuess(f, "defrost") || "switch.bil_rudevarme (findes selv)")}" value="${esc(f.defrost || "")}">
              <label>Flere knapper</label><input data-f="controls" list="ents" placeholder="lock.bil, cover.bil_bagklap" value="${esc(listOf(f.controls).join(", "))}">
              <div class="hint" style="grid-column:1/-1">Er enheden væk (not_home/off), vises en stiplet p-plads. Lader bilen, lyser ladestikket grønt. Batteri og rækkevidde står på bilen. Tryk = detaljer; hold = bilens menu med klima, afisning og kabinetemperatur. Tomme felter findes selv blandt bilens egne enheder (grå tekst = fundet).</div>`;
          }
          if (spec.xmas) {
            return `<label>Kontakt</label><input data-f="light" list="ents" placeholder="switch.julelys_ude" value="${esc(f.light || "")}">
              <div class="hint" style="grid-column:1/-1">Sæt den langs ydersiden af en væg; forsiden (den lange side væk fra huset) er hvor istapperne hænger. I 3D hænger lysene oppe under tagkanten. Træk i den blå prik for at gøre kæden længere, og brug flere stykker rundt om huset. Tryk tænder/slukker.</div>`;
          }
          if (spec.climate) {
            return `<label>Termostat</label><input data-f="entity" list="climate-ents" placeholder="${spec.ac ? "climate.aircondition" : "climate.radiator_stue"}" value="${esc(f.entity || "")}">
              <div class="hint" style="grid-column:1/-1">${spec.ac === "panel" ? "Styringen på væggen. Skærmen viser den indstillede temperatur og lyser blåt, når anlægget køler, og orange, når det varmer. Tryk for detaljer; hold på den for − og + (0,5 °C ad gangen). Bagsiden skal vende mod væggen.</div>" : `${spec.ac ? "Blæser blå luft, når den køler (rød, når den varmer)." : "Radiatoren gløder varmt, når den varmer."} Hold på den for − og + (0,5 °C ad gangen); tryk for detaljer. Forsiden er den lange side, der vender ind i rummet.</div>`}`;
          }
          if (spec.outdoor === "parasol") return "";
          if (spec.outdoor === "heater") {
            return `<label>Kontakt</label><input data-f="light" list="light-ents" placeholder="switch.terrassevarmer" value="${esc(f.light || "")}">
              <div class="hint" style="grid-column:1/-1">Gløder varmt rundt om sig, når den er tændt. Tryk tænder/slukker; hold for detaljer.</div>`;
          }
          if (spec.outdoor === "awning") {
            return `<label>Markise</label><input data-f="entity" list="cover-ents" placeholder="cover.markise" value="${esc(f.entity || "")}">
              <div class="hint" style="grid-column:1/-1">Sæt den lange bagkant mod ydersiden af husets væg; dybden er hvor langt den kan køre ud. Den tegnes så langt ude, som markisen er. Tryk kører den ud eller ind; hold for detaljer.</div>`;
          }
          if (spec.outdoor === "sprinkler") {
            return `<label>Vanding</label><input data-f="entity" list="ents" placeholder="switch.vanding eller valve.have" value="${esc(f.entity || "")}">
              <div class="hint" style="grid-column:1/-1">Cirklen er det område, der vandes – træk i den blå prik for at gøre den større. Vandet sprøjter, mens den kører. Tryk tænder/slukker; hold for detaljer.</div>`;
          }
          if (spec.outdoor === "bin") {
            return `<label>Tømning</label><input data-f="entity" list="ents" placeholder="sensor.affald_restaffald" value="${esc(f.entity || "")}">
              <div class="hint" style="grid-column:1/-1">En sensor med antal dage til næste tømning (eller datoen). Spanden lyser fra kl. 17 dagen før til kl. 12 på tømmedagen og står i kioskens "Lige nu". Hjul og hængsel er bagpå.</div>`;
          }
          if (spec.outdoor === "stove") {
            return `<label>Enhed</label><input data-f="entity" list="ents" placeholder="sensor.braendeovn_temperatur" value="${esc(f.entity || "")}">
              <label>Brænder over</label><div class="grid2"><input data-f="threshold" type="number" step="5" placeholder="45" value="${f.threshold === undefined ? "" : f.threshold}"><span class="hint">°C (for en temperaturføler)</span></div>
              <div class="hint" style="grid-column:1/-1">En temperaturføler, en kontakt eller en termostat. Ilden lyser i lågen og varmer gulvet foran, mens den brænder. Forsiden med lågen er den side, der vender ind i rummet.</div>`;
          }
          const lamp = !!spec.lamp || f.type === "nightstand";
          const sides = f.light_sides || "auto";
          return `<label>${lamp ? "Lys" : "LED i bunden"}</label><input data-f="light" list="light-ents" placeholder="${lamp ? "light.loftlampe" : "light.led_kokken (valgfri)"}" value="${esc(f.light || "")}">`
            + (!lamp && f.light ? `<label>LED-side</label><select data-f="light_sides">${[["auto", LED_FRONT.includes(f.type) ? "Automatisk (forside)" : "Automatisk (hele vejen rundt)"], ["front", "Forside"], ["all", "Hele vejen rundt"], ["front,left,right", "Forside og ender"], ["back", "Bagside"]]
              .map(([v2, t2]) => `<option value="${v2}" ${sides === v2 ? "selected" : ""}>${t2}</option>`).join("")}</select>` : "")
            + (f.type === "led_strip" ? `<label>Placering</label><select data-f="strip_at">${[["floor", "Ved gulvet"], ["cabinet", "Under skab / hylde"], ["ceiling", "Langs loftet"]].map(([v2, t2]) => `<option value="${v2}" ${(f.strip_at || "cabinet") === v2 ? "selected" : ""}>${t2}</option>`).join("")}</select>` : "")
            + (spec.lamp && spec.lamp !== "wall" && !["spot", "spot_rail", "led_strip"].includes(f.type) ? `<label>Skærm</label><select data-f="shade">${Object.entries(LAMP_SHADES)
              .map(([k, t2]) => `<option value="${k}" ${lampShade(f) === k ? "selected" : ""}>${t2}</option>`).join("")}</select>` : "")
            + (spec.lamp ? `<label>Farve</label><select data-f="finish"><option value="">Standard</option>${Object.entries(LAMP_FINISH)
              .map(([k, [t2]]) => `<option value="${k}" ${f.finish === k ? "selected" : ""}>${t2}</option>`).join("")}</select>` : "")
            + (spec.lamp === "hang" ? `<label>Højde</label><div class="grid2"><input data-f="hang" type="number" step="5" placeholder="140" value="${f.hang ?? ""}"><span class="hint">underkant over gulv (140 ≈ 1,7 m)</span></div>` : "")
            + (lamp ? `<div class="hint" style="grid-column:1/-1">Tryk på lampen på kortet tænder/slukker den; hold for detaljer.</div>` : "");
        })()}
        ${this._optionFields(f)}
        ${this._colourFields(f)}
        <label>Drejning</label><select data-f="rotation">${[0, 90, 180, 270].map((r) => `<option value="${r}" ${rot === r ? "selected" : ""}>${r}°</option>`).join("")}${[0, 90, 180, 270].includes(rot) ? "" : `<option value="${rot}" selected>${rot}°</option>`}</select>
        <div class="row">
          <button data-act="rot-left">↺ 90°</button>
          <button data-act="rot-right">↻ 90°</button>
          <button data-act="dup-furn">Kopiér</button>
          <button class="danger" data-act="del-furn">Slet</button>
          <button data-act="deselect">Luk</button>
        </div>
      </div>`;
    }
    if (s.kind === "door") {
      const d = this._config.doors[s.i];
      if (!d) return "";
      const isWin = d.type === "window";
      const isGar = d.type === "garage";
      if (isGar) {
        return `<div class="panel">
        <h3>Garageport</h3>
        <label>Type</label><select data-w="type">
          <option value="door">Dør</option><option value="window">Vindue</option><option value="garage" selected>Garageport</option><option value="opening">Åbning (uden dør)</option>
        </select>
        <label>Enhed</label><input data-w="entity" list="cover-ents" placeholder="cover.garageport" value="${esc(d.entity || "")}">
        <div class="row"><button data-act="rot-line">↻ Drej 90°</button></div>
        <div class="row"><button class="danger" data-act="del-door">Slet</button><button data-act="deselect">Luk</button></div>
        <div class="hint" style="grid-column:1/-1">Porten viser, hvor åben den er (cover med position, ellers åben/lukket). Tryk på porten på kortet åbner/lukker den; hold for detaljer.</div>
      </div>`;
      }
      return `<div class="panel">
        <h3>${isWin ? "Vindue" : "Dør"}</h3>
        <label>Type</label><select data-w="type">
          <option value="door" ${isWin ? "" : "selected"}>Dør</option><option value="window" ${isWin ? "selected" : ""}>Vindue</option><option value="garage">Garageport</option><option value="opening">Åbning (uden dør)</option>
        </select>
        ${isWin ? `<label>Gardin</label><select data-w="blind"><option value="">Intet</option><option value="roller" ${d.blind === "roller" ? "selected" : ""}>Rullegardin</option><option value="venetian" ${d.blind === "venetian" ? "selected" : ""}>Persienne</option></select>
        ${d.blind ? `<label>Gardin-enhed</label><input data-w="cover" list="cover-ents" placeholder="cover.stue_rullegardin" value="${esc(d.cover || "")}">` : ""}` : ""}
        <label>Fløje</label><select data-w="leaves">
          <option value="1" ${d.leaves === 2 ? "" : "selected"}>Én fløj</option><option value="2" ${d.leaves === 2 ? "selected" : ""}>To fløje</option>
        </select>
        ${isWin ? `<label>Fast vindue</label><input data-w="fixed" type="checkbox" ${d.swing === 0 ? "checked" : ""}>
        <label>Gulv til loft</label><input data-w="full" type="checkbox" ${d.full ? "checked" : ""}>` : ""}
        <label>Sensor</label><input data-w="sensor" list="motion-ents" placeholder="binary_sensor.hoveddor (valgfri)" value="${esc(d.sensor || "")}">
        <div class="row">
          <button data-act="flip-swing">⇅ Vend åbningsretning</button>
          <button data-act="flip-hinge">⇆ Vend hængsel</button>
          <button data-act="rot-line">↻ Drej 90°</button>
        </div>
        <div class="row"><button class="danger" data-act="del-door">Slet</button><button data-act="deselect">Luk</button></div>
        <div class="hint" style="grid-column:1/-1">Den orange prik er hængslet. Ctrl+C / Ctrl+V kopierer det valgte. Uden sensor vises ${isWin ? "vinduet" : "døren"} lukket, og den stiplede bue viser, hvordan den åbner.</div>
      </div>`;
    }
    if (s.kind === "op") {
      const o = this._config.openings[s.i];
      if (!o) return "";
      const [x1, y1, x2, y2] = o.line;
      return `<div class="panel">
        <h3>Åbning</h3>
        <label>Fra</label><div class="grid2"><input data-o="x1" type="number" value="${x1}"><input data-o="y1" type="number" value="${y1}"></div>
        <label>Til</label><div class="grid2"><input data-o="x2" type="number" value="${x2}"><input data-o="y2" type="number" value="${y2}"></div>
        <label>Bredde</label><input data-o="width" type="number" placeholder="Automatisk (vægtykkelse)" value="${o.width ?? ""}">
        <label>Stiplet linje</label><input data-o="dashed" type="checkbox" ${o.dashed === false ? "" : "checked"}>
        <div class="row"><button data-act="rot-line">↻ Drej 90°</button><button data-act="op-to-door">Gør til dør</button></div>
        <div class="row"><button class="danger" data-act="del-op">Slet</button><button data-act="deselect">Luk</button></div>
      </div>`;
    }
    const room = this._config.rooms[s.i];
    if (!room) return "";
    return `<div class="panel">
      <h3>Rum</h3>
      <label>Navn</label><input data-r="name" value="${esc(room.name || "")}">
      <label>Bevægelse</label><input data-r="motion" list="motion-ents" placeholder="binary_sensor.x, binary_sensor.y" value="${esc(room.motion.join(", "))}">
      <label>Tryk på rum</label><input data-r="entity" list="ents" placeholder="fx light.stue (valgfri)" value="${esc(room.entity || "")}">
      ${(() => {
        // Only when the room has a radiator, floor heating or AC to pick (or one is already chosen).
        const cl = roomClimates(this._hass, this._config, room);
        if (room.heating && !cl.includes(room.heating)) cl.unshift(room.heating);
        if (!cl.length) return "";
        const nm = (id) => (this._hass && this._hass.states[id] && this._hass.states[id].attributes.friendly_name) || id;
        return `<label>Varmekilde</label><select data-r="heating"><option value="">Ingen</option>${cl.map((id) => `<option value="${esc(id)}" ${room.heating === id ? "selected" : ""} data-nt>${esc(nm(id))}</option>`).join("")}</select>
          <span></span><span class="hint">Reguleres, når man holder på rummet. Gulvet lyser varmt, mens den varmer.</span>`;
      })()}
      <label>Gulv</label><select data-r="floor"><option value="">Automatisk</option><option value="none" ${room.floor === "none" ? "selected" : ""}>Intet (ensfarvet)</option>${Object.entries(FLOORS).map(([k, v]) => `<option value="${k}" ${room.floor === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <label>Gulvfarve</label><div class="colourrow"><input type="color" data-r="floor_color" value="${isHex(room.floor_color) ? room.floor_color : floorTone(floorPattern(floorPatterns("x", "day"), "x", roomFloor(room, this._config.floor_default) || "none"))}">${isHex(room.floor_color)
        ? `<span class="hint" data-nt>${esc(room.floor_color)}</span><button data-clear-floor title="Brug standardfarven">✕</button>` : `<span class="hint">Standardfarve</span>`}</div>
      <label>Vis navn</label><input data-r="show_name" type="checkbox" ${room.show_name === false ? "" : "checked"}>
      ${this._areaHtml(room)}
      <div class="row">
        <button data-act="add-vertex">+ Hjørne</button>
        <button data-act="del-vertex">− Hjørne</button>
        <button class="danger" data-act="del-room">Slet rum</button>
        <button data-act="deselect">Luk</button>
      </div>
      <div class="hint" style="grid-column:1/-1">Lamper behøver ikke at blive valgt her: alle lamper, der står i rummet, får det til at gløde.</div>
    </div>`;
  }

  _devField(key, inp) {
    const d = this._config.devices[this._sel.i];
    const v = inp.value.trim();
    if (key === "entity") d.entity = v;
    if (key === "entity2") v ? (d.entity2 = v) : delete d.entity2;
    if (key === "remaining") v ? (d.remaining = v) : delete d.remaining;
    if (key === "ring") listOf(v).length ? (d.ring = listOf(v)) : delete d.ring;
    if (key === "icon") v ? (d.icon = v) : delete d.icon;
    if (key === "x") d.x = Number(v);
    if (key === "y") d.y = Number(v);
    if (key === "glow") v === "auto" ? delete d.glow : (d.glow = v === "true");
    if (key === "fov") v === "true" ? delete d.fov : (d.fov = false);
    for (const k of ["direction", "fov_angle", "fov_range"]) if (key === k) v === "" ? delete d[k] : (d[k] = Number(v));
    if (key === "tap") {
      if (v === "auto") delete d.tap_action;
      else if (v === "navigate") d.tap_action = { action: "navigate", navigation_path: (d.tap_action && d.tap_action.navigation_path) || "/" };
      else d.tap_action = { action: v };
    }
    if (key === "nav") d.tap_action = { action: "navigate", navigation_path: v };
    this._emit();
    this._renderStage();
    if (key === "tap" || key === "entity") this._renderPanel();
  }

  _roomField(key, inp) {
    const room = this._config.rooms[this._sel.i];
    const v = inp.type === "checkbox" ? inp.checked : inp.value.trim();
    if (key === "name") {
      room.name = v;
      room.id = slug(v);
    }
    if (key === "motion") room.motion = v ? v.split(",").map((s) => s.trim()).filter(Boolean) : [];
    if (key === "entity") v ? (room.entity = v) : delete room.entity;
    if (key === "heating") v ? (room.heating = v) : delete room.heating;
    if (key === "show_name") v ? delete room.show_name : (room.show_name = false);
    if (key === "floor") v ? (room.floor = v) : delete room.floor;
    if (key === "floor_color") isHex(v) ? (room.floor_color = v) : delete room.floor_color;
    if (key === "floor" || key === "floor_color") {
      this._emit();
      this._renderPanel();
      return this._renderStage();
    }
    if (key === "area") {
      v ? (room.area = v) : delete room.area;
      this._emit();
      this._renderPanel();
      return this._renderStage();
    }
    this._emit();
    this._renderStage();
  }

  /** The room's Home Assistant area and the devices in it that are not on the plan yet. */
  _areaHtml(room) {
    const h = this._hass;
    if (!h || !h.areas) return "";
    const areas = Object.values(h.areas).sort((a, b) => a.name.localeCompare(b.name));
    const cur = roomArea(h, room);
    const auto = !room.area && cur ? ` (${esc(h.areas[cur].name)})` : "";
    let html = `<label>Område</label><select data-r="area">
      <option value="" ${!room.area ? "selected" : ""} data-nt>${tx("Samme navn")}${auto}</option>
      <option value="none" ${room.area === "none" ? "selected" : ""}>Intet</option>
      ${areas.map((a) => `<option value="${esc(a.area_id)}" ${room.area === a.area_id ? "selected" : ""} data-nt>${esc(a.name)}</option>`).join("")}
    </select>`;
    if (!cur) return html + `<span></span><span class="hint">Vælg rummets område i Home Assistant for at få dets enheder foreslået.</span>`;
    const sug = areaSuggestions(h, this._full, cur);
    if (!sug.length) return html + `<span></span><span class="hint">${tx("Alle enheder i {area} er på plantegningen.", { area: esc(h.areas[cur].name) })}</span>`;
    html += `<div style="grid-column:1/-1;display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto;padding:6px 8px;border-radius:8px;background:var(--card-background-color,#fff)">
      <div style="display:flex;align-items:center;gap:6px"><b style="flex:1;font-size:13px" data-nt>${tx("I {area}, ikke på plantegningen ({n})", { area: esc(h.areas[cur].name), n: sug.length })}</b><button data-area="all">Tilføj alle</button></div>
      ${sug.map((x) => `<div style="display:flex;align-items:center;gap:6px;font-size:13px">
        <ha-icon icon="${esc((h.states[x.id] && h.states[x.id].attributes.icon) || DEFAULT_ICONS[domainOf(x.id)] || "mdi:circle-medium")}" style="--mdc-icon-size:18px;opacity:.7"></ha-icon>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(x.id)}" data-nt>${esc(x.name)}</span>
        <button data-area="one" data-e="${esc(x.id)}" title="${x.motion ? "Brug som rummets bevægelsessensor" : "Sæt på plantegningen i rummet"}">${x.motion ? "Bevægelse" : "+"}</button></div>`).join("")}
    </div>`;
    return html;
  }

  /** Adds area devices to a room: icons spread inside it, motion sensors as the room's motion. */
  _addFromArea(ri, ids) {
    const c = this._config;
    const room = c.rooms[ri];
    if (!room || !ids.length) return 0;
    const h = this._hass;
    const isMotion = (id) => domainOf(id) === "binary_sensor" && MOTION_CLASSES.includes((h.states[id] || { attributes: {} }).attributes.device_class);
    const motion = ids.filter(isMotion);
    const devs = ids.filter((id) => !isMotion(id));
    room.motion = [...new Set([...(room.motion || []), ...motion])];
    const taken = c.devices.map((d) => [d.x, d.y]);
    spotsInRoom(room, devs.length, taken).forEach(([x, y], i) => c.devices.push({ entity: devs[i], x, y }));
    return ids.length;
  }

  _opField(key, inp) {
    const o = this._config.openings[this._sel.i];
    const idx = { x1: 0, y1: 1, x2: 2, y2: 3 }[key];
    if (idx !== undefined) o.line[idx] = Number(inp.value);
    if (key === "width") inp.value === "" ? delete o.width : (o.width = Number(inp.value));
    if (key === "dashed") inp.checked ? delete o.dashed : (o.dashed = false);
    this._emit();
    this._renderStage();
  }

  _doorField(key, inp) {
    const d = this._config.doors[this._sel.i];
    if (key === "type" && inp.value === "opening") {
      // A plain gap in the wall: move it over to the openings.
      this._config.doors.splice(this._sel.i, 1);
      this._config.openings.push({ line: d.line.slice(), dashed: false });
      this._sel = { kind: "op", i: this._config.openings.length - 1 };
      this._mode = "openings";
      this._emit();
      this._render();
      return;
    }
    if (key === "type") d.type = inp.value;
    if (key === "leaves") inp.value === "2" ? (d.leaves = 2) : delete d.leaves;
    if (key === "fixed") inp.checked ? (d.swing = 0) : delete d.swing;
    if (key === "full") inp.checked ? (d.full = true) : delete d.full;
    if (key === "sensor") inp.value.trim() ? (d.sensor = inp.value.trim()) : delete d.sensor;
    if (key === "entity") inp.value.trim() ? (d.entity = inp.value.trim()) : delete d.entity;
    if (key === "cover") inp.value.trim() ? (d.cover = inp.value.trim()) : delete d.cover;
    if (key === "blind") {
      if (inp.value) d.blind = inp.value;
      else {
        delete d.blind;
        delete d.cover;
      }
    }
    this._emit();
    this._renderStage();
    if (key === "type" || key === "blind") this._renderPanel();
  }

  /** Settings for the kiosk view and guest mode (both off until chosen). */
  _kioskPanel() {
    const c = this._config;
    const k = c.kiosk === "always" ? "always" : c.kiosk ? "url" : "";
    // A list of entities: one chip per entity (× removes it) and a field that adds one more.
    const chips = (key, list, ph) => `<div class="klist">${listOf(c[key]).map((id, i) => {
      const s2 = this._hass && this._hass.states[id];
      return `<span class="kchipx" title="${esc(id)}"><span data-nt>${esc((s2 && s2.attributes.friendly_name) || id)}</span><button type="button" data-grm="${key}" data-i="${i}" title="Fjern" aria-label="Fjern">×</button></span>`;
    }).join("")}<input data-g="${key}" data-add="1" list="${list}" placeholder="${esc(ph)}"></div>`;
    const am = c.kiosk_alarm === false || c.kiosk_alarm_mode === "off" ? "off" : c.kiosk_alarm_mode === "view" ? "view" : "";
    const allow = Array.isArray(c.guest_allow) ? c.guest_allow : GUEST_DEFAULT;
    return `<details ${this._kioskOpen ? "open" : ""} class="kioskdetails"><summary class="hint">Kioskvisning og gæstetilstand</summary>
      <div class="panel" style="margin-top:8px">
        <label>Kioskvisning</label><select data-g="kiosk">
          <option value="" ${k === "" ? "selected" : ""}>Fra</option>
          <option value="url" ${k === "url" ? "selected" : ""}>Når adressen ender på ?kiosk</option>
          <option value="always" ${k === "always" ? "selected" : ""}>Altid (eget dashboard)</option>
        </select>
        <span></span><span class="hint">Plantegningen fylder hele skærmen med ur, vejr, scener og "Lige nu" ved siden af. Home Assistants menu skjules. Hold på uret i 3 sekunder for at forlade den.</span>
        <label>Scener</label>${chips("kiosk_scenes", "scene-ents", "Tilføj scene eller script")}
        <label>Vejr</label><input data-g="kiosk_weather" list="weather-ents" placeholder="Første vejr-entitet" value="${esc(c.kiosk_weather || "")}">
        <label>Alarm</label><select data-g="kiosk_alarm_mode">
          <option value="" ${am === "" ? "selected" : ""}>Vis med knap til at slå til og fra</option>
          <option value="view" ${am === "view" ? "selected" : ""}>Kun visning</option>
          <option value="off" ${am === "off" ? "selected" : ""}>Skjul</option>
        </select>
        ${am === "off" ? "" : `<span></span><input data-g="kiosk_alarm" list="alarm-ents" placeholder="Første alarm, hvis der er en" value="${esc(typeof c.kiosk_alarm === "string" ? c.kiosk_alarm : "")}">`}
        <label>Advarsler</label>${chips("kiosk_alerts", "motion-ents", "Tilføj fx binary_sensor.vandlaek")}
        <span></span><span class="hint">Fylder skærmen, når de er tændt, indtil man trykker dem væk.</span>
        <label>Mere i "Lige nu"</label>${chips("kiosk_status", "ents", "Tilføj fx sensor.temperatur_stue")}
        <label>Tilbage efter</label><div class="grid2"><input data-g="kiosk_idle" type="number" min="10" value="${Number(c.kiosk_idle) || 60}"><span class="hint">sekunder uden berøring</span></div>
        <label>Dæmp om natten</label><input data-g="kiosk_dim" type="checkbox" ${c.kiosk_dim === false ? "" : "checked"}>
        <h3 style="margin-top:6px">Gæstetilstand (kun i kioskvisning)</h3>
        <label>Kontakt</label><input data-g="guest_entity" list="guest-ents" placeholder="input_boolean.gaester" value="${esc(c.guest_entity || "")}">
        <label>PIN-kode</label><input data-g="guest_pin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="${c.guest_pin_hash ? "PIN er sat – skriv en ny for at skifte" : "4–8 cifre"}">
        <span></span><span class="hint">Kræves for at slå gæstetilstand til og fra på tabletten. Kun et hash af koden gemmes.</span>
        <label>Gæster må</label><div class="row">${GUEST_CHOICES.map(([key, t]) => `<label style="display:inline-flex;gap:4px;align-items:center;margin-right:8px"><input type="checkbox" data-g="guest_allow" data-v="${key}" ${allow.includes(key) ? "checked" : ""}>${t}</label>`).join("")}</div>
      </div>
    </details>`;
  }

  /** × on a chip in an entity list (kiosk scenes, alerts, "Lige nu") removes that entity. */
  _wireListChips(root) {
    root.querySelectorAll("[data-grm]").forEach((b) => b.addEventListener("click", () => {
      const key = b.dataset.grm;
      const l = listOf(this._config[key]);
      l.splice(Number(b.dataset.i), 1);
      l.length ? (this._config[key] = l) : delete this._config[key];
      this._kioskOpen = true;
      this._emit();
      this._render();
    }));
  }

  _globalField(key, inp) {
    const c = this._config;
    const setList = (k) => {
      const l = listOf(inp.value);
      l.length ? (c[k] = l) : delete c[k];
    };
    const setStr = (k) => (inp.value.trim() ? (c[k] = inp.value.trim()) : delete c[k]);
    if (key.startsWith("kiosk") || key.startsWith("guest")) this._kioskOpen = true;
    if (key === "kiosk") inp.value === "always" ? (c.kiosk = "always") : inp.value === "url" ? (c.kiosk = true) : delete c.kiosk;
    if ((key === "kiosk_scenes" || key === "kiosk_alerts" || key === "kiosk_status") && inp.dataset.add) {
      // The add field of a chip list: one more entity, then the chips are drawn again.
      const v = inp.value.trim();
      if (!v) return;
      const l = listOf(c[key]);
      if (!l.includes(v)) l.push(v);
      c[key] = l;
      this._emit();
      return this._render();
    } else if (key === "kiosk_scenes" || key === "kiosk_alerts" || key === "kiosk_status") setList(key);
    if (key === "kiosk_alarm_mode") {
      if (c.kiosk_alarm === false) delete c.kiosk_alarm;
      inp.value ? (c.kiosk_alarm_mode = inp.value) : delete c.kiosk_alarm_mode;
      this._emit();
      return this._render();
    }
    if (key === "kiosk_weather" || key === "kiosk_alarm" || key === "guest_entity") setStr(key);
    if (key === "kiosk_idle") Number(inp.value) && Number(inp.value) !== 60 ? (c.kiosk_idle = Math.max(10, Number(inp.value))) : delete c.kiosk_idle;
    if (key === "kiosk_dim") inp.checked ? delete c.kiosk_dim : (c.kiosk_dim = false);
    if (key === "guest_pin") {
      const v = inp.value.trim();
      if (!/^\d{4,8}$/.test(v)) {
        inp.value = "";
        inp.placeholder = tx("Koden skal være 4–8 cifre");
        return;
      }
      c.guest_pin_hash = pinHash(v);
      inp.value = "";
      inp.placeholder = tx("PIN er gemt");
    }
    if (key === "guest_allow") {
      const set = new Set(Array.isArray(c.guest_allow) ? c.guest_allow : GUEST_DEFAULT);
      inp.checked ? set.add(inp.dataset.v) : set.delete(inp.dataset.v);
      const l = GUEST_CHOICES.map(([k2]) => k2).filter((k2) => set.has(k2));
      l.join() === GUEST_DEFAULT.join() ? delete c.guest_allow : (c.guest_allow = l);
    }
    if (key === "title") inp.value ? (c.title = inp.value) : delete c.title;
    if (key === "language") {
      inp.value ? (c.language = inp.value) : delete c.language;
      this._emit();
      return this._render();
    }
    if (key === "w") c.size = [Number(inp.value) || 850, c.size[1]];
    if (key === "h") c.size = [c.size[0], Number(inp.value) || 1250];
    if (key === "theme") inp.value === "auto" ? delete c.theme : (c.theme = inp.value);
    if (key === "glow_strength") Number(inp.value) === 1 ? delete c.glow_strength : (c.glow_strength = Number(inp.value));
    if (key === "preview_motion") inp.checked ? (c.preview_motion = true) : delete c.preview_motion;
    if (key === "north") Number(inp.value) ? (c.north = Number(inp.value)) : delete c.north;
    if (key === "sun") inp.checked ? delete c.sun : (c.sun = false);
    if (key === "light_3d") inp.checked ? delete c.light_3d : (c.light_3d = false);
    if (key === "timeline") inp.checked ? delete c.timeline : (c.timeline = false);
    if (key === "readings") inp.value ? (c.readings = inp.value) : delete c.readings;
    if (key === "walls") {
      const o = { ...(c.view_3d || {}) };
      inp.value ? (o.walls = inp.value) : delete o.walls;
      Object.keys(o).length ? (c.view_3d = o) : delete c.view_3d;
    }
    this._emit();
    if (this._config.layout_from) return;
    this._renderStage();
  }

  /** How many area devices could be added to the rooms on this floor. */
  _areaTotal() {
    if (!this._hass || !this._hass.areas) return 0;
    const seen = new Set();
    this._config.rooms.forEach((r) => areaSuggestions(this._hass, this._full, roomArea(this._hass, r)).forEach((x) => seen.add(x.id)));
    return seen.size;
  }

  _action(act) {
    const c = this._config;
    if (act === "area-all") {
      // Each entity goes to the first room linked to its area.
      const done = new Set();
      c.rooms.forEach((r, ri) => {
        const ids = areaSuggestions(this._hass, this._full, roomArea(this._hass, r)).map((x) => x.id).filter((id) => !done.has(id));
        ids.forEach((id) => done.add(id));
        this._addFromArea(ri, ids);
      });
      this._emit();
      this._render();
      return;
    }
    const [W, H] = c.size;
    if (act === "add-dev" || act === "add-label") {
      const d = { entity: "", x: Math.round(W / 2), y: Math.round(H / 2) };
      if (act === "add-label") d.type = "label";
      c.devices.push(d);
      this._sel = { kind: "dev", i: c.devices.length - 1 };
    }
    if (act === "dup-dev" && this._sel) {
      const d = clone(c.devices[this._sel.i]);
      d.x += 30;
      d.y += 30;
      c.devices.push(d);
      this._sel = { kind: "dev", i: c.devices.length - 1 };
    }
    if (act === "del-dev" && this._sel) {
      c.devices.splice(this._sel.i, 1);
      this._sel = null;
    }
    if (act === "add-room") {
      const w = Math.round(W / 4);
      const h = Math.round(H / 6);
      const x = Math.round(W / 2 - w / 2);
      const y = Math.round(H / 2 - h / 2);
      c.rooms.push({ name: `Rum ${c.rooms.length + 1}`, points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], motion: [] });
      this._sel = { kind: "room", i: c.rooms.length - 1 };
    }
    if (act === "del-room" && this._sel) {
      c.rooms.splice(this._sel.i, 1);
      this._sel = null;
    }
    if ((act === "add-vertex" || act === "del-vertex") && this._sel && this._sel.kind === "room") {
      const pts = c.rooms[this._sel.i].points;
      const vi = Math.min(this._lastVertex ?? pts.length - 1, pts.length - 1);
      if (act === "add-vertex") {
        const a = pts[vi];
        const b = pts[(vi + 1) % pts.length];
        pts.splice(vi + 1, 0, [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]);
        this._lastVertex = vi + 1;
      } else if (pts.length > 3) {
        pts.splice(vi, 1);
        this._lastVertex = Math.max(0, vi - 1);
      }
    }
    if (act === "add-op") {
      // Start on the wall of the selected room if there is one, otherwise in the middle.
      let line = [Math.round(W / 2 - 75), Math.round(H / 2), Math.round(W / 2 + 75), Math.round(H / 2)];
      const r = c.rooms[0];
      if (r && r.points.length > 1) {
        const [a, b] = r.points;
        const mx = (a[0] + b[0]) / 2;
        const my = (a[1] + b[1]) / 2;
        const horiz = Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]);
        line = horiz ? [mx - 60, my, mx + 60, my] : [mx, my - 60, mx, my + 60];
        line = line.map((n) => Math.round(n));
      }
      c.openings.push({ line });
      this._sel = { kind: "op", i: c.openings.length - 1 };
    }
    if (act === "add-door" || act === "add-window") {
      const win = act === "add-window";
      const len = win ? 90 : 80;
      // Put it on the top wall of the first room, or in the middle of the plan.
      let line = [Math.round(W / 2 - len / 2), Math.round(H / 2), Math.round(W / 2 + len / 2), Math.round(H / 2)];
      const r = c.rooms[0];
      if (r && r.points.length > 1) {
        const [a, b] = r.points;
        const mx = (a[0] + b[0]) / 2;
        const my = (a[1] + b[1]) / 2;
        const horiz = Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]);
        line = (horiz ? [mx - len / 2, my, mx + len / 2, my] : [mx, my - len / 2, mx, my + len / 2]).map((n) => Math.round(n));
      }
      c.doors.push(win ? { type: "window", line } : { type: "door", line });
      this._sel = { kind: "door", i: c.doors.length - 1 };
    }
    if ((act === "rot-left" || act === "rot-right") && this._sel && this._sel.kind === "furn") {
      const f = c.furniture[this._sel.i];
      const r = ((((Number(f.rotation) || 0) + (act === "rot-right" ? 90 : -90)) % 360) + 360) % 360;
      r ? (f.rotation = r) : delete f.rotation;
    }
    if (act === "dup-furn" && this._sel) {
      const f = clone(c.furniture[this._sel.i]);
      f.x += 30;
      f.y += 30;
      c.furniture.push(f);
      this._sel = { kind: "furn", i: c.furniture.length - 1 };
    }
    if (act === "del-furn" && this._sel) {
      c.furniture.splice(this._sel.i, 1);
      this._sel = null;
    }
    if (act === "del-door" && this._sel) {
      c.doors.splice(this._sel.i, 1);
      this._sel = null;
    }
    if (act === "flip-swing" && this._sel) {
      const d = c.doors[this._sel.i];
      d.swing === -1 ? delete d.swing : (d.swing = -1);
    }
    if (act === "flip-hinge" && this._sel) {
      // Swap the ends; keep the leaf on the same side of the wall.
      const d = c.doors[this._sel.i];
      const [x1, y1, x2, y2] = d.line;
      d.line = [x2, y2, x1, y1];
      if (d.swing === 0) {
        // fixed window: nothing to flip
      } else d.swing === -1 ? delete d.swing : (d.swing = -1);
    }
    if (act === "rot-line" && this._sel && (this._sel.kind === "door" || this._sel.kind === "op")) {
      // Turn the line a quarter turn about its middle.
      const o = (this._sel.kind === "door" ? c.doors : c.openings)[this._sel.i];
      const [x1, y1, x2, y2] = o.line;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      o.line = [mx - (y1 - my), my + (x1 - mx), mx - (y2 - my), my + (x2 - mx)].map((n) => Math.round(n));
    }
    if (act === "op-to-door" && this._sel && this._sel.kind === "op") {
      const o = c.openings[this._sel.i];
      c.openings.splice(this._sel.i, 1);
      c.doors.push({ type: "door", line: o.line.slice() });
      this._sel = { kind: "door", i: c.doors.length - 1 };
      this._mode = "doors";
      this._emit();
      this._render();
      return;
    }
    if (act === "del-op" && this._sel) {
      c.openings.splice(this._sel.i, 1);
      this._sel = null;
    }
    if (act === "add-floor") {
      const fl = this._full.floors;
      // The plan that exists today stays the default floor.
      if (this._config.default_floor === undefined) this._config.default_floor = fl[this._floorIdx].name;
      let n = fl.length + 1;
      while (fl.some((f) => f.name === `Etage ${n}`)) n++;
      fl.splice(this._floorIdx + 1, 0, normalizeFloor({ name: `Etage ${n}` }));
      this._emit();
      this._switchFloor(this._floorIdx + 1);
      return;
    }
    if (act === "default-floor") {
      this._config.default_floor = this._full.floors[this._floorIdx].name;
      this._emit();
      this._render();
      return;
    }
    if (act === "del-floor") {
      if (!this._confirmDel) {
        this._confirmDel = true;
        this._render();
        return;
      }
      const fl = this._full.floors;
      const gone = fl.splice(this._floorIdx, 1)[0];
      if (this._config.default_floor === gone.name) delete this._config.default_floor;
      this._emit();
      this._switchFloor(Math.max(0, this._floorIdx - 1));
      return;
    }
    if (act === "floor-left" || act === "floor-right") {
      const fl = this._full.floors;
      const j = this._floorIdx + (act === "floor-left" ? -1 : 1);
      if (j < 0 || j >= fl.length) return;
      [fl[this._floorIdx], fl[j]] = [fl[j], fl[this._floorIdx]];
      this._emit();
      this._switchFloor(j);
      return;
    }
    if (act === "deselect") this._sel = null;
    if (act !== "deselect") this._emit();
    this._renderStage();
    this._renderPanel();
  }
}

/* ------------------------------------------------------------------ */
/* Timeline: the last 24 hours on the plan                              */
/* ------------------------------------------------------------------ */

/*
 * A small clock button under the plan opens a slider over the last 24 hours.
 * The plan then draws the home as it was at the chosen moment, from Home
 * Assistant's own history (no setup: only entities already on the plan are
 * read, and only when the timeline is opened). Two overlays: a heat map of
 * motion per room and the robots' routes. `timeline: false` removes it.
 */
const TL_HOURS = 24;
const TL_PLAY_MS = 24000; // a full day plays in about 24 seconds
const TL_EVENT_DOMAINS = ["light", "switch", "vacuum", "lawn_mower", "lock", "cover", "input_boolean", "media_player", "climate", "fan", "event", "alarm_control_panel"];
const TL_OPEN_CLASSES = ["door", "window", "garage_door", "opening", "moisture", "smoke", "gas", "carbon_monoxide"];
const TL_ROUTE_COLORS = ["#7f77dd", "#1d9e75", "#d85a30", "#378add", "#d4537e"];

/** History rows from the websocket (compressed or not) as [{t, s, a, lc}], oldest first. */
function tlRows(raw) {
  let a = {};
  return (raw || [])
    .map((r) => {
      const lu = r.lu !== undefined ? r.lu * 1000 : Date.parse(r.last_updated);
      const lc = r.lc !== undefined ? r.lc * 1000 : r.last_changed ? Date.parse(r.last_changed) : lu;
      if (r.a || r.attributes) a = r.a || r.attributes;
      return { t: lu, lc, s: r.s !== undefined ? r.s : r.state, a };
    })
    .filter((r) => !isNaN(r.t))
    .sort((x, y) => x.t - y.t);
}

/** The last row at or before t (the first one when t is before all of them). */
function tlAt(rows, t) {
  if (!rows || !rows.length) return null;
  let lo = 0;
  let hi = rows.length - 1;
  if (rows[0].t > t) return rows[0];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    rows[mid].t <= t ? (lo = mid) : (hi = mid - 1);
  }
  return rows[lo];
}

/** Robot runs from a position sensor: its own `runs` attribute, else recorded x/y. [{start, end, pts: [[x, y, t]]}] */
function tlRuns(live, rows) {
  const own = live && live.attributes && Array.isArray(live.attributes.runs) ? live.attributes.runs : null;
  if (own) {
    return own
      .map((r) => ({
        start: Number(r.start) * 1000,
        end: r.end ? Number(r.end) * 1000 : Date.now(),
        pts: (r.points || []).filter((p) => p.length >= 2).map((p) => [Number(p[0]), Number(p[1]), p[2] !== undefined ? Number(p[2]) * 1000 : null]),
      }))
      .filter((r) => r.pts.length);
  }
  const runs = [];
  let cur = null;
  for (const r of rows || []) {
    const a = r.a || {};
    const ok = a.x != null && a.y != null && a.moving;
    if (!ok) {
      cur = null;
      continue;
    }
    if (!cur || r.t - cur.end > 10 * 60000) runs.push((cur = { start: r.t, end: r.t, pts: [] }));
    cur.pts.push([Number(a.x), Number(a.y), r.t]);
    cur.end = r.t;
  }
  // Points without their own times are spread evenly over the run.
  for (const run of runs) {
    const n = run.pts.length;
    run.pts.forEach((p, i) => p[2] === null && (p[2] = run.start + ((run.end - run.start) * i) / Math.max(1, n - 1)));
  }
  return runs.filter((r) => r.pts.length > 1);
}

/** Where a run was at time t, and the bit of route just behind it. */
function tlRunAt(run, t) {
  const p = run.pts;
  let i = 0;
  while (i < p.length - 1 && p[i + 1][2] <= t) i++;
  const a = p[i];
  const b = p[Math.min(i + 1, p.length - 1)];
  const k = b[2] > a[2] ? Math.max(0, Math.min(1, (t - a[2]) / (b[2] - a[2]))) : 0;
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, tail: p.slice(Math.max(0, i - 30), i + 1).map((q) => [q[0], q[1]]) };
}

function tlTime(ms) {
  const d = new Date(ms);
  const hm = d.toLocaleTimeString(LANG === "da" ? "da-DK" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? hm : `${tx("i går")} ${hm}`;
}

const TimelineMixin = {
  /** On unless `timeline: false`; never in the card editor or for guests in the kiosk. */
  _tlAllowed() {
    return !!this._config && this._config.timeline !== false && !this._inEditor() && !this._guest();
  },

  /** The states the plan is drawn from: live, or as they were at the chosen moment. */
  _viewHass() {
    const tl = this._tl;
    if (!tl || !tl.open || tl.t === null || !tl.rows) return this._hass;
    if (tl.memo && tl.memo.t === tl.t && tl.memo.live === this._hass.states) return tl.memo.hass;
    tl.memo = { t: tl.t, live: this._hass.states, hass: { ...this._hass, states: this._tlStates(tl.t) } };
    return tl.memo.hass;
  },

  _tlStates(t) {
    const tl = this._tl;
    const live = this._hass.states;
    const out = { ...live };
    for (const [id, rows] of tl.rows) {
      const r = tlAt(rows, t);
      if (!r || tl.runs.has(id)) continue;
      const base = live[id] || { entity_id: id, attributes: {} };
      out[id] = { ...base, state: r.s, attributes: r.a && Object.keys(r.a).length ? r.a : base.attributes, last_changed: new Date(r.lc).toISOString(), last_updated: new Date(r.t).toISOString() };
    }
    // Robots: the live sensor (for its map and rooms) with the position of that moment.
    for (const [id, runs] of tl.runs) {
      const base = live[id];
      if (!base) continue;
      const run = runs.find((r) => t >= r.start && t <= r.end + 60000);
      const a = { ...base.attributes, moving: false, path_tail: [] };
      if (run) Object.assign(a, (({ x, y, tail }) => ({ x, y, path_tail: tail, moving: true }))(tlRunAt(run, t)));
      else if (Array.isArray(a.charger)) [a.x, a.y] = a.charger;
      out[id] = { ...base, attributes: a };
    }
    return out;
  },

  /** Every entity the plan draws, on all floors, plus the sun (day or night). */
  _tlEntities() {
    const ids = new Set(["sun.sun"]);
    const trackers = new Set();
    this._config.floors.forEach((_, i) => {
      const r = new Renderer(floorView(this._config, i), this._hass);
      r.entityIds().forEach((id) => ids.add(id));
      r.c.devices.forEach((d) => {
        const t = r.trackSource(d);
        if (t) trackers.add(t);
        doorbellEvents(this._hass, d).forEach((id) => ids.add(id));
      });
    });
    trackers.forEach((id) => ids.delete(id));
    return { ids: [...ids].filter((id) => this._hass.states[id]), trackers: [...trackers] };
  },

  async _tlOpen() {
    if (this._tl && this._tl.open) return;
    const end = Date.now();
    this._tl = { open: true, loading: true, t: null, end, start: end - TL_HOURS * 3600000, mode: "", rows: null, runs: new Map(), events: [], error: "" };
    this._tlPanel();
    this._sig = "";
    this._render(true);
    const tl = this._tl;
    try {
      const { ids, trackers } = this._tlEntities();
      const ask = (entity_ids, significant) =>
        entity_ids.length
          ? this._hass.callWS({
              type: "history/history_during_period",
              start_time: new Date(tl.start).toISOString(),
              end_time: new Date(tl.end).toISOString(),
              entity_ids,
              minimal_response: false,
              no_attributes: false,
              significant_changes_only: significant,
            })
          : Promise.resolve({});
      const [main, track] = await Promise.all([ask(ids, true), ask(trackers.filter((id) => !(this._hass.states[id].attributes || {}).runs), false)]);
      if (this._tl !== tl) return;
      tl.rows = new Map(Object.entries(main || {}).map(([id, raw]) => [id, tlRows(raw)]));
      for (const id of trackers) {
        const runs = tlRuns(this._hass.states[id], tlRows((track || {})[id])).filter((r) => r.end >= tl.start);
        if (runs.length) tl.runs.set(id, runs);
      }
      tl.events = this._tlEvents();
    } catch (e) {
      if (this._tl !== tl) return;
      tl.error = tx("Kunne ikke hente historik");
      tl.rows = new Map();
    }
    tl.loading = false;
    this._tlPanel();
    this._sig = "";
    this._render(true);
  },

  _tlClose(quiet) {
    if (!this._tl) return;
    clearInterval(this._tl.timer);
    this._tl = null;
    if (this._tlEl) this._tlEl.remove();
    this._tlEl = null;
    if (!quiet) {
      this._sig = "";
      this._render(true);
    }
  },

  /** What happened, newest first: lights, doors, robots, appliances … (not every motion blip). */
  _tlEvents() {
    const tl = this._tl;
    const ev = [];
    const fmt = (s, state) => {
      try {
        if (this._hass.formatEntityState) return this._hass.formatEntityState({ ...s, state }, state);
      } catch (e) {
        /* older Home Assistant */
      }
      return state;
    };
    for (const [id, rows] of tl.rows) {
      const live = this._hass.states[id];
      if (!live) continue;
      const dom = domainOf(id);
      const dc = (live.attributes || {}).device_class;
      const isEvent = dom === "event";
      if (!TL_EVENT_DOMAINS.includes(dom) && !(dom === "binary_sensor" && TL_OPEN_CLASSES.includes(dc))) continue;
      const name = (live.attributes || {}).friendly_name || id;
      for (let i = 1; i < rows.length; i++) {
        const prev = rows[i - 1].s;
        const s = rows[i].s;
        if (s === prev || rows[i].t < tl.start) continue;
        if (s === "unavailable" || s === "unknown") {
          if (s === "unavailable" && !isEvent) ev.push({ t: rows[i].t, id, name, text: tx("blev utilgængelig"), warn: true });
          continue;
        }
        if (prev === "unavailable" || prev === "unknown") {
          if (isEvent) continue;
        }
        if (dom === "binary_sensor" && s !== "on") continue;
        ev.push({ t: rows[i].t, id, name, text: isEvent ? tx("ringede") : fmt(live, s), warn: s === "error" || (dom === "binary_sensor" && dc !== "door" && dc !== "window" && dc !== "garage_door" && dc !== "opening") });
      }
    }
    return ev.sort((a, b) => b.t - a.t).slice(0, 200);
  },

  /** Motion per room on this floor: how many times each room's sensors went on. */
  _tlHeat(fv) {
    const tl = this._tl;
    return fv.rooms.map((room) => {
      let n = 0;
      (room.motion || []).forEach((m) => {
        const rows = tl.rows.get(m) || [];
        for (let i = 1; i < rows.length; i++) if (rows[i].s === "on" && rows[i - 1].s !== "on" && rows[i].t >= tl.start) n++;
      });
      return { room, n, has: (room.motion || []).length > 0 };
    });
  },

  /** The heat map or the robot routes, drawn over the plan (both in 2D and 3D). */
  _tlOverlay(r, fr) {
    const tl = this._tl;
    if (!tl || !tl.open || !tl.rows || !tl.mode) return "";
    const pt = (x, y) => fr.pos(x, y).map((n) => n.toFixed(2)).join(",");
    const chip = (x, y, html, cls = "", style = "") => {
      const [px, py] = fr.pos(x, y);
      return `<div class="tlchip ${cls}" style="left:${px.toFixed(2)}%;top:${py.toFixed(2)}%;${style}">${html}</div>`;
    };
    let svg = "";
    let chips = "";
    if (tl.mode === "heat") {
      const heat = this._tlHeat(this._fv);
      const max = Math.max(1, ...heat.map((h) => h.n));
      heat.forEach(({ room, n, has }) => {
        if (!has || room.points.length < 3) return;
        const k = n / max;
        svg += `<polygon points="${room.points.map((p) => pt(p[0], p[1])).join(" ")}" fill="rgb(${Math.round(60 + 195 * k)},${Math.round(170 - 90 * k)},${Math.round(120 - 80 * k)})" fill-opacity="${(0.12 + 0.4 * k).toFixed(2)}" stroke="none"/>`;
        const c = polyCentroid(room.points);
        chips += chip(c[0], c[1], `${n}×`);
      });
      if (!heat.some((h) => h.has)) chips += `<div class="tlnote">${tx("Ingen bevægelsessensorer på denne etage")}</div>`;
    }
    if (tl.mode === "route") {
      let k = 0;
      r.c.devices.forEach((d) => {
        const id = r.trackSource(d);
        const runs = id && tl.runs.get(id);
        if (!runs) return;
        runs.forEach((run) => {
          const pts = r.calibrate(d, run.pts.map((p) => [p[0], p[1]]));
          if (!pts || pts.length < 2) return;
          const col = TL_ROUTE_COLORS[k++ % TL_ROUTE_COLORS.length];
          svg += `<polyline points="${pts.map((p) => pt(p[0], p[1])).join(" ")}" fill="none" stroke="${col}" stroke-width="3" stroke-opacity=".85" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
          chips += chip(pts[0][0], pts[0][1], tlTime(run.start), "route", `--c:${col}`);
        });
      });
      if (!k) chips += `<div class="tlnote">${tx("Ingen robotture de sidste 24 timer")}</div>`;
    }
    return `<svg class="tlov" viewBox="0 0 100 100" preserveAspectRatio="none">${svg}</svg>${chips}`;
  },

  _tlButton() {
    if (!this._tlAllowed()) return "";
    const on = this._tl && this._tl.open;
    return `<button class="tlbtn${on ? " on" : ""}" title="Tidslinje" aria-label="Tidslinje"><ha-icon icon="mdi:history"></ha-icon></button>`;
  },

  /** The panel under the plan. It is kept between redraws, so dragging the slider is never cut off. */
  _tlPanel() {
    const tl = this._tl;
    if (!tl) return;
    if (!this._tlEl) {
      this._tlEl = document.createElement("ha-card");
      this._tlEl.className = "tlcard";
    }
    this._tlEl.classList.toggle("tlkiosk", this._kioskOn());
    if (!this._tlEl.isConnected) this.shadowRoot.appendChild(this._tlEl);
    const span = tl.end - tl.start;
    const robots = tl.runs.size > 0;
    const modes = [["", "Afspil", "mdi:play-circle-outline"], ["heat", "Varmekort", "mdi:fire"]].concat(robots ? [["route", "Robotspor", "mdi:robot-vacuum"]] : []);
    const ticks = tl.events.map((e) => `<i style="left:${(((e.t - tl.start) / span) * 100).toFixed(2)}%"${e.warn ? ' class="w"' : ""}></i>`).join("");
    const list = tl.loading
      ? `<div class="tlempty">${tx("Henter historik …")}</div>`
      : tl.error
        ? `<div class="tlempty">${esc(tl.error)}</div>`
        : tl.events.length
          ? tl.events.map((e, i) => `<button class="tlev${e.warn ? " w" : ""}" data-i="${i}"><span class="tlt">${tlTime(e.t)}</span><span class="tln" data-nt>${esc(e.name)}</span><span class="tls" data-nt>${esc(e.text)}</span></button>`).join("")
          : `<div class="tlempty">${tx("Ingen hændelser de sidste 24 timer")}</div>`;
    this._tlEl.innerHTML = `
      <div class="tlhead">
        <button class="tlplay" aria-label="${tx("Afspil")}"><ha-icon icon="${tl.timer ? "mdi:pause" : "mdi:play"}"></ha-icon></button>
        <span class="tlnow"></span>
        <div class="tlmodes">${modes.map(([k, t, ic]) => `<button data-m="${k}" class="${tl.mode === k ? "on" : ""}"><ha-icon icon="${ic}"></ha-icon>${tx(t)}</button>`).join("")}</div>
        <button class="tlx" aria-label="${tx("Luk tidslinje")}"><ha-icon icon="mdi:close"></ha-icon></button>
      </div>
      <div class="tltrack"><div class="tlticks">${ticks}</div>
        <input class="tlrange" type="range" min="0" max="1000" step="1" value="${tl.t === null ? 1000 : Math.round(((tl.t - tl.start) / span) * 1000)}" ${tl.loading ? "disabled" : ""}></div>
      <div class="tlaxis"><span>${tlTime(tl.start)}</span><span>${tx("Nu")}</span></div>
      <div class="tllist">${list}</div>`;
    const el = this._tlEl;
    const range = el.querySelector(".tlrange");
    range.addEventListener("input", () => {
      this._tlStop();
      this._tlSeek(tl.start + (Number(range.value) / 1000) * span);
    });
    el.querySelector(".tlplay").addEventListener("click", () => (tl.timer ? this._tlStop() : this._tlPlay()));
    el.querySelector(".tlx").addEventListener("click", () => this._tlClose());
    el.querySelectorAll(".tlmodes button").forEach((b) =>
      b.addEventListener("click", () => {
        tl.mode = b.dataset.m;
        el.querySelectorAll(".tlmodes button").forEach((x) => x.classList.toggle("on", x === b));
        this._sig = "";
        this._render(true);
      }),
    );
    el.querySelectorAll(".tlev").forEach((b) =>
      b.addEventListener("click", () => {
        this._tlStop();
        this._tlSeek(tl.events[Number(b.dataset.i)].t + 1000);
      }),
    );
    this._tlTick();
  },

  /** Moves the plan to a moment (the end of the slider is live again). */
  _tlSeek(t) {
    const tl = this._tl;
    if (!tl || tl.loading) return;
    tl.t = t >= tl.end - 60000 ? null : Math.max(tl.start, t);
    this._render(false);
    this._tlTick();
  },

  /** The time label, the slider and the highlighted event follow the chosen moment. */
  _tlTick() {
    const tl = this._tl;
    const el = this._tlEl;
    if (!tl || !el) return;
    const span = tl.end - tl.start;
    el.querySelector(".tlnow").textContent = tl.t === null ? tx("Nu") : tlTime(tl.t);
    el.classList.toggle("past", tl.t !== null);
    const range = el.querySelector(".tlrange");
    if (range && this.shadowRoot.activeElement !== range) range.value = tl.t === null ? 1000 : Math.round(((tl.t - tl.start) / span) * 1000);
    const at = tl.t === null ? Infinity : tl.t;
    let cur = -1;
    tl.events.forEach((e, i) => cur < 0 && e.t <= at && (cur = i));
    el.querySelectorAll(".tlev").forEach((b) => b.classList.toggle("cur", Number(b.dataset.i) === cur && tl.t !== null));
  },

  _tlPlay() {
    const tl = this._tl;
    if (!tl || tl.loading || tl.timer) return;
    const span = tl.end - tl.start;
    if (tl.t === null) tl.t = tl.start;
    tl.timer = setInterval(() => {
      const next = (tl.t === null ? tl.end : tl.t) + span / (TL_PLAY_MS / 100);
      if (next >= tl.end) {
        this._tlStop();
        this._tlSeek(tl.end);
        return;
      }
      this._tlSeek(next);
    }, 100);
    const ic = this._tlEl && this._tlEl.querySelector(".tlplay ha-icon");
    if (ic) ic.setAttribute("icon", "mdi:pause");
  },

  _tlStop() {
    const tl = this._tl;
    if (!tl || !tl.timer) return;
    clearInterval(tl.timer);
    tl.timer = null;
    const ic = this._tlEl && this._tlEl.querySelector(".tlplay ha-icon");
    if (ic) ic.setAttribute("icon", "mdi:play");
  },
};
Object.assign(GlowFloorplanCard.prototype, TimelineMixin);

/* ------------------------------------------------------------------ */
/* Registration                                                         */
/* ------------------------------------------------------------------ */

if (!customElements.get(CARD_TAG)) customElements.define(CARD_TAG, GlowFloorplanCard);
if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, GlowFloorplanCardEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: "Glow Floorplan Card",
    description: "Plantegning hvor rummene gløder i lampernes rigtige farve, pulserer ved bevægelse og kan redigeres med træk-og-slip.",
    preview: true,
    documentationURL: "https://github.com/DanielMikkelsen99/glow-floorplan-card",
  });
}

console.info(`%c GLOW-FLOORPLAN-CARD %c v${VERSION} `, "color:#fff;background:#f5a623;font-weight:700", "color:#f5a623;background:#2e3442");

// Exported for tests (no effect in Home Assistant).
if (typeof window !== "undefined") window.__glowFloorplan = { Renderer, tlRows, tlAt, tlRuns, normalizeConfig, kelvinToRgb, pointInPolygon, findCard, calibrateRooms, canonRoom, fitSimilarity, VERSION };

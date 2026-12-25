# Donnerhügel

2D-Artillerie in Echtzeit: Türme mit Gesichtern beschießen sich über zerstörbare Hügel hinweg, rüsten zwischen den Runden auf und laufen auf Stahlbeinen davon, wenn es eng wird. Eine Verbeugung vor „Cannonhill" von Dirk Plate, komplett neu gebaut, ohne Teile des Originals.

- allein gegen 1 bis 5 Computertürme in drei Stärken
- bis zu 6 Leute auf Handys und Laptops, bunt gemischt, über Raumcode oder QR-Code
- zu zweit an einer Tastatur
- Abenteuer „Der geklaute Donner“: fünf Kapitel für zwei bis vier Helden, mit Raumcode, zu zweit an einer Tastatur oder allein mit Computerhelfer Krümel. Je mehr Helden, desto zäher die Schurken; wer später kommt, schwebt mitten im Gefecht ein
- Advanced Mode: Riesenwelten in drei Größen mit weitem Hügelland und schwebenden Inseln darüber, Zoom und Karte, jeder Turm mit Ninja-Seil und Beinen, dazu Super-Banane, Heilige Granate, Dynamit und Schaf. Allein gegen Computer oder mit bis zu 6 Leuten im Raum
- jeder gegen jeden, zwei Teams oder alle Menschen gegen die Computer; Unterzahl bekommt mehr Leben und lädt schneller
- verrückte Runden: Mondschwere, Meteoritenregen, Nebelsuppe, Orkan, Flummi-Runde, Hühnerhof. Wie oft, stellt man selbst ein
- explosive Hühner, ein UFO, das Türme entführt, Riesen- und Zwergenpilze, eine Discokugel mit Tanzzwang, Kopfgeld auf die Krone
- wer raus ist, spukt weiter: als Geist über dem Hügel schweben, kleine Bomben werfen, den Wind drehen
- nach jeder Runde läuft der beste (oder dümmste) Schuss noch einmal in Zeitlupe, zum Schluss gibt es Spaßpreise
- Leben der Türme einstellbar: wenig (150), normal (300) oder viel (500 Punkte); eine Eisenkugel nimmt 20
- Einladung per Link, der auch in Chats mit Vorschaubild erscheint; auf dem Handy als App auf den Startbildschirm legbar
- 25 Dinge im Zeughaus (vier weitere nur im Advanced Mode), davon vier, mit denen man die Stellung wechselt: Wanderbeine, Sprungfeder, Portalkugel, Erdwall
- 6 Landschaften, Gelände, Grafik, Musik und Geräusche entstehen im Browser

## Als GitHub-Seite veröffentlichen

Es gibt nichts zu bauen. Settings → Pages → „Deploy from a branch" → Branch `main`, Ordner `/docs` → Save. Nach ein bis zwei Minuten steht das Spiel unter `https://<konto>.github.io/donnerhuegel/`.

Mit einem kostenlosen GitHub-Konto geht das nur bei einem öffentlichen Repository, bei privaten braucht es GitHub Pro. Die Seite selbst ist in beiden Fällen für alle erreichbar.

Dort verbinden sich die Geräte direkt miteinander (WebRTC über [PeerJS](https://peerjs.com)). Zum Finden nutzt PeerJS seinen öffentlichen Vermittlungsserver und einen STUN-Server von Google; klappt es nicht direkt, laufen die Daten verschlüsselt über einen Umleitungsserver (TURN) von PeerJS. Diese Dienste sehen dabei die IP-Adressen der Mitspieler, und niemand garantiert, dass sie immer laufen. Kommt in einem Firmen- oder Mobilfunknetz gar keine Verbindung zustande, hilft einer der beiden nächsten Wege.

## Im eigenen WLAN

```bash
node server/local.mjs
```

Braucht nur Node ab Version 18. Der Server zeigt die Adresse für die Handys an; der QR-Code im Raum stimmt auch dann, wenn der Laptop die Seite über `localhost` geöffnet hat.

## Auf Cloudflare

```bash
npx wrangler deploy
```

Liefert die Seite aus und leitet die Räume über ein Durable Object weiter. Funktioniert auch dort, wo keine Direktverbindung möglich ist.

## Steuerung

Feuer halten lädt die Kraft, loslassen schießt. Die Reichweite wächst gleichmäßig: doppelt so lang halten, doppelt so weit. Laden geht auch, während die Kanone noch nachlädt; der Schuss folgt, sobald sie bereit ist.

| | Handy | Laptop | Zu zweit: links | Zu zweit: rechts |
|---|---|---|---|---|
| Zielen | auf dem Bild ziehen, das Rohr zeigt zum Finger; oder beim Feuerhalten nach links und rechts wischen | Maus oder ← → | A D | ← → |
| Feuer (halten) | roter Knopf, weit nach oben ziehen bricht ab | Maustaste, Leertaste, Enter | Leertaste | Enter |
| Waffe | über die Leiste wischen oder antippen | Mausrad, Q E, ↑ ↓, 1–9 | Q E, W S | O P, ↑ ↓ |
| Laufen | ◀ ▶ | A D | Y X | Komma, Punkt |
| Fein zielen | | Umschalt | Umschalt links | Umschalt rechts |
| Kuppel / Flickzeug | antippen | F / R | C / V | K / L |

Im Abenteuer gilt dieselbe Steuerung. Fällt ein Held um, baut er sich in 20 Sekunden wieder auf; steht ein anderer daneben, geht es zweieinhalbmal so schnell. Treffen zwei Helden kurz nacheinander denselben Schurken, macht es Doppelwumms. Erst wenn alle gleichzeitig liegen, geht das Kapitel von vorn los. Welche Kapitel offen sind, merkt sich jeder Browser selbst.

Im Advanced Mode kommt dazu:

| | Handy | Laptop |
|---|---|---|
| Ninja-Seil | Seilknopf halten: hängen, loslassen: fliegen. Kurz tippen hängt dauerhaft an, noch mal tippen lässt los. Der Ring zeigt den Halt | rechte Maustaste zur Maus hin oder C, halten oder tippen wie am Handy |
| Schwingen | ◀ ▶ | A D |
| Seil kürzer, länger | ▲ ▼ | W S |
| Hüpfen am Boden | ▲ | W |
| Zoom | zwei Finger | Mausrad, + − |
| Ausschnitt schieben | zwei Finger | mittlere Maustaste ziehen |
| ganze Welt zeigen | Karte antippen | M oder Karte anklicken |
| Banane, Schaf zünden | noch mal Feuer | noch mal Feuer |

Die Waffe wechselt dort nicht per Mausrad, außer der Zeiger steht über der Waffenleiste. Den eigenen Turm rechnet dort jedes Gerät selbst voraus, das Seil reagiert also auch über weite Verbindungen sofort. Maßgeblich bleibt der Gastgeber; bei schlechtem Empfang gleitet der Turm manchmal ein Stück zurecht. Zu zweit an einer Tastatur gibt es den Advanced Mode nicht.

Alle Tasten lassen sich unter „Einstellungen" (Zahnrad auf der Startseite oder im Pausenmenü) umlegen, je zwei pro Aktion. Dort stehen auch Lautstärke, Musik (ab Werk aus), Ladetempo, Vibration und die Anordnung für Linkshänder. Alles bleibt im Browser gespeichert.

## Aufbau

| Datei in `docs/js` | Aufgabe |
|---|---|
| `terrain.js`, `sim.js` | Gelände und Schlacht, läuft nur beim Gastgeber |
| `welt.js` | die Riesenwelten: Boden, Inseln, Krater, Pakete für Nachzügler |
| `seil.js` | Ninja-Seil, Hüpfen und Fallen, Super-Banane, Granate, Dynamit, Schaf; Zielhilfe fürs Seil, Computer am Seil |
| `vorlauf.js` | rechnet beim Mitspieler den eigenen Turm voraus, damit das Seil ohne Verzögerung reagiert |
| `wirbel.js` | alles Verrückte in der Schlacht: Hühner, UFO, Pilze, Disco, Meteoriten |
| `items.js` | alle Waffen mit Preisen, Schaden und Texten, dazu Sonderregeln und Teams |
| `ai.js`, `match.js` | Computergegner, Runden, Geld, Laden |
| `geschichte.js` | das Abenteuer: Drehbuch, Aufgaben, Wiederaufbau, Doppelwumms, Endgegner |
| `net.js` | Mehrspieler: Direktverbindung, WebSocket oder Claude-Raum |
| `view.js`, `art.js`, `biomes.js`, `audio.js` | Bild und Ton |
| `wirbelbild.js` | zeichnet das Verrückte: Hühner, UFO, Hüte, Disco, Nebel, Orkan, Mond |
| `weltbild.js` | zeichnet die Riesenwelten in Kacheln, dazu Seil, Karte, Zoom und Pfeile am Rand |
| `geschichtebild.js`, `buch.js` | das Abenteuer im Bild: Kostüme, Baustelle, Blitze; Kapitelwahl, Szenen, Sterne |
| `film.js` | filmt die Runde auf jedem Gerät mit und zeigt den Schuss der Runde |
| `ui.js`, `main.js` | Bedienung und Ablauf |
| `tasten.js` | Tastenbelegung: Vorgaben, eigene Tasten, Beschriftung |

Der Gastgeber rechnet, alle anderen bekommen Ereignisse und Schnappschüsse. Schließt der Gastgeber die Seite oder sperrt er länger sein Handy, endet die Partie; am besten eröffnet jemand am Laptop. Fällt jemand anderes aus, übernimmt der Computer den Turm, bis die Person zurück ist.

## Ändern und veröffentlichen

Nach jeder Änderung an Skripten oder Stilen einmal ausführen, sonst schlägt `npm test` fehl:

```bash
npm run version:setzen
```

Das setzt neue Kürzel an die Dateinamen. Ohne sie könnten Leute nach einem Update zehn Minuten lang alte und neue Teile gemischt laden. Jeder Push auf `main` geht danach von selbst auf die GitHub-Seite. Zieht das Spiel auf eine andere Adresse um, gehören die `og:`-Zeilen in `docs/index.html` angepasst.

## Tests

```bash
npm test
```

```bash
npm run test:browser
```

Der Browsertest braucht Playwright und spielt mit einem Laptop und zwei Handys über alle Verbindungswege. Einzelne Teile laufen mit `node tests/browser.test.mjs <teil>`, zum Beispiel `geschichte` oder `riese`; die Liste steht oben in der Datei.

## Fremde Bestandteile

PeerJS (MIT, `docs/js/extern/`), Schriften Shrikhand und Alegreya Sans (SIL Open Font License, eingebettet in `docs/css/fonts.css`).

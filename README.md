# 🌾 Fahrm – Eine Woche auf dem Hof

Ein kleines Handyspiel im Retro-16-Bit-Stil. Du bist Bauer, und jede Spielwoche läuft von Montag bis Sonntag.
Du pflügst, säst, erntest, lieferst das Korn aus und rüstest mit dem Geld deine Maschinen auf.

## Spielen

Online: https://riodrah.github.io/Fahrm/

- **Linke / rechte Bildschirmhälfte halten**: nach links / rechts lenken. Am PC gehen auch die Pfeiltasten oder A / D. Die Leertaste startet, M schaltet den Ton.
- Jeder Feldtag geht bis **21 Uhr**. Ohne Wecker stehst du erst **mittags** auf – mit dem Wecker-Upgrade (4 Stufen) immer früher, auf voller Stufe um **5 Uhr**. Morgens startest du in der Scheune.

| Tag | Was passiert |
|-----|--------------|
| **MO – Pflügen** | Das Feld ist nur Erde voller Steine. Der Pflug hängt schräg hinter dem Trecker und zieht ihn immer wieder nach links oder rechts. Steine mit dem Pflug hinter dem Trecker einsammeln. Kleine Steine geben nichts, mittlere **+1 Saat** und große **+2 Saat**. |
| **DI – Säen** | Der Trecker mit Sämaschine fährt allein über das Feld. **Tippen** sät einen Setzling, und ein runder Bereich wird grün. |
| **MI – Ernten** | Mit dem Mähdrescher ernten und das Korn zu den Hängern links am Feld bringen. Jeder Hänger fasst **300 Korn**. Über Nacht kommen neue Steine aufs Feld. Triffst du einen, qualmt der Motor und der Mähdrescher steht 3 Sekunden still. |
| **DO – Liefern** | Mit dem Trecker und deinen Hängern zur Scheune fahren. Erst geht es über einen Feldweg durch die Wiese mit Bäumen und Hasen, dann über die Landstraße mit Autos und Rehen, zum Schluss durch die Stadt mit vielen Autos und Menschen. Jeder Abschnitt dauert etwa ein Drittel des Tages. Der Trecker darf Menschen und Tiere überfahren, nur die Hänger dürfen nichts berühren. Zu viel Schaden an den Hängern kostet Hänger und deren Korn. |
| **FR – Stroh pressen** | Ein Trecker mit Ballenpresse fährt allein über das abgeerntete Feld und lässt Strohballen fallen. Du fährst den Trecker mit Frontlader, spießt immer einen Ballen auf und bringst ihn zum Ballenhänger links. Jeder Ballen bringt **20 € Bonus**. |
| **SA – Zahltag** | Das angekommene Korn wird zu Geld (**2 Korn = 1 €**). Dazu kommt der Ballen-Bonus vom Freitag. Die Münzen klimpern ins Portemonnaie, und der Kontostand zählt hoch. |
| **SO – Händler** | Upgrades kaufen: Feldgröße, Tempo, Mähwerk, Hänger (bis 5), Korntank, Pflug (breiter pflügen), Saat (Sämaschine und Ballenpresse 1 Reihe breiter), Ballenhänger (+1 Hänger für 4 Ballen), Spurhalter (Pflug zieht weniger), Road Rage (+10 Sachen plattfahren ohne Schaden), Wecker (früher aufstehen). Jedes Upgrade hat 4 Stufen (80 / 160 / 320 / 640 €). „WEITER“ speichert, danach startet „WEITER“ die nächste Woche. |

Am Anfang hast du ein ganz kleines Feld, einen langsamen Mähdrescher, nur so viele Samen, wie die Steine groß sind und nur 1 Hänger.

## Installieren (Handy und PC)

Fahrm ist eine installierbare App (PWA). Nach der Installation hat sie ein eigenes Mähdrescher-Icon und läuft im eigenen Fenster bzw. im Vollbild. Nach dem ersten Start läuft sie auch **offline**.

Diese Seite öffnen: **https://riodrah.github.io/Fahrm/**

- **Android (Chrome):** Im Startbildschirm des Spiels auf **APP INSTALLIEREN** tippen. Alternativ im Chrome-Menü ⋮ auf „App installieren“ tippen.
- **iPhone/iPad (Safari):** Unten auf **Teilen** tippen, dann **„Zum Home-Bildschirm“** wählen.
- **PC (Chrome oder Edge):** Im Startbildschirm des Spiels auf **APP INSTALLIEREN** klicken. Alternativ auf das Installieren-Symbol rechts in der Adressleiste klicken. Danach findest du Fahrm im Startmenü und auf dem Desktop.

### Als Datei herunterladen

Unter [Releases](https://github.com/Riodrah/Fahrm/releases/latest) liegt `Fahrm.zip`. Entpacken und `index.html` doppelklicken. Das Spiel läuft dann ohne Internet im Browser.

## Selbst starten (Entwickler)

Es braucht keinen Build und keine Abhängigkeiten. Einfach `index.html` öffnen oder einen kleinen Webserver im Ordner starten, z. B. `npx serve`.
Die Icons in `icons/` werden mit `node tools/make-icons.js` erzeugt.

## Technik

- Reines HTML5-Canvas + JavaScript, ohne Bibliotheken
- Pixelgrafik: Das Spiel wird in niedriger Auflösung gezeichnet und pixelgenau hochskaliert. Die Fahrzeug-Sprites sind in 32 Richtungen vorgerendert.
- Eigene 5×7-Pixelschrift
- Chiptune-Musik und Soundeffekte werden live mit der Web Audio API erzeugt
- Spielstand im `localStorage`

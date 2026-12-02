# 🌾 Fahrm – Der kleine Mähdrescher

Ein kleines Handyspiel im Retro-16-Bit-Stil: Du steuerst einen winzigen Mähdrescher aus der
Vogelperspektive über ein Weizenfeld, erntest Korn und bringst es zum Anhänger.

## Spielen

Online: https://riodrah.github.io/Fahrm/

- **Linke / rechte Bildschirmhälfte halten** → nach links / rechts lenken
  (am PC: Pfeiltasten oder A / D, Leertaste startet, M schaltet den Ton)
- Morgens um 5 steht der Mähdrescher in der **Scheune**. Tippen öffnet das Tor. Der Tag beginnt, wenn du rausfährst.
- Danach fährt der Mähdrescher von allein vorwärts und erntet alles, was unter das Schneidwerk kommt.
- Wenn der **Tank voll** ist, zeigt ein Pfeil zum **Trecker mit Anhänger** links am Feld. Fahr in den gelben Kreis zum Abladen.
- **Nur abgeladenes Korn zählt.**
- Der Arbeitstag beginnt um **5 Uhr im Morgengrauen**. Die Uhr läuft bis **21 Uhr**. Dann bricht die Nacht herein
  und die Runde ist vorbei (90 Sekunden). In der Dämmerung gehen die Scheinwerfer an.
- **Steine** kosten ein Leben. Nach **3 Steinen** ist der Mähdrescher kaputt und die Runde vorbei. Beim letzten Leben qualmt er schon.
- Wer das ganze Feld vor der Nacht aberntet und abliefert, bekommt einen Zeitbonus.
- Der Rekord wird auf dem Gerät gespeichert.

## Als App aufs Handy installieren

Fahrm ist eine installierbare Web-App (PWA). Sie läuft im Vollbild, im Hochformat und nach dem ersten Start auch offline.

- **Android (Chrome):** https://riodrah.github.io/Fahrm/ öffnen und im Startbildschirm des Spiels auf
  **APP INSTALLIEREN** tippen. Alternativ im Chrome-Menü ⋮ auf „App installieren“ tippen.
- **iPhone/iPad (Safari):** Seite öffnen, unten auf **Teilen** tippen, dann **„Zum Home-Bildschirm“** wählen.

Danach liegt das Mähdrescher-Icon auf dem Home-Bildschirm.

Die Icons in `icons/` werden mit `node tools/make-icons.js` erzeugt.

## Starten

Es braucht keinen Build und keine Abhängigkeiten. Einfach `index.html` im Browser öffnen
oder einen kleinen Webserver im Ordner starten:

```
python -m http.server 8000
```

Danach `http://localhost:8000` aufrufen. Am Handy lässt sich das Spiel über GitHub Pages
spielen und mit „Zum Startbildschirm hinzufügen“ wie eine App installieren.

## Technik

- Reines HTML5-Canvas + JavaScript, ohne Bibliotheken
- Pixelgrafik: Das Spiel wird in niedriger Auflösung gezeichnet und pixelgenau hochskaliert,
  der Mähdrescher-Sprite ist in 32 Richtungen vorgerendert
- Eigene 5×7-Pixelschrift
- Chiptune-Musik und Soundeffekte werden live mit der Web Audio API erzeugt

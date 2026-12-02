# 🌾 Fahrm – Der kleine Mähdrescher

Ein kleines Handyspiel im Retro-16-Bit-Stil: Du steuerst einen winzigen Mähdrescher aus der
Vogelperspektive über ein Weizenfeld, erntest Korn und bringst es zum Anhänger.

## Spielen

- **Linke / rechte Bildschirmhälfte halten** → nach links / rechts lenken
  (am PC: Pfeiltasten oder A / D, Leertaste startet, M schaltet den Ton)
- Der Mähdrescher fährt von allein vorwärts und erntet alles, was unter das Schneidwerk kommt.
- Wenn der **Tank voll** ist, zeigt ein Pfeil zum nächsten **Anhänger**. Fahr in den gelben Kreis zum Abladen.
- **Nur abgeladenes Korn zählt.**
- **Steine** kosten 5 Sekunden.
- Eine Runde dauert 90 Sekunden. Der Rekord wird auf dem Gerät gespeichert.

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

# Credits – 3D-Welt „Wahlkampf“

Die 3D-Welt wird vollständig prozedural (Code-Geometrie, Three.js) erzeugt. Es werden **keine**
externen 3D-Modelle, Texturen, HDRI-Karten oder Laufzeit-Requests an fremde Server verwendet.
Der Bundestag ist lediglich stilisiert inspiriert (Kuppel, Säulenportal, Halbrund) – kein exakter
Nachbau, kein Bundesadler/Bundeswappen.

## Schriften für die 3D-Beschilderung (lokal gebündelt, keine Google-Fonts-Requests)

Die Schilder in der 3D-Welt nutzen `<Text>` (drei/troika-three-text) mit lokal ausgelieferten
TrueType-Dateien. (WOFF2-Variantschriften werden von troika-three-text in dieser Version nicht
zuverlässig geparst, daher lokale TTF-Dateien.)

| Datei | Schrift | Lizenz |
|---|---|---|
| `fonts/DejaVuSans-Bold.ttf` | DejaVu Sans Bold | DejaVu Fonts License (freie Software, auf Bitstream Vera License basierend) |
| `fonts/DejaVuSerif-Bold.ttf` | DejaVu Serif Bold | DejaVu Fonts License (freie Software, auf Bitstream Vera License basierend) |

Kopiert aus der lokalen DejaVu-Installation (`dejavu-fonts-2.37`). Die UI-Schriften der Seite
(Inter, Fraunces, Press Start 2P) kommen weiterhin über `@fontsource` aus dem App-Bundle.

## Plenarsaal (`features/plenary3d`)

Der gemeinsame Plenarsaal für Tour-Welt und Showdown („features/plenary3d/**“) ist vollständig
prozedural aus Three.js-Geometrie aufgebaut. Es werden keine externen Modelle, Texturen oder
Assets geladen; alle Materialfarben und kleinen Canvas-Texturen (Himmel, Anzeigetafel) entstehen
zur Laufzeit im Code. Eine Dateiablage unter `assets/3d/plenary/` ist daher nicht erforderlich.

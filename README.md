# Koperta Studio

Program do projektowania koronkowych kopert drukowanych w 3D na tiulu. Działa na telefonie i komputerze, także bez internetu.

**Uruchom:** https://kasowski94-spec.github.io/koperta-studio/

Instalacja: Android i Windows (Chrome, Edge): menu ⋮ → „Zainstaluj aplikację”. iPhone (Safari): Udostępnij → „Do ekranu początkowego”. Aktualizuje się sam.

## Co potrafi
- 17 stylów (w tym kolekcja Zielnik: 8 kompozycji roślinnych), kreator z nastroju, propozycje, mikser, krzyżowanie, napisy, ozdoby, podgląd składania 3D
- 10 rozmiarów kopert, stoły drukarek od 180 do 350 mm (domyślnie Creality K1C), jeden lub dwa kolory
- prompt do Nano Banana z ankiety i pusty szablon koperty
- biblioteka z grafik: obrys wykrywa się sam; przycisk „Odśwież” pobiera nowe z folderu na Dysku Google
- zakład boków i dołu 5 mm, linie rysunków łączone na szwach złożonej koperty
- pełne plamy same zamieniają się w kontur; miejsca do otwarcia można też zaznaczyć palcem na podglądzie
- automatyczne dopasowanie grubości i gęstości aż do czystej kontroli, powiększanie podglądu
- eksport 3MF z pauzą na tiul, STL, SVG, PNG, JSON; kontrola geometrii i G-code

Projekty zostają na Twoim urządzeniu. Program nie ma serwera ani statystyk.

## Dla programisty
```
npm install
node build.mjs          # wynik: dist/pwa
cp -r dist/pwa/. docs/  # GitHub Pages publikuje katalog docs
node test/sizes.mjs     # każdy rozmiar w każdym stylu; CZESC=0/4 liczy ćwiartkę
node test/auto.mjs 24   # losowe trudne projekty: po dopasowaniu bez uwag
```
Przy wydaniu podnieś `version` w `package.json`.

## Licencje
Kod i wzory: wszystkie prawa zastrzeżone. Biblioteki: manifold-3d (Apache-2.0), three.js, opentype.js, fflate, esbuild (MIT). Fonty Cormorant Garamond, Great Vibes, Poiret One: SIL OFL, pliki `assets/OFL-*.txt`.

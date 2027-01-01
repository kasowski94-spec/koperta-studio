# Druk na tiulu - Creality K1C (z G-code użytkownika, OrcaSlicer 2.5.5)

| Parametr | Wartość |
|---|---|
| Dysza / filament | 0,4 / CR-PETG |
| Warstwy | 0,2 + 0,16 (koperta 4 warstwy = 0,68; rozety do 1,64) |
| Dysza / stół | 250 / 70, teksturowane PEI |
| Przepływ | 0,95 |
| Ściany | 2, classic |
| Prędkości | 1. warstwa 60; dalej ok. 200 |
| Pauza | `PAUSE` po 1. warstwie (przed warstwą 0,36) - zapisana w pliku 3MF |

## Kroki
1. OrcaSlicer: otwórz 3MF jako **projekt** ("Open as project"), nie "tylko geometria" - inaczej pauza i profil się nie wczytają. Nie skaluj i nie obracaj.
2. Potnij i sprawdź na suwaku warstw znacznik pauzy przy 0,36. Profil w pliku to ustawienia użytkownika z jego G-code.
3. Druk 1. warstwy, pauza. Połóż naciągnięty tiul na całym wydruku. Klipsy/magnesy tylko poza polem 210x210 - dysza jedzie nisko nad wydrukiem.
4. Wznów. Po druku zdejmij, przytnij tiul przy zewnętrznej ramce; w szczelinach-zawiasach tiul zostaje.
5. Magnes i blaszkę wklej po druku (neodym do 80 °C; nie zatapiać w druku). Gniazda otwierają się na stronę wewnętrzną. Magnes: klapka górna; blaszka: klapka dolna. Kolejność składania: boki, dół, góra.
6. Magnesy trzymaj z dala od małych dzieci; sprawdzaj, czy klej nie puścił.

Opcja do przetestowania (nie sprawdzona): warstwa 3 ok. 50 mm/s dla lepszego wtopienia w tiul.

## Kolory
- `_1kolor`: zwykły druk jednym filamentem.
- `_2kolory`: oba kolory leżą w tych samych warstwach, więc potrzebny jest moduł wielofilamentowy (CFS). Po otwarciu 3MF dodaj drugi filament i przypisz go częściom `kolor1_koronka` i `kolor2_akcent`; po pocięciu sprawdź pauzę.

## Magnesy
- płytka neodymowa 8x4x1 N38 (udźwig katalogowy ok. 0,3 kg), blaszka: samoprzylepny krążek metalowy fi 10.
- W kopercie trzyma słabiej niż katalogowo (szczelina z warstw i tiulu).

## Po pocięciu
Wgraj G-code w zakładce Kontrola, zanim uruchomisz druk.

// Pomysly na rozbudowe: gotowe propozycje i szablon.
export const READY = [
  { tytul: 'Rama do naciągania tiulu', problem: 'Tiul trzeba równo naciągnąć na pauzie.', dzialanie: 'Program dodaje osobny plik z ramką i klipsami dopasowanymi do stołu drukarki.', priorytet: 'sredni' },
  { tytul: 'Dziennik wydruków', problem: 'Po czasie nie pamiętam, które ustawienia wyszły najlepiej.', dzialanie: 'Do projektu dopisuję zdjęcie, ocenę, filament i uwagi. Program podpowiada grubość linii na podstawie udanych wydruków.', priorytet: 'wysoki' },
  { tytul: 'Link dla klienta', problem: 'Klient chce sam wybrać wzór i wpisać imiona.', dzialanie: 'Prosta strona: katalog, imiona, kolory, podgląd 3D i przycisk „Wyślij zamówienie”.', priorytet: 'wysoki' },
  { tytul: 'Lista gości z arkusza', problem: 'Przy stu gościach wpisywanie imion trwa długo.', dzialanie: 'Import pliku CSV z arkusza i seria podzielona na paczki.', priorytet: 'sredni' },
  { tytul: 'Wkładka do druku', problem: 'Karta w środku powinna pasować do koperty.', dzialanie: 'Program tworzy PDF z kartą w tym samym stylu i dokładnym rozmiarze.', priorytet: 'sredni' },
  { tytul: 'Katalog PDF', problem: 'Chcę pokazać klientom wszystkie wzory naraz.', dzialanie: 'Z wybranych wzorów biblioteki powstaje katalog z nazwami, rozmiarami i cenami.', priorytet: 'sredni' },
  { tytul: 'Otwieranie w slicerze jednym przyciskiem', problem: 'Plik trzeba pobrać i kliknąć.', dzialanie: 'Mały dodatek na Windows otwiera 3MF od razu w OrcaSlicer albo Creality Print.', priorytet: 'niski' },
  { tytul: 'Inne kształty', problem: 'Nie wszystko jest kopertą.', dzialanie: 'Woreczek, pudełko na obrączki, zawieszka i obrączka na serwetkę z tych samych wzorów.', priorytet: 'niski' },
];
export const STATUS = { nowy: 'Nowy', plan: 'W planie', zrobione: 'Zrobione' };
export const PRIO = { wysoki: 'Wysoki', sredni: 'Średni', niski: 'Niski' };
export const FIELDS = [
  ['tytul', 'Tytuł', 'Krótko, np. „Wkładka w tym samym stylu”'],
  ['problem', 'Co teraz przeszkadza lub czego brakuje?', 'Np. klient pyta o kartę do środka, a muszę robić ją osobno'],
  ['dzialanie', 'Jak to ma działać krok po kroku?', 'Np. 1. wybieram projekt 2. klikam „Wkładka” 3. dostaję PDF'],
  ['przyklad', 'Przykład (jeden konkretny przypadek)', 'Np. ślub 12 czerwca, 60 sztuk, koperta C6'],
  ['gotowe', 'Po czym poznam, że jest gotowe?', 'Np. wydruk pasuje do koperty bez docinania'],
];
export const toText = (i, ver) => [`# Pomysł na rozbudowę Koperta Studio: ${i.tytul}`, '', `Wersja programu: ${ver}`, `Priorytet: ${PRIO[i.priorytet] || 'Średni'}`, `Gdzie: ${i.gdzie || 'telefon i komputer'}`, '', ...FIELDS.slice(1).filter(([k]) => i[k]).flatMap(([k, t]) => [`## ${t}`, i[k], ''])].join('\n');

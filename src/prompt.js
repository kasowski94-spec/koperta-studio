// Prompty do Nano Banana i pusty szablon koperty.
import { geom, GAP, ROZ, bedOf } from './format.js';
import { template } from './outline.js';

export const VISIONS = [
  { k: 'wiktorianska', nazwa: 'Wiktoriańska koronka', opis: 'medaliony, festony, drobne listki', motyw: 'antyczna koronka wiktoriańska: owalny medalion z pikotkami w środku, festony i girlandy drobnych listków, brzegi wykończone ząbkiem jak w koronce klockowej', pal: 2 },
  { k: 'witraz', nazwa: 'Secesyjny witraż', opis: 'kwiaty prowadzone grubą linią', motyw: 'secesyjny witraż: wysokie kwiaty i falujące łodygi prowadzone płynną, wyraźną linią, a między liniami czyste, puste pola jak szkło', pal: 4 },
  { k: 'lilie', nazwa: 'Staw z liliami', opis: 'lilie wodne, kręgi, ważka', motyw: 'staw z liliami wodnymi: konturowe liście z żyłkami, kwiaty lilii, koncentryczne kręgi na wodzie i jedna ważka', pal: 3 },
  { k: 'labedzie', nazwa: 'Łabędzie i balet', opis: 'pióra, wstążki, lekkość', motyw: 'para łabędzi zbudowana z lekkich linii piór, wstążki baletek płynące wokół i tworzące ramkę', pal: 9 },
  { k: 'kokardy', nazwa: 'Kokardy coquette', opis: 'rytm małych kokardek', motyw: 'duża miękka kokarda ze wstążkami w środku, a wokół regularny rytm małych kokardek, serduszek i pereł', pal: 9 },
  { k: 'herb', nazwa: 'Herb z miejscem na monogram', opis: 'tarcza, laur, wstęga', motyw: 'elegancki herb: pusta ozdobna tarcza na inicjały, po bokach gałązki laurowe, pod spodem pusta wstęga', pal: 6 },
  { k: 'riwiera', nazwa: 'Włoskie wybrzeże', opis: 'cytryny, majolika, muszle', motyw: 'włoskie wybrzeże: gałęzie cytryn z liśćmi, rozety inspirowane płytkami majoliki, muszle i fale na dolnej klapce', pal: 3 },
  { k: 'pastoralna', nazwa: 'Pastoralna', opis: 'altana, ptaki, gałęzie', motyw: 'sielski ogród konturem: mała altana, ptaki na kwitnących gałęziach, łuki zieleni', pal: 5 },
  { k: 'herbarium', nazwa: 'Polne herbarium', opis: 'dzikie kwiaty, kłosy, trawy', motyw: 'polne zielnikowe rośliny: dzikie kwiaty, kłosy i trawy ułożone jak zasuszone okazy, lekkie i swobodne', pal: 5 },
  { k: 'gotyk', nazwa: 'Gotycka rozeta', opis: 'ostrołuki, maswerki', motyw: 'romantyczny gotyk: ostrołukowe okna, maswerki i duża okrągła rozeta okienna w środku', pal: 1 },
  { k: 'artdeco', nazwa: 'Art déco wachlarze', opis: 'wachlarze, schodkowe łuki', motyw: 'art déco: promieniste wachlarze, schodkowe łuki i słońce z pojedynczych, wyraźnych linii', pal: 0 },
  { k: 'wycinanka', nazwa: 'Wycinanka na nowo', opis: 'drzewko życia, koguty, kwiaty', motyw: 'współczesna interpretacja polskiej wycinanki: symetryczne drzewko życia, dwa koguty i kwiaty, wszystko ażurowym konturem', pal: 8 },
];
export const MOOD_TEXT = {
  elegancki: 'eleganckie, spokojne, uporządkowane', romantyczny: 'romantyczne, miękkie, czułe', magiczny: 'magiczne, nocne, baśniowe',
  nowoczesny: 'nowoczesne, odważne, oszczędne', ludowy: 'ludowe, rękodzielnicze, ciepłe', radosny: 'radosne, lekkie, zabawne',
};
const OCC_MOTIF = { slub: 'obrączki, kwiaty, splecione gałązki', komunia: 'kłosy, kielich, delikatne promienie', urodziny: 'balony, wstążki, konfetti z małych figur', swieta: 'gałązki świerku, gwiazdy, płatki śniegu', sylwester: 'fajerwerki, zegar, iskry', voucher: 'ozdobne rozety i wstęgi', pieniadze: 'koniczyny, gałązki na szczęście, monety konturem', bizuteria: 'brylanty, perły, drobne łańcuszki' };
const DENS = { lekka: 'lekka i przewiewna, dużo powietrza, ale bez dużych pustych miejsc', srednia: 'równa, średnia', gesta: 'bogata i gęsta, z wyraźnymi przerwami między liniami' };
const SYM = { lustro: 'pełna symetria lustrzana w poziomie', swobodna: 'swobodny, nieregularny układ z zachowaną równowagą' };
const EDGE = { auto: '', zabek: 'Brzegi klapek wykończone drobnym ząbkiem wewnątrz ramki.', fala: 'Przy ramce klapek rytm miękkich fal.', perly: 'Przy ramce klapek rząd małych pierścieni.' };
export const ASK = {
  dens: [['lekka', 'Lekka'], ['srednia', 'Średnia'], ['gesta', 'Gęsta']],
  sym: [['lustro', 'Symetria'], ['swobodna', 'Swobodnie']],
  edge: [['auto', 'Jak pasuje'], ['zabek', 'Ząbek'], ['fala', 'Fala'], ['perly', 'Pierścienie']],
};
const pc = (v) => Math.round(v * 100);
const ratio = (W, H) => { const r = W / H; let best = [9, '']; for (let b = 1; b <= 9; b++) { const a = Math.round(r * b), e = Math.abs(a / b - r) + b * 0.004; if (a && e < best[0]) best = [e, `${a}:${b}`]; } return best[1]; };

export function makePrompt({ size, bed, occasion, mood, vision, motyw, unikaj, dens = 'srednia', sym = 'lustro', edge = 'auto' }) {
  const g = geom(size, bed), { W, H, dol } = size, v = VISIONS.find((x) => x.k === vision);
  const main = [motyw?.trim(), v?.motyw].filter(Boolean).join('; ') || OCC_MOTIF[occasion.k];
  const extra = (v || motyw) && occasion.k && OCC_MOTIF[occasion.k] && !v ? '' : v ? `\nDROBNE AKCENTY OKAZJI (dyskretnie): ${OCC_MOTIF[occasion.k]}` : '';
  return `Załączony obraz to pusty szablon rozłożonej koperty. Zachowaj dokładnie jego obrys, proporcje i położenie wszystkich części. Wypełnij go jednym oryginalnym, świeżym wzorem koronki.

OKAZJA: ${occasion.nazwa}
NASTRÓJ: ${MOOD_TEXT[mood] || mood}
MOTYW GŁÓWNY: ${main}${extra}
GĘSTOŚĆ: ${DENS[dens]}
UKŁAD WZORU: ${SYM[sym]}${unikaj?.trim() ? `\nUNIKAJ: ${unikaj.trim()}` : ''}

UKŁAD CZĘŚCI (taki jak w szablonie):
- Środek: poziomy prostokąt o proporcji ${ratio(W, H)}, ustawiony prosto.
- Klapka górna: spiczasta, wysokość około ${pc((g.T - g.hinge) / H)}% wysokości prostokąta.
- Klapka dolna: trapez, wysokość około ${pc(dol / H)}% wysokości prostokąta.
- Klapki lewa i prawa: skierowane na zewnątrz, głębokość około ${pc(g.side / W)}% szerokości prostokąta.
- Wąska biała szczelina między prostokątem a każdą klapką. Całość widoczna, z białym marginesem wokół.

WYGLĄD:
- Czysto czarna koronka (#000000) na czysto białym tle (#FFFFFF). Tylko te dwa kolory.
- Całkowicie płaska grafika wektorowa widziana prosto z góry: bez cieni, gradientów, faktur, papieru, tkaniny, perspektywy, mockupu, rąk i rekwizytów.

ZASADY KORONKI (pod druk 3D):
- Wyraźne, czyste linie o grubości co najmniej ${(1.05 / W * 100).toFixed(1).replace('.', ',')}% szerokości prostokąta, przerwy między liniami nie węższe.
- Bez włosowatych linii, kropkowania, szrafury, kratki i siatki w tle oraz bez dużych czarnych plam.
- Równomierny wzór bez dużych pustych miejsc.
- Każda klapka i prostokąt mają mocną podwójną ramkę.${EDGE[edge] ? '\n- ' + EDGE[edge] : ''}

KOMPOZYCJA:
- Jeden wyraźny motyw główny w środku, wokół niego rytm i powtórzenie.
- Wszystkie cztery klapki kontynuują ten sam styl pełnym wzorem, bez pojedynczych samotnych elementów.
- Po złożeniu klapka dolna i boczne stykają się skośnymi krawędziami: łodygi i gałązki dochodzą tam do ramki, żeby rysunek przechodził z klapki na klapkę.
- W miejscach kółek z szablonu (czubek klapki górnej i klapka dolna) małe okrągłe rozety.
- Bez tekstu, liter, logo i znaków wodnych.

Nie kopiuj istniejących projektów, marek ani postaci.`;
}

// pusty szablon 5:4, widok z zewnatrz
export function templateCanvas(d, width = 2000) {
  const size = d.size, g = geom(size, bedOf(d)), t = template(size, g), h = Math.round(width * 0.8), low = g.hinge + size.dol;
  const k = Math.min(width * 0.94 / (2 * g.s), h * 0.94 / (g.T + low)), cv = document.createElement('canvas');
  cv.width = width; cv.height = h;
  const c = cv.getContext('2d'), P = ([x, y]) => [width / 2 + x * k, h / 2 + ((g.T - low) / 2 - y) * k];
  c.fillStyle = '#fff'; c.fillRect(0, 0, width, h);
  c.strokeStyle = '#000'; c.lineWidth = Math.max(3, 1.3 * k); c.lineJoin = 'round';
  for (const poly of Object.values(t)) { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(...P(p)) : c.moveTo(...P(p)))); c.closePath(); c.stroke(); }
  c.lineWidth = Math.max(2, 0.8 * k);
  for (const y of [g.T - g.off, -(g.hinge + size.H - (g.T - g.off - g.hinge))]) { c.beginPath(); c.arc(...P([0, y]), (ROZ + 3) * k, 0, 7); c.stroke(); }
  return cv;
}

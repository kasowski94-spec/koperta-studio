// Rozmiary kopert, stoly drukarek i wspolna geometria ukladu (mm).
export const MARGIN = 5, GAP = 3.5, ROZ = 6.8; // margines stolu, szczelina zawiasu, promien gniazda z rozeta
export const BEDS = {
  k1c: { nazwa: 'Creality K1C', x: 220, y: 220, pauza: 'PAUSE', profil: true },
  b180: { nazwa: 'Bambu A1 mini', x: 180, y: 180, pauza: 'M400 U1' },
  b220: { nazwa: 'Inna 220×220 (K1, Ender-3)', x: 220, y: 220, pauza: 'PAUSE' },
  b235: { nazwa: 'Inna 235×235', x: 235, y: 235, pauza: 'PAUSE' },
  b250: { nazwa: 'Prusa MK4 / MK3', x: 250, y: 210, pauza: 'M601' },
  b256: { nazwa: 'Bambu A1 / P1 / X1', x: 256, y: 256, pauza: 'M400 U1' },
  b300: { nazwa: 'Creality K1 Max', x: 300, y: 300, pauza: 'PAUSE' },
  b350: { nazwa: 'Creality K2 Plus', x: 350, y: 350, pauza: 'PAUSE' },
  wlasny: { nazwa: 'Własny wymiar', x: 220, y: 220, pauza: 'PAUSE' },
};
export const DEFAULT_BED = { k: 'k1c', x: 220, y: 220 };
export const SIZES = [
  { k: 'std', nazwa: 'Standard Koperta Studio', W: 178, H: 102, opis: 'zaproszenie do 165×89' },
  { k: 'c6', nazwa: 'C6 (kartka A6)', W: 162, H: 114, opis: 'kartka A6, czyli 148×105' },
  { k: 'banknot', nazwa: 'Na pieniądze', W: 162, H: 88, opis: 'banknoty do 150×75' },
  { k: 'karta', nazwa: 'Karta podarunkowa', W: 108, H: 74, opis: 'karta 86×54' },
  { k: 'c7', nazwa: 'C7 (bilecik A7)', W: 114, H: 81, opis: 'bilecik A7, czyli 105×74' },
  { k: 'kw120', nazwa: 'Kwadrat 120', W: 120, H: 120, opis: 'kartka do 108×108' },
  { k: 'kw140', nazwa: 'Kwadrat 140', W: 140, H: 140, opis: 'kartka do 128×128' },
  { k: 'b6', nazwa: 'B6', W: 176, H: 125, opis: 'kartka do 163×112' },
  { k: 'dl', nazwa: 'DL (podłużna)', W: 220, H: 110, opis: 'A4 złożone na trzy' },
  { k: 'c5', nazwa: 'C5 (kartka A5)', W: 229, H: 162, opis: 'kartka A5, czyli 210×148' },
];
export const ZAKLAD = 5; // o tyle mm klapki boczne wchodza pod dolna, mierzone w poprzek skosu
export const bedOf = (d) => d.bed || DEFAULT_BED;
// polprzekatna kwadratu (obroconego o 45 stopni) mieszczacego sie na stole
export const bedS = (bed) => (Math.min(bed.x, bed.y) / 2 - MARGIN) * Math.SQRT2;
// najmniejszy romb, w ktorym klapki jeszcze sie zamykaja
export const needS = (W, H) => Math.max((W + H) / 2, H + 21.5);
export const needBed = (W, H) => Math.ceil(needS(W, H) * Math.SQRT2 + 2 * MARGIN);
export const fits = (W, H, bed) => needS(W, H) <= bedS(bed) + 1e-6;

// uklad klapek: s = polprzekatna rombu, hinge = zawias gornej klapki, T = czubek gornej klapki
export function geom(size, bed = DEFAULT_BED) {
  const { W, H, G } = size, ideal = Math.max(1.06066 * (W + H) / 2, H + 23);
  const s = Math.min(bedS(bed), ideal), hinge = H / 2 + G;
  const T = Math.min(s, hinge + H - 8), sh = Math.max(0, s - W / 2 - hinge);
  const half = Math.min(W / 2, s - hinge);
  // odleglosc srodka zapiecia od czubka: kolo o promieniu rr+4,6 wpisane w kat czubka
  const a = Math.atan2(half, T - hinge - sh), off = (ROZ + 4.6) / Math.sin(a);
  // Boki i dol: skosy 45 stopni. Dolna klapka ma przy zawiasie prosty odcinek sb, boczne ss; suma daje staly zaklad.
  // Kwadratowe koperty potrzebuja wyzszej klapki dolnej (blaszka), wiec tam sb rosnie kosztem bokow.
  const v = ZAKLAD * Math.SQRT2, room = Math.max(0, bedS(bed) - W / 2 - hinge), low = H - (T - off - hinge) + ROZ + 10.5;
  const sb = Math.min(room, Math.max(v / 2, low - W / 2)), ss = Math.min(room, v - sb);
  const reach = W / 2 + sb, side = Math.min(H / 2 + ss, W / 2 - 3); // zasieg skosu dolu, glebokosc bokow
  return { s, hinge, T, sh, half, off, sb, ss, reach, side, zaklad: (sb + ss) / Math.SQRT2 };
}
// najwieksza klapka dolna: gorna krawedz zostaje szeroka na co najmniej 18 mm
export const maxDol = (W, H, bed) => Math.min(H - 6, geom({ W, H, G: GAP }, bed).reach - 9);
// klapka dolna siega tak daleko, zeby czubek gornej mial sie czego trzymac
export function autoDol(W, H, bed = DEFAULT_BED) {
  const g = geom({ W, H, G: GAP }, bed), dd = H - (g.T - g.off - g.hinge);
  const max = maxDol(W, H, bed), min = dd + ROZ + 1.5;
  return Math.round(Math.min(max, Math.max(min, 0.54 * H)) * 2) / 2;
}
// najwieksza koperta o podanych proporcjach na tym stole
export function maxSize(bed, ratio = 178 / 102) {
  const full = 2 * (bedS(bed) - GAP - ZAKLAD / Math.SQRT2) / (ratio + 1); // przy tej wysokosci miesci sie jeszcze pelny zaklad
  const k = Math.min(bedS(bed) / (1.06066 * (ratio + 1) / 2), bedS(bed) / (1 + 23 / 100)), H = Math.floor(bedS(bed) / Math.max(1.06066 * (ratio + 1) / 2, 1 + 23 / k, bedS(bed) / full));
  return { W: Math.floor(H * ratio), H };
}

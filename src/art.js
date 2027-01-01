import { geom } from './format.js';
// Wzor z obrazka: kontury w ukladzie (u,v) kazdego panelu, dzieki temu dzialaja przy kazdym rozmiarze koperty.
// Widok = rozlozona koperta od zewnatrz; wydruk = lustro w poziomie. Panel 'prawa' (wydruk) lezy w widoku po lewej.
export const ART_BOX = { srodek: [-1, 1, -1, 1], gora: [-1, 1, 0, 1], dol: [-1, 1, 0, 1], lewa: [-1, 1, 0, 1], prawa: [-1, 1, 0, 1] };
export function artToView(name, size, u, v, g = geom(size)) {
  const { W, H, G, dol } = size, { s, T } = g;
  if (name === 'srodek') return [u * W / 2, v * H / 2];
  if (name === 'gora') return [u * W / 2, H / 2 + G + v * (T - H / 2 - G)];
  if (name === 'dol') return [u * W / 2, -(H / 2 + G) - v * dol];
  const x = W / 2 + G + v * (s - W / 2 - G);
  return [name === 'prawa' ? -x : x, u * H / 2];
}
export const artToPrint = (name, size, u, v, g) => { const p = artToView(name, size, u, v, g); return [-p[0], p[1]]; };

// Folder na Dysku Google udostepniony linkiem; wystarcza klucz API, bez logowania.
const API = 'https://www.googleapis.com/drive/v3/files';
export function folderId(link) {
  const s = (link || '').trim(), m = s.match(/folders\/([\w-]{15,})/) || s.match(/[?&]id=([\w-]{15,})/) || s.match(/^([\w-]{15,})$/);
  return m ? m[1] : '';
}
async function check(r) {
  if (r.ok) return r;
  let msg = '', reason = '';
  try { const e = (await r.json()).error; msg = e.message; reason = e.errors?.[0]?.reason || e.status || ''; } catch (e) { /* brak opisu */ }
  if (/API key not valid|API_KEY_INVALID/i.test(msg)) throw new Error('Klucz API jest nieprawidłowy. Skopiuj go jeszcze raz w Opcjach.');
  if (/has not been used|disabled|accessNotConfigured/i.test(msg + reason)) throw new Error('W projekcie Google nie włączono Google Drive API.');
  if (/referer|referrer/i.test(msg)) throw new Error('Klucz API nie pozwala na ten adres strony. Popraw ograniczenia klucza.');
  if (r.status === 404) throw new Error('Nie widzę folderu. Ustaw udostępnianie: każda osoba mająca link, przeglądający.');
  if (r.status === 403 || r.status === 429) throw new Error('Google chwilowo odmawia pobierania. Spróbuj za kilka minut.');
  throw new Error(msg || `Błąd Dysku Google (${r.status})`);
}
const ask = async (url) => { let r; try { r = await fetch(url); } catch (e) { throw new Error(navigator.onLine ? 'Nie udało się połączyć z Dyskiem Google.' : 'Brak internetu. Odśwież, gdy będzie połączenie.'); } return check(r); };
async function listOne(id, key) {
  const out = [];
  let page = '';
  do {
    const p = new URLSearchParams({ q: `'${id}' in parents and trashed=false`, fields: 'nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime,size)', pageSize: '500', orderBy: 'name', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', key });
    if (page) p.set('pageToken', page);
    const r = await (await ask(`${API}?${p}`)).json();
    out.push(...(r.files || []));
    page = r.nextPageToken || '';
  } while (page);
  return out;
}
// pliki z folderu i z jego podfolderow (jeden poziom); nazwa podfolderu = kolekcja
export async function listFolder(link, key) {
  const id = folderId(link);
  if (!id) throw new Error('Wklej w Opcjach link do folderu na Dysku Google.');
  if (!key) throw new Error('Wklej w Opcjach klucz API Google.');
  await ask(`${API}/${id}?${new URLSearchParams({ fields: 'id,name,mimeType', supportsAllDrives: 'true', key })}`);
  const top = await listOne(id, key), res = top.filter((f) => /^image\//.test(f.mimeType)).map((f) => ({ ...f, folder: '' }));
  for (const d of top.filter((f) => f.mimeType === 'application/vnd.google-apps.folder').slice(0, 40)) res.push(...(await listOne(d.id, key)).filter((f) => /^image\//.test(f.mimeType)).map((f) => ({ ...f, folder: d.name })));
  return res;
}
export async function download(file, key) {
  const r = await ask(`${API}/${file.id}?${new URLSearchParams({ alt: 'media', supportsAllDrives: 'true', key })}`);
  return new Uint8Array(await r.arrayBuffer());
}
export const hashOf = (f) => f.md5Checksum || f.modifiedTime || '';

/**
 * Správa areálů a budov – Pražské služby
 * Google Apps Script, vázaný na tabulku (Rozšíření → Apps Script).
 * Data: listy app_* v této tabulce. Fotky: složka na Disku. Přihlášení: účet Google v doméně psas.cz.
 */
const DOMAIN = '@psas.cz';
const AUDIT = ['createdBy', 'updatedBy', 'updatedAt'];
const TABLES = {
  areas: ['id', 'name', 'short', 'street', 'center', 'phone', 'email', 'gps', 'note'],
  buildings: ['id', 'area', 'name', 'number', 'center', 'gps', 'floorsCount', 'condition', 'manager', 'phone', 'docs', 'note'],
  floors: ['id', 'building', 'area', 'code', 'desc', 'access'],
  equipment: ['id', 'area', 'building', 'floor', 'inv', 'name', 'category', 'sub', 'maker', 'model', 'serial', 'year', 'status', 'place', 'checkDate', 'checkDue', 'owner', 'note', 'photos'],
  defects: ['id', 'kind', 'area', 'building', 'equipment', 'title', 'desc', 'damage', 'repairType', 'repairDue', 'inspectionDate', 'report', 'severity', 'status', 'created', 'resolved', 'reporter', 'gps', 'photos'],
};
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

/* ---------- vstupní bod ---------- */
function doGet() {
  const email = currentUser_();
  if (!email) {
    return HtmlService.createHtmlOutput('<p style="font:16px sans-serif;padding:24px">Přístup mají jen zaměstnanci s účtem ' + DOMAIN + '. Přihlaste se firemním účtem Google.</p>');
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Správa budov PS')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Správa budov')
    .addItem('Inicializovat data', 'inicializace')
    .addItem('Nastavit správce…', 'nastavSpravce')
    .addToUi();
}

/* ---------- oprávnění ---------- */
function currentUser_() {
  const e = (Session.getActiveUser().getEmail() || '').toLowerCase();
  return e.endsWith(DOMAIN) ? e : '';
}
function requireUser_() {
  const e = currentUser_();
  if (!e) throw new Error('Nemáte oprávnění (vyžadován účet ' + DOMAIN + ').');
  return e;
}
function admins_() {
  return (PropertiesService.getScriptProperties().getProperty('ADMINS') || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
}
const isAdmin_ = e => admins_().indexOf(e) >= 0;

/* ---------- pomocné: listy ---------- */
const sheetName_ = t => 'app_' + t;
const cols_ = t => TABLES[t].concat(AUDIT);
function checkTable_(t) { if (!Object.prototype.hasOwnProperty.call(TABLES, t)) throw new Error('Neznámá tabulka'); }

function sheet_(t) {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(sheetName_(t));
  if (!sh) {
    sh = ss.insertSheet(sheetName_(t));
    const c = cols_(t);
    sh.getRange(1, 1, 1, c.length).setValues([c]).setFontWeight('bold');
    sh.getRange(2, 1, sh.getMaxRows() - 1, c.length).setNumberFormat('@'); // text: zachová nuly, nevyhodnocuje vzorce
    sh.setFrozenRows(1);
  }
  return sh;
}

function ensureRows_(sh, lastNeeded) { // list má pevný počet řádků – před zápisem za jeho konec je nutné přidat další
  const max = sh.getMaxRows();
  if (lastNeeded > max) sh.insertRowsAfter(max, Math.max(lastNeeded - max, 200));
}

function cellOut_(c, v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Prague', 'yyyy-MM-dd');
  v = v == null ? '' : String(v);
  if (c === 'gps') { const m = v.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/); return m ? [+m[1], +m[2]] : null; }
  if (c === 'photos') return v ? v.split(',').filter(Boolean) : [];
  return v;
}
function cellIn_(c, v) {
  if (c === 'gps') return Array.isArray(v) && v.length === 2 ? v[0] + ', ' + v[1] : '';
  if (c === 'photos') return Array.isArray(v) ? v.filter(x => /^[\w-]{10,}$/.test(x)).join(',') : '';
  v = v == null ? '' : String(v);
  return v.slice(0, 2000);
}
function rows_(t) {
  const sh = sheet_(t), n = sh.getLastRow(), c = cols_(t);
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, c.length).getValues()
    .filter(r => r[0] !== '' && r[0] != null)
    .map(r => { const o = {}; c.forEach((k, i) => o[k] = cellOut_(k, r[i])); return o; });
}

/* ---------- API pro aplikaci ---------- */
function getData() {
  const email = requireUser_(), out = { user: { email: email, admin: isAdmin_(email) } };
  Object.keys(TABLES).forEach(t => out[t] = rows_(t));
  return out;
}

function saveRecord(table, rec) {
  const email = requireUser_(); checkTable_(table);
  if (!rec || typeof rec.id !== 'string' || !rec.id || rec.id.length > 300) throw new Error('Neplatný záznam');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_(table), c = cols_(table), n = sh.getLastRow();
    const ids = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0])) : [];
    const idx = ids.indexOf(rec.id), row = idx >= 0 ? idx + 2 : Math.max(n, 1) + 1;
    const old = idx >= 0 ? sh.getRange(row, 1, 1, c.length).getValues()[0] : null;
    const vals = c.map((k, i) => {
      if (k === 'createdBy') return old ? old[i] : email;
      if (k === 'updatedBy') return email;
      if (k === 'updatedAt') return new Date().toISOString();
      return cellIn_(k, rec[k]);
    });
    ensureRows_(sh, row);
    const rg = sh.getRange(row, 1, 1, c.length);
    rg.setNumberFormat('@'); rg.setValues([vals]);
    const o = {}; c.forEach((k, i) => o[k] = cellOut_(k, vals[i]));
    return o;
  } finally { lock.releaseLock(); }
}

function deleteRecord(table, id) {
  const email = requireUser_(); checkTable_(table);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_(table), c = cols_(table), n = sh.getLastRow();
    if (n < 2) return false;
    const data = sh.getRange(2, 1, n - 1, c.length).getValues();
    const i = data.findIndex(r => String(r[0]) === String(id));
    if (i < 0) return false;
    const creator = String(data[i][c.indexOf('createdBy')]).toLowerCase();
    if (!(isAdmin_(email) || (table === 'defects' && creator === email))) throw new Error('Mazat může jen správce.');
    const pi = c.indexOf('photos');
    if (pi >= 0) String(data[i][pi]).split(',').filter(Boolean).forEach(trashPhoto_);
    sh.deleteRow(i + 2);
    return true;
  } finally { lock.releaseLock(); }
}

/* ---------- fotky ---------- */
function photoFolder_() {
  const p = PropertiesService.getScriptProperties(); let id = p.getProperty('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* smazaná → založit znovu */ } }
  const f = DriveApp.createFolder('Správa budov PS – fotografie'); p.setProperty('PHOTO_FOLDER', f.getId()); return f;
}
function ourPhoto_(id) { // vrátí soubor jen pokud leží v naší složce (nelze číst libovolné soubory z Disku)
  const folder = photoFolder_(), f = DriveApp.getFileById(id), it = f.getParents();
  while (it.hasNext()) if (it.next().getId() === folder.getId()) return f;
  throw new Error('Neplatná fotografie');
}
function trashPhoto_(id) { try { ourPhoto_(id).setTrashed(true); } catch (e) { /* už neexistuje */ } }

function uploadPhoto(dataUrl) {
  const email = requireUser_();
  const m = String(dataUrl).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw new Error('Neplatný obrázek');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('Fotografie je příliš velká');
  const ext = m[1] === 'image/png' ? 'png' : m[1] === 'image/webp' ? 'webp' : 'jpg';
  const name = Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyyMMdd-HHmmss') + '_' + email.split('@')[0] + '.' + ext;
  return photoFolder_().createFile(Utilities.newBlob(bytes, m[1], name)).getId();
}
function getPhoto(id) {
  requireUser_();
  const b = ourPhoto_(String(id)).getBlob();
  return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
}
function deletePhoto(id) { requireUser_(); trashPhoto_(String(id)); return true; }

/* ---------- Kontakty a Majetek (stávající listy tabulky) ---------- */
function sheetTable_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return { head: [], rows: [] };
  const v = sh.getDataRange().getDisplayValues();
  return { head: v[0], rows: v.slice(1) };
}
function pick_(head, row, names) { const o = {}; names.forEach(n => { const i = head.indexOf(n); o[n] = i >= 0 ? row[i] : ''; }); return o; }
const fold_ = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function searchContacts(q) {
  requireUser_(); q = fold_(q).trim(); if (q.length < 2) return [];
  const t = sheetTable_('Kontakty'), cols = ['Příjmení a jméno', 'Mobilní telefon', 'E-mail', 'Oddělení', 'Funkce', 'Sídlo pracoviště', 'Ulice (zam.)'];
  const out = [];
  for (const r of t.rows) {
    if (fold_(r.join(' ')).indexOf(q) >= 0) { out.push(pick_(t.head, r, cols)); if (out.length >= 40) break; }
  }
  return out;
}

const ASSET_COLS = ['Číslo majetku', 'Název', 'Evidenční skupina', 'Stav majetku', 'Pořizovací cena', 'Zůstatková cena_ČR', 'Dat.zařazení', 'Útvar', 'Místnost', 'Zodp. osoba'];
function searchAssets(q) {
  requireUser_(); q = fold_(q).trim(); if (q.length < 2) return [];
  const t = sheetTable_('Majetek'), out = [];
  for (const r of t.rows) {
    if (fold_(r.slice(0, 4).join(' ') + ' ' + r.slice(13, 17).join(' ')).indexOf(q) >= 0) { out.push(pick_(t.head, r, ASSET_COLS)); if (out.length >= 40) break; }
  }
  return out;
}
function assetByInv(inv) {
  requireUser_(); inv = String(inv || '').trim(); if (!inv) return [];
  const t = sheetTable_('Majetek'), i = t.head.indexOf('Číslo majetku');
  return t.rows.filter(r => String(r[i]).trim().toLowerCase() === inv.toLowerCase()).slice(0, 5).map(r => pick_(t.head, r, ASSET_COLS));
}

/* ---------- jednorázová inicializace (spustí správce z menu) ---------- */
function inicializace() {
  const ui = SpreadsheetApp.getUi(), email = (Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!email.endsWith(DOMAIN)) { ui.alert('Spusťte pod účtem ' + DOMAIN); return; }
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMINS')) props.setProperty('ADMINS', email);
  let added = 0;
  Object.keys(TABLES).forEach(t => {
    const sh = sheet_(t);
    if (sh.getLastRow() > 1) return; // už je naplněno – nepřepisovat
    const c = cols_(t), now = new Date().toISOString();
    const vals = (SEED[t] || []).map(r => c.map(k => k === 'createdBy' || k === 'updatedBy' ? 'import' : k === 'updatedAt' ? now : cellIn_(k, r[k])));
    if (vals.length) {
      ensureRows_(sh, vals.length + 1);
      sh.getRange(2, 1, vals.length, c.length).setNumberFormat('@').setValues(vals); added += vals.length;
    }
  });
  photoFolder_();
  ui.alert('Hotovo. Načteno záznamů: ' + added + '.\nSprávce: ' + props.getProperty('ADMINS') + '\nNyní nasaďte aplikaci: Nasadit → Nová implementace → Webová aplikace.');
}
function nastavSpravce() {
  const ui = SpreadsheetApp.getUi(); requireUser_();
  if (!isAdmin_((Session.getActiveUser().getEmail() || '').toLowerCase())) { ui.alert('Jen správce.'); return; }
  const r = ui.prompt('E-maily správců oddělené čárkou (všechny @psas.cz):', admins_().join(', '), ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const list = r.getResponseText().toLowerCase().split(',').map(s => s.trim()).filter(s => s.endsWith(DOMAIN));
  if (!list.length) { ui.alert('Zadejte alespoň jednu adresu ' + DOMAIN); return; }
  PropertiesService.getScriptProperties().setProperty('ADMINS', list.join(','));
}

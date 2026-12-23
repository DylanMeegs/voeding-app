/**
 * Koppeling tussen de voedingsapp en je eigen Google Drive.
 * De app stuurt na elke wijziging een back-up en een overzicht per dag (CSV) naar de map "Voeding app".
 * De link die je bij het implementeren krijgt is geheim: wie hem heeft, kan je dagboek lezen.
 */
const HOOFDMAP = 'Health dashboard', APP = 'Voeding app';

function doGet() {
  return answer({ ok: true });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const m = JSON.parse(e.postData.contents);
    if (m.action === 'load') {
      const f = find(folder(), 'voeding-app-backup.json');
      return answer({ ok: true, backup: f ? f.getBlob().getDataAsString('UTF-8') : null });
    }
    if (m.action === 'save') {
      JSON.parse(m.backup);
      const dir = folder(), old = find(dir, 'voeding-app-backup.json');
      // Is de nieuwe back-up veel kleiner, bewaar dan eerst de oude.
      if (old && m.backup.length < old.getSize() * 0.7) {
        old.makeCopy('oude-back-up-' + new Date().toISOString().slice(0, 16).replace(':', '') + '.json', dir);
      }
      write(dir, 'voeding-app-backup.json', m.backup, 'application/json');
      if (m.csv) write(dir, 'voeding-app-dagen.csv', m.csv, 'text/csv');
      return answer({ ok: true });
    }
    return answer({ ok: false, error: 'onbekende actie' });
  } catch (err) {
    return answer({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function folder() {
  const own = first(DriveApp.getFoldersByName(APP));
  if (own) return own;
  const top = first(DriveApp.getFoldersByName(HOOFDMAP));
  return top ? top.createFolder(APP) : DriveApp.createFolder(APP);
}
function first(it) {
  while (it.hasNext()) {
    const f = it.next();
    if (!f.isTrashed()) return f;
  }
  return null;
}
function find(dir, name) {
  return first(dir.getFilesByName(name));
}
function write(dir, name, text, type) {
  const f = find(dir, name);
  if (f) f.setContent(text); else dir.createFile(name, text, type);
}
function answer(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* Kies deze functie en klik op Uitvoeren als Google om toestemming moet vragen. */
function toestemming() {
  folder();
}

/**
 * Koppeling tussen de voedingsapp en je eigen Google Drive.
 * De app stuurt na elke wijziging een back-up en een overzicht per dag (CSV) naar de map "Voeding app".
 * Hij leest ook je gewicht, vetpercentage en kracht uit het health dashboard, voor je calorieën en macro's.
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
    if (m.action === 'health') {
      const f = dashboard(), stamp = f ? f.getLastUpdated().getTime() : 0;
      return answer({ ok: true, health: stamp > (m.have || 0) ? cijfers(f.getBlob().getDataAsString('UTF-8'), stamp) : null });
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

/* Leest alleen gewicht, vetpercentage, inname, herstel en kracht van de laatste 120 dagen uit je health dashboard, en de producten die Cronometer de laatste 14 dagen doorgaf. Verandert daar niets. */
const DAGEN = 120;
function dashboard() {
  const tops = DriveApp.getFoldersByName(HOOFDMAP);
  while (tops.hasNext()) {
    const top = tops.next(), dir = top.isTrashed() ? null : first(top.getFoldersByName('Briefing')), f = dir && find(dir, 'dashboard.html');
    if (f) return f;
  }
  return null;
}
function cijfers(html, stamp) {
  const d = blok(html, 'data'), ex = blok(html, 'exdata'), s = d.series, labels = d.labels.slice(-DAGEN), o = { stamp: stamp, labels: labels, marks: (d.marks || []).map(m => m.date), lifts: [], cron: blok(html, 'cronometer') };
  ['weight', 'body_fat', 'kcal_in', 'readiness'].forEach(k => o[k] = (s[k] || []).slice(-DAGEN));
  (ex && ex.ex || []).forEach(e => e.v.forEach((v, n) => {
    if (v === 'Overig') return; // verschillende uitvoeringen door elkaar, dus niet te vergelijken
    const p = e.d.filter(r => r[5] === n && r[1] && r[0] >= labels[0]).map(r => [r[0], r[1]]);
    if (p.length > 3) o.lifts.push([e.n, v, p]);
  }));
  return o;
}
function blok(html, id) {
  const a = html.indexOf('<script id="' + id + '"');
  if (a < 0) { if (id === 'data') throw new Error('Het health dashboard in Drive is niet compleet.'); return null; }
  const b = html.indexOf('>', a) + 1;
  return JSON.parse(html.slice(b, html.indexOf('</script>', b)));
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

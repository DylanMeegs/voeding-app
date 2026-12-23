// Zet een nieuwe VERSION in sw.js op basis van de inhoud. Draai dit na elke wijziging.
const fs = require('fs'), h = require('crypto').createHash('sha256');
for (const f of fs.readdirSync(__dirname).sort()) if (!/^(\.|sw\.js|README|bouw)/.test(f)) h.update(f).update(fs.readFileSync(__dirname + '/' + f));
const v = h.digest('hex').slice(0, 12), sw = __dirname + '/sw.js';
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/VERSION = PREFIX \+ '\w+'/, `VERSION = PREFIX + '${v}'`));
console.log(v);

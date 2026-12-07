/* Añade señales inglesas al prototipo; procesa archivos solo en local. */
const fs = require('node:fs');
const vm = require('node:vm');
const [htmlPath, inputPath, outputPath] = process.argv.slice(2);
const html = fs.readFileSync(htmlPath, 'utf8');
const source = html.slice(html.indexOf('const rules ='), html.indexOf('const cases ='));
const rules = vm.runInNewContext(`${source}\nrules`);
rules.depuracion.shift(); // «error» también aparece en tareas que no piden depurar.
rules.depuracion.push(/^\s*(?:please\s+)?(?:debug|fix)\b/iu);
rules.pruebas.push(/\bpytest\b/iu);
rules.explicacion.push(/\bexplain\b/iu);
function classify(text) {
  const matches = Object.entries(rules).filter(([, patterns]) => patterns.some(pattern => pattern.test(text))).map(([label]) => label);
  return matches.length === 1 ? matches[0] : 'abstencion';
}
const data = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
for (const key of ['calibration', 'evaluation', 'general', 'examples']) {
  for (const row of data[key]) row.rule = classify(row.text);
}
fs.writeFileSync(outputPath, JSON.stringify(data));

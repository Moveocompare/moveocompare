// Construit tests/fixtures/schemaorg-vocab.json (types et propriétés du vocabulaire officiel schema.org) à partir du
// fichier publié par schema.org : https://schema.org/version/latest/schemaorg-current-https.jsonld
//   node scripts/schema-vocab.mjs chemin/vers/schemaorg-current-https.jsonld
// Utilisé par tests/seo.test.mjs pour valider le JSON-LD de chaque page sans service en ligne.
import fs from 'node:fs';
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const name = (x) => String(x && (x['@id'] || x)).replace(/^schema:/, '');
const list = (x) => (x == null ? [] : [].concat(x)).map(name);
const types = {}, props = {}, enums = {};
for (const n of src['@graph']) {
  const t = list(n['@type']);
  if (t.includes('rdfs:Class')) types[name(n['@id'])] = list(n['rdfs:subClassOf']).filter((x) => !x.includes(':'));
  else if (t.includes('rdf:Property')) props[name(n['@id'])] = { domain: list(n['schema:domainIncludes']), range: list(n['schema:rangeIncludes']) };
  else if (t.some((x) => !x.includes(':'))) for (const x of t) (enums[x] ||= []).push(name(n['@id']));
}
const out = { _source: 'schema.org, schemaorg-current-https.jsonld', _version: src['@graph'].find((n) => n['schema:schemaVersion'])?.['schema:schemaVersion'] || '', types, props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.domain])) };
fs.writeFileSync('tests/fixtures/schemaorg-vocab.json', JSON.stringify(out));
console.log(`schema.org : ${Object.keys(types).length} types, ${Object.keys(props).length} propriétés`);

/** Junta as licenças do que vai dentro do app em public/licencas.txt. Uso: node scripts/licencas.mjs */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const LIBS = [
  '@babel/runtime', '@capacitor-community/bluetooth-le', '@capacitor/core', '@capacitor/filesystem', '@capacitor/haptics', '@capacitor/ios',
  '@capacitor/local-notifications', '@capacitor/preferences', '@capacitor/share', '@capacitor/synapse', 'fast-png', 'fflate', 'iobuffer', 'jspdf', 'pako', 'react', 'react-dom', 'scheduler', 'throat',
];
const partes = [['Fontes Sofia Sans, Sofia Sans Condensed e Sofia Sans Extra Condensed', readFileSync('src/assets/fontes/OFL.txt', 'utf8')]];
for (const nome of LIBS) {
  const dir = `node_modules/${nome}`;
  if (!existsSync(dir)) continue;
  const arquivo = readdirSync(dir).find((f) => /^licen[sc]e/i.test(f));
  if (arquivo) partes.push([nome, readFileSync(`${dir}/${arquivo}`, 'utf8')]);
  else console.log('sem arquivo de licença:', nome);
}
writeFileSync('public/licencas.txt', partes.map(([nome, texto]) => `${nome}\n${'='.repeat(nome.length)}\n\n${texto.trim()}\n`).join('\n\n'));
console.log(partes.length, 'licenças');

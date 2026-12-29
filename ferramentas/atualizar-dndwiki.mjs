// Atualiza data/dndwiki.json, a lista de nomes usada na busca. Uso: node ferramentas/atualizar-dndwiki.mjs
// Guarda só os títulos das páginas; o conteúdo é importado sob demanda por quem usa.
import { writeFile } from 'node:fs/promises';

const titulos = async (pagina, sufixo) => {
  const resposta = await fetch(`https://www.dandwiki.com/wiki/${pagina}`, { headers: { 'User-Agent': 'character-sheet-manager/0.1' } });
  if (!resposta.ok) throw new Error(`${resposta.status} em ${pagina}`);
  const achados = [...(await resposta.text()).matchAll(/href="\/wiki\/([^"#?]+)"/g)].map((m) => decodeURIComponent(m[1].replaceAll('&amp;', '&').replaceAll('&#39;', "'")));
  return [...new Set(achados)]
    .filter((t) => t.endsWith(sufixo) && !t.includes(':'))
    .map((t) => t.slice(0, -sufixo.length).replaceAll('_', ' '))
    .sort((a, b) => a.localeCompare(b));
};

const [classes, racas, antecedentes] = await Promise.all([titulos('Full_List_of_5e_Classes', '_(5e_Class)'), titulos('Alphabetical_5e_Races', '_(5e_Race)'), titulos('5e_Backgrounds', '_(5e_Background)')]);
await writeFile(new URL('../data/dndwiki.json', import.meta.url), JSON.stringify({ classes, racas, antecedentes }));
console.log(`${classes.length} classes, ${racas.length} raças e ${antecedentes.length} antecedentes`);

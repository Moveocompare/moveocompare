// /data/*.json : les fichiers de content/data/, servis tels quels (lus par les scripts du site :
// chiffres, avis, partenaires, entreprise, exemples de devis, volumes des meubles). Générés à la construction.
import fs from 'node:fs';
import path from 'node:path';

export const dynamic = 'force-static';
export const dynamicParams = false;
const DIR = path.join(process.cwd(), 'content/data');

export function generateStaticParams() {
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((file) => ({ file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return new Response(fs.readFileSync(path.join(DIR, path.basename(file)), 'utf8'), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

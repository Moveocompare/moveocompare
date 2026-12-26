// Contenus du site à revérifier à date fixe (règles locales sourcées) : rappel dans « À faire aujourd'hui ».
// Les dates viennent des fichiers de données (content/data/paris.json : « verifie_le » de chaque section) ;
// mettre la date à jour après la relecture fait disparaître le rappel jusqu'à la prochaine échéance.
import paris from '@/content/data/paris.json';

export interface Verification { libelle: string; page: string; derniere: string; prochaine: string; due: boolean }

const plusMois = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, d));
  return t.toISOString().slice(0, 10);
};
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

export function verifications(today = aujourdhui()): Verification[] {
  const s = paris.sections as Record<string, { verifie_le: string | null }>;
  const dates = ['stationnement', 'zfe', 'monte_meuble', 'quartiers'].map((k) => s[k]?.verifie_le).filter((x): x is string => !!x).sort();
  if (!dates.length) return [];
  const derniere = dates[0], prochaine = plusMois(derniere, paris.revoir_tous_les_mois);
  return [{ libelle: 'Vérifier les règles de stationnement et de ZFE de la page Paris', page: '/villes/demenagement-paris', derniere, prochaine, due: today >= prochaine }];
}

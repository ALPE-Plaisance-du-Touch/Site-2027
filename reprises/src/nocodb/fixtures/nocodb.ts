import { Journal } from '../../journal.ts';
import { Report } from '../../report.ts';
import { recordingSite, type RecordingSite } from '../../testing/recording-site.ts';
import type { Context } from '../context.ts';
import { drySite } from '../dry-site.ts';
import { TABLES, type NocoDb, type Row, type TableName } from '../read.ts';

// Invented extracts of every table, about invented people. The run is on 17 December 2026:
// 2023-2024 is the oldest year a family is kept for, 2025-2026 a candidate without a person.
export const NOW = new Date('2026-12-17T09:00:00Z');

/** A link to one record, as NocoDB nests it. */
export const to = (id: number) => ({ id, fields: { Nom: 'nested' } });

const rows = (byId: Record<number, Record<string, unknown>>): Row[] =>
  Object.entries(byId).map(([id, fields]) => ({ id, fields }));

const YEAR_2026 = to(1);
const YEAR_2025 = to(2);
const YEAR_2022 = to(3);
const DAUDET = to(1);
const RIVIERE_NURSERY = to(2);
const RIVIERE = to(3);
const JULES_VERNE = to(4);
const ELSEWHERE = to(5);

const EXTRACTS: NocoDb = {
  years: rows({
    1: { Libellé: '2026-2027', Début: '2026-09-01', Cotisation: 12, 'HelloAsso formSlug': 'adhesion-2026-2027' },
    2: { Libellé: '2025-2026', Début: '2025-09-01', Cotisation: '10.50', 'HelloAsso formSlug': null },
    3: { Libellé: null, Début: '2022-09-01', 'HelloAsso formSlug': 'Adhésion 2022' },
  }),
  schools: rows({
    1: { Nom: 'École élémentaire Alphonse Daudet' },
    2: { Nom: 'Maternelle La Rivière', 'Rattaché à': RIVIERE },
    3: { Nom: 'École La Rivière', 'Rattaché à': JULES_VERNE },
    4: { Nom: 'Collège Jules Verne' },
    5: { Nom: 'Collège des Nuages' },
  }),
  families: rows({
    1: { 'Nom du foyer': 'Martin', Notes: 'Déménage en juin', CreatedAt: '2025-09-02 08:00:00+00:00' },
    2: { 'Nom du foyer': null, CreatedAt: '2022-09-02 08:00:00+00:00' },
    3: { 'Nom du foyer': 'Ancien', CreatedAt: '2019-09-02 08:00:00+00:00' },
    4: { 'Nom du foyer': 'Jamais', CreatedAt: '2021-09-02 08:00:00+00:00' },
  }),
  people: rows({
    1: {
      Prénom: 'Camille', Nom: 'Martin', Email: 'Camille.Martin@example.org', Téléphone: '06 12 34 56 78', Famille: to(1),
      Métier: 'Menuiserie', 'Forum des métiers': 'Intervient', 'Invitation WhatsApp': '2026-10-01 10:00:00+00:00',
    },
    2: { Prénom: 'Sacha', Nom: 'Petit', Email: 'sacha at example', Téléphone: '0612', Famille: to(1) },
    3: { Prénom: 'Alix', Nom: 'Martin', Famille: to(1) },
    4: { Prénom: null, Nom: 'Durand', Famille: to(2) },
    5: { Prénom: 'Noa', Nom: 'Ancien', Famille: to(3) },
    6: { Prénom: 'Lou', Nom: 'Ancien', Famille: to(3) },
    7: { Prénom: 'Charlie', Nom: 'Roux', CreatedAt: '2020-01-01 08:00:00+00:00' },
  }),
  memberships: rows({
    1: {
      'Réf. HelloAsso': '1001', Date: '2026-09-14 10:00:00+00:00', Statut: 'Validée', 'Mode de règlement': 'CB', 'Tarif HelloAsso': 'Adhésion',
      'Payé en ligne': 12, Don: 5.5, 'Email payeur': 'payeur@example.org', Source: 'HelloAsso', Famille: to(1), 'Année scolaire': YEAR_2026,
      Établissements: [DAUDET, ELSEWHERE],
    },
    2: {
      Date: '2025-09-10 10:00:00+00:00', Statut: 'Validée', 'Mode de règlement': 'Chèque', 'Chèque reçu': true, 'Date réception chèque': '2025-09-20',
      Source: 'Saisie manuelle', Commentaire: 'Remis au forum', Famille: to(1), 'Année scolaire': YEAR_2025, Établissements: [JULES_VERNE],
    },
    3: { Date: '2025-09-12 10:00:00', Statut: 'En attente', Source: 'WordPress', Famille: to(2), 'Année scolaire': YEAR_2025, Établissements: [RIVIERE] },
    4: { Date: '2022-09-12 10:00:00+00:00', Statut: 'Validée', 'Mode de règlement': 'CB', Famille: to(3), 'Année scolaire': YEAR_2022 },
    5: { Date: '2026-09-12 10:00:00+00:00', Statut: 'Annulée', 'Mode de règlement': 'Espèces', 'Année scolaire': YEAR_2026 },
  }),
  mandates: rows({
    1: { Fonction: 'Président', Instance: 'Bureau', 'Email de fonction': 'presidence@example.org', Responsable: to(1), 'Année scolaire': YEAR_2026, Établissement: DAUDET },
    2: { Fonction: 'Vice-président collège', Instance: null, Responsable: to(6), 'Année scolaire': YEAR_2025, Établissement: JULES_VERNE },
    3: { Fonction: 'Tête de liste', Instance: 'CA', Responsable: to(1), 'Année scolaire': YEAR_2026 },
    4: { Fonction: 'Tête de liste', Instance: 'CA', Responsable: to(6), 'Année scolaire': YEAR_2026 },
    5: { Fonction: 'Responsable adjoint Bourse', Instance: 'CA', Responsable: to(1), 'Année scolaire': YEAR_2026 },
    6: { Fonction: 'Membre du CA', Instance: 'CA', Responsable: to(5), 'Année scolaire': YEAR_2022 },
  }),
  lists: rows({
    1: { Inscrits: 200, Votants: 90, 'Blancs ou nuls': 0, 'Sièges à pourvoir': 8, 'Sièges ALPE': 8, 'Sièges FCPE': null, Établissement: DAUDET, 'Année scolaire': YEAR_2026 },
    2: { 'Participation saisie (%)': 41.5, Établissement: RIVIERE, 'Année scolaire': YEAR_2025 },
    3: { 'Sièges ALPE': 3, Établissement: RIVIERE_NURSERY, 'Année scolaire': YEAR_2025 },
    4: { Établissement: ELSEWHERE, 'Année scolaire': YEAR_2025 },
    5: { Établissement: DAUDET, 'Année scolaire': YEAR_2022 },
  }),
  candidates: rows({
    1: { Prénom: 'Camille', Nom: 'Martin', Rôle: 'Tête de liste', Élu: 'Titulaire', Liste: to(1), Responsable: to(1) },
    2: { Prénom: 'Dominique', Nom: 'Blanc', Rôle: 'Candidat', Élu: 'Suppléant', Liste: to(1) },
    3: { Prénom: 'Claude', Nom: 'Noir', Rôle: 'Candidat', Liste: to(3) },
    4: { Prénom: 'Andréa', Nom: 'Vert', Rôle: 'Candidat', Élu: 'Non', Liste: to(5) },
    5: { Prénom: 'Morgan', Nom: 'Gris', Rôle: 'Candidat', Liste: to(4) },
  }),
  meetings: rows({
    1: { Titre: 'AG de rentrée', Date: '2026-09-24', Type: 'AG', 'Année scolaire': YEAR_2026, Présents: [to(1), to(2), to(5)] },
    2: { Titre: null, Date: '2027-02-03', Type: 'Réunion', Présents: [] },
    3: { Titre: 'Sans date', Date: null, Type: 'Autre' },
  }),
  duplicates: rows({
    1: { Décision: 'Ne pas fusionner', Fiches: [to(1), to(3)] },
    2: { Décision: 'Ne pas fusionner', Fiches: [to(1), to(5)] },
    3: { Décision: 'À valider', Fiches: [to(2), to(4)] },
    4: { Décision: 'Fusionner', Fiches: [to(2)] },
  }),
  communities: rows({
    1: { Nom: 'ALPE', Actif: true, 'JID WhatsApp': '120363000000000001@g.us' },
    2: { Nom: 'Jules Verne', Actif: false, 'JID WhatsApp': '120363000000000002@g.us', Établissement: JULES_VERNE },
  }),
  channels: rows({
    1: {
      Nom: 'Adhérents', 'Traitement des demandes': 'Accepter ou refuser', 'Contrôle des membres': true, Type: 'Canal', 'Approbation requise': true,
      Participants: 80, 'Participants adhérents': 70, 'Demandes en attente': 2, 'JID WhatsApp': '120363000000000011@g.us', Communauté: to(1),
      'Population attendue': 'Adhérents',
    },
    2: { Nom: 'Sixièmes', 'Traitement des demandes': 'Libre', Type: 'Canal', 'JID WhatsApp': '120363000000000012@g.us', Communauté: to(2) },
    3: { Nom: 'Jamais synchronisé', 'JID WhatsApp': null },
  }),
  requests: rows({
    1: {
      Téléphone: '+33612345678', 'Date demande': '2026-09-20 10:00:00+00:00', Statut: 'Traitée', Décision: 'Refusée', 'Décidée par': 'Bot',
      'Date décision': '2026-09-20 10:05:00+00:00', 'Identifiant WhatsApp': '900000000000001@lid', Canal: to(1), Responsable: to(1),
    },
    2: {
      Téléphone: '+33612345678', 'Date demande': '2026-10-02 10:00:00+00:00', Statut: 'À traiter', Conforme: true, 'Redemande après refus': true,
      'Demandes précédentes': 1, 'Identifiant WhatsApp': '900000000000001@lid', Canal: to(1), Responsable: to(1),
    },
    3: { 'Date demande': '2025-10-02 10:00:00+00:00', Statut: 'Retirée', 'Identifiant WhatsApp': '900000000000002@lid', Canal: to(1) },
    4: { 'Date demande': '2026-10-02 10:00:00+00:00', Statut: 'À traiter', Canal: to(1) },
  }),
  gaps: rows({
    1: {
      Téléphone: '+33698765432', 'Nom WhatsApp': 'Sacha', Motif: 'Famille non adhérente', Statut: 'Relancé', 'Toujours présent': true,
      'Première détection': '2026-10-01 06:00:00+00:00', 'Dernière détection': '2026-12-10 06:00:00+00:00', 'Identifiant WhatsApp': '900000000000003@lid',
      Clé: '120363000000000011@g.us|33698765432', Canal: to(1), Responsable: to(2), Notifications: 2, 'Dernière notification': '2026-12-01 09:00:00+00:00',
    },
    2: {
      Motif: 'Inconnu du CRM', Statut: 'Toléré', 'Première détection': '2025-01-01 06:00:00+00:00', 'Dernière détection': '2025-02-01 06:00:00+00:00',
      'Identifiant WhatsApp': '900000000000004@lid', Clé: '120363000000000011@g.us|900000000000004', Canal: to(1),
    },
  }),
};

export const extracts = (changes: Partial<NocoDb> = {}): NocoDb => ({ ...structuredClone(EXTRACTS), ...changes });

/** The same rows, as the API of NocoDB serves them. */
export function fakeNocoDb(source: NocoDb, { without = '' } = {}): typeof fetch {
  const names = Object.keys(TABLES) as TableName[];
  return async (input, init) => {
    const { pathname, searchParams } = new URL(String(input));
    if (new Headers(init?.headers).get('xc-token') !== 'invented-read-only-token') return new Response(null, { status: 401 });
    const name = names.find((each) => pathname.includes(`/t-${each}`));
    if (!name) return Response.json({ list: names.map((each) => ({ id: `t-${each}`, title: TABLES[each].title })).filter(({ title }) => title !== without) });
    if (pathname.startsWith('/api/v3/meta/')) {
      return Response.json({ fields: TABLES[name].columns.map((title) => ({ id: title, title })).filter(({ title }) => title !== without) });
    }
    const page = Number(searchParams.get('page'));
    // The server may serve smaller pages than asked.
    const size = 2;
    const records = source[name].toReversed().slice((page - 1) * size, page * size).map(({ id, fields }) => ({ id: Number(id), fields }));
    return Response.json({ records, next: source[name].length > page * size ? 'https://nocodb.test/next' : null });
  };
}

export type Rehearsal = Omit<Context, 'site'> & { site: RecordingSite };

export const rehearsal = (changes: Partial<NocoDb> = {}): Rehearsal => ({
  source: extracts(changes),
  site: recordingSite(drySite()),
  journal: new Journal(null),
  report: new Report(),
  now: NOW,
});

/** What was sent to the calls that match, in order. */
export const sent = ({ site }: Rehearsal, call: RegExp): Record<string, unknown>[] =>
  site.writes.filter((write) => call.test(write.call)).map(({ body }) => body as Record<string, unknown>);

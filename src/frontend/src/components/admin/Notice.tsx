'use client';

import { useSearchParams } from 'next/navigation';
import { Callout } from '@/components/ui/Callout';

const DONE = new Map([
  ['compte-cree', 'Compte créé'],
  ['compte-modifie', 'Compte enregistré'],
  ['compte-desactive', 'Compte désactivé'],
  ['compte-reactive', 'Compte réactivé'],
  ['compte-supprime', 'Compte supprimé'],
  ['jeton-revoque', 'Jeton révoqué'],
  ['annee-creee', 'Année scolaire créée'],
  ['annee-modifiee', 'Année scolaire enregistrée'],
  ['annee-supprimee', 'Année scolaire supprimée'],
  ['etablissement-cree', 'Établissement créé'],
  ['etablissement-modifie', 'Établissement enregistré'],
  ['etablissement-desactive', 'Établissement rendu inactif'],
  ['etablissement-reactive', 'Établissement réactivé'],
  ['etablissement-supprime', 'Établissement supprimé'],
  ['mandat-cree', 'Mandat ajouté'],
  ['mandat-modifie', 'Mandat enregistré'],
  ['mandat-deplace', 'Ordre enregistré'],
  ['mandat-termine', 'Fin du mandat enregistrée'],
  ['mandat-supprime', 'Mandat supprimé'],
  ['equipe-reconduite', 'Équipe reconduite'],
  ['personne-modifiee', 'Personne enregistrée'],
  ['personne-supprimee', 'Personne supprimée'],
  ['famille-creee', 'Famille créée'],
  ['famille-modifiee', 'Famille enregistrée'],
  ['famille-supprimee', 'Famille supprimée'],
  ['parent-ajoute', 'Parent ajouté'],
  ['parent-modifie', 'Parent enregistré'],
  ['parent-retire', 'Parent retiré de la famille'],
  ['enfant-ajoute', 'Enfant ajouté'],
  ['enfant-modifie', 'Enfant enregistré'],
  ['enfant-retire', 'Enfant retiré'],
  ['adhesion-creee', 'Adhésion enregistrée'],
  ['adhesion-modifiee', 'Adhésion modifiée'],
  ['reglement-recu', 'Règlement reçu\u00a0: adhésion validée'],
  ['notification-rejouee', 'Notification traitée à nouveau'],
  ['modification-acceptee', 'Modification acceptée\u00a0: la fiche est à jour'],
  ['modification-refusee', 'Modification refusée\u00a0: la fiche ne change pas'],
  ['doublons-cherches', 'Recherche de doublons faite'],
  ['liste-creee', 'Liste créée'],
  ['invitation-envoyee', 'Invitation envoyée\u00a0: un lien de connexion part par e-mail'],
  ['presences-enregistrees', 'Présences enregistrées'],
  ['archive-generee', 'Archive générée'],
  ['archive-saisie', 'Archive enregistrée'],
  ['liste-modifiee', 'Liste enregistrée'],
  ['candidat-ajoute', 'Candidat ajouté'],
  ['candidat-modifie', 'Candidat enregistré'],
  ['candidat-retire', 'Candidat retiré de la liste'],
  ['doublons-fusionnes', 'Fiches fusionnées'],
  ['doublons-ecartes', 'Doublon écarté\u00a0: ces fiches ne seront plus proposées ensemble'],
  ['compte-lie', 'Lien avec la personne enregistré'],
  ['nom-modifie', 'Nom enregistré'],
  ['photo-modifiee', 'Photo enregistrée'],
  ['photo-retiree', 'Photo retirée'],
  ['accord-donne', 'Accord enregistré\u00a0: votre nom apparaît sur la page «\u00a0L’équipe\u00a0»'],
  ['accord-prochain', 'Accord enregistré pour l’année prochaine'],
  ['accord-retire', 'Accord retiré\u00a0: votre nom et votre photo ne sont plus affichés'],
  ['fichiers-ajoutes', 'Fichiers ajoutés à la médiathèque'],
  ['page-creee', 'Page créée, en brouillon'],
  ['page-modifiee', 'Page enregistrée'],
  ['action-creee', 'Action créée, en brouillon'],
  ['actualite-creee', 'Actualité créée, en brouillon'],
  ['actualite-modifiee', 'Actualité enregistrée'],
  ['evenement-cree', 'Événement créé, en brouillon'],
  ['evenement-modifie', 'Événement enregistré'],
  ['lieu-cree', 'Lieu ajouté'],
  ['lieu-modifie', 'Lieu enregistré'],
  ['lieu-supprime', 'Lieu supprimé'],
  ['redirection-creee', 'Redirection ajoutée'],
  ['redirection-modifiee', 'Redirection enregistrée'],
  ['redirection-supprimee', 'Redirection supprimée'],
  ['action-modifiee', 'Action enregistrée'],
  ['publie', 'Publication enregistrée'],
  ['depublie', 'Repassé en brouillon\u00a0: ce contenu n’est plus sur le site'],
  ['ordre-enregistre', 'Ordre enregistré'],
  ['contenu-supprime', 'Contenu supprimé'],
  ['fichier-modifie', 'Fichier enregistré'],
  ['fichier-supprime', 'Fichier supprimé'],
  ['reglages-modifies', 'Réglages enregistrés'],
  ['message-traite', 'Message marqué comme traité'],
]);

const FAILED = new Map([
  [
    'last_administrator',
    {
      title: 'Action impossible\u00a0: c’est le dernier admin technique actif',
      text: 'Donnez d’abord ce rôle à un autre compte actif. Rien n’a été modifié.',
    },
  ],
  [
    'account_active',
    {
      title: 'Action impossible\u00a0: ce compte est actif',
      text: 'Désactivez-le avant de le supprimer. Rien n’a été modifié.',
    },
  ],
  [
    'mandate_ended',
    {
      title: 'Action impossible\u00a0: ce mandat a pris fin',
      text: 'Il reste dans l’archive tel quel. Rien n’a été modifié.',
    },
  ],
  [
    'linked_to_account',
    {
      title: 'Action impossible\u00a0: cette personne est liée à un compte',
      text: 'Seul un admin technique peut modifier ou supprimer sa fiche. Rien n’a été modifié.',
    },
  ],
  [
    'year_in_use',
    {
      title: 'Suppression impossible\u00a0: des mandats se rattachent à cette année',
      text: 'Elle reste dans l’archive, avec ce qui s’y rattache. Rien n’a été modifié.',
    },
  ],
  [
    'school_in_use',
    {
      title: 'Suppression impossible\u00a0: des établissements ou des mandats s’y rattachent',
      text: 'Rendez-le plutôt inactif\u00a0: il ne sera plus proposé, et son historique reste. Rien n’a été modifié.',
    },
  ],
  [
    'missing_alt_text',
    {
      title: 'Publication impossible\u00a0: une image n’a pas de texte alternatif',
      text: 'Les images en cause sont listées dans le panneau «\u00a0Publication\u00a0». Rien n’a été publié.',
    },
  ],
  [
    'missing_transcript',
    {
      title: 'Publication impossible\u00a0: un enregistrement sonore n’a pas de transcription',
      text: 'Les enregistrements en cause sont listés dans le panneau «\u00a0Publication\u00a0». Rien n’a été publié.',
    },
  ],
  [
    'page_has_children',
    {
      title: 'Suppression impossible\u00a0: cette page a des sous-pages',
      text: 'Rattachez-les à une autre page, ou supprimez-les d’abord. Rien n’a été modifié.',
    },
  ],
  [
    'place_in_use',
    {
      title: 'Suppression impossible\u00a0: un événement se tient dans ce lieu',
      text: 'Changez d’abord le lieu de ses événements, même passés. Rien n’a été modifié.',
    },
  ],
  [
    'invalid_date',
    {
      title: 'Cette date de publication n’est pas valide',
      text: 'Choisissez un jour et une heure. Rien n’a été publié.',
    },
  ],
  [
    'has_memberships',
    {
      title: 'Suppression impossible\u00a0: cette famille a adhéré',
      text: 'Ses adhésions sont les comptes de l’association\u00a0: la famille reste. Rien n’a été modifié.',
    },
  ],
  [
    'already_received',
    {
      title: 'Ce règlement était déjà marqué comme reçu',
      text: 'Quelqu’un l’a fait juste avant vous. Rien n’a été modifié.',
    },
  ],
  [
    'already_decided',
    {
      title: 'Cette modification était déjà décidée',
      text: 'Quelqu’un l’a fait juste avant vous. Rien n’a été modifié.',
    },
  ],
  [
    'two_accounts',
    {
      title: 'Fusion impossible\u00a0: deux fiches sont liées à un compte',
      text: 'Un admin technique doit d’abord délier l’un des comptes. Rien n’a été modifié.',
    },
  ],
  [
    'family_full',
    {
      title: 'Fusion impossible\u00a0: la famille gardée aurait plus de deux parents',
      text: 'Retirez d’abord un parent de l’une des familles. Rien n’a été modifié.',
    },
  ],
  [
    'dismissed_pair',
    {
      title: 'Fusion impossible\u00a0: deux de ces fiches ont été jugées différentes',
      text: 'Fusionnez à la main celles qui désignent la même personne. Rien n’a été modifié.',
    },
  ],
  [
    'preview_outdated',
    {
      title: 'Une de ces fiches vient de changer',
      text: 'Voici la fiche finale à jour\u00a0: relisez-la avant de fusionner. Rien n’a été modifié.',
    },
  ],
  [
    'nothing_to_merge',
    {
      title: 'Plus rien à fusionner\u00a0: moins de deux fiches existent encore',
      text: 'Rien n’a été modifié.',
    },
  ],
  [
    'list_exists',
    {
      title: 'Cet établissement a déjà sa liste cette année',
      text: 'Ouvrez-la dans la liste ci-dessous. Rien n’a été créé.',
    },
  ],
  [
    'typed_archive',
    {
      title: 'Cette année a été saisie à la main',
      text: 'Le site ne la remplace pas par une archive générée. Rien n’a été modifié.',
    },
  ],
  [
    'no_address',
    {
      title: 'Ce parent n’a pas d’adresse e-mail',
      text: 'Ajoutez-la à sa fiche, puis invitez-le. Rien n’a été envoyé.',
    },
  ],
  [
    'no_mandate',
    {
      title: 'Cette personne n’a pas de mandat cette année',
      text: 'Aucune page ne montrerait sa photo. Rien n’a été modifié.',
    },
  ],
  [
    'media_in_use',
    {
      title: 'Suppression impossible\u00a0: un contenu utilise ce fichier',
      text: 'Retirez-le d’abord de ce contenu. Rien n’a été modifié.',
    },
  ],
]);

const UNKNOWN_FAILURE = { title: 'L’action n’a pas abouti', text: 'Rien n’a été modifié.' };

/**
 * The outcome of the last action, given by the address. It belongs to the layout, so that the
 * live region outlives each page: a screen reader announces what is added to it.
 */
export function Notice() {
  const params = useSearchParams();
  const done = DONE.get(params.get('fait') ?? '');
  const code = params.get('erreur');
  const failure = code ? (FAILED.get(code) ?? UNKNOWN_FAILURE) : null;

  return (
    <div role="status" className="empty:hidden">
      {failure ? (
        <Callout tone="danger" title={failure.title}>
          {failure.text}
        </Callout>
      ) : done ? (
        <Callout tone="success" title={done} />
      ) : null}
    </div>
  );
}

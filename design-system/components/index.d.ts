import * as React from 'react';

/**
 * Bouton d'action ALPE : pilule, Nunito 700, ombre douce sur les variantes pleines.
 * Libellé court à l'impératif ou à l'infinitif (« Adhérez », « En savoir plus »).
 *
 * @startingPoint section="Actions" subtitle="Boutons pilule ALPE, 5 variantes" viewport="700x200"
 */
export interface ButtonProps extends React.HTMLAttributes<HTMLElement> {
  /** primary = bleu (défaut) · secondary = orange, réservé à l'action principale d'une page · outline / ghost = actions calmes · inverse = sur aplat bleu */
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'inverse';
  size?: 'sm' | 'md' | 'lg';
  /** Classe Font Awesome, ex. "fa-solid fa-arrow-right" */
  icon?: string;
  iconRight?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Rend un <a> au lieu d'un <button> */
  href?: string;
  type?: 'button' | 'submit' | 'reset';
  children?: React.ReactNode;
}
export function Button(props: ButtonProps): JSX.Element;

/** Bouton circulaire à icône seule (réseaux sociaux, fermeture de modale, navigation de carrousel). */
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Classe Font Awesome 6, ex. "fa-brands fa-facebook-f" */
  icon: string;
  /** Obligatoire : sert d'aria-label et de title */
  label: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
}
export function IconButton(props: IconButtonProps): JSX.Element;

/**
 * Portrait rond d'une personne (membre du bureau, parent élu, bénévole).
 * Sans photo, ou si elle ne se charge pas, l'initiale du prénom sur aplat bleu profond.
 */
export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Prénom puis nom : l'initiale affichée est la première lettre */
  name: string;
  /** URL de la photo, recadrée en carré */
  src?: string;
  /** sm 32px · md 44px (défaut) · lg 72px · xl 96px */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Nom lu par les lecteurs d'écran. À omettre quand le nom est écrit à côté : l'Avatar est alors décoratif */
  label?: string;
}
export function Avatar(props: AvatarProps): JSX.Element;

/** Pastille d'état en capitales (« COMPLET », « NOUVEAU », « MATERNELLE »). Libellé de 1–2 mots. */
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: 'blue' | 'orange' | 'yellow' | 'neutral' | 'success' | 'warning' | 'danger' | 'solid';
  /** Classe Font Awesome */
  icon?: string;
  children?: React.ReactNode;
}
export function Badge(props: BadgeProps): JSX.Element;

/**
 * Conteneur de contenu générique. Jamais de fond saturé : un temps fort se signale
 * par le filet supérieur `accent`, pas par un aplat de couleur.
 *
 * @startingPoint section="Contenu" subtitle="Carte ALPE, filet d'accent et survol" viewport="700x260"
 */
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Filet supérieur de 4px */
  accent?: 'blue' | 'orange' | 'yellow';
  /** Active l'ombre + translation -2px au survol */
  interactive?: boolean;
  /** Padding interne, défaut var(--space-6) */
  padding?: string;
  /** Fond gris très clair au lieu du blanc */
  muted?: boolean;
  children?: React.ReactNode;
}
export function Card(props: CardProps): JSX.Element;

/**
 * Carte d'événement ALPE (bourse aux vêtements, forum des métiers, nocturne, réunion).
 * L'image est une photo réelle de l'événement ; en son absence, la zone reste
 * volontairement vide avec la mention « Photo de l'événement ».
 *
 * @startingPoint section="Contenu" subtitle="Carte d'événement avec date et lieu" viewport="700x400"
 */
export interface EventCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  /** Ex. « 18 & 19 avril 2026 » */
  dateLabel?: string;
  /** Ex. « 9h à 18h » */
  timeLabel?: string;
  /** Ex. « Espace Monestié » */
  place?: string;
  /** 1–2 phrases maximum */
  excerpt?: string;
  /** URL de la photo de l'événement */
  image?: string;
  /** Ex. « Complet » */
  badge?: string;
  badgeTone?: 'blue' | 'warning';
  href?: string;
  cta?: string;
}
export function EventCard(props: EventCardProps): JSX.Element;

/** Établissement scolaire couvert par ALPE, avec sa pastille de niveau. Douze au total. */
export interface SchoolChipProps extends React.HTMLAttributes<HTMLElement> {
  name: string;
  level?: 'maternelle' | 'elementaire' | 'college' | 'lycee';
  /** Seulement si hors Plaisance du Touch (La Salvetat, Tournefeuille) */
  city?: string;
  href?: string;
}
export function SchoolChip(props: SchoolChipProps): JSX.Element;

/** En-tête de section : sur-titre en capitales orange, titre en phrase case, chapeau d'une phrase. */
export interface SectionTitleProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Sur-titre en capitales, 1–3 mots */
  eyebrow?: string;
  title: React.ReactNode;
  /** Chapeau : une seule phrase */
  lead?: string;
  align?: 'left' | 'center';
  /** Soulignement jaune derrière le titre — une seule fois par page */
  swoosh?: boolean;
  /** Sur aplat bleu */
  inverse?: boolean;
  level?: 1 | 2 | 3;
}
export function SectionTitle(props: SectionTitleProps): JSX.Element;

/**
 * Chiffre clé ALPE (170 familles, 10 000 articles, 90 exposants, 12 établissements).
 * Écrire le nombre au chiffre près, format français avec espace insécable fine.
 *
 * @startingPoint section="Contenu" subtitle="Bandeau de chiffres clés" viewport="700x200"
 */
export interface StatTileProps extends React.HTMLAttributes<HTMLDivElement> {
  value: React.ReactNode;
  label: string;
  sublabel?: string;
  /** inverse = sur aplat bleu */
  tone?: 'blue' | 'orange' | 'inverse';
  align?: 'left' | 'center';
}
export function StatTile(props: StatTileProps): JSX.Element;

/**
 * Courbe jaune reprise du logo — seul ornement graphique de la marque.
 * À poser derrière un titre, en séparateur de section ou en pied d'affiche.
 * Une seule occurrence par support.
 */
export interface SwooshProps extends React.SVGAttributes<SVGElement> {
  color?: string;
  /** Épaisseur du trait, 8–10 px en usage écran */
  thickness?: number;
  width?: string | number;
  height?: string | number;
  /** Inverse la courbure */
  flip?: boolean;
}
export function Swoosh(props: SwooshProps): JSX.Element;

/** Étiquette de filtre ou de catégorie, en casse normale. Pour un statut, utiliser `Badge`. */
export interface TagProps extends React.HTMLAttributes<HTMLSpanElement> {
  active?: boolean;
  onRemove?: () => void;
  children?: React.ReactNode;
}
export function Tag(props: TagProps): JSX.Element;

/** Encart d'information en flux de page. Pour ALPE, c'est le pendant du « ⚠️ » utilisé dans les annonces. */
export interface CalloutProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'info' | 'warning' | 'success' | 'danger';
  title?: string;
  children?: React.ReactNode;
}
export function Callout(props: CalloutProps): JSX.Element;

/** Modale — confirmation d'adhésion, détail d'un créneau, formulaire court. Voile bleu profond, sans flou. */
export interface DialogProps extends React.HTMLAttributes<HTMLDivElement> {
  open?: boolean;
  title?: string;
  /** Actions en pied, généralement deux Button */
  footer?: React.ReactNode;
  onClose?: () => void;
  width?: number;
  children?: React.ReactNode;
}
export function Dialog(props: DialogProps): JSX.Element | null;

/** Notification brève après une action (adhésion enregistrée, message envoyé). */
export interface ToastProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'success' | 'info' | 'danger';
  title?: string;
  message?: string;
  onClose?: () => void;
}
export function Toast(props: ToastProps): JSX.Element;

/** Infobulle sur un élément d'interface. Une poignée de mots, jamais une phrase entière. */
export interface TooltipProps extends React.HTMLAttributes<HTMLSpanElement> {
  label: string;
  placement?: 'top' | 'bottom';
  children?: React.ReactNode;
}
export function Tooltip(props: TooltipProps): JSX.Element;

/** Case à cocher (consentement RGPD, engagement bénévole, options de dépôt). */
export interface CheckboxProps {
  label: React.ReactNode;
  /** Deuxième ligne discrète sous le libellé */
  description?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  style?: React.CSSProperties;
}
export function Checkbox(props: CheckboxProps): JSX.Element;

/** Champ texte / e-mail / téléphone / zone de texte. Libellé au-dessus, jamais en placeholder seul. */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** Aide sous le champ, ex. « Nous ne diffusons jamais votre adresse. » */
  hint?: string;
  /** Message d'erreur — remplace l'aide et colore la bordure */
  error?: string;
  /** Classe Font Awesome affichée à gauche */
  icon?: string;
  multiline?: boolean;
  rows?: number;
}
export function Input(props: InputProps): JSX.Element;

/** Groupe radio — choix unique et exclusif (type d'adhésion, jour de créneau). */
export interface RadioProps {
  name: string;
  options?: Array<string | { value: string; label: string }>;
  value?: string;
  onChange?: (value: string) => void;
  legend?: string;
  inline?: boolean;
  disabled?: boolean;
  style?: React.CSSProperties;
}
export function Radio(props: RadioProps): JSX.Element;

/** Liste déroulante (établissement, niveau de classe, créneau de dépôt). */
export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** Chaînes simples ou objets { value, label } */
  options?: Array<string | { value: string; label: string }>;
  placeholder?: string;
}
export function Select(props: SelectProps): JSX.Element;

/** Interrupteur à effet immédiat (filtre d'affichage, préférence de notification). */
export interface SwitchProps {
  label?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  style?: React.CSSProperties;
}
export function Switch(props: SwitchProps): JSX.Element;

/** Fil d'Ariane des pages internes du site. */
export interface BreadcrumbProps extends React.HTMLAttributes<HTMLElement> {
  items?: Array<string | { label: string; href?: string }>;
}
export function Breadcrumb(props: BreadcrumbProps): JSX.Element;

/** Onglets en pilules — filtrage d'une liste (actualités par action, établissements par niveau). */
export interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  items?: Array<string | { value: string; label: string }>;
  /** Contrôlé si fourni */
  value?: string;
  onChange?: (value: string) => void;
}
export function Tabs(props: TabsProps): JSX.Element;

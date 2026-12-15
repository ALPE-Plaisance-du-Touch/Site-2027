import { schoolDetails, type WordPress, type WpEvent, type WpMedia, type WpPage, type WpPost } from '../read.ts';

/** Invented extracts, in the shape the WordPress answers: no real text, person or file. */

const SITE = 'https://alpe-plaisance.org';
export const UPLOADS = `${SITE}/wp-content/uploads/2024/05`;

const media = (id: number, name: string, mime_type: string, rest: Partial<WpMedia> = {}): WpMedia => ({
  id,
  source_url: `${UPLOADS}/${name}`,
  mime_type,
  alt_text: '',
  ...rest,
});

export const CLASSIC_POST = `<p>Une <strong>belle</strong>&nbsp;fête.<br />Merci &agrave; tous.</p>
<p><img decoding="async" src="data:image/svg+xml,%3Csvg%3E" data-orig-src="${UPLOADS}/cour-300x200.jpg" alt="" class="lazyload" /><noscript><img src="${UPLOADS}/cour-300x200.jpg"></noscript></p>
<figure class="wp-block-gallery"><figure class="wp-block-image"><img src="${UPLOADS}/stand.png" alt="Un stand de jeux"><figcaption>Le stand</figcaption></figure></figure>`;

export const BLOCK_POST = `<h1 class="wp-block-heading"><strong>Programme</strong></h1>
<ul class="wp-block-list"><li>Matin<ul><li>Accueil</li></ul></li><li><p>Midi <a href="http://www.alpe-plaisance.org/nos-actions/bourse-aux-vetements/">bourse</a></p></li></ul>
<p><a href="http://www.alpe-plaisance.org/wp-content/uploads/2024/05/tract.pdf">Le tract</a></p>
<p>Voir <a href="http://exemple.org/page">ce site</a>, <a href="#bas">plus bas</a> et <a href="${SITE}/disparue/">ceci</a>.</p>
<div class="wp-block-button"><a class="wp-block-button__link" href="${SITE}/lassociation/contact/">Nous écrire</a></div>
<iframe src="https://docs.example.org/formulaire"></iframe><script>alert(1)</script>
<marquee>Défilant</marquee><form><label>Nom</label><input></form>
<p><a href="${UPLOADS}/liste.xlsx">La liste</a></p>`;

export const TABLE_PAGE = `<h4>Horaires</h4><table><tbody><tr><th colspan="2">Jour</th></tr><tr><td>Lundi</td><td></td></tr></tbody></table><blockquote><p>Bienvenue</p></blockquote>`;

export const SCHOOL_PAGE = `<html><body><h3>Adresse</h3><p>Un menu</p><main>
<h2>Informations g&eacute;n&eacute;rales</h2>
<h3>Direction</h3><div><p>Camille Exemple</p></div>
<h3>Adresse</h3><div><p>1 rue Inventée<br>31830 Plaisance du Touch</p></div>
<h3>Horaires classe</h3><div>8h30 - 11h30</div>
<h3>Effectifs</h3><div></div>
<h3>T&eacute;l&eacute;phone</h3><div>05 00 00 00 00</div>
<h3>Mail</h3><div>ecole@example.org</div>
<h3>Site web</h3><div><a href="https://ecole.example.org/">Voir le site</a></div>
<h2>Délégués des parents d'élèves</h2><h3>Direction</h3><p>Autre chose</p>
</main></body></html>`;

const page = (id: number, path: string, html: string): WpPage => ({
  id,
  slug: path.split('/').at(-2) ?? '',
  link: SITE + path,
  title: { rendered: 'Titre' },
  content: { rendered: html },
});

const post = (id: number, slug: string, html: string, rest: Partial<WpPost> = {}): WpPost => ({
  ...page(id, `/2024/05/03/${slug}/`, html),
  slug,
  title: { rendered: 'C&rsquo;est la f&ecirc;te' },
  date_gmt: '2024-05-03T08:15:00',
  excerpt: { rendered: '' },
  featured_media: 0,
  categories: [],
  ...rest,
});

const VENUE = { id: 70, slug: 'salle', url: `${SITE}/lieu/salle/`, venue: 'Salle d’Été', address: '2 place Inventée', zip: '31830', city: 'Plaisance du Touch' };

export const event = (rest: Partial<WpEvent> = {}): WpEvent => ({
  id: 60,
  slug: 'bourse-de-printemps',
  url: `${SITE}/event/bourse-de-printemps/`,
  title: 'Bourse de printemps',
  description: '<p>Venez nombreux.</p>',
  date_utc: '2024-03-01 09:00:00',
  all_day: false,
  start_date: '2024-04-06 09:00:00',
  end_date: '2024-04-06 17:00:00',
  utc_start_date: '2024-04-06 07:00:00',
  utc_end_date: '2024-04-06 15:00:00',
  image: false,
  categories: [],
  venue: VENUE,
  ...rest,
});

const category = (id: number, path: string) => ({ id, slug: path.split('/').at(-2) ?? '', link: SITE + path });

export function wordPress(): WordPress {
  return {
    pages: [
      page(1, '/lassociation/', TABLE_PAGE),
      page(2, '/nos-actions/bourse-aux-vetements/', '<p>Deux bourses par an, au printemps et en automne.</p>'),
      page(3, '/nos-actions/commission-cantine/', ''),
      page(4, '/infos-tetes-de-listes/', '<p>Des informations pour les têtes de liste.</p>'),
      page(5, '/adhesion/', '<form></form>'),
      page(6, '/une-page-oubliee/', '<p>Un texte assez long pour compter.</p>'),
    ],
    posts: [
      post(10, 'fete', CLASSIC_POST, { categories: [100, 101] }),
      post(11, 'programme', BLOCK_POST, { featured_media: 31, excerpt: { rendered: '<p>Tout le programme.</p>' }, categories: [101, 102] }),
    ],
    categories: [category(100, '/category/actualite/'), category(101, '/category/actions/bourse-aux-vetements/'), category(102, '/category/etablissements/la-riviere-m/')],
    tags: [category(200, '/tag/rentree/')],
    media: [
      media(30, 'cour.jpg', 'image/jpeg', { media_details: { sizes: { medium: { source_url: `${UPLOADS}/cour-300x200.jpg` } } } }),
      media(31, 'stand.png', 'image/png', { caption: { rendered: '<p>Le stand en mai</p>' } }),
      media(32, 'tract.pdf', 'application/pdf'),
      media(33, 'liste.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
      media(34, 'inutile.jpg', 'image/jpeg', { alt_text: 'Inutile' }),
    ],
    schools: [
      { id: 50, slug: 'la-riviere-mater', link: `${SITE}/etablissement/la-riviere-mater/`, featured_media: 31, details: schoolDetails(SCHOOL_PAGE) },
      { id: 51, slug: 'la-riviere-elem', link: `${SITE}/etablissement/la-riviere-elem/`, featured_media: 0, details: { Direction: { text: 'Dominique Exemple', hrefs: [] } } },
    ],
    events: [event()],
    venues: [VENUE],
    sitemaps: [
      `${SITE}/`,
      `${SITE}/lassociation/`,
      `${SITE}/event/cache/`,
      `${SITE}/events/categorie/association/nocturne-des-metiers/`,
      `${SITE}/elu-etablissement/une-liste/`,
      `${SITE}/inconnue/`,
    ],
  };
}

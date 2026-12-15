import type { Journal } from '../journal.ts';
import type { Report } from '../report.ts';
import { SiteRefusal } from '../site.ts';
import { filesIn } from './content.ts';
import { isFormerSite, plainText, WORDPRESS_URL, type Download, type WordPress, type WpMedia } from './read.ts';
import type { SiteApi } from './site-api.ts';

const KIND = 'files';
const IMAGES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PDF = 'application/pdf';
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_ALT_TEXT = 300;
const MAX_CAPTION = 500;

export interface Copied {
  siteId: string;
  /** The same id, for an image only. */
  imageId: string | null;
  isDocument: boolean;
}

/** The path of an upload, so that http, www and resized copies all find their original. */
function uploadPath(address: string): string | null {
  try {
    const url = new URL(address, WORDPRESS_URL);
    if (!isFormerSite(url)) return null;
    const path = decodeURIComponent(url.pathname).toLowerCase();
    return path.startsWith('/wp-content/uploads/') ? path : null;
  } catch {
    return null;
  }
}

/** The original first, then its resized copies. */
function pathsOf(media: WpMedia): string[] {
  const { sizes = {}, original_image: original } = media.media_details ?? {};
  const copies = Object.values(sizes).flatMap(({ source_url }) => (source_url ? [source_url] : []));
  const addresses = [media.source_url, ...copies];
  if (original) addresses.push(media.source_url.replace(/[^/]+$/, encodeURIComponent(original)));
  return [...new Set(addresses.map(uploadPath).filter((path): path is string => path !== null))];
}

function asCopied(media: WpMedia, siteId: string): Copied {
  const isDocument = media.mime_type === PDF;
  return { siteId, imageId: isDocument ? null : siteId, isDocument };
}

/** Copies the files the contents use into the library, once each, whatever the number of uses. */
export class MediaCopier {
  readonly #byId = new Map<number, WpMedia>();
  readonly #byPath = new Map<string, WpMedia>();
  readonly #altTexts = new Map<number, string>();
  readonly #copied = new Map<number, Copied>();
  readonly #left = new Set<string>();
  readonly #site: SiteApi;
  readonly #journal: Journal;
  readonly #report: Report;
  readonly #download: Download;

  constructor(options: { source: WordPress; site: SiteApi; journal: Journal; report: Report; download: Download }) {
    this.#site = options.site;
    this.#journal = options.journal;
    this.#report = options.report;
    this.#download = options.download;
    const { source } = options;
    for (const media of source.media) {
      this.#byId.set(media.id, media);
      for (const path of pathsOf(media)) this.#byPath.set(path, media);
      const alt = plainText(media.alt_text ?? '');
      if (alt) this.#altTexts.set(media.id, alt);
    }
    // The library's text wins; otherwise the first one a content gives the image.
    const bodies = [...source.pages, ...source.posts].map(({ content }) => content.rendered);
    for (const html of [...bodies, ...source.events.map(({ description }) => description)]) {
      for (const { url, alt } of filesIn(html).images) {
        const media = this.#find(url);
        if (media && alt && !this.#altTexts.has(media.id)) this.#altTexts.set(media.id, alt);
      }
    }
  }

  isFile(address: string): boolean {
    return uploadPath(address) !== null;
  }

  /** Whether an image can be published as it is. */
  hasAltText(file: string | number): boolean {
    const media = this.#find(file);
    return media !== undefined && this.#altTexts.has(media.id);
  }

  /** A file already copied. */
  copied(file: string | number): Copied | undefined {
    const media = this.#find(file);
    return media && this.#copied.get(media.id);
  }

  /** Copies a file on its first use. Null when it cannot be: the report then names its user. */
  async copy(file: string | number, usedBy: string, sourceId: number): Promise<Copied | null> {
    const media = this.#find(file);
    if (!media) return this.#leave(`${usedBy} ${sourceId}`, 'uses a file the WordPress library does not hold');
    const known = this.#copied.get(media.id);
    if (known) return known;
    if (media.mime_type !== PDF && !IMAGES.has(media.mime_type)) {
      return this.#leave(String(media.id), `${media.mime_type} is not accepted, used by ${usedBy} ${sourceId}`);
    }
    if ((media.media_details?.filesize ?? 0) > MAX_BYTES) {
      return this.#leave(String(media.id), `over 10 MB, used by ${usedBy} ${sourceId}`);
    }

    this.#report.count(KIND, 'read');
    if (media.mime_type !== PDF && !this.#altTexts.has(media.id)) {
      this.#report.list(KIND, media.id, 'image without alternative text');
    }
    let siteId = this.#journal.get(KIND, media.id);
    if (siteId) {
      this.#report.count(KIND, 'skipped');
    } else {
      try {
        siteId = await this.#send(media);
      } catch (error) {
        if (!(error instanceof SiteRefusal)) throw error;
        this.#report.refused(KIND, media.id, `${error.status} ${error.code}, used by ${usedBy} ${sourceId}`);
        return null;
      }
      this.#report.count(KIND, 'created');
    }
    const copied = asCopied(media, siteId);
    this.#copied.set(media.id, copied);
    return copied;
  }

  /** Files earlier runs copied: their contents are skipped now, their addresses still matter. */
  recall(): void {
    for (const id of this.#journal.sourceIds(KIND).map(Number)) {
      const media = this.#byId.get(id);
      const siteId = this.#journal.get(KIND, id);
      if (media && siteId && !this.#copied.has(id)) this.#copied.set(id, asCopied(media, siteId));
    }
  }

  /** Former addresses of the files copied, resized copies included. */
  *addresses(): Generator<[path: string, siteId: string]> {
    for (const [id, { siteId }] of this.#copied) {
      for (const path of pathsOf(this.#byId.get(id)!)) yield [path, siteId];
    }
  }

  /** Files that stay behind: no content uses them, or the library refuses them. */
  leftBehind(): number {
    return this.#byId.size - this.#copied.size;
  }

  async #send(media: WpMedia): Promise<string> {
    const data = await this.#download(media.source_url);
    const form = new FormData();
    const name = decodeURIComponent(new URL(media.source_url).pathname.split('/').pop() ?? '');
    form.append('file', new Blob([data], { type: media.mime_type }), name);
    const { id } = await this.#site.post<{ id: string }>('/api/media', form);
    this.#journal.set(KIND, media.id, id);

    const altText = media.mime_type === PDF ? undefined : this.#altTexts.get(media.id);
    const caption = plainText(media.caption?.rendered ?? '');
    const texts = {
      ...(altText && { altText: altText.slice(0, MAX_ALT_TEXT) }),
      ...(caption && { caption: caption.slice(0, MAX_CAPTION) }),
    };
    if (Object.keys(texts).length > 0) await this.#site.patch(`/api/media/${id}`, texts);
    return id;
  }

  #find(file: string | number): WpMedia | undefined {
    if (typeof file === 'number') return this.#byId.get(file);
    const path = uploadPath(file);
    if (!path) return undefined;
    return this.#byPath.get(path) ?? this.#byPath.get(path.replace(/-\d+x\d+(\.[a-z0-9]+)$/, '$1'));
  }

  #leave(sourceId: string, reason: string): null {
    const key = `${sourceId} ${reason}`;
    if (!this.#left.has(key)) this.#report.list(KIND, sourceId, reason);
    this.#left.add(key);
    return null;
  }
}

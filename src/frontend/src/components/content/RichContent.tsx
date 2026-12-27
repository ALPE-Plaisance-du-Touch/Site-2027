import { faFileArrowDown } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import type { PublicFile } from '@/lib/public-types';
import { isAllowedHref, type RichContent as Content, type RichNode } from '@/lib/rich-content';
import { CalloutBlock, type CalloutTone } from './blocks/Callout';
import { Figure } from './blocks/Figure';
import { Recording } from './blocks/Recording';
import { formatName } from './file-formats';
import { fileUrl, formatSize } from './media-sources';

interface RichContentProps {
  content: Content;
  /** The files it shows or offers, by identifier, as the library describes them. */
  files: Record<string, PublicFile>;
}

/** How far down the first image still counts as the top of the page. */
const FIRST_BLOCKS = 3;

/** Leaves out what is not in the closed list, and says so in the server log. */
function skip(type: string, reason: string): null {
  console.warn(`Rich content: a "${type}" block was left out: ${reason}`);
  return null;
}

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);

function renderText(node: RichNode): ReactNode {
  let result: ReactNode = node.text;
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') result = <strong>{result}</strong>;
    else if (mark.type === 'italic') result = <em>{result}</em>;
    else if (mark.type === 'link' && isAllowedHref(mark.attrs?.href)) {
      // Underlined: a link inside a sentence is not told apart by its colour alone.
      result = (
        <a href={mark.attrs.href} className="underline">
          {result}
        </a>
      );
    } else skip(mark.type, 'unknown mark');
  }
  return result;
}

/** One block, from the closed list of src/backend/src/content/rich-content.ts. */
function renderNode(node: RichNode, key: number, files: Record<string, PublicFile>, firstImage?: RichNode): ReactNode {
  const attrs = node.attrs ?? {};
  const children = () => node.content?.map((child, index) => renderNode(child, index, files));

  switch (node.type) {
    case 'text':
      return <Fragment key={key}>{renderText(node)}</Fragment>;
    case 'hardBreak':
      return <br key={key} />;
    case 'paragraph':
      return <p key={key}>{children()}</p>;
    case 'heading':
      return attrs.level === 3 ? (
        <h3 key={key} className="mt-8 mb-3 text-xl">
          {children()}
        </h3>
      ) : (
        <h2 key={key} className="mt-10 mb-4 text-2xl">
          {children()}
        </h2>
      );
    case 'bulletList':
      return (
        <ul key={key} className="mb-4 list-disc pl-6">
          {children()}
        </ul>
      );
    case 'orderedList':
      return (
        <ol key={key} start={typeof attrs.start === 'number' ? attrs.start : undefined} className="mb-4 list-decimal pl-6">
          {children()}
        </ol>
      );
    case 'listItem':
      return (
        <li key={key} className="[&>p]:mb-1">
          {children()}
        </li>
      );
    case 'blockquote': {
      const author = text(attrs.author);
      const quote = (
        <blockquote className="m-0 border-0 bg-card-muted px-5 py-4 italic [&>*:last-child]:mb-0">
          {children()}
        </blockquote>
      );
      return author ? (
        <figure key={key} className="m-0 my-6 flex flex-col gap-2">
          {quote}
          <figcaption className="text-sm text-muted">{author}</figcaption>
        </figure>
      ) : (
        <div key={key} className="my-6">
          {quote}
        </div>
      );
    }
    case 'image': {
      const media = files[String(attrs.mediaId)];
      if (!media) return skip('image', 'its file is not in the library');
      return (
        <Figure
          key={key}
          media={media}
          caption={text(attrs.caption)}
          decorative={attrs.decorative === true}
          priority={node === firstImage}
        />
      );
    }
    case 'document': {
      const media = files[String(attrs.mediaId)];
      if (!media) return skip('document', 'its file is not in the library');
      return (
        <p key={key}>
          <a href={fileUrl(media.id)} className="inline-flex items-center gap-2 font-bold">
            <Icon icon={faFileArrowDown} />
            {/* One text, so that it breaks as one on a phone. */}
            <span>
              {text(attrs.label) ?? media.fileName}{' '}
              <span className="font-regular text-muted">
                ({formatName(media.contentType)}, {formatSize(media.size)})
              </span>
            </span>
          </a>
        </p>
      );
    }
    case 'audio': {
      const media = files[String(attrs.mediaId)];
      if (!media) return skip('audio', 'its file is not in the library');
      return <Recording key={key} media={media} title={text(attrs.title)} />;
    }
    case 'callout':
      return (
        <CalloutBlock key={key} tone={String(attrs.tone) as CalloutTone} title={text(attrs.title)}>
          {children()}
        </CalloutBlock>
      );
    case 'table': {
      const rows = node.content ?? [];
      return (
        <div key={key} className="my-6 overflow-x-auto wrap-normal">
          <table className="w-full border-collapse text-sm">
            <tbody>
              {rows.map((row, rowIndex) => {
                const isHeaderRow = (row.content ?? []).every(({ type }) => type === 'tableHeader');
                return (
                  <tr key={rowIndex}>
                    {(row.content ?? []).map((cell, cellIndex) => {
                      const span = {
                        colSpan: typeof cell.attrs?.colspan === 'number' ? cell.attrs.colspan : undefined,
                        rowSpan: typeof cell.attrs?.rowspan === 'number' ? cell.attrs.rowspan : undefined,
                      };
                      const inner = cell.content?.map((child, index) => renderNode(child, index, files));
                      const cellClass = 'border border-line px-3 py-2 text-left align-top [&>p]:mb-0';
                      return cell.type === 'tableHeader' ? (
                        <th key={cellIndex} scope={isHeaderRow ? 'col' : 'row'} {...span} className={`${cellClass} bg-card-muted`}>
                          {inner}
                        </th>
                      ) : (
                        <td key={cellIndex} {...span} className={cellClass}>
                          {inner}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }
    case 'columns':
      return (
        <div
          key={key}
          className={`my-6 grid gap-6 ${(node.content?.length ?? 0) > 2 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}
        >
          {children()}
        </div>
      );
    case 'column':
      return (
        <div key={key} className="min-w-0 [&>*:first-child]:mt-0">
          {children()}
        </div>
      );
    case 'button': {
      const label = text(attrs.label);
      if (!label || !isAllowedHref(attrs.href)) return skip('button', 'its label or address is missing');
      const look = buttonClasses({ size: 'lg' });
      return (
        <p key={key}>
          {attrs.href.startsWith('/') ? (
            <Link href={attrs.href} className={look}>
              {label}
            </Link>
          ) : (
            <a href={attrs.href} className={look}>
              {label}
            </a>
          )}
        </p>
      );
    }
    default:
      return skip(node.type, 'not in the closed list');
  }
}

/** A rich content, rendered by our own components: the preview now, the public pages in lot 4. */
export function RichContent({ content, files }: RichContentProps) {
  // Among the first blocks only: an image further down is not what the visitor sees first.
  const firstImage = content.content.slice(0, FIRST_BLOCKS).find(({ type }) => type === 'image');
  return (
    <div className="max-w-narrow text-md wrap-break-word">
      {content.content.map((node, index) => renderNode(node, index, files, firstImage))}
    </div>
  );
}

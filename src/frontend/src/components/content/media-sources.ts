import type { PublicFile } from '@/lib/public-types';

export const fileUrl = (id: string) => `/api/media/${encodeURIComponent(id)}/file`;

/** The stored copies of an image, for the browser to pick the one that fits. */
export function mediaSources({ id, width, versions }: Pick<PublicFile, 'id' | 'width' | 'versions'>) {
  const key = encodeURIComponent(id);
  const widths = versions.map((version) => version.width).sort((a, b) => a - b);
  const smallest = widths[0];
  return {
    src: smallest ? `/api/media/${key}/${smallest}` : fileUrl(id),
    srcSet:
      [
        ...widths.map((each) => `/api/media/${key}/${each} ${each}w`),
        ...(width ? [`${fileUrl(id)} ${width}w`] : []),
      ].join(', ') || undefined,
  };
}

/** « 1,2 Mo » or « 350 ko », as the people of the association count. */
export function formatSize(bytes: number): string {
  const format = (value: number, unit: string) =>
    `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${unit}`;
  if (bytes >= 1024 * 1024) return format(bytes / (1024 * 1024), 'Mo');
  return format(Math.max(1, Math.round(bytes / 1024)), 'ko');
}

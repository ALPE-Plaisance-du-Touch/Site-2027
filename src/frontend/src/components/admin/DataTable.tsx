import type { ReactNode } from 'react';

export interface Column<Row> {
  header: string;
  /** Keeps the cell on one line, for a date. */
  isCompact?: boolean;
  /** Share of the table, such as `w-1/4`: gives the same columns to two tables of a page. */
  width?: string;
  cell: (row: Row) => ReactNode;
}

interface DataTableProps<Row> {
  /** What the table lists, for screen readers: the page title already shows it. */
  caption: string;
  columns: Column<Row>[];
  /** The column that names the row: the first one, unless it holds controls. */
  rowHeader?: number;
  rows: Row[];
  rowKey: (row: Row) => string | number;
  /** Shown instead of the table when there is nothing to list. */
  empty: string;
}

/** A list. On a phone it scrolls inside its frame, which takes the focus to allow the arrow keys. */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  rowHeader = 0,
}: DataTableProps<Row>) {
  if (rows.length === 0) {
    return (
      <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">
        {empty}
      </p>
    );
  }

  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      // "relative" keeps the texts for screen readers, which are absolute, inside the frame.
      className="relative overflow-x-auto rounded-lg border border-line-subtle bg-card shadow-sm"
    >
      <table className="w-full min-w-narrow border-collapse text-left text-base leading-normal">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-page-muted">
            {columns.map(({ header, width = '' }) => (
              <th key={header} scope="col" className={`px-5 py-3 text-sm ${width}`}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            // Centred: a text, a badge and a button of one row do not have the same height.
            <tr key={rowKey(row)} className="border-t border-line-subtle align-middle">
              {columns.map(({ header, cell, isCompact }, index) =>
                index === rowHeader ? (
                  <th key={header} scope="row" className={`px-5 py-4 font-regular ${isCompact ? 'whitespace-nowrap' : ''}`}>
                    {cell(row)}
                  </th>
                ) : (
                  <td
                    key={header}
                    className={`px-5 py-4 ${isCompact ? 'whitespace-nowrap' : ''}`}
                  >
                    {cell(row)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

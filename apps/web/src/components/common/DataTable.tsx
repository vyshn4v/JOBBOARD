import type { ReactNode } from 'react';

export interface DataTableColumn {
  key: string;
  label: string;
}

interface DataTableProps {
  tableId: string;
  captionId: string;
  caption: string;
  columns: DataTableColumn[];
  children: ReactNode;
}

export function DataTable({
  tableId,
  captionId,
  caption,
  columns,
  children
}: DataTableProps) {
  return (
    <div tabIndex={0} role="region" aria-labelledby={captionId} className="table-wrapper">
      <table id={tableId} className="stripe-table">
        <caption id={captionId} className="visually-hidden">
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

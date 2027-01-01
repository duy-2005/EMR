import React, { useId } from 'react';

interface DataTableProps {
  caption: string;
  headers: React.ReactNode[];
  children: React.ReactNode;
  minWidth?: number;
}

export const DataTable: React.FC<DataTableProps> = ({
  caption,
  headers,
  children,
  minWidth,
}) => {
  const captionId = useId();
  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="table-wrapper"
    >
      <table className="emr-table" style={minWidth ? { minWidth } : undefined}>
        <caption id={captionId} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
          {caption}
        </caption>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
};

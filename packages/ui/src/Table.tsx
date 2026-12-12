import type { ReactNode } from "react";

export interface TableColumn<T> {
  key: keyof T;
  title: string;
  render?: (value: T[keyof T], row: T) => ReactNode;
}

interface TableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  emptyMessage?: string;
}

export default function Table<T extends { id: string | number }>({
  columns,
  data,
  emptyMessage = "No records found."
}: TableProps<T>) {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-gray-200 bg-white">

      <table className="w-full text-left text-sm">

        <thead className="bg-gray-50 text-gray-600">
          <tr>
            {columns.map((column) => (
              <th
                key={String(column.key)}
                className="whitespace-nowrap px-6 py-4 font-semibold"
              >
                {column.title}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-gray-100">

          {data.length > 0 ? (
            data.map((row) => (
              <tr
                key={row.id}
                className="transition-colors hover:bg-gray-50"
              >
                {columns.map((column) => (
                  <td
                    key={String(column.key)}
                    className="whitespace-nowrap px-6 py-4 text-gray-700"
                  >
                    {column.render
                      ? column.render(row[column.key], row)
                      : String(row[column.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={columns.length}
                className="px-6 py-10 text-center text-gray-500"
              >
                {emptyMessage}
              </td>
            </tr>
          )}

        </tbody>
      </table>

    </div>
  );
}
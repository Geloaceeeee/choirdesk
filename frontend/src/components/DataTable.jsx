import { Inbox } from "lucide-react";

export default function DataTable({ columns, rows, loading, emptyText = "No records found." }) {
  if (loading) return <p className="p-8 text-center text-sm">Loading...</p>;

  if (!rows.length) {
    return (
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ironside">
          <Inbox size={26} />
        </span>
        <p className="text-sm">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl">
      <table className="w-full text-left text-sm">
        <thead className="bg-sand/50">
          <tr>
            {columns.map((col) => (
              <th key={col.key} className="whitespace-nowrap px-4 py-3 text-xs font-bold uppercase tracking-wide text-ironside">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-sand transition even:bg-cream/30 hover:bg-cream/70">
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3.5 align-middle">
                  {col.render ? col.render(row) : row[col.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function cell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Stops spreadsheet programs from running text like "=SUM(...)" as a formula
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportCsv(filename, columns, rows) {
  const header = columns.map((c) => cell(c.label)).join(",");
  const lines = rows.map((row) =>
    columns.map((c) => cell(c.csv ? c.csv(row) : row[c.key])).join(",")
  );
  // The BOM makes Excel read accented characters correctly
  const blob = new Blob(["\uFEFF" + [header, ...lines].join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
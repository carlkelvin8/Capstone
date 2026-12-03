export function parseCsv(text: string): Record<string, string>[] {
    if (text.length > 500000)
        throw new Error("CSV must be at most 500 KB.");
    const rows: string[][] = [];
    let row: string[] = [], cell = "", quoted = false;
    text = text.replace(/^\uFEFF/, "");
    for (let i = 0; i <= text.length; i++) {
        const c = text[i];
        if (c === '"') {
            if (quoted && text[i + 1] === '"') {
                cell += '"';
                i++;
            }
            else if (quoted || !cell)
                quoted = !quoted;
            else
                throw new Error("Invalid CSV quote.");
        }
        else if (!quoted && (c === "," || c === "\n" || c === undefined)) {
            row.push(cell.trim());
            cell = "";
            if (c !== ",") {
                if (row.some(Boolean))
                    rows.push(row);
                row = [];
            }
        }
        else if (c !== "\r" || quoted)
            cell += c ?? "";
    }
    if (quoted)
        throw new Error("Unclosed CSV quote.");
    const headers = rows.shift()?.map(h => h.toLowerCase()) ?? [];
    if (!headers.length || new Set(headers).size !== headers.length)
        throw new Error("CSV requires unique headers.");
    if (rows.length > 200)
        throw new Error("Import at most 200 rows per batch.");
    return rows.map((values, index) => { if (values.length !== headers.length)
        throw new Error(`Row ${index + 2}: wrong number of columns.`); return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""])); });
}

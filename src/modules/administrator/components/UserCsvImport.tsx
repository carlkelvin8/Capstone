"use client";
import { useState, useTransition } from "react";
import { importUsers } from "../import-users";
import { Button } from "@/shared/ui/button";
export function UserCsvImport() {
    const [csv, setCsv] = useState("");
    const [results, setResults] = useState<Array<{
        row: number;
        email: string;
        status: string;
    }>>([]);
    const [error, setError] = useState("");
    const [pending, start] = useTransition();
    function run(execute: boolean) { start(async () => {
        setError("");
        const result = await importUsers(csv, execute);
        if (!result.ok || !result.data) {
            setError(result.error?.message ?? "Import failed.");
            return;
        }
        setResults(result.data);
    }); }
    return <div className="space-y-4"><p className="text-sm">Columns: <code>full_name,email,role,class_codes</code>. Use student or teacher. Separate student class join codes with semicolons. Leave class_codes blank for teachers. Maximum 200 rows / 500 KB. Import sends account invitations using the existing account setup flow; matching active accounts are reused.</p><a className="underline" download="users-template.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent('full_name,email,role,class_codes\nAlex Cruz,alex@example.edu,student,CLASS123;CLASS456\nAna Reyes,ana@example.edu,teacher,\n')}>Download CSV template</a><label className="block">CSV file<input className="block" type="file" accept=".csv,text/csv" disabled={pending} onChange={async (e) => { const f = e.target.files?.[0]; if (!f)
        return; if (f.size > 500000) {
        setError("CSV exceeds 500 KB.");
        return;
    } setCsv(await f.text()); setResults([]); }}/></label><label className="block">CSV content<textarea className="mt-2 min-h-40 w-full rounded border bg-background p-3" value={csv} disabled={pending} onChange={e => { setCsv(e.target.value); setResults([]); }}/></label><div className="flex gap-3"><Button disabled={pending || !csv} onClick={() => run(false)}>Validate CSV</Button><Button disabled={pending || !csv} onClick={() => run(true)}>Import & Enroll</Button></div>{error ? <p role="alert">{error}</p> : null}{pending ? <p role="status">Processing…</p> : null}<ul className="space-y-2">{results.map(r => <li className="rounded border p-3 text-sm" key={r.row}>Row {r.row}: {r.email} — {r.status}</li>)}</ul></div>;
}

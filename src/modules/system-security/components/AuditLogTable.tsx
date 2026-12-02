import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { EmptyState } from "@/shared/ui/empty-state";
import type { SecurityAuditLogRecord } from "../db";

interface AuditLogTableProps {
  logs: SecurityAuditLogRecord[];
}

export function AuditLogTable({ logs }: AuditLogTableProps) {
  if (logs.length === 0) {
    return (
      <EmptyState
        title="No security events recorded"
        description="Audit events for sign-ins, role updates, and policy changes will appear here once Supabase is connected and active."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Timestamp</TableHead>
          <TableHead>Action</TableHead>
          <TableHead>Resource</TableHead>
          <TableHead>Actor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.id}>
            <TableCell className="font-mono text-xs">
              {new Date(log.created_at).toLocaleString()}
            </TableCell>
            <TableCell className="font-medium">{log.action}</TableCell>
            <TableCell className="text-muted-foreground">
              {log.resource_type}
              {log.resource_id ? ` (${log.resource_id})` : ""}
            </TableCell>
            <TableCell className="font-mono text-xs">
              {log.actor_id ?? "system"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

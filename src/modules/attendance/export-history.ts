export interface AttendanceExportJob {
  id: string;
  classroomName: string;
  fromDate: string;
  toDate: string;
  status: "queued" | "processing" | "completed" | "failed";
  rowCount: number;
  createdAt: string;
  expiresAt: string | null;
  errorMessage: string | null;
}

export interface AttendanceExportHistoryPage {
  active: AttendanceExportJob[];
  recent: AttendanceExportJob[];
  nextCursor: string | null;
}

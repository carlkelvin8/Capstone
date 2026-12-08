"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/shared/ui/button";
import type { AttendanceReportClassroom } from "../db";
import { AttendanceExportButton } from "./AttendanceExportButton";
import { AttendanceExportHistory } from "./AttendanceExportHistory";

interface Props {
  classrooms: AttendanceReportClassroom[];
  filters: { classroomId?: string; fromDate: string; toDate: string };
  schoolDate: string;
  exportDisabled: boolean;
  showHistory: boolean;
}

export function AttendanceReportExportPanel({ classrooms, filters, schoolDate, exportDisabled, showHistory }: Props) {
  const [revision, setRevision] = useState(0);

  return (
    <>
      <form method="get" className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_auto] xl:items-end">
        <div className="min-w-0">
          <label htmlFor="classroomId" className="mb-1.5 block text-sm font-medium">Class</label>
          <select id="classroomId" name="classroomId" defaultValue={filters.classroomId ?? ""} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">All my classes</option>
            {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="fromDate" className="mb-1.5 block text-sm font-medium">From date</label>
          <input id="fromDate" name="fromDate" type="date" max={schoolDate} required defaultValue={filters.fromDate} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="min-w-0">
          <label htmlFor="toDate" className="mb-1.5 block text-sm font-medium">To date</label>
          <input id="toDate" name="toDate" type="date" max={schoolDate} required defaultValue={filters.toDate} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1">
          <Button type="submit" className="flex-1 sm:flex-none"><CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />Apply filters</Button>
          <AttendanceExportButton filters={filters} disabled={exportDisabled} onQueued={() => setRevision((value) => value + 1)} />
        </div>
      </form>
      {showHistory ? <AttendanceExportHistory revision={revision} /> : null}
    </>
  );
}

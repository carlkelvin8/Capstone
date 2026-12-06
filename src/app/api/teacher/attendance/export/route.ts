export { POST } from "./jobs/route";

export async function GET(): Promise<Response> {
  return Response.json(
    { error: "Start an attendance export from the Attendance reports page." },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "private, no-store" } },
  );
}

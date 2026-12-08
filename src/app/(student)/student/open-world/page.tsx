import { redirect } from "next/navigation";

export default function StudentOpenWorldRoute() {
  redirect("/student/worlds?mode=open-world");
}

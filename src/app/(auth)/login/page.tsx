import { LoginPage } from "@/modules/authentication/pages/LoginPage";

interface LoginRouteProps {
  searchParams: Promise<{ reason?: string }>;
}

export default async function LoginRoute({ searchParams }: LoginRouteProps) {
  const params = await searchParams;
  return <LoginPage reason={params.reason} />;
}

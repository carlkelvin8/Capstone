import { VerifyEmailPage } from "@/modules/authentication/pages/VerifyEmailPage";

interface VerifyEmailRouteProps {
  searchParams: Promise<{ email?: string }>;
}

export default async function VerifyEmailRoute({
  searchParams,
}: VerifyEmailRouteProps) {
  const params = await searchParams;
  return <VerifyEmailPage email={params.email} />;
}

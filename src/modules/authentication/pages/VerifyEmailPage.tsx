import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { VerifyEmailForm } from "../components/VerifyEmailForm";

interface VerifyEmailPageProps {
  email?: string;
}

export function VerifyEmailPage({ email }: VerifyEmailPageProps) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Verify your email</CardTitle>
          <CardDescription>
            Check your inbox for a verification link, or request a new one below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VerifyEmailForm defaultEmail={email} />
        </CardContent>
      </Card>
    </div>
  );
}

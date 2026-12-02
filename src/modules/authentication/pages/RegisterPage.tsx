import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { RegisterForm } from "../components/RegisterForm";

export function RegisterPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Create a QuestLearn account</CardTitle>
          <CardDescription>
            New accounts start with the student role. Teachers and administrators are provisioned by an administrator.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RegisterForm />
        </CardContent>
      </Card>
    </div>
  );
}

import { AuthShell } from "../components/AuthShell";
import { RegisterForm } from "../components/RegisterForm";

export function RegisterPage() {
  return (
    <AuthShell
      mode="register"
      title="Create your account"
      subtitle="Join as a student and start your first quest in minutes."
    >
      <RegisterForm />
      <p className="auth-roles">
        New accounts start with the student role. Teachers and administrators
        are provisioned by an administrator.
      </p>
    </AuthShell>
  );
}

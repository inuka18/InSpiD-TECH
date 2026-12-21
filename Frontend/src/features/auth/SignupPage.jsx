import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Logo } from "../../components/layout/Logo";
import { useRole } from "../../context/RoleContext";

export function SignupPage() {
  const { register, isAuthenticated, loading } = useRole();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [role, setRole] = useState("TeamMember");
  const [customRole, setCustomRole] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && isAuthenticated) return <Navigate to={location.state?.from || "/"} replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const resourceRole = role === "PM" ? "Project Manager" : jobTitle === "Other" ? customRole.trim() : jobTitle;
      if (!resourceRole) {
        setError("Choose or enter your resource role.");
        return;
      }
      await register({ name: name.trim(), jobTitle: resourceRole, role, email: email.trim(), password });
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(err.message || "Could not create your account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 80% 60% at 50% -10%, hsl(var(--primary) / 0.16), transparent), radial-gradient(ellipse 60% 50% at 100% 100%, hsl(var(--primary) / 0.10), transparent)" }}
      />
      <div className="relative w-full max-w-sm animate-fade-in">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <Logo imgClassName="h-8" />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Create your account</h1>
            <p className="mt-1 text-sm text-muted-foreground">Join your InSpiD-TECH workspace</p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" autoComplete="name" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="accountRole">Account type</Label>
              <select id="accountRole" value={role} onChange={(event) => setRole(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="TeamMember">Team Member</option>
                <option value="PM">Project Manager</option>
              </select>
            </div>
            {role === "TeamMember" && <div className="space-y-1.5">
              <Label htmlFor="jobTitle">Resource role</Label>
              <select id="jobTitle" required value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="" disabled>Select your role</option>
                <option>Quality Assurance</option>
                <option>QA Engineer</option>
                <option>Backend Developer</option>
                <option>Frontend Developer</option>
                <option>DevOps Engineer</option>
                <option>Security Engineer</option>
                <option>Data Analyst</option>
                <option>UX/UI Designer</option>
                <option value="Other">Other</option>
              </select>
              {jobTitle === "Other" && <Input aria-label="Custom resource role" required maxLength={100} placeholder="Enter your resource role" value={customRole} onChange={(event) => setCustomRole(event.target.value)} />}
            </div>}
            {role === "PM" && <p className="text-xs text-muted-foreground">Project Managers can create and manage their own projects.</p>}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <Input id="confirmPassword" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-status-dropped-fg/30 bg-status-dropped-bg px-3 py-2 text-sm text-status-dropped-fg">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create account
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            {role === "PM" ? "After signing up, create a project from your dashboard." : "After signing up, ask a Project Manager to add your email to a project."}
          </p>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already have an account? <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">Log in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

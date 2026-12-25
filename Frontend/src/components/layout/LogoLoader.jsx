import { Logo } from "./Logo";

export function LogoLoader({ label = "Loading" }) {
  return (
    <div role="status" aria-label={label} className="relative flex h-32 w-48 items-center justify-center">
      <span className="absolute inset-1 rounded-3xl border-2 border-primary/15 border-t-primary motion-safe:animate-spin" />
      <span className="absolute inset-4 rounded-2xl bg-primary/10 blur-md motion-safe:animate-pulse" />
      <Logo className="relative z-10 rounded-lg bg-transparent px-0 py-0 shadow-none ring-0 motion-safe:animate-pulse" imgClassName="h-14 dark:brightness-0 dark:invert" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

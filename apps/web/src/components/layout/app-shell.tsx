import Link from "next/link";
import { SignInButton } from "@/components/auth/sign-in-button";
import { Logo } from "@/components/brand/logo";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/workforce", label: "Human Workforce" },
  { href: "/models", label: "Models" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="min-h-screen bg-[#050505]">
      <header className="border-b border-white/[0.06] bg-[#050505]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-10">
          <Logo href="/" size="md" />
          <nav className="hidden items-center gap-8 md:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm font-medium tracking-wide text-zinc-300 transition-colors hover:text-[#FFD970]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <SignInButton label="Sign In" />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        {title && (
          <h1 className="font-heading mb-10 text-3xl font-semibold text-white md:text-4xl">
            {title}
          </h1>
        )}
        {children}
      </main>
    </div>
  );
}

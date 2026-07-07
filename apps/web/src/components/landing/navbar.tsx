import Link from "next/link";
import { SignInButton } from "@/components/auth/sign-in-button";
import { Logo } from "@/components/brand/logo";

const links = [
  { href: "/marketplace", label: "Marketplace" },
  { href: "/workforce", label: "Human Workforce" },
  { href: "#how-it-works", label: "How it works" },
];

export function Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-[#050505]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-10">
        <Logo href="/" size="md" priority />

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

        <SignInButton />
      </div>
    </header>
  );
}

import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Cropped wordmark aspect ratio (w / h) after trimming canvas padding */
const LOGO_ASPECT = 787 / 128;

const SIZES = {
  sm: 28,
  md: 36,
  lg: 44,
} as const;

type LogoSize = keyof typeof SIZES;

interface LogoProps {
  /** When set, wraps the logo in a link. Omit for decorative use only. */
  href?: string;
  size?: LogoSize;
  className?: string;
  priority?: boolean;
}

export function Logo({
  href,
  size = "md",
  className,
  priority = false,
}: LogoProps) {
  const height = SIZES[size];
  const width = Math.round(height * LOGO_ASPECT);

  const image = (
    <Image
      src="/logo.png"
      alt="Immortal"
      width={width}
      height={height}
      priority={priority}
      className={cn("block h-auto w-auto max-w-full object-contain object-left", className)}
      style={{ height, width: "auto" }}
    />
  );

  if (!href) return image;

  return (
    <Link href={href} className="inline-flex shrink-0 items-center">
      {image}
    </Link>
  );
}

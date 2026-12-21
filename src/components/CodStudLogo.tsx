import Link from "next/link";
import { Code2 } from "lucide-react";

interface CodStudLogoProps {
  variant?: "light" | "dark";
  href?: string;
}

export function CodStudLogo({ variant = "light", href = "/" }: CodStudLogoProps) {
  const textColor = variant === "dark" ? "text-white" : "text-slate-900";
  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
        <Code2 className="h-5 w-5" />
      </span>
      <span className={`text-xl font-extrabold tracking-tight ${textColor}`}>
        Cod<span className="text-blue-600">Stud</span>
      </span>
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}

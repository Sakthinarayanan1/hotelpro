import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ItemImageSize = "xs" | "sm" | "md" | "lg" | "xl";

const sizeClasses: Record<ItemImageSize, string> = {
  xs: "h-8 w-8 rounded-md text-[10px]",
  sm: "h-10 w-10 text-xs",
  md: "h-14 w-14 text-sm",
  lg: "h-20 w-20 text-base",
  xl: "h-28 w-28 text-lg",
};

interface ItemImageProps {
  src?: string;
  name?: string;
  size?: ItemImageSize;
  className?: string;
}

function initialsFor(name?: string): string {
  if (!name) return "";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/**
 * Square item thumbnail with a consistent aspect ratio.
 * Falls back to a neutral initials tile when no image has been uploaded.
 */
export function ItemImage({
  src,
  name,
  size = "md",
  className,
}: ItemImageProps) {
  const initials = initialsFor(name);

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50",
        sizeClasses[size],
        className
      )}
    >
      {src ? (
        <img
          src={src}
          alt={name ? `${name} image` : "Item image"}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : initials ? (
        <span
          className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 font-medium tracking-wide text-slate-500"
          aria-label={name ? `${name} placeholder image` : "Item placeholder image"}
        >
          {initials}
        </span>
      ) : (
        <span className="flex h-full w-full items-center justify-center bg-slate-50 text-slate-300">
          <ImageIcon className="h-1/3 w-1/3" aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

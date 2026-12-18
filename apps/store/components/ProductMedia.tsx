import type { CSSProperties } from "react";

/**
 * One neutral placeholder for every product without a picture: a flat, colourless
 * surface with the brand mark faintly in the middle. Real images render normally.
 */
export function ProductMedia({
  src,
  alt,
  className,
  style,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  style?: CSSProperties;
}) {
  if (src) {
    // The fit is a class, not an inline style, so a page can override it at one
    // breakpoint (the product page shows the whole photo on phones).
    return <img src={src} alt={alt} className={`object-cover ${className ?? ""}`} style={{ width: "100%", height: "100%", ...style }} />;
  }
  return (
    <div className={`grid h-full w-full place-items-center bg-media ${className ?? ""}`} style={style}>
      <img
        src="/brand/logo.png"
        alt=""
        aria-hidden="true"
        style={{ width: "38%", maxWidth: 96, height: "auto", opacity: "var(--az-logo-opacity)" }}
      />
    </div>
  );
}

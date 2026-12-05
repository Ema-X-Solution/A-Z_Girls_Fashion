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
    return <img src={src} alt={alt} className={className} style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} />;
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

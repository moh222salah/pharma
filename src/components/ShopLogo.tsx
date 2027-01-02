/**
 * The shop's own logo, once he uploads one. Two pictures are stored - one drawn for the light theme
 * and one for the dark - and both are rendered; the stylesheet shows the one the current theme asks
 * for, so the choice is made before paint and no picture flashes in the wrong mode.
 */
export function ShopLogo({
  logo,
  className = "h-6 w-auto max-w-[120px] object-contain",
}: {
  logo?: { light: string | null; dark: string | null } | null;
  className?: string;
}) {
  if (!logo) return null;
  const light = logo.light ?? logo.dark;
  const dark = logo.dark ?? logo.light;
  if (!light && !dark) return null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={light as string} alt="" aria-hidden className={`shop-logo-light shrink-0 ${className}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dark as string} alt="" aria-hidden className={`shop-logo-dark shrink-0 ${className}`} />
    </>
  );
}

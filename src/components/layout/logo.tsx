import Link from "next/link";
export function Logo({ light = false }: { light?: boolean }) {
  return <Link href="/" aria-label="PISO home" className={`logo ${light ? "logo-light" : ""}`}>piso<span>.</span></Link>;
}

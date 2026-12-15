import Link from "next/link";
import { Logo } from "@/components/layout/logo";
export default function NotFound() {
  return <main id="main" className="standalone"><Logo /><p className="eyebrow">404 · A little off track</p><h1>This page isn’t here.</h1><p className="muted">Let’s get you back to where every peso has a purpose.</p><Link className="button button-primary" href="/">Back to home</Link></main>;
}

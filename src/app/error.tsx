"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main id="main" className="standalone" role="alert"><p className="eyebrow">Something went wrong</p><h1>We couldn’t load this page.</h1><p className="muted">Try again. If you’re offline, check your connection first.</p><Button onClick={reset}>Try again</Button><Link href="/" className="text-link">Return home</Link></main>;
}

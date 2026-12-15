import type { Metadata } from "next";
import { PreviewShell } from "@/components/layout/preview-shell";
import "./preview.css";
export const metadata: Metadata={title:"Product preview",robots:{index:false,follow:true}};
export default function PreviewLayout({children}:{children:React.ReactNode}) {return <PreviewShell>{children}</PreviewShell>;}

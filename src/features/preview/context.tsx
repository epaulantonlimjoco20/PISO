"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { formatPeso } from "@/lib/money";
import { applyDemoAction, demoSnapshot, initialDemoState, type DemoAction } from "./model";

function usePreviewState() {
  const [state, setState] = useState(initialDemoState);
  const current = useRef(state);
  function update(action: DemoAction) {
    const next = applyDemoAction(current.current, action);
    current.current = next;
    setState(next);
  }
  function reset() { const next = initialDemoState(); current.current = next; setState(next); }
  return { state, ...demoSnapshot(state), update, reset };
}
const Context = createContext<(ReturnType<typeof usePreviewState> & { hidden: boolean; toggle: () => void; money: (value: bigint) => string }) | null>(null);
export function PreviewProvider({ children }: {children:React.ReactNode}) {
  const demo = usePreviewState();
  const [hidden,setHidden]=useState(false);
  useEffect(()=>{ try { if(localStorage.getItem("piso-preview-private")==="true") queueMicrotask(()=>setHidden(true)); }catch{/* Storage is optional. */} },[]);
  const toggle=()=>setHidden(value=>{const next=!value;try{localStorage.setItem("piso-preview-private",String(next));}catch{/* Session-only. */}return next;});
  return <Context value={{...demo,hidden,toggle,money:(value)=>hidden?"••••••":formatPeso(value)}}>{children}</Context>;
}
export function usePreview() { const value = useContext(Context); if (!value) throw new Error("PreviewProvider is required."); return value; }

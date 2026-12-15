"use client";
import { useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/components/pwa/pwa-provider";
import type { DeletionView } from "./deletion-domain";

export function AccountDataPanel({request}:{request:DeletionView|null}){
  const online=useOnline(),router=useRouter(),lock=useRef(false),key=useRef("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  const pending=request?.status==="REQUESTED";
  async function download(){
    if(lock.current||!navigator.onLine)return;lock.current=true;setBusy(true);setError("");setMessage("");
    try{const response=await fetch("/api/account/export",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
      if(!response.ok){const result=await response.json();throw new Error(result.error||"Your export could not be prepared.");}
      const url=URL.createObjectURL(await response.blob()),link=document.createElement("a");link.href=url;link.download="piso-account.json";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage("Your account export is downloaded. Keep it somewhere private, especially on a shared device.");
    }catch(error){setError(error instanceof Error?error.message:"Check your connection and try again.");}finally{lock.current=false;setBusy(false);}
  }
  async function change(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current||!navigator.onLine)return;
    const values=new FormData(event.currentTarget),action=pending?"cancel":"request";
    if(action==="request"&&values.get("confirmation")!=="DELETE MY ACCOUNT"){setError("Type DELETE MY ACCOUNT to confirm your request.");return;}
    lock.current=true;setBusy(true);setError("");setMessage("");
    try{const response=await fetch("/api/account/deletion",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,version:request?.version??0,confirmation:values.get("confirmation")??undefined,key:key.current||(key.current=crypto.randomUUID())})});const result=await response.json();
      if(!response.ok){setError(result.error||"Your request could not be saved.");return;}key.current="";setMessage(result.message);router.refresh();
    }catch{setError("We could not confirm your request. Keep this page open and retry; your submission key is retained.");}finally{lock.current=false;setBusy(false);}
  }
  return <div className="account-data-panels" aria-busy={busy}>{error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="notice" role="status">{message}</p>}
    <section className="card settings-card"><h2 className="account-card-title">Take your records with you.</h2><p className="muted">Download your profile, setup, wallets, full ledger including corrected or removed entries, budgets, savings, bills, notifications and financial audit history. Money is encoded as exact centavo strings.</p><p className="field-hint">One consistent account snapshot, up to 25,000 financial records and 20 MB. Larger exports require assistance; the download fails rather than silently omitting records. Passwords, reset tokens and internal retry keys are excluded.</p><Button onClick={download} disabled={busy||!online}>{busy?"Working…":"Download account data (JSON)"}</Button></section>
    <section className="card settings-card"><h2 className="account-card-title">Request account deletion</h2><p className="muted">Export your records first. Submitting a request does not immediately delete your account. You can cancel while it is pending. Once processing begins, financial changes are frozen and cancellation is unavailable.</p><p className="field-hint">Processing removes your sign-in identity and application records. A minimal request receipt is retained for retries and recovery. Backup copies expire according to the operator’s disclosed retention policy. Private files, if present, need operator review before deletion can finish.</p>
      {request&&<p className="notice">Request {request.id} · {request.status.toLowerCase()} · {new Date(request.requestedAt).toLocaleDateString("en-PH",{timeZone:"UTC"})}</p>}
      <form method="post" onSubmit={change} className="profile-form"><fieldset className="form-fields" disabled={busy||!online}>{!pending&&<label className="field">Type DELETE MY ACCOUNT<input name="confirmation" autoComplete="off" spellCheck={false} required aria-describedby="deletion-warning"/></label>}<p id="deletion-warning" className="field-hint">This records a request for the operator. It does not transfer, refund or move real money.</p><Button variant={pending?"secondary":"default"} type="submit" disabled={busy||!online}>{busy?"Saving…":pending?"Cancel deletion request":"Submit deletion request"}</Button></fieldset></form>
    </section></div>;
}

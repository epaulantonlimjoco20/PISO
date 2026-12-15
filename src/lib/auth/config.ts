export function getAuthConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname))) return null;
    if (!isPublicAuthKey(key)) return null;
    if(parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=="/")return null;
    return { url, key };
  } catch { return null; }
}

export function isPublicAuthKey(key:string){
  if(key.startsWith("sb_publishable_")&&key.length>15)return true;
  if(key.startsWith("sb_secret_"))return false;
  try{const pieces=key.split(".");if(pieces.length!==3)return false;const payload=JSON.parse(atob(pieces[1].replaceAll("-","+").replaceAll("_","/")));return payload.role==="anon";}catch{return false;}
}
export function registrationEnabled(){return process.env.PISO_REGISTRATION_ENABLED==="true"||(process.env.NODE_ENV!=="production"&&process.env.PISO_REGISTRATION_ENABLED!=="false");}

export function appOrigin() {
  const value = process.env.NEXT_PUBLIC_APP_URL;
  if (!value && process.env.NODE_ENV === "production") throw new Error("Application origin is not configured.");
  const url = new URL(value || "http://localhost:3000");
  if(url.username||url.password||url.search||url.hash||url.pathname!=="/")throw new Error("Configure a canonical origin without credentials, query or path.");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("Use HTTPS for the application origin.");
  return url.origin;
}

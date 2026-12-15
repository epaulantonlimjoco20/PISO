import "server-only";
export function recordOperationalError(kind:"api"|"render"|"job",error:unknown){
  const row=typeof error==="object"&&error!==null?error as Record<string,unknown>:{};
  const code=typeof row.code==="string"&&["P1001","P2002","P2024","P2025"].includes(row.code)?row.code:"UNEXPECTED";
  const digest=typeof row.digest==="string"&&/^\d{1,20}$/.test(row.digest)?row.digest:undefined;
  // Never include messages, stacks, URLs, headers, tokens, owner IDs or payloads.
  console.error(JSON.stringify({event:"piso_error",kind,code,digest}));
}

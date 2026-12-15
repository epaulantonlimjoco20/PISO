// This module has no network or filesystem side effects. Operator tooling provides
// privileged ports; the browser and normal web application never import them.
export const PRIVATE_TABLE_PURGE_ORDER=["notifications","bill_payments","bill_occurrences","bills","savings_contributions","budget_warnings","budget_cycle_wallets","category_budgets","reservations","savings_goals","budget_cycles","financial_transactions","financial_audits","financial_operations","recovery_grants","onboarding_drafts","income_schedules","setup_plans","user_preferences","categories","wallets"] as const;
export type DeletionJobState={id:string;userId:string;status:string};
export type DeletionJobPort={claim(id:string):Promise<DeletionJobState|null>;hasPrivateObjects(owner:string):Promise<boolean>;deleteIdentity(owner:string):Promise<void>;purge(row:DeletionJobState):Promise<void>;failure(id:string,code:string):Promise<void>};
export async function processDeletion(port:DeletionJobPort,id:string){
  const row=await port.claim(id);if(!row)throw new Error("Deletion request not found.");
  if(row.status==="COMPLETED")return "completed";
  if(row.status==="CANCELLED")return "cancelled";
  if(row.status!=="PROCESSING")throw new Error("Deletion request is not ready.");
  let stage="STORAGE_REVIEW";
  try{
    if(await port.hasPrivateObjects(row.userId))throw new Error("Private storage requires operator review.");
    stage="AUTH_PROVIDER";await port.deleteIdentity(row.userId);
    stage="DATABASE_PURGE";await port.purge(row);
    return "completed";
  }catch{
    await port.failure(row.id,stage);
    throw new Error("Deletion is incomplete. Review the recorded stage and retry; the account remains frozen.");
  }
}

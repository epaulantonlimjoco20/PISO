const email=(value:string|undefined)=>value&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(value)?value:null;
const days=(value:string|undefined)=>value&&/^\d{1,4}$/.test(value)&&Number(value)>0?Number(value):null;
export function publicPolicy(env:Record<string,string|undefined>=process.env){return{
  operator:env.PISO_OPERATOR_NAME?.trim().slice(0,120)||null,
  supportEmail:email(env.PISO_SUPPORT_EMAIL),privacyEmail:email(env.PISO_PRIVACY_EMAIL),
  region:env.PISO_DATA_REGION?.trim().slice(0,120)||null,
  backupDays:days(env.PISO_BACKUP_RETENTION_DAYS),receiptDays:days(env.PISO_DELETION_RECEIPT_DAYS),logDays:days(env.PISO_LOG_RETENTION_DAYS),
};}

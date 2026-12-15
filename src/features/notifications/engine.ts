import { createHash } from "node:crypto";
import { FinanceError,uuidPattern,type FinanceTransaction,type MutationResult } from "../finance/domain.ts";
import type { NoticeView,NoticePreferences } from "./domain.ts";
export type NoticeTransaction=Pick<FinanceTransaction,"operation"|"saveOperation"|"audit">&{notice(id:string):Promise<NoticeView|null>;read(id:string|null):Promise<void>;preferences():Promise<NoticePreferences>;savePreferences(row:NoticePreferences):Promise<void>};
export type NoticeRepository={transaction<T>(owner:string,work:(tx:NoticeTransaction)=>Promise<T>):Promise<T>};
export async function executeNotices(repository:NoticeRepository,owner:string|null,input:Record<string,unknown>):Promise<MutationResult>{
 if(!owner)throw new FinanceError("Please log in again.",401);if(typeof input.key!=="string"||!uuidPattern.test(input.key))throw new FinanceError("Use a valid submission key.");const key=input.key,hash=createHash("sha256").update(JSON.stringify(Object.fromEntries(Object.keys(input).filter(k=>k!=="key"&&k!=="userId").sort().map(k=>[k,input[k]])))).digest("hex");
 return repository.transaction(owner,async tx=>{const replay=await tx.operation(key);if(replay){if(replay.requestHash!==hash)throw new FinanceError("That submission key was used with different details.",409);return replay.result;}let resultId=owner;
 if(input.action==="notification.read"){if(typeof input.id!=="string"||!uuidPattern.test(input.id))throw new FinanceError("Choose a valid notification.");const row=await tx.notice(input.id);if(!row)throw new FinanceError("Notification not found.",404);await tx.read(row.id);resultId=row.id;}
 else if(input.action==="notification.readAll")await tx.read(null);
 else if(input.action==="notification.preferences"){const before=await tx.preferences();for(const name of ["billNotifications","budgetNotifications","milestoneNotifications"])if(typeof input[name]!=="boolean")throw new FinanceError("Choose valid notification preferences.");const after={billNotifications:input.billNotifications as boolean,budgetNotifications:input.budgetNotifications as boolean,milestoneNotifications:input.milestoneNotifications as boolean};await tx.savePreferences(after);await tx.audit(owner,"notification.preferences",before,after);}
 else throw new FinanceError("Unknown notification operation.");
 const result={id:resultId,message:"Your notification changes are saved."};await tx.saveOperation(key,hash,result);return result;});
}

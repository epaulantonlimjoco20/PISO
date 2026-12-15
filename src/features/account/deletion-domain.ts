import { createHash, randomUUID } from "node:crypto";
import { uuidPattern, type MutationResult } from "@/features/finance/domain";
import { RequestError } from "@/lib/http";

export type DeletionView={id:string;userId:string;status:string;version:number;attempts:number;requestedAt:string;startedAt:string|null;cancelledAt:string|null;completedAt:string|null;lastError:string|null};
export type DeletionPort={request():Promise<DeletionView|null>;save(row:DeletionView):Promise<void>;operation(key:string):Promise<{requestHash:string;result:MutationResult}|null>;saveOperation(key:string,hash:string,result:MutationResult):Promise<void>};
export type DeletionRepository={transaction<T>(owner:string,work:(tx:DeletionPort)=>Promise<T>):Promise<T>};
export async function executeDeletionRequest(repository:DeletionRepository,owner:string|null,input:Record<string,unknown>):Promise<MutationResult>{
  if(!owner)throw new RequestError("Please log in again.",401);
  if(typeof input.key!=="string"||!uuidPattern.test(input.key))throw new RequestError("Use a valid submission key.");
  if(typeof input.action!=="string"||!["request","cancel"].includes(input.action))throw new RequestError("Choose a supported account action.");
  if(input.action==="request"&&input.confirmation!=="DELETE MY ACCOUNT")throw new RequestError("Type DELETE MY ACCOUNT to confirm your request.");
  const key=input.key,hash=createHash("sha256").update(JSON.stringify({action:input.action,confirmation:input.confirmation??null,version:input.version})).digest("hex");
  return repository.transaction(owner,async tx=>{
    const replay=await tx.operation(key);if(replay){if(replay.requestHash!==hash)throw new RequestError("That submission key was used for different details.",409);return replay.result;}
    const current=await tx.request();
    if(current&&["PROCESSING","COMPLETED"].includes(current.status))throw new RequestError("Account deletion has started and cannot be cancelled here.",409);
    if(input.version!==(current?.version??0))throw new RequestError("This request changed. Refresh and review it again.",409);
    const now=new Date().toISOString();
    if(input.action==="cancel"&&current?.status!=="REQUESTED")throw new RequestError("No pending deletion request is available.",409);
    const next:DeletionView=current?{...current,status:input.action==="cancel"?"CANCELLED":"REQUESTED",version:current.version+1,requestedAt:input.action==="request"?now:current.requestedAt,cancelledAt:input.action==="cancel"?now:null,lastError:null}:{id:randomUUID(),userId:owner,status:"REQUESTED",version:0,attempts:0,requestedAt:now,startedAt:null,cancelledAt:null,completedAt:null,lastError:null};
    await tx.save(next);
    const result={id:next.id,message:input.action==="cancel"?"Your deletion request is cancelled.":"Your deletion request is recorded. Your account has not been deleted. Export your records before processing begins."};
    await tx.saveOperation(key,hash,result);return result;
  });
}

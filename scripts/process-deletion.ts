import "dotenv/config";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { processDeletion,PRIVATE_TABLE_PURGE_ORDER,type DeletionJobPort,type DeletionJobState } from "../src/features/account/deletion-job.ts";

// Intentionally operator-only. Do not invoke from the normal build, CI or cron.
const args=process.argv.slice(2),requestId=args[0];
if(!requestId||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId)){console.error("Supply the deletion request UUID. Omit --execute to inspect safely.");process.exitCode=1;}
else{
  const connectionString=process.env.DIRECT_URL||process.env.DATABASE_URL;
  const pool=new pg.Pool({connectionString,max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:1000});
  try{
    if(!connectionString)throw new Error("Missing database configuration.");
    const inspect=await pool.query('SELECT id,status,"requestedAt","startedAt","completedAt","lastError" FROM account_deletion_requests WHERE id=$1::uuid',[requestId]);
    if(!inspect.rows.length)throw new Error("Request unavailable.");
    if(!args.includes("--execute"))console.log(JSON.stringify({dryRun:true,request:inspect.rows[0],next:"Review environment, export, private storage, backup retention and approval before executing."}));
    else{
      if(process.env.PISO_DELETION_APPROVAL!==requestId)throw new Error("Explicit approval must match this request UUID.");
      const url=process.env.NEXT_PUBLIC_SUPABASE_URL,secret=process.env.PISO_DELETION_SUPABASE_SECRET;
      if(!url||!secret||!(secret.startsWith("sb_secret_")||secret.split(".").length===3))throw new Error("Configure the separate operator Auth secret.");
      const parsed=new URL(url);if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.search||parsed.hash)throw new Error("Use the reviewed HTTPS Auth project URL.");
      const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}});
      const subject=(await pool.query('SELECT "userId",status,"authOrigin" FROM account_deletion_requests WHERE id=$1::uuid',[requestId])).rows[0];
      if(subject.authOrigin&&subject.authOrigin!==parsed.origin)throw new Error("The Auth project differs from the original deletion job.");
      if(subject.status==="COMPLETED"){
        const residual=await pool.query('SELECT 1 FROM users WHERE id=$1::uuid',[subject.userId]);
        const identity=await admin.auth.admin.getUserById(subject.userId as string);
        const absent=identity.error&&(identity.error.status===404||identity.error.code==="user_not_found");
        if(residual.rows.length||!absent)throw new Error("Completed deletion requires isolated restore review; never trust a restored receipt alone.");
      }
      if(subject.status!=="COMPLETED"&&subject.status!=="CANCELLED"){
        const identity=await admin.auth.admin.getUserById(subject.userId as string);
        const missing=identity.error&&(identity.error.status===404||identity.error.code==="user_not_found");
        if(identity.error&&!(missing&&subject.status==="PROCESSING"&&subject.authOrigin===parsed.origin))throw new Error("Cannot verify this request against the reviewed Auth project.");
        if(!identity.error&&identity.data.user?.id!==subject.userId)throw new Error("The Auth identity does not match the request.");
      }
      const transaction=async<T>(work:(client:pg.PoolClient)=>Promise<T>)=>{const client=await pool.connect();try{await client.query("BEGIN");await client.query("SET LOCAL statement_timeout='60s'");const result=await work(client);await client.query("COMMIT");return result;}catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}};
      const port:DeletionJobPort={
        claim:id=>transaction(async client=>{
          const lookup=await client.query('SELECT "userId" FROM account_deletion_requests WHERE id=$1::uuid',[id]);if(!lookup.rows.length)return null;
          const owner=lookup.rows[0].userId as string;
          await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[owner]);
          await client.query('SELECT id FROM users WHERE id=$1::uuid FOR UPDATE',[owner]);
          const locked=await client.query('SELECT id,"userId",status,"authOrigin" FROM account_deletion_requests WHERE id=$1::uuid FOR UPDATE',[id]);
          const row=locked.rows[0] as DeletionJobState;
          if(row.status==="COMPLETED"||row.status==="CANCELLED")return row;
          if(locked.rows[0].authOrigin&&locked.rows[0].authOrigin!==parsed.origin)throw new Error("Auth project changed.");
          await client.query('UPDATE users SET "deletionStartedAt"=COALESCE("deletionStartedAt",NOW()) WHERE id=$1::uuid',[owner]);
          await client.query('UPDATE account_deletion_requests SET status=\'PROCESSING\',"startedAt"=COALESCE("startedAt",NOW()),attempts=attempts+1,version=version+1,"lastError"=NULL,"authOrigin"=$2 WHERE id=$1::uuid',[id,parsed.origin]);
          return {...row,status:"PROCESSING"};
        }),
        async hasPrivateObjects(owner){
          const columns=await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='storage' AND table_name='objects'");
          if(!columns.rows.length)return false;
          const names=columns.rows.map(row=>row.column_name);
          if(!names.includes("owner_id")&&!names.includes("owner"))return true;
          const condition=[names.includes("owner_id")?'owner_id::text=$1':null,names.includes("owner")?'owner::text=$1':null].filter(Boolean).join(" OR ");
          const result=await pool.query(`SELECT 1 FROM storage.objects WHERE ${condition} LIMIT 1`,[owner]);return result.rows.length>0;
        },
        async deleteIdentity(owner){const {error}=await admin.auth.admin.deleteUser(owner,false);if(error&&error.status!==404&&error.code!=="user_not_found")throw new Error("Auth deletion failed.");},
        purge:row=>transaction(async client=>{
          await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[row.userId]);
          await client.query('SELECT id FROM users WHERE id=$1::uuid FOR UPDATE',[row.userId]);
          const current=await client.query('SELECT status FROM account_deletion_requests WHERE id=$1::uuid FOR UPDATE',[row.id]);
          if(current.rows[0]?.status==="COMPLETED")return;
          if(current.rows[0]?.status!=="PROCESSING")throw new Error("Request state changed.");
          for(const table of PRIVATE_TABLE_PURGE_ORDER)await client.query(`DELETE FROM "${table}" WHERE "userId"=$1::uuid`,[row.userId]);
          await client.query('DELETE FROM users WHERE id=$1::uuid',[row.userId]);
          await client.query('UPDATE account_deletion_requests SET status=\'COMPLETED\',"completedAt"=NOW(),"lastError"=NULL,version=version+1 WHERE id=$1::uuid',[row.id]);
        }),
        async failure(id,code){await pool.query('UPDATE account_deletion_requests SET "lastError"=$2 WHERE id=$1::uuid AND status=\'PROCESSING\'',[id,code]);},
      };
      console.log(JSON.stringify({requestId,result:await processDeletion(port,requestId)}));
    }
  }catch{console.error("Account deletion did not complete. Check reviewed configuration, approval and request status. No secret/error details are logged.");process.exitCode=1;}
  finally{await pool.end();}
}

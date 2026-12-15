import {randomUUID} from "node:crypto";
import {afterAll,beforeAll,describe,expect,it,vi} from "vitest";
vi.mock("server-only",()=>({}));
import {getDb} from "@/lib/db";
import {rateKey,rateLimitSql} from "@/lib/security/rate-limit";
import {executeDeletionRequest} from "@/features/account/deletion-domain";
import {deletionRepository} from "@/features/account/deletion-repository";
import {exportAccount} from "@/features/account/export";
import {withOwnerLock} from "@/features/finance/repository";
describe.skipIf(process.env.PISO_RUN_DB_TESTS!=="1"||!process.env.DATABASE_URL)("PostgreSQL release controls (disposable database only)",()=>{
  const ana=randomUUID(),bea=randomUUID(),key=rateKey("integration",randomUUID(),"disposable-integration-secret-32-chars");
  beforeAll(async()=>{await getDb().user.createMany({data:[{id:ana,displayName:"Ana integration"},{id:bea,displayName:"Bea integration"}]});await getDb().wallet.createMany({data:[{userId:ana,name:"Ana only",type:"CASH",openingBalanceCentavos:12345n},{userId:bea,name:"Bea private",type:"CASH",openingBalanceCentavos:67890n}]});});
  afterAll(async()=>{const db=getDb();await db.financialOperation.deleteMany({where:{userId:{in:[ana,bea]}}});await db.wallet.deleteMany({where:{userId:{in:[ana,bea]}}});await db.user.deleteMany({where:{id:{in:[ana,bea]}}});await db.accountDeletionRequest.deleteMany({where:{userId:{in:[ana,bea]}}});await db.requestRateLimit.deleteMany({where:{key}});await db.$disconnect();});
  it("enforces one shared durable window during concurrent submissions",async()=>{const results=await Promise.all(Array.from({length:20},()=>getDb().$queryRaw<Array<{key:string}>>(rateLimitSql(key,5,60))));expect(results.filter(rows=>rows.length).length).toBe(5);expect((await getDb().requestRateLimit.findUniqueOrThrow({where:{key}})).count).toBe(5);});
  it("serializes duplicate deletion requests and isolates the exported owner",async()=>{const input={action:"request",confirmation:"DELETE MY ACCOUNT",key:randomUUID(),version:0};const results=await Promise.all(Array.from({length:4},()=>executeDeletionRequest(deletionRepository,ana,input)));expect(new Set(results.map(row=>row.id)).size).toBe(1);const snapshot=JSON.parse(await exportAccount(ana,undefined));expect(snapshot.records.wallets.map((row:{name:string})=>row.name)).toEqual(["Ana only"]);expect(snapshot.records.wallets[0].openingBalanceCentavos).toBe("12345");expect(await getDb().accountDeletionRequest.count({where:{userId:bea}})).toBe(0);});
  it("rejects financial writers once operator processing freezes the account",async()=>{await getDb().user.update({where:{id:ana},data:{deletionStartedAt:new Date()}});const work=vi.fn();await expect(withOwnerLock(ana,work)).rejects.toMatchObject({status:410});expect(work).not.toHaveBeenCalled();});
});

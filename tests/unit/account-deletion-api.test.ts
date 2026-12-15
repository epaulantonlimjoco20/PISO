import {randomUUID} from "node:crypto";
import {beforeEach,expect,it,vi} from "vitest";
vi.mock("server-only",()=>({}));
const mocks=vi.hoisted(()=>({identity:vi.fn(),ensure:vi.fn(),rate:vi.fn(),execute:vi.fn()}));
vi.mock("@/lib/auth/server",()=>({currentUser:mocks.identity}));
vi.mock("@/lib/auth/profile",()=>({ensureProfile:mocks.ensure}));
vi.mock("@/lib/security/rate-limit",()=>({enforceRateLimit:mocks.rate}));
vi.mock("@/features/account/deletion-domain",()=>({executeDeletionRequest:mocks.execute}));
vi.mock("@/features/account/deletion-repository",()=>({deletionRepository:{}}));
import {POST} from "@/app/api/account/deletion/route";
import {FinanceError} from "@/features/finance/domain";
import {RequestError} from "@/lib/http";
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv("NEXT_PUBLIC_APP_URL","http://localhost:3000");mocks.identity.mockResolvedValue({id:"ana"});mocks.execute.mockResolvedValue({id:"request",message:"Recorded only"});});
function request(origin="http://localhost:3000",body:unknown={action:"request",userId:"bea",key:randomUUID(),confirmation:"DELETE MY ACCOUNT",version:0}){return new Request("http://localhost:3000/api/account/deletion",{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(body)});}
it("rejects anonymous requests before provisioning or persistence",async()=>{mocks.identity.mockResolvedValue(null);expect((await POST(request())).status).toBe(401);expect(mocks.ensure).not.toHaveBeenCalled();expect(mocks.execute).not.toHaveBeenCalled();});
it("rejects cross-origin or oversized requests before persistence",async()=>{expect((await POST(request("https://attacker.test"))).status).toBe(403);expect((await POST(request("http://localhost:3000",{confirmation:"x".repeat(17000)}))).status).toBe(413);expect(mocks.execute).not.toHaveBeenCalled();});
it("uses only the verified owner despite submitted IDs",async()=>{expect((await POST(request())).status).toBe(200);expect(mocks.execute).toHaveBeenCalledWith(expect.anything(),"ana",expect.objectContaining({userId:"bea"}));expect(mocks.rate).toHaveBeenCalledWith("account:deletion","ana",10,900);});
it("fails closed before deletion orchestration on exhausted limits",async()=>{mocks.rate.mockRejectedValue(new RequestError("Wait",429,undefined,900));expect((await POST(request())).status).toBe(429);expect(mocks.execute).not.toHaveBeenCalled();});
it("preserves safe freeze errors and hides unexpected database failures",async()=>{mocks.execute.mockRejectedValueOnce(new FinanceError("Deletion in progress",410));expect((await POST(request())).status).toBe(410);mocks.execute.mockRejectedValueOnce(new Error("private DSN and financial contents"));const response=await POST(request());expect(response.status).toBe(503);expect(JSON.stringify(await response.json())).not.toContain("DSN");});

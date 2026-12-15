vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(), enforceAuthRate: vi.fn() }));
import { beforeEach, afterEach, it, expect, vi } from "vitest";
vi.mock("server-only",()=>({}));
const mocks=vi.hoisted(()=>({identity:vi.fn(),mutate:vi.fn()}));
vi.mock("@/features/finance/service",()=>({financeIdentity:mocks.identity}));
vi.mock("@/features/targets/service",()=>({mutateTargets:mocks.mutate}));
import { POST } from "@/app/api/targets/route";
import { FinanceError } from "@/features/finance/domain";
beforeEach(()=>{vi.resetAllMocks();vi.stubEnv("NEXT_PUBLIC_APP_URL","http://localhost:3000");mocks.identity.mockResolvedValue({id:"verified"});});
afterEach(()=>vi.unstubAllEnvs());
const request=(origin="http://localhost:3000",body=JSON.stringify({userId:"foreign"}))=>new Request("http://localhost:3000/api/targets",{method:"POST",headers:{origin,"Content-Type":"application/json"},body});
it("authenticates independently and rejects foreign origins and oversized bodies",async()=>{
  mocks.identity.mockRejectedValueOnce(new FinanceError("Log in",401));expect((await POST(request())).status).toBe(401);
  expect((await POST(request("https://attacker.example"))).status).toBe(403);expect((await POST(request("http://localhost:3000",JSON.stringify({note:"x".repeat(17000)})))).status).toBe(413);expect(mocks.mutate).not.toHaveBeenCalled();
});
it("returns safe validation and internal error responses",async()=>{mocks.mutate.mockRejectedValueOnce(new FinanceError("Goal not found",404));expect((await POST(request())).status).toBe(404);mocks.mutate.mockRejectedValueOnce(new Error("private credentials"));const response=await POST(request());expect(response.status).toBe(503);expect(JSON.stringify(await response.json())).not.toContain("credentials");});

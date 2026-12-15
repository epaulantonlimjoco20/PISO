// @vitest-environment node
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";
import manifest from "@/app/manifest";

class WorkerRequest {
  url: string; method: string; mode: string; cache?: string; credentials?: string;
  constructor(value: string | WorkerRequest, options: Record<string,string> = {}) {
    const source = typeof value === "string" ? { url: new URL(value, "https://piso.test").href, method: "GET", mode: "cors" } : value;
    this.url = source.url; this.method = source.method; this.mode = source.mode; Object.assign(this, options);
  }
}
function worker() {
  const listeners = new Map<string,(event: unknown) => void>();
  const stored = new Map<string,Map<string,Response>>();
  const fetcher = vi.fn(async (request: WorkerRequest) => { void request; return new Response("public offline shell"); });
  const caches = {
    open: async (name: string) => {
      if (!stored.has(name)) stored.set(name,new Map());
      return { put: async (path: string,response: Response) => { stored.get(name)!.set(path,response); }, match: async (path: string) => stored.get(name)!.get(path) };
    },
    keys: async () => [...stored.keys()],
    delete: async (name: string) => stored.delete(name),
  };
  const claim = vi.fn();
  runInNewContext(readFileSync("public/sw.js","utf8"), { self: { location: { origin: "https://piso.test" }, clients: { claim }, addEventListener: (name: string,callback: (event: unknown)=>void) => listeners.set(name,callback) }, Request: WorkerRequest, Response, URL, caches, fetch: fetcher });
  async function lifecycle(name: string) { let pending: Promise<unknown> | undefined; listeners.get(name)!({ waitUntil: (value: Promise<unknown>) => { pending=value; } }); await pending; }
  function request(path: string,options: Record<string,string> = {}) { const respondWith=vi.fn(); listeners.get("fetch")!({ request: new WorkerRequest(path,options), respondWith }); return respondWith; }
  return { stored, fetcher, lifecycle, request, claim };
}
it("ships an installable standalone manifest and real PNG icons with declared dimensions", () => {
  const data = manifest(); expect(data).toMatchObject({ id:"/", name:expect.stringContaining("PISO"), short_name:"PISO", start_url:"/app", scope:"/", display:"standalone", prefer_related_applications:false });
  expect(data.icons?.some(icon => icon.sizes === "192x192")).toBe(true);
  expect(data.icons?.some(icon => icon.sizes === "512x512" && icon.purpose === "maskable")).toBe(true);
  for (const icon of data.icons!) { const bytes=readFileSync(`public${icon.src}`), size=Number(icon.sizes!.split("x")[0]); expect(bytes.subarray(1,4).toString()).toBe("PNG"); expect(bytes.readUInt32BE(16)).toBe(size); expect(bytes.readUInt32BE(20)).toBe(size); }
  expect(existsSync("public/icons/apple-touch-icon.png")).toBe(true);
});
it("precaches only the public fallback and icons, without credentials", async () => {
  const sw=worker(); await sw.lifecycle("install");
  const files=[...sw.stored.get("piso-public-v1")!.keys()];
  expect(files).toHaveLength(5); expect(files.every(path => path === "/offline.html" || path.startsWith("/icons/"))).toBe(true);
  expect(sw.fetcher.mock.calls.every(([request]) => (request as unknown as WorkerRequest).credentials === "omit")).toBe(true);
});
it("never intercepts API, RSC, export, cross-origin, or mutation requests", () => {
  const sw=worker();
  for (const [path,options] of [["/api/finance",{method:"POST"}], ["/api/profile",{method:"PATCH"}], ["/api/finance/export",{}], ["/app?_rsc=private",{}], ["https://another.test/icons/piso-192.png",{}], ["/icons/piso-192.png?private=1",{}]] as const) expect(sw.request(path,options)).not.toHaveBeenCalled();
  expect(sw.fetcher).not.toHaveBeenCalled(); expect(sw.stored.size).toBe(0);
});
it("loads private navigation from network with no-store and never puts it in Cache Storage", async () => {
  const sw=worker(); await sw.lifecycle("install"); sw.fetcher.mockResolvedValueOnce(new Response("private owner A balance"));
  const handler=sw.request("/app/wallets",{mode:"navigate"});
  expect(await (await handler.mock.calls[0][0]).text()).toBe("private owner A balance");
  expect((sw.fetcher.mock.calls.at(-1)![0] as unknown as WorkerRequest).cache).toBe("no-store");
  expect([...sw.stored.get("piso-public-v1")!.keys()]).not.toContain("/app/wallets");
});
it("returns only a generic offline page after a private navigation fails", async () => {
  const sw=worker(); await sw.lifecycle("install"); sw.fetcher.mockRejectedValueOnce(new Error("offline"));
  const response=await sw.request("/app/transactions?owner=another",{mode:"navigate"}).mock.calls[0][0];
  expect(await response.text()).toBe("public offline shell");
  expect([...sw.stored.get("piso-public-v1")!.keys()].some(path => path.includes("owner"))).toBe(false);
});
it("fails closed when the offline cache is unavailable and rejects a failed precache", async () => {
  const sw=worker(); sw.fetcher.mockRejectedValueOnce(new Error("offline"));
  const response=await sw.request("/app",{mode:"navigate"}).mock.calls[0][0]; expect(response.status).toBe(503); expect(await response.text()).not.toContain("balance:");
  sw.fetcher.mockResolvedValueOnce(new Response("unavailable",{status:503})); await expect(sw.lifecycle("install")).rejects.toThrow("Offline shell unavailable");
});
it("removes only obsolete PISO public caches on activation", async () => {
  const sw=worker(); sw.stored.set("piso-public-old",new Map()); sw.stored.set("another-application",new Map()); await sw.lifecycle("activate");
  expect(sw.stored.has("piso-public-old")).toBe(false); expect(sw.stored.has("another-application")).toBe(true); expect(sw.claim).toHaveBeenCalledOnce();
});

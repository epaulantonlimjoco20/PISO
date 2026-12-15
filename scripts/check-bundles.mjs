import { readdir,readFile,writeFile,mkdir } from "node:fs/promises";
import { gzipSync } from "node:zlib";
const root=new URL("../.next/static/chunks/",import.meta.url),rows=[];
for(const name of await readdir(root)){if(!name.endsWith(".js"))continue;const bytes=await readFile(new URL(name,root));rows.push({name,bytes:bytes.length,gzipBytes:gzipSync(bytes).length});}
rows.sort((a,b)=>b.gzipBytes-a.gzipBytes);
const total=rows.reduce((sum,row)=>sum+row.gzipBytes,0),report={scope:"All generated client JS chunks, not a per-route download or Core Web Vitals measurement",chunks:rows.length,totalGzipBytes:total,largest:rows.slice(0,8),limits:{singleGzipBytes:200*1024,totalGzipBytes:800*1024},passed:!!rows.length&&rows[0].gzipBytes<=200*1024&&total<=800*1024};
await mkdir(new URL("../test-results/",import.meta.url),{recursive:true});await writeFile(new URL("../test-results/phase8-bundles.json",import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;

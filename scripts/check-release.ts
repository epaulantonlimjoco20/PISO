import "dotenv/config";
import { releaseEnvironmentIssues } from "../src/lib/release.ts";
const issues=releaseEnvironmentIssues(process.env);
console.log(JSON.stringify({check:"environment-only",result:issues.some(row=>row.severity==="high")?"blocked":"configuration-valid",issues,notVerified:["Provider accounts and deployed permissions","Migrations and restore drill","Actual email/authentication and two-account journeys","Monitoring and retention enforcement","Physical-device PWA and accessibility","Release approval"]},null,2));
if(issues.some(row=>row.severity==="high"))process.exitCode=1;

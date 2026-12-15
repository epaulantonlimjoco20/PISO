import { timingSafeEqual } from "node:crypto";
export function authorizedReminderJob(header:string|null,secret:string|undefined){
 if(!secret||secret.length<32||!header?.startsWith("Bearer "))return false;
 const actual=Buffer.from(header.slice(7)),expected=Buffer.from(secret);
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}

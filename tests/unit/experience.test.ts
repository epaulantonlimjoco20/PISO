// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { themeBootstrap } from "@/lib/theme";
import { displayCalendarDate } from "@/lib/dates";

it("applies stored appearance before paint and tolerates unavailable storage", () => {
  for(const [saved,dark,expected] of [["dark",false,"dark"],["light",true,"light"],["system",true,"dark"],["system",false,"light"],["invalid",true,"light"]] as const) {
    const dataset:Record<string,string>={};
    runInNewContext(themeBootstrap,{localStorage:{getItem:()=>saved},document:{documentElement:{dataset}},matchMedia:()=>({matches:dark})});
    expect(dataset.theme).toBe(expected);
  }
  expect(() => runInNewContext(themeBootstrap,{localStorage:{getItem:()=>{throw new Error();}}})).not.toThrow();
});
it("formats ledger calendar dates without shifting their day and preserves invalid input safely", () => {
  expect(displayCalendarDate("2028-02-29")).toContain("29");
  expect(displayCalendarDate("2026-01-01")).toContain("1");
  expect(displayCalendarDate("2026-02-31")).toBe("2026-02-31"); expect(displayCalendarDate("invalid")).toBe("invalid");
});
function luminance(hex:string) {
  if(hex.length===4)hex="#"+hex.slice(1).split("").map(value=>value+value).join("");
  const channels=hex.match(/[a-f0-9]{2}/gi)!.map(value=>parseInt(value,16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
  return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
}
const ratio=(a:string,b:string)=>{const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
it("keeps body, muted and semantic text at AA contrast against both theme surfaces", () => {
  const css=readFileSync("src/app/globals.css","utf8");
  for(const selector of [":root",'[data-theme="dark"]']) {
    const block=css.slice(css.indexOf(`${selector} {`)).split("}")[0];
    const values=Object.fromEntries([...block.matchAll(/--([a-z-]+):(#[a-f0-9]{3,6})/gi)].map(match=>[match[1],match[2]]));
    for(const text of ["ink","muted","success","coral","warning","info"]) for(const background of ["surface","canvas"]) expect(ratio(values[text],values[background]),`${selector}: ${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
  }
});

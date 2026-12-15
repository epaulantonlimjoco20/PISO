import assert from "node:assert/strict";
import { parseCentavos, formatPeso, divideCentavos } from "../../src/lib/money/index.ts";

// Shared by Vitest and the dependency-free Node runner. They exercise the same cases.
export function registerMoneyCases(test:(name:string,fn:()=>void)=>unknown) {
  test("parses pesos into exact integer centavos",()=>{
    assert.equal(parseCentavos("125.50"),12550n);
    assert.equal(parseCentavos("0.01"),1n);
    assert.equal(parseCentavos(" 42.1 "),4210n);
    assert.equal(parseCentavos("0"),0n);
  });
  test("rejects malformed, negative, ambiguous, and excessive precision amounts",()=>{
    for(const invalid of ["","1,000","1.234","-1","+1","1e3","NaN","Infinity","01",".50","0x10","1.","10000000000000"]) {
      assert.throws(()=>parseCentavos(invalid),invalid);
    }
  });
  test("keeps large valid amounts exact beyond safe Number centavos",()=>{
    assert.equal(parseCentavos("9999999999999.99"),999999999999999n);
    assert.equal(formatPeso(999999999999999999n),"₱9,999,999,999,999,999.99");
  });
  test("formats PHP including zero and negative shortfalls",()=>{
    assert.equal(formatPeso(12550n),"₱125.50");
    assert.equal(formatPeso(0n),"₱0.00");
    assert.equal(formatPeso(-1n),"−₱0.01");
    assert.equal(formatPeso(-100000n),"−₱1,000.00");
  });
  test("divides daily spending downward without overspending a centavo",()=>{
    assert.equal(divideCentavos(10000n,3),3333n);
    assert.ok(divideCentavos(10000n,3)*3n<=10000n);
    assert.equal(divideCentavos(0n,4),0n);
  });
  test("does not disguise negative budgets as zero or understate fractional shortfalls",()=>{
    assert.equal(divideCentavos(-10000n,3),-3334n);
    assert.equal(divideCentavos(-1n,14),-1n);
    assert.equal(divideCentavos(-10000n,10),-1000n);
  });
  test("rejects zero, negative, fractional, infinite and unsafe budget-day counts",()=>{
    for(const days of [0,-1,1.5,Infinity,NaN,Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>divideCentavos(100n,days));
  });
}

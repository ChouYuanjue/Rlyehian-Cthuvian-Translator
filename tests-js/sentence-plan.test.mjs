import test from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/functions/translate.mjs";
import { translateDeterministic, realizePlannedClause } from "../netlify/functions/rc1-runtime.mjs";

const text = "The stars slumber.";
const clause = {predicate:"WAIT_DREAM_STASIS",tam:"present",polarity:"positive",parts:[
  {role:"grammar",text:"The"},{role:"subject",text:"stars"},{role:"predicate",text:"slumber"}
]};
async function run(t, input, mock, useLlm=true, env={}) {
  const overrides = { LLM_ENABLED:"true", PUBLIC_LLM_ENABLED:"true", LLM_DAILY_LIMIT_PER_IP:"0", LLM_API_KEY:"fixture", LLM_MODEL:"fixture", ...env };
  const old = Object.fromEntries(Object.keys(overrides).map(k=>[k,process.env[k]]));
  Object.assign(process.env,overrides);
  t.after(()=>{ for(const [k,v] of Object.entries(old)) if(v===undefined) delete process.env[k]; else process.env[k]=v; });
  let n=0;
  t.mock.method(globalThis,"fetch",async (url, init)=>{ n++; const req=JSON.parse(init.body);
    assert.equal(req.messages.at(-1).content,input); return mock();
  });
  const response=await handler(new Request("https://local/.netlify/functions/translate",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:input,useLlm})}));
  assert.equal(response.status,200);
  return {payload:await response.json(), calls:n};
}
function completion(clauses) {
  return Response.json({choices:[{message:{content:JSON.stringify({clauses})}}]});
}
test("a synonym not in the English verb table becomes an inflected RC-1 clause in one call",async t=>{
  assert.equal(translateDeterministic(text).analysis.fallback,"lexicalized_fragment");
  const {payload,calls}=await run(t,text,()=>completion([clause]));
  assert.equal(calls,1); assert.equal(payload.llm.mode,"sentence_plan"); assert.equal(payload.llm.used,true);
  assert.equal(payload.low,"llthorr-yr fhtagn"); assert.equal(payload.high,"llthorr fhtagn");
});
test("a dropped content word rejects the entire model plan without a second provider call",async t=>{
  const {payload,calls}=await run(t,text,()=>completion([{...clause,parts:clause.parts.slice(1)}]));
  assert.equal(calls,1); assert.equal(payload.llm.used,false); assert.equal(payload.llm.reason,"incomplete_sentence_plan"); assert.ok(payload.low);
});
test("an outage preserves local output and is never reported as AI translation",async t=>{
  const {payload,calls}=await run(t,text,()=>new Response("",{status:503}));
  assert.equal(calls,1); assert.equal(payload.llm.reason,"provider_http_error"); assert.equal(payload.llm.used,false); assert.ok(payload.low);
});
test("opting out does not transmit source",async t=>{
  const {payload,calls}=await run(t,text,()=>{throw Error("unexpected")},false);
  assert.equal(calls,0); assert.equal(payload.low,translateDeterministic(text).low);
});
test("a closed gate does not transmit source",async t=>{
  const {payload,calls}=await run(t,text,()=>{throw Error("unexpected")},true,{PUBLIC_LLM_ENABLED:"false",LLM_REQUIRE_GATE:"true",LLM_GATE_TOKEN:"secret"});
  assert.equal(calls,0); assert.equal(payload.llm.reason,"llm_gate_required");
});
test("registered terms keep their surface across grammatical roles despite a competing proposal",()=>{
  const existing={quendle:{rc:"r'luh-vren"}};
  for(const role of ["subject","object"]) {
    const rendered=realizePlannedClause(clause,[{role,words:["quendle"],roots:["SEE"]}], existing);
    assert.equal(rendered.ir.arguments[0].rc,"r'luh-vren");
    assert.match(rendered.low,role==="subject"?/r'luh-vren-yr/:/r'luh-vren-ef/);
  }
});

test("ordinary translation does not write to the term registry",async ()=>{
  const { readFile } = await import("node:fs/promises");
  const code = await readFile(new URL("../netlify/functions/translate.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(code.slice(0,code.indexOf("async function smoothReverseGloss")), /store\.set(?:JSON)?\(/,
    "ordinary forward and reverse translation code must not write visitor inputs to the registry");
});

test("sealed model arguments do not masquerade as a successful plan",async t=>{
  const input="The quendle slumbers.";
  const c={...clause,parts:[{role:"grammar",text:"The"},{role:"subject",text:"quendle"},{role:"predicate",text:"slumbers"}]};
  const {payload,calls}=await run(t,input,()=>completion([c]));
  assert.equal(calls,1); assert.equal(payload.llm.used,false);
  assert.equal(payload.llm.reason,"unresolved_sentence_plan");
});
test("known roots turn an unknown model argument into a real compound",async t=>{
  const input="The quendle slumbers.";
  const c={...clause,parts:[{role:"grammar",text:"The"},{role:"subject",text:"quendle",roots:["MNAHN","FMAGL"]},{role:"predicate",text:"slumbers"}]};
  const {payload}=await run(t,input,()=>completion([c]));
  assert.equal(payload.llm.used,true); assert.equal(payload.low,"mnahn-fmagl-yr fhtagn");
});

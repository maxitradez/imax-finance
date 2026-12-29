import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { Plus, History, X } from "lucide-react";

type Status = "planned"|"purchased"|"phase_1"|"phase_2"|"verification"|"funded"|"failed"|"breached"|"refunded"|"expired"|"cancelled";
type Challenge = {id:string;firm_name:string;challenge_name:string|null;account_size:number;fee_amount:number;currency:string;status:Status;current_phase:string|null;purchase_date:string|null;purchase_transaction_id:string|null;profit_target_pct:number|null;max_daily_drawdown_pct:number|null;max_total_drawdown_pct:number|null};
type Funded = {id:string;challenge_id:string;firm_name:string;account_size:number;currency:string;status:string;funded_date:string|null};
type Payout = {id:string;funded_account_id:string;amount:number;currency:string;payout_date:string;status:string;transaction_id:string|null;note:string|null};
type Refund = {id:string;challenge_id:string;amount:number;currency:string;refund_date:string;transaction_id:string;note:string|null};
const options:Status[]=["planned","purchased","phase_1","phase_2","verification","funded","failed","breached","refunded","expired","cancelled"];
const pretty=(s:string)=>s.replaceAll("_"," ").replace(/\b\w/g,x=>x.toUpperCase());
const money=(n:number,c:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:c,maximumFractionDigits:2}).format(n);
const field="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100";
export function PropFirmsWorkspace(){
 const [rows,setRows]=useState<Challenge[]>([]),[funded,setFunded]=useState<Funded[]>([]),[payouts,setPayouts]=useState<Payout[]>([]),[refunds,setRefunds]=useState<Refund[]>([]),[linkedTransactions,setLinkedTransactions]=useState<{id:string;amount:number;currency:string;transaction_type:string}[]>([]),[accounts,setAccounts]=useState<any[]>([]),[events,setEvents]=useState<any[]>([]);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [show,setShow]=useState(false),[expanded,setExpanded]=useState<string|null>(null),[payFor,setPayFor]=useState<Funded|null>(null),[refundFor,setRefundFor]=useState<Challenge|null>(null);
 const [form,setForm]=useState({firm:"",name:"",size:"",fee:"0",currency:"USD",status:"purchased" as Status,date:new Date().toISOString().slice(0,10),target:"",daily:"",max:"",phase:"Phase 1",feeAccount:""});
 const [pay,setPay]=useState({amount:"",currency:"USD",date:new Date().toISOString().slice(0,10),account:"",note:""});
 const [refund,setRefund]=useState({amount:"",currency:"USD",date:new Date().toISOString().slice(0,10),account:"",note:""});
 const load=async()=>{
  if(!supabase){setError("Database is not configured.");setLoading(false);return;}
  const {data:{user},error:u}=await supabase.auth.getUser();if(u||!user){setError(u?.message||"Sign in again.");setLoading(false);return;}
  const [c,f,p,a,e,r]=await Promise.all([
   supabase.from("prop_firm_challenges").select("*").eq("user_id",user.id).order("purchase_date",{ascending:false}),
   supabase.from("prop_firm_funded_accounts").select("*").eq("user_id",user.id).order("funded_date",{ascending:false}),
   supabase.from("prop_firm_payouts").select("*").eq("user_id",user.id).order("payout_date",{ascending:false}),
   supabase.from("accounts").select("id,name,currency").eq("user_id",user.id).eq("is_active",true),
   supabase.from("prop_firm_events").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100),
   supabase.from("prop_firm_refunds").select("*").eq("user_id",user.id).order("refund_date",{ascending:false})
  ]);
  const problem=c.error||f.error||p.error||a.error||e.error||r.error;if(problem){setError(problem.message);setLoading(false);return;}
  const challengeRows=(c.data||[]),payoutRows=(p.data||[]),refundRows=(r.data||[]);
  const transactionIds=[...new Set([...challengeRows.map((x:any)=>x.purchase_transaction_id),...payoutRows.map((x:any)=>x.transaction_id),...refundRows.map((x:any)=>x.transaction_id)].filter(Boolean))] as string[];
  let linked:any[]=[];
  if(transactionIds.length){
   const tx=await supabase.from("transactions").select("id,amount,currency,transaction_type").eq("user_id",user.id).in("id",transactionIds);
   if(tx.error){setError(tx.error.message);setLoading(false);return;}
   linked=tx.data||[];
  }
  setLinkedTransactions(linked.map((x:any)=>({...x,amount:Number(x.amount)})));
  setRows(challengeRows.map((x:any)=>({...x,account_size:Number(x.account_size),fee_amount:Number(x.fee_amount)})));
  setFunded((f.data||[]).map((x:any)=>({...x,account_size:Number(x.account_size)})));
  setPayouts(payoutRows.map((x:any)=>({...x,amount:Number(x.amount)})));
  setRefunds(refundRows.map((x:any)=>({...x,amount:Number(x.amount)})));
  setAccounts(a.data||[]);setEvents(e.data||[]);setLoading(false);
 };
 useEffect(()=>{load();},[]);
 const add=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase)return;
  const size=Number(form.size),fee=Number(form.fee),feeAccount=accounts.find(a=>a.id===form.feeAccount);if(!form.firm.trim()||size<=0||fee<0||!Number.isFinite(size)||!Number.isFinite(fee)){setError("Enter a firm, positive account size and valid fee.");return;}if(fee>0&&(!feeAccount||feeAccount.currency!==form.currency)){setError("Select a personal account in the same currency as the challenge fee. Add a matching-currency account first if needed.");return;}
  setSaving(true);setError("");setNotice("");
  try{
   const {data:{user},error:u}=await supabase.auth.getUser();if(u||!user)throw u||new Error("Sign in again.");
   let feeTransactionId:string|null=null;
   if(fee>0&&feeAccount){
    let cat=await supabase.from("categories").select("id").eq("user_id",user.id).eq("name","Prop Firm Fees").eq("kind","expense").maybeSingle();
    if(cat.error)throw cat.error;
    let categoryId=cat.data?.id;
    if(!categoryId){const made=await supabase.from("categories").insert({user_id:user.id,name:"Prop Firm Fees",kind:"expense"}).select("id").single();if(made.error)throw made.error;categoryId=made.data.id;}
    const tx=await supabase.from("transactions").insert({user_id:user.id,account_id:feeAccount.id,category_id:categoryId,transaction_type:"expense",amount:fee,currency:feeAccount.currency,transaction_date:form.date,description:"Prop firm challenge fee - "+form.firm.trim()}).select("id").single();
    if(tx.error)throw tx.error;feeTransactionId=tx.data.id;
   }
   const saved=await supabase.from("prop_firm_challenges").insert({user_id:user.id,firm_name:form.firm.trim(),challenge_name:form.name.trim()||null,challenge_type:"evaluation",account_size:size,fee_amount:fee,currency:form.currency,status:form.status,purchase_date:form.date,current_phase:form.phase,profit_target_pct:form.target?Number(form.target):null,max_daily_drawdown_pct:form.daily?Number(form.daily):null,max_total_drawdown_pct:form.max?Number(form.max):null,purchase_transaction_id:feeTransactionId}).select("*").single();
   if(saved.error){if(feeTransactionId)await supabase.from("transactions").delete().eq("user_id",user.id).eq("id",feeTransactionId);throw saved.error;}
   const ev=await supabase.from("prop_firm_events").insert({user_id:user.id,challenge_id:saved.data.id,event_type:"created",to_status:form.status,event_date:form.date,note:"Challenge registered"});
   if(ev.error)throw ev.error;
   setRows(old=>[{...saved.data,account_size:Number(saved.data.account_size),fee_amount:Number(saved.data.fee_amount)},...old]);if(feeTransactionId)setLinkedTransactions(old=>[...old,{id:feeTransactionId!,amount:fee,currency:form.currency,transaction_type:"expense"}]);setShow(false);setNotice("Challenge saved. Advertised capital remains separate from personal assets.");
   setForm({firm:"",name:"",size:"",fee:"0",currency:"USD",status:"purchased",date:new Date().toISOString().slice(0,10),target:"",daily:"",max:"",phase:"Phase 1",feeAccount:""});
  }catch(x){setError(x instanceof Error?x.message:"Could not save challenge.");}finally{setSaving(false);}
 };
 const updateStatus=async(c:Challenge,status:Status)=>{
  if(!supabase||status===c.status)return;setSaving(true);setError("");setNotice("");
  try{
   const {data:{user},error:u}=await supabase.auth.getUser();if(u||!user)throw u||new Error("Sign in again.");
   const date=new Date().toISOString().slice(0,10);
   const updated=await supabase.from("prop_firm_challenges").update({status,current_phase:status==="phase_1"?"Phase 1":status==="phase_2"?"Phase 2":status==="verification"?"Verification":c.current_phase,result_date:["funded","failed","breached","refunded","expired","cancelled"].includes(status)?date:null}).eq("user_id",user.id).eq("id",c.id).select("*").single();
   if(updated.error)throw updated.error;
   const ev=await supabase.from("prop_firm_events").insert({user_id:user.id,challenge_id:c.id,event_type:"status_changed",from_status:c.status,to_status:status,event_date:date,note:"Status updated"});if(ev.error)throw ev.error;
   if(status==="funded"&&!funded.some(x=>x.challenge_id===c.id)){
    const f=await supabase.from("prop_firm_funded_accounts").insert({user_id:user.id,challenge_id:c.id,firm_name:c.firm_name,account_size:c.account_size,currency:c.currency,status:"active",funded_date:date}).select("*").single();if(f.error)throw f.error;setFunded(old=>[{...f.data,account_size:Number(f.data.account_size)},...old]);
   }
   setRows(old=>old.map(x=>x.id===c.id?{...updated.data,account_size:Number(updated.data.account_size),fee_amount:Number(updated.data.fee_amount)}:x));
   setEvents(old=>[{id:crypto.randomUUID(),challenge_id:c.id,event_type:"status_changed",from_status:c.status,to_status:status,event_date:date,note:"Status updated"},...old]);
   setNotice(status==="funded"?"Funded account created in the separate prop-firm register.":"Challenge status and timeline updated.");
  }catch(x){setError(x instanceof Error?x.message:"Could not update status.");}finally{setSaving(false);}
 };
 const recordRefund=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||!refundFor)return;
  const amount=Number(refund.amount),account=accounts.find(a=>a.id===refund.account);
  const already=refunds.filter(x=>x.challenge_id===refundFor.id).reduce((sum,x)=>sum+x.amount,0);
  const remaining=Math.max(0,refundFor.fee_amount-already);
  if(amount<=0||!Number.isFinite(amount)){setError("Enter a refund greater than zero.");return;}
  if(amount>remaining+0.000001){setError("Refund exceeds the remaining refundable challenge fee.");return;}
  if(!account||account.currency!==refund.currency||refund.currency!==refundFor.currency){setError("Choose a personal account in the same currency as the original challenge fee.");return;}
  setSaving(true);setError("");setNotice("");
  let transactionId:string|null=null;
  try{
   const {data:{user},error:u}=await supabase.auth.getUser();if(u||!user)throw u||new Error("Sign in again.");
   let cat=await supabase.from("categories").select("id").eq("user_id",user.id).eq("name","Prop Firm Fee Refund").eq("kind","income").maybeSingle();if(cat.error)throw cat.error;
   let catId=cat.data?.id;if(!catId){const created=await supabase.from("categories").insert({user_id:user.id,name:"Prop Firm Fee Refund",kind:"income"}).select("id").single();if(created.error)throw created.error;catId=created.data.id;}
   const tx=await supabase.from("transactions").insert({user_id:user.id,account_id:account.id,category_id:catId,transaction_type:"income",amount,currency:account.currency,transaction_date:refund.date,description:"Prop firm challenge fee refund - "+refundFor.firm_name}).select("id").single();if(tx.error)throw tx.error;transactionId=tx.data.id;
   const saved=await supabase.from("prop_firm_refunds").insert({user_id:user.id,challenge_id:refundFor.id,amount,currency:refund.currency,refund_date:refund.date,transaction_id:transactionId,note:refund.note.trim()||null}).select("*").single();
   if(saved.error){await supabase.from("transactions").delete().eq("user_id",user.id).eq("id",transactionId);transactionId=null;throw saved.error;}
   const total=already+amount,fullyRefunded=total>=refundFor.fee_amount-0.000001;
   const updated=await supabase.from("prop_firm_challenges").update({refund_transaction_id:transactionId,...(fullyRefunded?{status:"refunded",result_date:refund.date}:{})}).eq("user_id",user.id).eq("id",refundFor.id);
   if(updated.error){setNotice("Refund was recorded, but the challenge status could not be refreshed. Reload to confirm.");}
   const ev=await supabase.from("prop_firm_events").insert({user_id:user.id,challenge_id:refundFor.id,event_type:"note",from_status:fullyRefunded?refundFor.status:null,to_status:fullyRefunded?"refunded":null,event_date:refund.date,note:(fullyRefunded?"Challenge fully refunded. ":"Partial fee refund received: ")+money(amount,refund.currency)});
   if(ev.error)setNotice("Refund was saved. Timeline entry could not be added; the refund remains in Refund History.");
   setRefunds(old=>[{...saved.data,amount:Number(saved.data.amount)},...old]);setLinkedTransactions(old=>[...old,{id:saved.data.transaction_id,amount:Number(tx.data?.id?amount:amount),currency:refund.currency,transaction_type:"income"}]);
   if(fullyRefunded)setRows(old=>old.map(x=>x.id===refundFor.id?{...x,status:"refunded"}:x));
   setEvents(old=>[{id:crypto.randomUUID(),challenge_id:refundFor.id,event_type:"note",from_status:fullyRefunded?refundFor.status:null,to_status:fullyRefunded?"refunded":null,event_date:refund.date,note:(fullyRefunded?"Challenge fully refunded. ":"Partial fee refund received: ")+money(amount,refund.currency)},...old]);
   setRefundFor(null);setRefund({amount:"",currency:"USD",date:new Date().toISOString().slice(0,10),account:"",note:""});
   if(!notice)setNotice("Refund recorded as personal income and linked to its transaction.");
  }catch(x){setError(x instanceof Error?x.message:"Could not record refund.");}finally{setSaving(false);}
 };
 const recordPayout=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||!payFor)return;const amount=Number(pay.amount),account=accounts.find(a=>a.id===pay.account);
  if(amount<=0||!Number.isFinite(amount)){setError("Enter a payout greater than zero.");return;}
  if(!account||account.currency!==pay.currency){setError("Choose a personal account in the same currency as the payout.");return;}
  setSaving(true);setError("");setNotice("");
  try{
   const {data:{user},error:u}=await supabase.auth.getUser();if(u||!user)throw u||new Error("Sign in again.");
   let cat=await supabase.from("categories").select("id").eq("user_id",user.id).eq("name","Prop Firm Payout").eq("kind","income").maybeSingle();if(cat.error)throw cat.error;
   let catId=cat.data?.id;if(!catId){const created=await supabase.from("categories").insert({user_id:user.id,name:"Prop Firm Payout",kind:"income"}).select("id").single();if(created.error)throw created.error;catId=created.data.id;}
   const tx=await supabase.from("transactions").insert({user_id:user.id,account_id:account.id,category_id:catId,transaction_type:"income",amount,currency:account.currency,transaction_date:pay.date,description:"Prop firm payout - "+payFor.firm_name}).select("id").single();if(tx.error)throw tx.error;
   const saved=await supabase.from("prop_firm_payouts").insert({user_id:user.id,funded_account_id:payFor.id,amount,currency:pay.currency,payout_date:pay.date,status:"received",transaction_id:tx.data.id,note:pay.note.trim()||null}).select("*").single();
   if(saved.error){await supabase.from("transactions").delete().eq("user_id",user.id).eq("id",tx.data.id);throw saved.error;}
   setPayouts(old=>[{...saved.data,amount:Number(saved.data.amount)},...old]);setLinkedTransactions(old=>[...old,{id:tx.data.id,amount,currency:pay.currency,transaction_type:"income"}]);setPayFor(null);setNotice("Payout saved once as personal income and linked to its transaction.");
  }catch(x){setError(x instanceof Error?x.message:"Could not record payout.");}finally{setSaving(false);}
 };
 const txById=new Map<string,typeof linkedTransactions[number]>(linkedTransactions.map(x=>[x.id,x] as const));
 const feeTotals:Record<string,number>={};
 rows.forEach(challenge=>{const tx=challenge.purchase_transaction_id?txById.get(challenge.purchase_transaction_id):undefined;if(tx?.transaction_type==="expense")feeTotals[tx.currency]=(feeTotals[tx.currency]||0)+tx.amount;});
 refunds.forEach(refund=>{const tx=txById.get(refund.transaction_id);if(tx?.transaction_type==="income")feeTotals[tx.currency]=(feeTotals[tx.currency]||0)-tx.amount;});
 Object.keys(feeTotals).forEach(currency=>{feeTotals[currency]=Math.max(0,feeTotals[currency]);});
 const payoutTotals:Record<string,number>={};
 payouts.filter(x=>x.status==="received").forEach(payout=>{const tx=payout.transaction_id?txById.get(payout.transaction_id):undefined;if(tx?.transaction_type==="income")payoutTotals[tx.currency]=(payoutTotals[tx.currency]||0)+tx.amount;});
 const totalText=(totals:Record<string,number>)=>Object.entries(totals).filter(([,amount])=>amount>0).sort(([a],[b])=>a.localeCompare(b)).map(([currency,amount])=>money(amount,currency)).join(" · ")||"—";
 return <section className="space-y-5">
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Trading operations</div><h2 className="text-2xl font-semibold mt-2">Prop firm tracker</h2><p className="text-sm text-slate-500 mt-2">Evaluations, funded accounts and payouts — separate from personal assets.</p></div><button onClick={()=>setShow(!show)} className="rounded-xl bg-amber-400 text-[#17130b] px-4 py-2.5 text-xs font-bold"><Plus size={14} className="inline mr-1"/>{show?"Close":"Add challenge"}</button></div>
  {error&&<div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs text-rose-200">{error}</div>}{notice&&<div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-4 py-3 text-xs text-emerald-200">{notice}</div>}
  <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{[[ "Challenges",String(rows.length) ],["Fees paid (net of refunds)",totalText(feeTotals)],["Funded accounts",String(funded.filter(x=>x.status==="active").length)],["Payouts received",totalText(payoutTotals)]].map(([t,v])=><div key={t} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-4"><div className="text-xs text-slate-500">{t}</div><div className="text-lg font-semibold mt-2 break-words">{v}</div><div className="text-[10px] text-slate-600 mt-1">Currencies shown separately</div></div>)}</div>
  {show&&<form onSubmit={add} className="rounded-2xl border border-amber-400/20 bg-[#0d1523] p-5 space-y-4"><h3 className="font-semibold">Register challenge</h3><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
   <Input label="Prop firm" value={form.firm} change={v=>setForm(f=>({...f,firm:v}))}/><Input label="Challenge / plan" value={form.name} change={v=>setForm(f=>({...f,name:v}))}/>
   <Input label="Advertised account size" type="number" value={form.size} change={v=>setForm(f=>({...f,size:v}))}/><Input label="Challenge fee" type="number" value={form.fee} change={v=>setForm(f=>({...f,fee:v}))}/><label className="text-xs text-slate-400">Pay fee from (matching currency)<select className={field} value={form.feeAccount} onChange={e=>setForm(f=>({...f,feeAccount:e.target.value}))}><option value="">Select account</option>{accounts.filter(a=>a.currency===form.currency).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><span className="block text-[10px] text-slate-500 mt-1">Required for a fee above zero. The fee is recorded once as an expense and linked to this challenge.</span></label>
   <label className="text-xs text-slate-400">Currency<select className={field} value={form.currency} onChange={e=>setForm(f=>({...f,currency:e.target.value}))}><option>USD</option><option>KES</option><option>EUR</option><option>GBP</option></select></label>
   <label className="text-xs text-slate-400">Starting status<select className={field} value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value as Status}))}>{options.map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label>
   <Input label="Purchase date" type="date" value={form.date} change={v=>setForm(f=>({...f,date:v}))}/><Input label="Current phase" value={form.phase} change={v=>setForm(f=>({...f,phase:v}))}/>
   <Input label="Profit target (%)" type="number" value={form.target} change={v=>setForm(f=>({...f,target:v}))}/><Input label="Max daily drawdown (%)" type="number" value={form.daily} change={v=>setForm(f=>({...f,daily:v}))}/><Input label="Max total drawdown (%)" type="number" value={form.max} change={v=>setForm(f=>({...f,max:v}))}/>
  </div><button disabled={saving} className="rounded-xl bg-amber-400 text-[#17130b] px-5 py-3 text-xs font-bold disabled:opacity-50">{saving?"Saving…":"Save challenge"}</button></form>}
  <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex justify-between"><div><h3 className="font-semibold">Challenge register</h3><p className="text-xs text-slate-500 mt-1">Track phase progress and outcomes.</p></div><span className="text-xs text-slate-500">{rows.length} records</span></div>
   {loading?<p className="py-8 text-xs text-slate-500">Loading…</p>:rows.length===0?<p className="py-8 text-center text-xs text-slate-500">No challenges recorded yet.</p>:<div className="mt-4 space-y-3">{rows.map(c=><article key={c.id} className="rounded-xl border border-white/[0.07] bg-[#080d16] p-4"><div className="flex flex-col sm:flex-row justify-between gap-3"><div><div className="font-semibold text-sm">{c.firm_name}</div><div className="text-xs text-slate-500 mt-1">{c.challenge_name||"Evaluation"} · {c.purchase_date}</div><div className="flex flex-wrap gap-2 mt-2"><span className="text-[10px] bg-white/[0.06] rounded-full px-2 py-1">{money(c.account_size,c.currency)} advertised size</span><span className="text-[10px] bg-white/[0.06] rounded-full px-2 py-1">{money(c.fee_amount,c.currency)} fee</span>{refunds.some(x=>x.challenge_id===c.id)&&<span className="text-[10px] bg-emerald-400/10 text-emerald-200 rounded-full px-2 py-1">{money(refunds.filter(x=>x.challenge_id===c.id).reduce((sum,x)=>sum+x.amount,0),c.currency)} refunded</span>}</div></div><label className="text-[10px] text-slate-500">Status<select disabled={saving} value={c.status} onChange={e=>updateStatus(c,e.target.value as Status)} className="block mt-1 rounded-lg bg-[#101a2a] border border-white/10 p-2 text-xs text-slate-100">{options.map(x=><option key={x} value={x}>{pretty(x)}</option>)}</select></label></div><div className="flex flex-wrap gap-3 mt-3 text-[10px] text-slate-500">{c.current_phase&&<span>{c.current_phase}</span>}{c.profit_target_pct!==null&&<span>Target {c.profit_target_pct}%</span>}{c.max_daily_drawdown_pct!==null&&<span>Daily DD {c.max_daily_drawdown_pct}%</span>}{c.max_total_drawdown_pct!==null&&<span>Max DD {c.max_total_drawdown_pct}%</span>}</div><div className="mt-3 flex flex-wrap items-center gap-3"><button onClick={()=>setExpanded(expanded===c.id?null:c.id)} className="text-[11px] text-amber-300 flex gap-2"><History size={13}/>{expanded===c.id?"Hide":"View"} timeline</button>{c.fee_amount>0&&refunds.filter(x=>x.challenge_id===c.id).reduce((sum,x)=>sum+x.amount,0)<c.fee_amount-0.000001&&<button onClick={()=>{setRefundFor(c);setRefund(x=>({...x,amount:"",currency:c.currency,account:"",note:""}));setError("");}} className="text-[11px] text-emerald-300 border border-emerald-400/20 rounded-lg px-3 py-1.5">Record fee refund</button>}</div>{expanded===c.id&&<div className="border-t border-white/[0.06] mt-3 pt-3 space-y-2">{events.filter(x=>x.challenge_id===c.id).map(x=><div key={x.id} className="text-[10px] text-slate-400">{x.event_date} · {x.note||pretty(x.event_type)} {x.from_status?" · "+pretty(x.from_status)+" → "+pretty(x.to_status):""}</div>)}</div>}</article>)}</div>}
  </div>
  <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><h3 className="font-semibold">Funded accounts</h3><p className="text-xs text-slate-500 mt-1">Advertised prop capital is not a personal asset or cash balance.</p>{funded.length===0?<p className="py-6 text-xs text-slate-500">Funded accounts appear when a challenge is marked funded.</p>:funded.map(f=><div key={f.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.05] py-3"><div><div className="text-sm font-semibold">{f.firm_name}</div><div className="text-[10px] text-slate-500">{f.funded_date} · {pretty(f.status)}</div></div><div className="text-sm font-semibold">{money(f.account_size,f.currency)} <span className="text-[10px] text-slate-500">prop capital</span></div><button onClick={()=>{setPayFor(f);setPay(x=>({...x,currency:f.currency,amount:"",account:""}));}} className="text-xs text-amber-300 border border-amber-400/20 rounded-lg px-3 py-2">Record payout</button></div>)}</div>
  <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><h3 className="font-semibold">Payout history</h3><p className="text-xs text-slate-500 mt-1">Received payouts are linked to one personal income transaction.</p>{payouts.length===0?<p className="py-6 text-xs text-slate-500">No payouts recorded.</p>:payouts.map(p=><div key={p.id} className="flex justify-between gap-3 border-b border-white/[0.05] py-3 text-xs"><span>{p.payout_date} · {p.note||"Received payout"}</span><b>{money(p.amount,p.currency)}</b></div>)}</div>
  {refundFor&&<div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"><form onSubmit={recordRefund} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101a2a] p-5 space-y-3"><div className="flex justify-between"><div><h3 className="font-semibold">Record fee refund</h3><p className="text-xs text-slate-500">{refundFor.firm_name} · Remaining refundable {money(Math.max(0,refundFor.fee_amount-refunds.filter(x=>x.challenge_id===refundFor.id).reduce((sum,x)=>sum+x.amount,0)),refundFor.currency)}</p></div><button type="button" onClick={()=>setRefundFor(null)}><X size={16}/></button></div><Input label="Refund amount" type="number" value={refund.amount} change={v=>setRefund(x=>({...x,amount:v}))}/><label className="text-xs text-slate-400">Currency<select className={field} value={refund.currency} onChange={e=>setRefund(x=>({...x,currency:e.target.value,account:""}))}><option>USD</option><option>KES</option><option>EUR</option><option>GBP</option></select></label><label className="text-xs text-slate-400">Deposit into personal account<select required className={field} value={refund.account} onChange={e=>setRefund(x=>({...x,account:e.target.value}))}><option value="">Choose same-currency account</option>{accounts.filter(a=>a.currency===refund.currency&&a.currency===refundFor.currency).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><Input label="Refund received date" type="date" value={refund.date} change={v=>setRefund(x=>({...x,date:v}))}/><Input label="Note (optional)" value={refund.note} change={v=>setRefund(x=>({...x,note:v}))}/><button disabled={saving} className="w-full rounded-xl bg-emerald-300 text-[#07140e] py-3 text-xs font-bold">{saving?"Saving…":"Save refund and income"}</button></form></div>}
  <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><h3 className="font-semibold">Refund history</h3><p className="text-xs text-slate-500 mt-1">Full and partial challenge-fee refunds, each linked to one personal income transaction.</p>{refunds.length===0?<p className="py-6 text-xs text-slate-500">No refunds recorded.</p>:refunds.map(r=><div key={r.id} className="flex justify-between gap-3 border-b border-white/[0.05] py-3 text-xs"><span>{r.refund_date} · {rows.find(c=>c.id===r.challenge_id)?.firm_name||"Challenge refund"}{r.note?" · "+r.note:""}</span><b className="text-emerald-300">{money(r.amount,r.currency)}</b></div>)}</div>
  {payFor&&<div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"><form onSubmit={recordPayout} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101a2a] p-5 space-y-3"><div className="flex justify-between"><div><h3 className="font-semibold">Record payout</h3><p className="text-xs text-slate-500">{payFor.firm_name}</p></div><button type="button" onClick={()=>setPayFor(null)}><X size={16}/></button></div><Input label="Payout amount" type="number" value={pay.amount} change={v=>setPay(x=>({...x,amount:v}))}/><label className="text-xs text-slate-400">Currency<select className={field} value={pay.currency} onChange={e=>setPay(x=>({...x,currency:e.target.value,account:""}))}><option>USD</option><option>KES</option><option>EUR</option><option>GBP</option></select></label><label className="text-xs text-slate-400">Personal account<select required className={field} value={pay.account} onChange={e=>setPay(x=>({...x,account:e.target.value}))}><option value="">Choose same-currency account</option>{accounts.filter(a=>a.currency===pay.currency).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><Input label="Received date" type="date" value={pay.date} change={v=>setPay(x=>({...x,date:v}))}/><Input label="Note" value={pay.note} change={v=>setPay(x=>({...x,note:v}))}/><button disabled={saving} className="w-full rounded-xl bg-amber-400 text-[#17130b] py-3 text-xs font-bold">{saving?"Saving…":"Save payout and income"}</button></form></div>}
  <div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.045] px-4 py-3 text-[11px] leading-5 text-slate-400"><b className="text-amber-200">Accounting rule · </b>Challenge fees remain expenses. Refunds are separate income entries credited to a personal account and cannot exceed the original fee in total. Funded capital is never treated as a personal asset.</div>
 </section>;
}
function Input({label,value,change,type="text"}:{label:string;value:string;change:(v:string)=>void;type?:string}){return <label className="block text-xs text-slate-400">{label}<input type={type} min={type==="number"?"0":undefined} step={type==="number"?"any":undefined} value={value} onChange={e=>change(e.target.value)} className={field}/></label>}

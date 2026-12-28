// A rough cost figure for the owner: the measured usage times OpenAI's list prices.
import {authenticatedFetch} from './authenticated-fetch.js';

// US dollars per 1 million tokens, standard tier, read on developers.openai.com/api/docs/pricing
// on 2026-12-28. Speech recognition is billed per minute. Change the numbers here when prices change.
export const PRICES={
 'gpt-6-luna':{textIn:.10,cachedIn:.01,textOut:.50},
 'gpt-realtime-2.1':{textIn:4,audioIn:32,cachedIn:.40,textOut:24,audioOut:64},
 'gpt-realtime-2.1-mini':{textIn:.60,audioIn:10,cachedIn:.06,cachedAudioIn:.30,textOut:2.40,audioOut:20},
 'gpt-audio-1.5':{textIn:2.50,audioIn:32,textOut:10,audioOut:64},
 'gpt-transcribe':{minute:.0045}
};
const number=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;
// OpenAI may answer with a dated model name such as "gpt-6-luna-2026-11-01". The longest name wins,
// so that the "mini" model is not billed like its big sister.
const priceFor=model=>Object.entries(PRICES).filter(([name])=>model===name||String(model).startsWith(name+'-')).sort((a,b)=>b[0].length-a[0].length)[0]?.[1];

// Cost of one report row in dollars, or null when it was used but cannot be priced.
export function rowCost(row){
 const price=priceFor(row.model),input=number(row.input_tokens),output=number(row.output_tokens),seconds=number(row.audio_seconds);
 if(price?.minute)return seconds?seconds/60*price.minute:input||output?null:0;
 if(!price)return input||output||seconds?null:0;
 const audioIn=Math.min(input,number(row.audio_input_tokens)),audioOut=Math.min(output,number(row.audio_output_tokens));
 const cached=price.cachedIn===undefined?0:Math.min(input,number(row.cached_tokens));
 // The report does not say which part of the cached input was audio, so it is split evenly.
 const fresh=input?(input-cached)/input:0;
 const audioShare=input?audioIn/input:0,cachedPrice=(1-audioShare)*(price.cachedIn??0)+audioShare*(price.cachedAudioIn??price.cachedIn??0);
 const millions=((input-audioIn)*price.textIn+audioIn*(price.audioIn??price.textIn))*fresh+cached*cachedPrice
  +(output-audioOut)*price.textOut+audioOut*(price.audioOut??price.textOut);
 return millions/1e6;
}
export function costSummary(rows,today){
 let todayUsd=0,monthUsd=0,incomplete=false;
 for(const row of rows){
  const usd=rowCost(row);
  if(usd===null){incomplete=true;continue;}
  monthUsd+=usd;if(row.day===today)todayUsd+=usd;
  // Speech recognition reports seconds instead of tokens; that is complete for its price.
  if(number(row.unresolved)&&!(priceFor(row.model)?.minute&&number(row.audio_seconds)))incomplete=true;
 }
 return {todayUsd,monthUsd,incomplete};
}
export function dollars(usd){
 if(usd>0&&usd<.01)return 'unter 0,01 $';
 return 'ca. '+usd.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' $';
}

// Lets the owner compare the cheaper voice model with the standard one, on their own account.
export function mountEconomySwitch(area,{checked,onChange}){
 const host=area?.querySelector('.profile-group-content');if(!host)return;
 const label=document.createElement('label');label.className='economy-switch';
 label.innerHTML='<input type="checkbox"><span><strong>Günstiges Gesprächsmodell</strong><small>Der Ton kostet rund zwei Drittel weniger. Emma versteht dich damit vielleicht etwas schlechter. Gilt ab dem nächsten Gespräch.</small></span>';
 const input=label.querySelector('input');input.checked=Boolean(checked);input.onchange=()=>onChange(input.checked);
 host.prepend(label);
 return input;
}

// Only the owner pays the AI bill, so only an administrator sees this on the home screen.
export function mountHomeCost(home,identity,{request=authenticatedFetch,now=()=>new Date()}={}){
 if(!home||!identity?.admin)return;
 const card=document.createElement('section');card.className='home-cost';card.setAttribute('aria-label','KI-Kosten');
 card.innerHTML=`<h2>KI-Kosten deiner App <small>geschätzt · alle Nutzer</small></h2><div class="home-cost-values"><p><strong class="home-cost-today">–</strong><small>Heute</small></p><p><strong class="home-cost-month">–</strong><small class="home-cost-month-label">Dieser Monat</small></p></div><p class="home-cost-note" role="status"></p>`;
 home.insertBefore(card,home.querySelector('.home-tip'));
 const $=selector=>card.querySelector(selector);
 let loadedAt=0,running=false;
 async function load(){
  const date=now();
  if(running||home.classList.contains('hidden')||date.getTime()-loadedAt<20000)return;
  running=true;
  // The server counts in UTC days, like the admin area.
  const today=date.toISOString().slice(0,10);
  try{
   const response=await request('/api/admin/usage?'+new URLSearchParams({from:today.slice(0,8)+'01',to:today}),{cache:'no-store',signal:AbortSignal.timeout(30000)});
   const data=await response.json();if(!response.ok||!Array.isArray(data.breakdown))throw Error();
   const sum=costSummary(data.breakdown,today);
   $('.home-cost-today').textContent=dollars(sum.todayUsd);
   $('.home-cost-month').textContent=dollars(sum.monthUsd);
   $('.home-cost-month-label').textContent=date.toLocaleDateString('de-DE',{month:'long',timeZone:'UTC'});
   $('.home-cost-note').textContent=sum.incomplete?'Noch nicht alles gemessen, es kann etwas mehr sein.':'';
   loadedAt=date.getTime();
  }catch{$('.home-cost-note').textContent='Kosten konnten gerade nicht geladen werden.';}
  finally{running=false;}
 }
 new MutationObserver(()=>void load()).observe(home,{attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});
 void load();
 return {card,load};
}

import {renderCorrections} from './mistake-memory.js';
export function cleanConversationReview(review) {
 const result={};
 for(const key of ['strengths','difficulties','improvements'])result[key]=Array.isArray(review?.[key])?review[key].filter(item=>typeof item==='string' && item.trim()).map(item=>item.trim().slice(0,500)).slice(0,3):[];
 return result;
}
// One rounding rule for the end screen and the statistics: any speaking counts as at least a minute.
export function spokenMinutes(seconds){return seconds>0?Math.max(1,Math.round(seconds/60)):0;}
export function setupConversationSummary({onCelebrate,course={name:'Englisch'}}) {
 const $=id=>document.getElementById(id);
 const cardsButton=$('summaryCardsButton'),hintsButton=$('summaryHintsButton'),minutesButton=$('summaryMinutesButton');
 const celebrated=new Set();
 function celebrate(){
  $('summaryCelebration').classList.remove('summary-cheer');
  requestAnimationFrame(()=>$('summaryCelebration').classList.add('summary-cheer'));
  try{onCelebrate?.();}catch{/* A sound failure must not hide the reward or block learning. */}
 }
 function select(button){
  for(const tile of [minutesButton,cardsButton,hintsButton])tile.setAttribute('aria-pressed',String(tile===button));
  for(const [tile,panel]of [[cardsButton,$('summaryCardsPreview')],[hintsButton,$('summaryHintsPreview')]]){const expanded=tile===button;tile.setAttribute('aria-expanded',String(expanded));panel.hidden=!expanded;}
 }
 const toggle=button=>select(button.getAttribute('aria-pressed')==='true'?null:button);
 cardsButton.onclick=()=>toggle(cardsButton);
 hintsButton.onclick=()=>toggle(hintsButton);
 minutesButton.onclick=()=>{select(minutesButton);celebrate();};
 function node(tag,text){const element=document.createElement(tag);element.textContent=text;return element;}
 return {render({cards,focus,review,corrections=[],seconds,celebrationId=null,rewardPoints=0}){
  const minutes=spokenMinutes(seconds),feedback=cleanConversationReview(review);
  const unit=minutes===1?'Minute':'Minuten',improvement=feedback.improvements[0]||focus[0]?.practice||'';
  // Count only hints that really exist, not the three headings.
  const found=feedback.strengths.length+(feedback.difficulties.length||focus.length)+(feedback.improvements.length||(focus[0]?.practice?1:0));
  $('summaryText').textContent=`Du hast ${minutes} ${unit} ${course.name} gesprochen.`;
  $('summaryMinutes').textContent=minutes;$('summaryCards').textContent=cards.length;$('summaryFocus').textContent=found;
  $('summaryMinutesButton').querySelector('small').textContent=unit+' · feiern';
  $('summaryHintsButton').querySelector('small').textContent=(found===1?'Hinweis':'Hinweise')+' · ansehen';
  // The corrections say it more precisely, so the general hint and the topic chips make way for them.
  const corrected=corrections.length>0;
  $('summaryFocusText').textContent=improvement;
  $('summaryFocusCard').classList[improvement&&!corrected?'remove':'add']('hidden');
  $('summaryTopicsTitle').hidden=corrected||!focus.length;
  const correctionsHost=$('summaryCorrections');if(correctionsHost)renderCorrections(correctionsHost,corrections);
  const preview=$('summaryCardsPreview');preview.replaceChildren(node('h3','Deine neuen Vokabeln'));
  for(const card of cards){const row=node('article','');row.append(node('strong',card.front),node('p',card.back));preview.append(row);}
  if(!cards.length)preview.append(node('p','Für dieses Gespräch wurden keine neuen Schwierigkeiten erkannt.'));
  const hints=$('summaryHintsPreview');hints.replaceChildren();
  for(const [key,title,fallback]of [
   ['strengths','Was lief gut?','Für ein konkretes Lob gibt es noch zu wenig belegte Gesprächsdaten.'],
   ['difficulties','Wo waren Schwierigkeiten?',focus.map(item=>`${item.pattern}: ${item.practice}`).join(' ')||'Keine konkrete Schwierigkeit sicher erkannt.'],
   ['improvements','Was kann man verbessern?',focus[0]?.practice||'Mit weiteren kurzen Gesprächen sammeln wir eine verlässlichere Grundlage.']
  ]){const section=node('section','');section.append(node('h3',title));const list=node('ul','');for(const text of feedback[key].length?feedback[key]:[fallback])list.append(node('li',text));section.append(list);hints.append(section);}
  const topics=$('summaryTopics');topics.replaceChildren();for(const item of corrected?[]:focus){const chip=node('span',item.pattern);chip.className='summary-topic';topics.append(chip);}
  select(null);
  const reward=$('summaryReward');reward.hidden=!celebrationId;reward.replaceChildren();
  if(celebrationId){
   reward.append(node('strong','🏅 Gespräch geschafft!'),node('p',rewardPoints>0?`⭐ Deine ${rewardPoints} Tagespunkte sind gesichert · einmal pro Tag.`:'Du hast dir Zeit zum Sprechen genommen. Dein Einsatz zählt!'));
   if(!celebrated.has(celebrationId)){celebrated.add(celebrationId);celebrate();}
  }
 }};
}

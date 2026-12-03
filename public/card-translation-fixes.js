function sentenceKey(text){
 return typeof text==='string'?text.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!?]+$/,''):'';
}

export function fixKnownCardTranslations(cards,language){
 if(language!=='en')return cards;
 let changed=false;
 const corrected=cards.map(card=>{
  if(sentenceKey(card?.front)!=='ich bin etwas besorgt jetzt'||sentenceKey(card?.back)!=='she looked worried yesterday')return card;
  changed=true;
  return {...card,front:'Sie wirkte gestern besorgt.'};
 });
 return changed?corrected:cards;
}

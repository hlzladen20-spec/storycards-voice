function sentenceKey(text){
 return typeof text==='string'?text.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!?]+$/,''):'';
}

// The conversation analysis sometimes writes the learner's help request on the German
// side (Wie sage ich höflich: "…"?) instead of the sentence itself.
const helpRequest=/^(?:wie\s+(?:sage|sagt|frage|fragt|formuliere)\s+(?:ich|man)(?![\p{L}])|(?:wie|was)\s+hei(?:ß|ss)t\s.*\sauf\s+(?:englisch|spanisch|französisch))/iu;
// Cards that really are about asking for words keep their wording.
const asksAboutLanguage=/\bhow (?:do|would|can|could|should) (?:you|i|we|one) (?:\w+ ){0,2}(?:say|ask|call|pronounce|spell)\b|\bin (?:english|spanish|french)\b|\bwhat does\b.*\bmean\b|c[oó]mo se dice|comment (?:dit|dire)/i;
const quotedSentence=/["„“»]\s*([^"„“”»«]+?)\s*["“”«]\s*[?.!]*$/;

// Returns the usable German side, or null when the text holds no German sentence.
export function germanSentence(front,back){
 const text=String(front||'').trim();
 if(!helpRequest.test(text)||asksAboutLanguage.test(String(back||'')))return text;
 const inner=text.match(quotedSentence)?.[1]?.trim();
 return inner&&inner.split(/\s+/).length>=2?inner:null;
}

export function fixKnownCardTranslations(cards,language){
 let changed=false;
 const corrected=cards.map(card=>{
  const front=germanSentence(card?.front,card?.back);
  if(front&&front!==String(card.front).trim()){changed=true;return {...card,front};}
  if(language!=='en'||sentenceKey(card?.front)!=='ich bin etwas besorgt jetzt'||sentenceKey(card?.back)!=='she looked worried yesterday')return card;
  changed=true;
  return {...card,front:'Sie wirkte gestern besorgt.'};
 });
 return changed?corrected:cards;
}

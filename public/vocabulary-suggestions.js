import {addVocabulary,isShortVocabulary,isVocabularyAssessment,rateVocabulary} from './vocabulary.js';
import {authenticatedFetch} from './authenticated-fetch.js';

export function vocabularyRequest(input){
 const word=typeof input?.word==='string'?input.word.trim().replace(/\s+/g,' '):'';
 const context=typeof input?.context==='string'?input.context.trim():'';
 if(!word || word.length>80 || word.split(' ').length>6 || !/^[\p{L}\p{M}][\p{L}\p{M}'’\- ]*$/u.test(word))throw Error('Bitte ein Wort oder einen kurzen Ausdruck in deiner Lernsprache eingeben.');
 if(context.length>160 || input?.context!=null && typeof input.context!=='string')throw Error('Der Kontext darf höchstens 160 Zeichen lang sein.');
 return {word,context};
}
export function validateVocabularySuggestion(value,word){
 if(!isShortVocabulary(value))throw Error('Bitte je einen kurzen Satz mit 2–6 Wörtern und höchstens 70 Zeichen verwenden.');
 const front=value.front.trim(),back=value.back.trim(),meaning=typeof value.meaning==='string'?value.meaning.trim().slice(0,160):'';
 // Speech transcripts and the model disagree on ’ and ' for the same word.
 const plain=text=>text.replace(/’/g,"'");
 const escaped=plain(word).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 if(!new RegExp(`(^|[^\\p{L}\\p{M}])${escaped}($|[^\\p{L}\\p{M}])`,'iu').test(plain(back)))throw Error('Der Satz muss deine eingegebene Vokabel enthalten.');
 return {front,back,meaning};
}
export function cleanVocabularySuggestions(output,word){
 if(!Array.isArray(output?.suggestions))throw Error('Keine passenden Sätze erhalten. Bitte erneut versuchen.');
 const result=[];
 for(const value of output.suggestions.slice(0,3)){
  try{const item=validateVocabularySuggestion(value,word);if(!result.some(previous=>previous.back.toLocaleLowerCase()===item.back.toLocaleLowerCase()))result.push(item);}catch{}
 }
 if(!result.length)throw Error('Kein passender kurzer Satz gefunden. Prüfe das Wort oder ergänze einen Kontext.');
 return result;
}
export async function requestVocabularySuggestions(input,language,{signal,request=authenticatedFetch}={}){
 const response=await request('/api/vocabulary-suggestion',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({...input,language})});
 const output=await response.json();
 if(!response.ok)throw Object.assign(Error(output.error||'Der Satz konnte nicht erstellt werden.'),{status:response.status});
 return cleanVocabularySuggestions(output,input.word);
}
// „Anderer Satz“: same word and meaning, a sentence the learner has not had yet.
export const sentenceText=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/’/g,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim();
export function avoidedSentences(value){
 return Array.isArray(value)?value.filter(text=>typeof text==='string'&&text.trim()&&text.trim().length<=70).map(text=>text.trim()).slice(-6):[];
}
const shownSentence=(card,single)=>single?card.sample?.back:card.back;
export async function requestAnotherSentence(card,single,language,options){
 const seen=avoidedSentences([...(card.seenSentences||[]),shownSentence(card,single)]);
 const input=vocabularyRequest({word:single?card.back:card.sourceWord,context:String((single?card.front:card.example)||'').slice(0,160)});
 const suggestions=await requestVocabularySuggestions({...input,avoid:seen},language,options);
 const fresh=suggestions.find(item=>!seen.some(old=>sentenceText(old)===sentenceText(item.back)));
 if(!fresh)throw Error('Gerade kein anderer Satz gefunden. Bitte versuche es noch einmal.');
 return fresh;
}
// The learning progress stays with the word; only its sentence changes.
export function withAnotherSentence(card,{front,back,meaning},single){
 const seenSentences=avoidedSentences([...(card.seenSentences||[]),shownSentence(card,single)]);
 return single?{...card,seenSentences,sample:{front,back,meaning}}:{...card,seenSentences,front,back};
}
const timeExamples={
 'a.m.':{back:'It starts at 9 a.m.',front:'Es beginnt um 9 Uhr.',meaning:'vormittags'},
 'p.m.':{back:'We meet at 6 p.m.',front:'Wir treffen uns um 18 Uhr.',meaning:'nachmittags oder abends'}
};
export async function requestAssessmentSentence(word,language,signal){
 if(word.sample)return word.sample;
 if(language==='en'&&Object.hasOwn(timeExamples,word.back))return timeExamples[word.back];
 const input=vocabularyRequest({word:word.back,context:word.front});
 return (await requestVocabularySuggestions(input,language,{signal}))[0];
}
export function queueAssessmentSentence(state,word,now=Date.now()){
 if(!word.courseId||!isVocabularyAssessment(state)||state.lesson?.queue[0]?.id!==word.id)throw Error('Diese Vokabel ist gerade nicht in der Abfrage.');
 const rated=rateVocabulary(state,'no',now);
 return {...rated,words:rated.words.map(card=>card.id===word.id?{...card,assessmentSentencePending:true}:card)};
}
export function saveAssessmentSentence(state,wordId,draft,now=Date.now()){
 const word=state.words.find(card=>card.id===wordId&&card.assessmentSentencePending);
 if(!word)return state;
 const {front,back,meaning}=validateVocabularySuggestion(draft,word.back);
 const sentenceId='assessment:'+word.id;
 const existing=state.words.find(card=>card.id===sentenceId)||state.words.find(card=>!card.courseId&&card.front.toLowerCase()===front.toLowerCase()&&card.back.toLowerCase()===back.toLowerCase());
 const id=existing?.id||sentenceId;
 const sentence={...existing,id,front,back,example:meaning,source:'assessment-sentence',sourceWord:word.back,attempts:Math.max(1,existing?.attempts||0),
  stage:0,lastRating:'no',lastReviewedAt:now,cleanStreak:0,relearning:true,nextReviewAt:now};
 const {assessmentSentencePending,...completed}=word;
 const words=state.words.map(card=>card.id===word.id?{...completed,assessmentSentenceId:id}:card.id===id?sentence:card);
 if(!existing)words.push(sentence);
 return {...state,words};
}
export function addSuggestedVocabulary(state,word,draft,now=Date.now()){
 const suggestion=validateVocabularySuggestion(draft,vocabularyRequest({word}).word);
 const next=addVocabulary(state,suggestion.front,suggestion.back,suggestion.meaning,now);
 next.words[next.words.length-1]={...next.words.at(-1),source:'manual-ai',sourceWord:word};
 // An empty old portion must not strand the first personally added vocabulary.
 if(!next.lesson?.ids?.length)next.lesson=null;
 return next;
}
export function conversationWordKey(word,meaning){
 return JSON.stringify([word,meaning].map(text=>text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')));
}
export function conversationContextKey(word,context){
 return 'context:'+conversationWordKey(word,context);
}
export function conversationWordStatus(state,key){
 if(state.pendingConversationWords?.some(entry=>entry.key===key||entry.contextKey===key))return 'pending';
 return state.words.some(card=>card.conversationWordKeys?.includes(key))?'saved':null;
}
export const sentenceRetryDelay=failures=>failures<=1?60000:failures===2?300000:900000;
// A word must never vanish just because its example sentence could not be made:
// practise it with its meaning now and attach the sentence once a retry succeeds.
function releaseFailedWords(state){
 const failed=new Set(Object.keys(state.sentenceRetries||{}).filter(id=>id.startsWith('chat:')).map(id=>id.slice(5)));
 const stuck=card=>card.conversationExamplePending&&card.front&&card.conversationWordKeys?.some(key=>failed.has(key));
 if(!state.words.some(stuck))return state;
 return {...state,words:state.words.map(card=>stuck(card)?{...card,conversationExamplePending:false,conversationSentenceMissing:true}:card)};
}
export function restorePendingConversationWords(state,now=Date.now()){
 // Restore queued work if a saved card survived without its generation request.
 const pendingKeys=new Set((state.pendingConversationWords||[]).map(entry=>entry.key));
 const recovered=[];
 for(const card of state.words){
  if(!card.conversationExamplePending)continue;
  const word=card.sourceWord||card.back,meaning=card.example||card.front||'';
  const key=card.conversationWordKeys?.[0]||conversationWordKey(word,meaning);
  if(!card.conversationWordKeys?.includes(key)||pendingKeys.has(key))continue;
  recovered.push({word,meaning,key,context:card.conversationContext||meaning.slice(0,160),contextKey:card.conversationWordKeys.find(k=>k.startsWith('context:'))});
  pendingKeys.add(key);
 }
 if(recovered.length)state={...state,pendingConversationWords:[...(state.pendingConversationWords||[]),...recovered]};
 const keys=new Set(state.words.flatMap(card=>card.conversationWordKeys||[]));
 const missing=(state.pendingConversationWords||[]).filter(entry=>!keys.has(entry.key));
 if(!missing.length)return releaseFailedWords(state);
 const words=missing.map(({word,meaning,key,context,contextKey,addedAt})=>({
  id:'chat-word:'+key,front:meaning.slice(0,160).trim(),back:word,example:meaning,source:'conversation-word',
  sourceWord:word,conversationWordKeys:[...new Set([key,contextKey].filter(Boolean))],conversationContext:context,conversationExamplePending:true,addedAt:addedAt||now,stage:0,attempts:0,nextReviewAt:now
 }));
 return releaseFailedWords({...state,words:[...state.words,...words]});
}
export function queueConversationVocabulary(state,word,meaning,context,language,example,contextKey){
 const input=vocabularyRequest({word,context});
 const key=meaning?conversationWordKey(word,meaning):contextKey||conversationContextKey(word,context);
 if(conversationWordStatus(state,key)||contextKey&&conversationWordStatus(state,contextKey))return state;
 if(language==='en'&&key===conversationWordKey('recommend','empfehlen')){
  return addConversationVocabulary(state,word,meaning,{front:'Kannst du etwas empfehlen?',back:'Can you recommend something?'});
 }
 let draft;try{draft=validateVocabularySuggestion(example,word);}catch{}
 return restorePendingConversationWords({...state,pendingConversationWords:[...(state.pendingConversationWords||[]),{...input,key,meaning,contextKey,addedAt:Date.now(),...(draft?{example:draft}:{})}]});
}
export function finishConversationVocabulary(state,key,draft){
 const pending=state.pendingConversationWords||[],entry=pending.find(item=>item.key===key);
 if(!entry)return state;
 const saved=state.words.find(card=>(card.conversationExamplePending||card.conversationSentenceMissing)&&card.conversationWordKeys?.includes(key));
 const {front,back,meaning}=validateVocabularySuggestion(draft,entry.word);
 const label=entry.meaning||meaning;
 const keys=[...new Set([key,entry.contextKey,label&&conversationWordKey(entry.word,label)].filter(Boolean))];
 const samePair=saved?.conversationSentenceMissing?undefined:state.words.find(card=>card!==saved&&!card.courseId&&conversationWordKey(card.front,card.back)===conversationWordKey(front,back));
 // A newly prepared example may match an existing, already reviewed card.
 let next=state;
 if(samePair){
  next={...state,words:state.words.filter(card=>card!==saved).map(card=>card===samePair?{...card,conversationWordKeys:[...new Set([...(card.conversationWordKeys||[]),...keys])]}:card)};
 }else if(saved){
  const {conversationContext,conversationSentenceMissing,...ready}=saved;
  next={...state,words:state.words.map(card=>card===saved?{...ready,front,back,example:label,conversationWordKeys:keys,conversationExamplePending:false}:card)};
 }else{
  next=addConversationVocabulary(state,entry.word,label,draft);
  next={...next,words:next.words.map(card=>card.conversationWordKeys?.includes(conversationWordKey(entry.word,label))?{...card,conversationWordKeys:[...new Set([...card.conversationWordKeys,...keys])]}:card)};
 }
 return {...next,pendingConversationWords:pending.filter(item=>item.key!==key)};
}
export function addConversationVocabulary(state,word,meaning,draft,now=Date.now()){
 const key=conversationWordKey(word,meaning);
 if(state.words.some(card=>card.conversationWordKeys?.includes(key)))return state;
 const {front,back}=validateVocabularySuggestion(draft,vocabularyRequest({word}).word);
 const samePair=state.words.find(card=>!card.courseId&&conversationWordKey(card.front,card.back)===conversationWordKey(front,back));
 if(samePair){
  return {...state,words:state.words.map(card=>card===samePair?{...card,conversationWordKeys:[...(card.conversationWordKeys||[]),key]}:card)};
 }
 // Catalogue cards and the personal trainer have independent schedules.
 const card={id:crypto.randomUUID(),front,back,example:meaning,stage:0,attempts:0,nextReviewAt:now,source:'conversation-word',sourceWord:word,addedAt:now,conversationWordKeys:[key]};
 const next={...state,words:[...state.words,card]};
 if(!isVocabularyAssessment(next)&&!next.lesson?.ids?.length)next.lesson=null;
 return next;
}
export const vocabularySuggestionFormat={type:'json_schema',name:'vocabulary_suggestions',strict:true,schema:{type:'object',additionalProperties:false,properties:{suggestions:{type:'array',items:{type:'object',additionalProperties:false,properties:{front:{type:'string'},back:{type:'string'},meaning:{type:'string'}},required:['front','back','meaning']}}},required:['suggestions']}};

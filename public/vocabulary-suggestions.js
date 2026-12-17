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
 const escaped=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 if(!new RegExp(`(^|[^\\p{L}\\p{M}])${escaped}($|[^\\p{L}\\p{M}])`,'iu').test(back))throw Error('Der Satz muss deine eingegebene Vokabel enthalten.');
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
 if(!response.ok)throw Error(output.error||'Der Satz konnte nicht erstellt werden.');
 return cleanVocabularySuggestions(output,input.word);
}
const timeExamples={
 'a.m.':{back:'It starts at 9 a.m.',front:'Es beginnt um 9 Uhr.',meaning:'vormittags'},
 'p.m.':{back:'We meet at 6 p.m.',front:'Wir treffen uns um 18 Uhr.',meaning:'nachmittags oder abends'}
};
export async function requestAssessmentSentence(word,language,signal){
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
export function conversationWordStatus(state,key){
 if(state.pendingConversationWords?.some(entry=>entry.key===key))return 'pending';
 return state.words.some(card=>card.conversationWordKeys?.includes(key))?'saved':null;
}
export function restorePendingConversationWords(state,now=Date.now()){
 // Restore queued work if a saved card survived without its generation request.
 const pendingKeys=new Set((state.pendingConversationWords||[]).map(entry=>entry.key));
 const recovered=[];
 for(const card of state.words){
  if(!card.conversationExamplePending)continue;
  const word=card.sourceWord||card.back,meaning=card.example||card.front;
  const key=conversationWordKey(word,meaning);
  if(!card.conversationWordKeys?.includes(key)||pendingKeys.has(key))continue;
  recovered.push({word,meaning,key,context:meaning.slice(0,160)});
  pendingKeys.add(key);
 }
 if(recovered.length)state={...state,pendingConversationWords:[...(state.pendingConversationWords||[]),...recovered]};
 const keys=new Set(state.words.flatMap(card=>card.conversationWordKeys||[]));
 const missing=(state.pendingConversationWords||[]).filter(entry=>!keys.has(entry.key));
 if(!missing.length)return state;
 const words=missing.map(({word,meaning,key})=>({
  id:'chat-word:'+key,front:meaning.slice(0,160).trim(),back:word,example:meaning,source:'conversation-word',
  sourceWord:word,conversationWordKeys:[key],conversationExamplePending:true,stage:0,attempts:0,nextReviewAt:now
 }));
 return {...state,words:[...state.words,...words]};
}
export function queueConversationVocabulary(state,word,meaning,context,language,example){
 const input=vocabularyRequest({word,context}),key=conversationWordKey(word,meaning);
 if(conversationWordStatus(state,key))return state;
 if(language==='en'&&key===conversationWordKey('recommend','empfehlen')){
  return addConversationVocabulary(state,word,meaning,{front:'Kannst du etwas empfehlen?',back:'Can you recommend something?'});
 }
 let draft;try{draft=validateVocabularySuggestion(example,word);}catch{}
 return restorePendingConversationWords({...state,pendingConversationWords:[...(state.pendingConversationWords||[]),{...input,key,meaning,...(draft?{example:draft}:{})}]});
}
export function finishConversationVocabulary(state,key,draft){
 const pending=state.pendingConversationWords||[],entry=pending.find(item=>item.key===key);
 if(!entry)return state;
 const saved=state.words.find(card=>card.conversationExamplePending&&card.conversationWordKeys?.includes(key));
 const {front,back}=validateVocabularySuggestion(draft,entry.word);
 const next=saved?{...state,words:state.words.map(card=>card===saved?{...card,front,back,conversationExamplePending:false}:card)}
  :addConversationVocabulary(state,entry.word,entry.meaning,draft);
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
 const next=addVocabulary(state,front,back,meaning,now);
 next.words[next.words.length-1]={...next.words.at(-1),source:'conversation-word',sourceWord:word,conversationWordKeys:[key]};
 if(!isVocabularyAssessment(next)&&!next.lesson?.ids?.length)next.lesson=null;
 return next;
}
export const vocabularySuggestionFormat={type:'json_schema',name:'vocabulary_suggestions',strict:true,schema:{type:'object',additionalProperties:false,properties:{suggestions:{type:'array',items:{type:'object',additionalProperties:false,properties:{front:{type:'string'},back:{type:'string'},meaning:{type:'string'}},required:['front','back','meaning']}}},required:['suggestions']}};

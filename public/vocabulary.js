import {calendarDayKey} from './learning-streak.js';
import {quickToday,quickVocabularyPlan,dailyAmount} from './quick-learning.js';
import {reviewSchedule} from '../lib/review-scheduler.js';
export const vocabularySessionSeconds=(state,now=new Date())=>state.fillDailyLimit?Infinity:Math.max(60,Number(state.lesson?.sessionSeconds)||Number(state.sessionSeconds)||900)*(quickToday(state,now)?.5:1);
export const VOCABULARY_SECONDS=900;
const phraseKey=word=>JSON.stringify([word.front,word.back].map(text=>String(text||'').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ')));
export function removeVocabulary(state,id){
 const word=state.words.find(item=>item.id===id);if(!word)return state;
 const next={...state,words:state.words.filter(item=>item.id!==id),ignoredSourceIds:[...new Set([...(state.ignoredSourceIds||[]),word.sourceCardId].filter(Boolean))],ignoredPhrases:[...new Set([...(state.ignoredPhrases||[]),phraseKey(word)])]};
 if(state.pendingConversationWords&&word.conversationWordKeys)next.pendingConversationWords=state.pendingConversationWords.filter(entry=>!word.conversationWordKeys.includes(entry.key));
 const prune=previous=>{if(!previous)return previous;const lesson={...previous,queue:(previous.queue||[]).filter(item=>item.id!==id)};for(const key of ['ids','normalIds','newIds','rated','introduced','retryIds','previousIds','previousRated'])if(Array.isArray(lesson[key]))lesson[key]=lesson[key].filter(value=>value!==id);if(Array.isArray(lesson.quickDeferred))lesson.quickDeferred=lesson.quickDeferred.filter(item=>item.id!==id);return lesson;};
 if(state.lesson)next.lesson=prune(state.lesson);
 if(state.collectionLessons)next.collectionLessons=Object.fromEntries(Object.entries(state.collectionLessons).map(([key,lesson])=>[key,prune(lesson)]));
 return next;
}
export function addVocabulary(state,front,back,example='',now=Date.now()) {
 front=String(front||'').trim();back=String(back||'').trim();
 if(!isShortVocabulary({front,back})) throw Error('Bitte wirklich kurze Sätze: je 2–6 Wörter und höchstens 70 Zeichen pro Sprache.');
 if(state.words.some(w=>w.front.toLocaleLowerCase()===front.toLocaleLowerCase() && w.back.toLocaleLowerCase()===back.toLocaleLowerCase())) throw Error('Dieses Wort ist schon im Trainer.');
 return {...state,words:[...state.words,{id:crypto.randomUUID(),front,back,example:String(example).slice(0,500),stage:0,attempts:0,nextReviewAt:now}]};
}
export function initialVocabulary(now=Date.now()) {
 return {version:2,words:[],dailyLimit:15,newLimit:3,autoIncrease:true,history:[],totalActiveMs:0};
}
export function setVocabularySettings(state,{dailyLimit,newLimit,autoIncrease}) {
 if(!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>50)throw Error('Bitte 1 bis 50 Vokabeln pro Tag wählen.');
 if(!Number.isInteger(newLimit)||newLimit<0||newLimit>15||newLimit>dailyLimit)throw Error('Neue Vokabeln: 0 bis 15, höchstens so viele wie dein Tagesziel.');
 const lesson=state.lesson;
 const unstarted=lesson && (!(lesson.rated||[]).length && !lesson.activeMs || !lesson.ids.length);
 return {...state,dailyLimit,newLimit,autoIncrease:Boolean(autoIncrease),lesson:unstarted?null:lesson};
}
export function isShortVocabulary(card) {
 return ['front','back'].every(key=>typeof card?.[key]==='string' && card[key].trim().length<=70 && card[key].trim().split(/\s+/).length>=2 && card[key].trim().split(/\s+/).length<=6);
}
export function personalVocabulary(state) {
 if(state.version===2)return state;
 const keep=state.words.filter(isShortVocabulary);
 return {...state,version:2,words:keep,archivedWords:[...(state.archivedWords||[]),...state.words.filter(w=>!keep.includes(w))],archivedLesson:state.lesson,lesson:null};
}
export function importConversationVocabulary(state,cards,now=Date.now()) {
 let next=state;
 for(const card of cards) {
  const usable=isShortVocabulary(card)||card.translationReviewed===true&&['front','back'].every(side=>{
   const text=card[side]?.trim();
   return text&&text.length<=120&&text.split(/\s+/).length>=2&&text.split(/\s+/).length<=12;
  });
  if(card.source!=='conversation' || !usable || card.lastRating==='yes' || card.knownStreak>0 || (state.ignoredSourceIds||[]).includes(card.id) || (state.ignoredPhrases||[]).includes(phraseKey(card)))continue;
  if(next.words.some(w=>w.sourceCardId===card.id || (w.front.toLowerCase()===card.front.trim().toLowerCase() && w.back.toLowerCase()===card.back.trim().toLowerCase())))continue;
  const word={id:crypto.randomUUID(),sourceCardId:card.id,front:card.front.trim(),back:card.back.trim(),example:'',stage:0,attempts:0,nextReviewAt:now};
  if(card.translationReviewed===true)Object.assign(word,{source:'conversation-difficulty',addedAt:now});
  next={...next,words:[...next.words,word]};
 }
 if(next!==state && next.lesson?.ids?.length===0)next={...next,lesson:null};
 return next;
}
export function vocabularyProgress(state) {
 const ids=new Set([...(state.lesson?.previousIds||[]),...(state.lesson?.ids||[])]);
 const rated=new Set([...(state.lesson?.previousRated||[]),...(state.lesson?.rated||[])]);
 return {total:[...ids].filter(id=>state.words.some(w=>w.id===id)).length,learned:state.words.filter(w=>ids.has(w.id) && rated.has(w.id) && vocabularyKnown(w)).length};
}
export function completedCourseWord(word){return Boolean(word.courseId)&&word.lastRating==='yes';}
export function isVocabularyAssessment(state){return Boolean(state.activeCollection?.courseId);}
export function personalVocabularyRound(state){
 if(!isVocabularyAssessment(state))return state;
 return {...state,activeCollection:null,lesson:state.collectionLessons?.personal||null};
}
export function vocabularyRecallTarget(word,rating=word.lastRating){
 if(word.courseId)return 1;
 if(rating==='hard')return 2;
 if(rating==='no')return 3;
 if(word.relearningTarget===2||word.relearningTarget===3)return word.relearningTarget;
 // Older rounds only stored the most recent rating and the FSRS review log.
 const lastMiss=word.relearning&&Array.isArray(word.reviewLog)
  ?word.reviewLog.findLast(log=>log?.rating===1||log?.rating===2):null;
 return lastMiss?.rating===2?2:3;
}
export function vocabularyNeedsRepeat(word){
 return !completedCourseWord(word)&&(['no','hard'].includes(word.lastRating)||
  word.relearning===true&&(word.cleanStreak||0)<vocabularyRecallTarget(word));
}
// „Gekonnt“ means recalled on two different days, not one lucky tap.
export const KNOWN_DAYS=2;
export function successDays(word){
 if(Number.isInteger(word.successDays))return word.successDays;
 // Words rated before this rule keep their status.
 return word.lastRating==='yes'&&!vocabularyNeedsRepeat(word)?KNOWN_DAYS:0;
}
export function vocabularyKnown(word){return word.lastRating==='yes' && successDays(word)>=KNOWN_DAYS && !vocabularyNeedsRepeat(word);}
// The same pair in two word lists counts once. Every screen uses this list.
export function knownWords(state){
 const found=new Map();
 for(const word of state?.words||[]){
  if(!vocabularyKnown(word))continue;
  const key=word.front&&word.back?[word.front,word.back].map(text=>String(text).normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ')).join('\u0000'):word;
  if(!found.has(key))found.set(key,word);
 }
 return [...found.values()];
}
// What the learner struggled with lately and has not secured again, for the coach to use in talk.
export function difficultVocabulary(state,limit=6,now=Date.now()){
 const since=now-14*86400000;
 const struggledAt=word=>Number(word.lastStruggleAt)||Math.max(0,...(Array.isArray(word.reviewLog)?word.reviewLog:[])
  .filter(log=>log?.rating===1||log?.rating===2).map(log=>new Date(log.review).getTime()||0));
 const found=(state?.words||[]).filter(word=>!word.conversationExamplePending&&String(word.back||'').trim()&&
   (vocabularyNeedsRepeat(word)||!vocabularyKnown(word)&&struggledAt(word)>=since))
  .sort((a,b)=>Number(vocabularyNeedsRepeat(b))-Number(vocabularyNeedsRepeat(a))||struggledAt(b)-struggledAt(a))
  .map(word=>String(word.back).trim().slice(0,80));
 return [...new Set(found)].slice(0,limit);
}
// List words that were known come back once due, a few per day.
export const DAILY_REFRESHERS=5;
// Recover only recorded time for older accounts; future rounds accumulate independently.
export function vocabularyTotalMs(state){
 if(Number.isFinite(state.totalActiveMs))return Math.max(0,state.totalActiveMs);
 const history=(state.history||[]).reduce((sum,day)=>sum+Math.max(0,Number(day.seconds)||0)*1000,0);
 const lesson=state.lesson,recorded=lesson && !lesson.extraRound && (state.history||[]).some(day=>day.day===lesson.day);
 return history+(lesson && !recorded?Math.max(0,Number(lesson.activeMs)||0):0);
}
// Round completion is not mastery: failed cards remain pending until their retry.
// Earlier rounds and already-known words must never pre-fill a new round's bar.
export function vocabularyRoundProgress(state) {
 const available=new Set(state.words.map(word=>word.id));
 const ids=new Set((state.lesson?.ids||[]).filter(id=>available.has(id)));
 const rated=new Set(state.lesson?.rated||[]);
 const pending=new Set((state.lesson?.queue||[]).map(item=>item.id));
 return {total:ids.size,completed:[...ids].filter(id=>rated.has(id) && !pending.has(id)).length};
}
export function vocabularyDailyProgress(state,now=new Date()){
 const day=calendarDayKey(now),lesson=state.lesson;
 const history=(state.history||[]).find(item=>item.day===day);
 const target=state.fillDailyLimit?Math.min(state.words.length,dailyAmount(state.dailyLimit||15,quickToday(state,now))):0;
 if(history?.finished&&history.planned>0&&history.planned>=target&&(history.timedOut||history.completed>=history.planned&&!history.pending))return {total:history.planned,completed:history.completed||0,pending:history.pending||0,done:true,hasWork:true};
 if(lesson?.day!==day)return {total:0,completed:0,pending:0,done:false,hasWork:false};
 if(lesson.extraRound&&history?.finished)return {total:history.planned||0,completed:history.completed||0,pending:history.pending||0,done:Boolean(history.timedOut||history.planned>0&&history.completed>=history.planned),hasWork:history.planned>0};
 if(lesson.extraRound&&history&&!history.finished){const previous=[...new Set(lesson.previousIds||[])],rated=new Set(lesson.previousRated||[]);return {total:previous.length,completed:previous.filter(id=>rated.has(id)).length,pending:0,done:Boolean(history.reviews>0||previous.length&&previous.every(id=>rated.has(id))),hasWork:previous.length>0||history.reviews>0};}
 const progress=vocabularyRoundProgress(state);
 const timedOut=lesson.closed&&lesson.rated?.length>0&&lesson.activeMs>=vocabularySessionSeconds(state,now)*1000;
 return {...progress,pending:lesson.queue.length,repetitions:new Set(lesson.queue.filter(item=>item.retry).map(item=>item.id)).size,done:progress.total>0&&Boolean(timedOut||lesson.closed&&progress.completed===progress.total),hasWork:progress.total>0};
}
// Word lists the learner does not want for now. Their data and all progress are kept.
export const PARKED_COURSES=Object.freeze(['building','everyday']);
const parkedWord=word=>PARKED_COURSES.includes(word.courseId);
export function vocabularyCandidates(state,now=Date.now()){
 const filter=state.activeCollection;
 return state.words.filter(word=>{
  if(word.conversationExamplePending)return false;
  if(!filter&&parkedWord(word))return false;
  if(filter&&(word.courseId!==filter.courseId||filter.topicId&&word.topicId!==filter.topicId))return false;
  if(!word.courseId)return true;
  if(isVocabularyAssessment(state))return !word.lastRating;
  if(word.assessmentSentencePending||word.assessmentSentenceId)return false;
  return vocabularyNeedsRepeat(word)||word.lastRating==='yes'&&word.nextReviewAt<=now;
 });
}
function removeObsoleteReviews(state,lesson,now){
 const assessment=isVocabularyAssessment(state);
 const completed=new Set(state.words.filter(word=>word.courseId&&
  (assessment?Boolean(word.lastRating):word.assessmentSentencePending||word.assessmentSentenceId||!vocabularyNeedsRepeat(word)&&word.lastRating!=='yes')).map(word=>word.id));
 const queued=[...lesson.queue,...(lesson.quickDeferred||[])];
 const dueRetries=new Set(state.words.filter(vocabularyNeedsRepeat).map(word=>word.id));
 const future=new Set(state.words.filter(word=>word.attempts>0&&word.nextReviewAt>now&&!vocabularyNeedsRepeat(word)).map(word=>word.id));
 const waiting=new Set(state.words.filter(word=>word.conversationExamplePending).map(word=>word.id));
 const parked=new Set(state.activeCollection?[]:state.words.filter(parkedWord).map(word=>word.id));
 const obsolete=new Set(queued.filter(item=>parked.has(item.id)||waiting.has(item.id)||completed.has(item.id)||future.has(item.id)&&!item.developerReplay||item.retry&&!dueRetries.has(item.id)).map(item=>item.id));
 if(!obsolete.size)return lesson;
 const rated=new Set(lesson.rated||[]);
 const keepPlanned=id=>!obsolete.has(id)||rated.has(id);
 return {...lesson,
  ids:lesson.ids.filter(keepPlanned),
  queue:lesson.queue.filter(item=>!obsolete.has(item.id)),
  ...(lesson.normalIds?{normalIds:lesson.normalIds.filter(keepPlanned)}:{}),
  ...(lesson.quickDeferred?{quickDeferred:lesson.quickDeferred.filter(item=>!obsolete.has(item.id))}:{}),
  ...(lesson.retryIds?{retryIds:lesson.retryIds.filter(id=>!obsolete.has(id))}:{})
 };
}
function mixedTopicWords(words,candidates){
 const groups=new Map(),seen=new Map();
 for(const word of candidates)if(word.attempts>0)seen.set(word.topicId,(seen.get(word.topicId)||0)+1);
 for(const word of words){if(!groups.has(word.topicId))groups.set(word.topicId,[]);groups.get(word.topicId).push(word);}
 const topics=[...groups].sort(([a],[b])=>(seen.get(a)||0)-(seen.get(b)||0)).map(([,items])=>items),mixed=[];
 for(let index=0;mixed.length<words.length;index++)for(const items of topics)if(items[index])mixed.push(items[index]);
 return mixed;
}
const newConversationCard=word=>!word.attempts&&(word.conversationWordKeys?.length||word.source==='conversation-difficulty');
const conversationOrder=(a,b)=>Number(Boolean(b.conversationWordKeys?.length))-Number(Boolean(a.conversationWordKeys?.length))||(b.addedAt||0)-(a.addedAt||0);
const freshShare=cap=>Math.ceil(cap/3);
function vocabularyPortion(state,now,excluded=[]){
 const blocked=new Set(excluded),cap=Math.max(1,Math.min(50,state.dailyLimit||15));
 const candidates=vocabularyCandidates(state,now);
 const dueAll=candidates.filter(w=>!blocked.has(w.id)&&w.attempts>0&&(vocabularyNeedsRepeat(w)||w.nextReviewAt<=now)).sort((a,b)=>Number(vocabularyNeedsRepeat(b))-Number(vocabularyNeedsRepeat(a))||a.nextReviewAt-b.nextReviewAt);
 const refresher=w=>Boolean(w.courseId)&&!vocabularyNeedsRepeat(w);
 // Count list words already planned or reviewed today, so they stay a small part of the day.
 const today=calendarDayKey(new Date(now));
 const spent=state.words.filter(w=>w.courseId&&(w.refreshedOn===today||blocked.has(w.id))).length;
 const refreshers=dueAll.filter(refresher).slice(0,Math.max(0,DAILY_REFRESHERS-spent));
 const due=dueAll.filter(w=>!refresher(w));
 const freshOptions=candidates.filter(w=>!blocked.has(w.id)&&!w.attempts);
 const orderedFresh=state.activeCollection&&!state.activeCollection.topicId
  ?mixedTopicWords(freshOptions,state.words.filter(word=>word.courseId===state.activeCollection.courseId))
  :freshOptions;
 const newLimit=isVocabularyAssessment(state)?cap:state.newLimit===0?0:state.fillDailyLimit?cap:Math.max(0,Math.min(15,state.newLimit??3));
 const picked=orderedFresh.filter(newConversationCard).sort(conversationOrder).slice(0,cap);
 const fresh=orderedFresh.filter(word=>!newConversationCard(word)).slice(0,newLimit);
 const reviewSlots=cap-picked.length-Math.min(fresh.length,state.fillDailyLimit?freshShare(cap):0,cap-picked.length);
 return [...picked,...due.slice(0,reviewSlots),...fresh,...due.slice(reviewSlots),...refreshers].slice(0,cap).map(word=>({word,practiceOnly:false}));
}
export function hasMoreVocabulary(state,now=Date.now()){
 return vocabularyPortion(state,now).length>0;
}
function bringNewCardsIntoRound(state,lesson){
 if(!state.fillDailyLimit||state.activeCollection||lesson.closed||lesson.queue.length<2)return lesson;
 const ids=lesson.normalIds||lesson.ids,planned=new Set(ids),rated=new Set(lesson.rated||[]);
 const words=new Map(state.words.map(word=>[word.id,word]));
 const fresh=state.words.filter(word=>!word.courseId&&!word.conversationExamplePending&&!word.attempts&&!planned.has(word.id));
 const requested=fresh.filter(newConversationCard).sort(conversationOrder);
 const alreadyNew=lesson.ids.filter(id=>!words.get(id)?.attempts||rated.has(id)&&lesson.newIds?.includes(id)).length;
 const general=state.newLimit===0?[]:fresh.filter(word=>!newConversationCard(word)).slice(0,Math.max(0,freshShare(lesson.ids.length)-alreadyNew-requested.length));
 const incoming=[...requested,...general];
 const slots=lesson.queue.slice(1).filter(item=>!item.retry&&!rated.has(item.id)&&words.has(item.id)&&!vocabularyNeedsRepeat(words.get(item.id)))
  .sort((a,b)=>Number(Boolean(newConversationCard(words.get(a.id))))-Number(Boolean(newConversationCard(words.get(b.id))))||Number(Boolean(b.practiceOnly))-Number(Boolean(a.practiceOnly))||conversationOrder(words.get(b.id),words.get(a.id)));
 if(!incoming.length||!slots.length)return lesson;
 const replacements=new Map();
 for(const candidate of incoming){
  const slot=slots.find(item=>{
   const word=words.get(item.id);
   if(replacements.has(item.id))return false;
   return newConversationCard(candidate)?!newConversationCard(word)||conversationOrder(candidate,word)<0:word.attempts>0;
  });
  if(slot)replacements.set(slot.id,candidate.id);
 }
 if(!replacements.size)return lesson;
 const queue=lesson.queue.filter(item=>!replacements.has(item.id));
 queue.splice(1,0,...[...replacements.values()].map(id=>({id,introduce:false})));
 const replaceIds=values=>values.map(id=>replacements.get(id)||id);
 return {...lesson,queue,ids:replaceIds(lesson.ids),...(lesson.normalIds?{normalIds:replaceIds(ids)}:{}),
  newIds:[...new Set([...(lesson.newIds||lesson.ids.filter(id=>!words.get(id)?.attempts)).filter(id=>!replacements.has(id)),...replacements.values()])]};
}
function expandVocabularyTarget(state,lesson,now){
 if(!state.fillDailyLimit)return lesson;
 const ids=lesson.normalIds||lesson.ids,cap=Math.max(1,Math.min(50,state.dailyLimit||15)),needed=Math.max(0,cap-ids.length);
 const additions=needed?vocabularyPortion(state,now,ids).slice(0,needed):[];
 if(!additions.length)return lesson.closed&&lesson.queue.length?{...lesson,closed:false}:lesson;
 const expanded=[...ids,...additions.map(item=>item.word.id)];
 return {...lesson,ids:expanded,newIds:[...(lesson.newIds||[]),...additions.filter(({word})=>!word.attempts).map(({word})=>word.id)],
  ...(lesson.normalIds?{normalIds:expanded}:{}),queue:[...lesson.queue,...additions.map(({word,practiceOnly})=>({id:word.id,practiceOnly}))],closed:false};
}
export function additionalVocabularyLesson(state,now=Date.now()) {
 if(state.lesson)state={...state,lesson:removeObsoleteReviews(state,state.lesson,now)};
 if(state.lesson && !state.lesson.closed && state.lesson.queue.length)return state;
 const day=calendarDayKey(now),same=state.lesson?.day===day;
 const finished=finishVocabulary(state);
 const previous=finished.lesson,portion=vocabularyPortion(finished,now);
 if(!portion.length)return finished;
 return {...finished,lesson:{day,extraRound:true,countsAsDaily:!vocabularyDailyProgress(finished,new Date(now)).done,sessionSeconds:Number(state.sessionSeconds)||900,previousIds:same?[...new Set([...(previous?.previousIds||[]),...(previous?.ids||[])])]:[],previousRated:same?[...new Set([...(previous?.previousRated||[]),...(previous?.rated||[])])]:[],ids:portion.map(({word})=>word.id),newIds:portion.filter(({word})=>!word.attempts).map(({word})=>word.id),queue:portion.map(({word,practiceOnly})=>({id:word.id,practiceOnly})),introduced:[],rated:[],retryIds:[],activeMs:0,reviewCount:0,correctCount:0,closed:false}};
}
export function vocabularyLesson(state,now=Date.now()) {
 const day=calendarDayKey(now);
 if(state.lesson?.day===day){const current=removeObsoleteReviews(state,state.lesson,now);const lesson=expandVocabularyTarget(state,{...current,queue:current.queue.map(item=>({...item,introduce:false}))},now);return {...state,lesson:bringNewCardsIntoRound(state,quickVocabularyPlan(lesson,quickToday(state,now)))};}
 const selected=vocabularyPortion(state,now);
 return {...state,lesson:quickVocabularyPlan({day,sessionSeconds:Number(state.sessionSeconds)||900,ids:selected.map(({word})=>word.id),newIds:selected.filter(({word})=>!word.attempts).map(({word})=>word.id),queue:selected.map(({word,practiceOnly})=>({id:word.id,...(practiceOnly?{practiceOnly:true}:{})})),introduced:[],rated:[],retryIds:[],activeMs:0,reviewCount:0,correctCount:0,closed:false},quickToday(state,now))};
}
export function introduceVocabulary(state) {
 const lesson=structuredClone(state.lesson),item=lesson.queue.shift();
 if(!item?.introduce) throw Error('Kein neues Wort ausgewählt.');
 lesson.introduced.push(item.id);
 lesson.queue.splice(Math.min(2,lesson.queue.length),0,{id:item.id});
 return {...state,lesson};
}
export function rateVocabulary(state,rating,now=Date.now()) {
 if(!['no','hard','yes'].includes(rating)) throw Error('Ungültige Bewertung.');
 const lesson=structuredClone(state.lesson),item=lesson.queue[0];
 if(lesson.closed || !item || item.introduce) throw Error('Bitte erst das Wort kennenlernen.');
 const word=state.words.find(w=>w.id===item.id);if(!word) throw Error('Wort nicht gefunden.');
 const difficult=vocabularyNeedsRepeat(word)||rating!=='yes';
 const relearningTarget=vocabularyRecallTarget(word,rating==='yes'?word.lastRating:rating);
 const cleanStreak=rating==='yes'?Math.min(3,(word.cleanStreak||0)+1):0;
 const relearning=difficult && cleanStreak<relearningTarget;
 const stage=rating==='yes'?(relearning?(word.stage||0):Math.min(5,(word.stage||0)+1)):rating==='hard'?1:0;
 const schedule=reviewSchedule(word,rating,now,{practiceOnly:Boolean(item.practiceOnly)});
 if(['de-target','target-de'].includes(item.direction))schedule.reviewLog.at(-1).direction=item.direction;
 // A day counts once the word was recalled cleanly; any struggle starts the count again.
 const today=calendarDayKey(new Date(now));
 let days=successDays(word),lastSuccessDay=word.lastSuccessDay||null;
 if(rating!=='yes'){days=0;lastSuccessDay=null;}
 else if(!relearning&&lastSuccessDay!==today){days+=1;lastSuccessDay=today;}
 const updated=item.practiceOnly && rating==='yes' && !difficult && !word.courseId?word:{...word,...schedule,stage,cleanStreak,relearning,relearningTarget:relearning?relearningTarget:null,relearningDirection:relearning?(item.direction||word.relearningDirection||null):null,attempts:(word.attempts||0)+1,lastRating:rating,lastReviewedAt:now,successDays:days,lastSuccessDay,
  ...(rating!=='yes'?{lastStruggleAt:now}:{}),...(word.courseId&&!isVocabularyAssessment(state)?{refreshedOn:today}:{})};
 lesson.queue.shift();lesson.rated.push(item.id);
 if(!item.retry && !item.practiceOnly && word.attempts>0) {lesson.reviewCount++;lesson.correctCount+=Number(rating==='yes');}
 if(relearning && !isVocabularyAssessment(state)) {
  if(!lesson.retryIds.includes(item.id))lesson.retryIds.push(item.id);
  // Recalling after a longer gap holds better: 3, then 6, then 9 other cards.
  lesson.queue.splice(Math.min(3+3*cleanStreak,lesson.queue.length),0,{id:item.id,retry:true,...(item.direction?{direction:item.direction}:{})});
 }
 const masteredSentence=!word.courseId&&vocabularyKnown(updated);
 const words=state.words.map(w=>{
  if(w.id===word.id)return updated;
  if(masteredSentence&&w.assessmentSentenceId===word.id)return {...w,lastRating:'yes',relearning:false,successDays:KNOWN_DAYS,lastReviewedAt:now};
  return w;
 });
 return {...state,words,lesson};
}
export function finishVocabulary(state) {
 if(!state.lesson || state.lesson.closed) return state;
 const lesson={...state.lesson,closed:true};
 if(isVocabularyAssessment(state))return {...state,lesson};
 const round=vocabularyRoundProgress(state);
 const result={day:lesson.day,reviews:lesson.reviewCount,accuracy:lesson.reviewCount?lesson.correctCount/lesson.reviewCount:0,seconds:Math.ceil(lesson.activeMs/1000),finished:true,completed:round.completed,planned:round.total,pending:lesson.queue.length,timedOut:lesson.rated.length>0&&lesson.activeMs>=vocabularySessionSeconds(state,new Date(lesson.day+'T12:00:00'))*1000};
 if(lesson.extraRound){
  if(!lesson.countsAsDaily)return {...state,lesson};
  const previous=(state.history||[]).find(item=>item.day===lesson.day);
  return {...state,lesson,history:[...(state.history||[]).filter(item=>item.day!==lesson.day),{...result,seconds:(previous?.seconds||0)+result.seconds}].slice(-90)};
 }
 const history=[...(state.history||[]).filter(h=>h.day!==lesson.day),result].slice(-90);
 const last=history.slice(-3),since=state.lastIncreaseDay;
 const increase=state.autoIncrease!==false && state.newLimit!==0 && last.length===3 && last.every(h=>h.reviews>=3 && h.accuracy>=.85 && h.seconds<VOCABULARY_SECONDS && (!since || h.day>since));
 return {...state,lesson,history,newLimit:increase?Math.min(15,state.dailyLimit||15,(state.newLimit??3)+1):(state.newLimit??3),lastIncreaseDay:increase?lesson.day:since||null};
}

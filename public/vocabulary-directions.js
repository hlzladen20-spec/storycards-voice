import {englishVocabularyForm} from './vocabulary-english-form.js';
import {isVocabularyAssessment,vocabularyNeedsRepeat} from './vocabulary.js';

export const VOCABULARY_MODES=['mixed','de-target','target-de','listening'];
const directions=['de-target','target-de'];
export const vocabularyMode=state=>VOCABULARY_MODES.includes(state.practiceMode)?state.practiceMode:'mixed';
export const isSingleWord=word=>!/[.!?…]["“”'’]?\s*$/.test(word.back||'')&&(Boolean(word.courseId)||String(word.back||'').trim().split(/\s+/).length<=2);
export function setVocabularyMode(state,mode){
 if(!VOCABULARY_MODES.includes(mode))throw Error('Unbekannte Übungsrichtung.');
 const lesson=state.lesson?structuredClone(state.lesson):null;
 // Changing the mode never resets ratings, due dates or pending repetitions.
 if(lesson?.queue?.[0]&&!lesson.queue[0].retry)delete lesson.queue[0].direction;
 return {...state,practiceMode:mode,...(lesson?{lesson}:{})};
}
export function prepareVocabularyQuestion(state){
 const item=state.lesson?.queue?.[0];if(!item||state.lesson.closed)return state;
 const word=state.words.find(word=>word.id===item.id);if(!word)return state;
 if(directions.includes(item.direction))return state;
 const mode=vocabularyMode(state),difficult=vocabularyNeedsRepeat(word);
 const remembered=difficult&&directions.includes(word.relearningDirection)?word.relearningDirection:null;
 const cursor=Number.isSafeInteger(state.directionCursor)&&state.directionCursor>=0?state.directionCursor%2:0;
 const personal=!isVocabularyAssessment(state);
 const direction=remembered||(mode==='mixed'?directions[cursor%2]:mode==='listening'?'target-de':mode);
 const sentence=personal&&word.lastRating==='yes'&&Boolean(word.sample)&&isSingleWord(word);
 return {...state,directionCursor:(cursor+(mode==='mixed'&&!remembered?1:0))%2,lesson:{...state.lesson,queue:[{...item,direction,...(sentence?{sentence:true}:{})},...state.lesson.queue.slice(1)]}};
}
// What Emma says once the solution is open: the answer, plus the example sentence of a single word.
export function revealSpeech(view,word){
 if(view.sentence||!view.single||!word.sample)return view.spokenText;
 const lead=/[.!?…]["“”'’]?\s*$/.test(view.spokenText)?view.spokenText:view.spokenText+'.';
 const both=lead+' '+word.sample.back;
 return both.length<=240?both:view.spokenText; // the speech route reads at most 240 characters
}
export function vocabularyQuestion(state,word,revealed=false,course={target:'en',name:'Englisch'}){
 const direction=state.lesson?.queue?.[0]?.direction||'de-target',listening=vocabularyMode(state)==='listening'&&direction==='target-de';
 const sample=state.lesson?.queue?.[0]?.sentence?word.sample:null;
 const reverse=direction==='target-de',label=(sample?'Im Satz · ':'')+(listening?'Hören → Deutsch':reverse?course.name+' → Deutsch':'Deutsch → '+course.name);
 const spokenText=sample?sample.back:word.courseId&&course.target==='en'?englishVocabularyForm(word):word.back,german=sample?sample.front:word.front;
 return {direction,listening,label,sentence:Boolean(sample),single:isSingleWord(word),question:listening&&!revealed?(word.courseId&&!sample?'Höre zu. Was bedeutet das Wort?':'Höre zu. Was bedeutet der Satz?'):reverse?spokenText:german,questionLanguage:listening&&!revealed?'de':reverse?course.target:'de',answer:revealed?(reverse?german:spokenText):null,answerLanguage:reverse?'de':course.target,canListen:listening||reverse||revealed,spokenText};
}

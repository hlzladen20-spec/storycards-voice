import {calendarDayKey} from './learning-streak.js';
import {initialVocabulary,personalVocabularyRound,vocabularyLesson,vocabularyDailyProgress} from './vocabulary.js';
import {quickToday,dailyAmount} from './quick-learning.js';

// Listening and repeating is part of the daily goal: one story with its questions and five repeated sentences.
export const SHADOW_SENTENCES=5;
export const withFinishedStory=(stats,now=new Date())=>({...stats,storyDay:calendarDayKey(now)});
export function withRepeatedSentence(stats,now=new Date()){
 const day=calendarDayKey(now),before=stats.shadowing?.day===day?Math.max(0,Number(stats.shadowing.count)||0):0;
 return {...stats,shadowing:{day,count:before+1}};
}

// Today's state of listening and repeating, for the daily goal and the tick in the trainer.
export function storyGoal(stats={},now=new Date()){
 const day=calendarDayKey(now),sentences=dailyAmount(SHADOW_SENTENCES,quickToday(stats,now)),heard=stats.storyDay===day;
 const repeated=stats.shadowing?.day===day?Math.min(sentences,Math.max(0,Number(stats.shadowing.count)||0)):0;
 return {heard,repeated,sentences,done:heard&&repeated>=sentences};
}
export function storyHint({heard,repeated,sentences,done}){
 if(done)return 'Heute geschafft';
 const missing=sentences-repeated,more=missing===1?'noch 1 Satz nachsprechen':`noch ${missing} Sätze nachsprechen`;
 if(heard)return missing>0?'Geschichte gehört · '+more:'Geschichte gehört';
 if(repeated)return `${repeated} / ${sentences} Sätze nachgesprochen · Fragen zur Geschichte fehlen`;
 return 'Eine kurze Geschichte, vier leichte Fragen';
}

// Read-only projection of the existing rounds. Opening Home never completes one.
export function dailyLearningGoals({stats={},minutes=10,lesson={},vocabulary={},now=new Date(),sentencePractice=true}){
 const day=calendarDayKey(now),date=new Date(now),lessonDay=`${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`;
 const target=dailyAmount(Math.max(1,Math.min(60,Number(minutes)||10)),quickToday(stats,now))*60;
 const seconds=stats.speakingGoal?.day===day?Math.max(0,Number(stats.speakingGoal.usedSeconds)||0):0;
 const plan=lesson.day===lessonDay?lesson:{};
 const ids=[...new Set(plan.plannedIds||[])],completed=new Set(plan.completed||[]);
 const remaining=ids.filter(id=>!completed.has(id)).length+(plan.pendingRetries||[]).length;
 const state=vocabularyLesson(personalVocabularyRound({...initialVocabulary(),...vocabulary,quickModeDay:stats.quickModeDay,words:Array.isArray(vocabulary.words)?vocabulary.words:[]}),Number(date));
 const round=state.lesson,vocab=vocabularyDailyProgress(state,now);
 const available=vocab.hasWork,vocabDone=vocab.done;
 const story=storyGoal(stats,now);
 const rows=[
  {id:'speaking',label:'Sprechen',done:seconds>=target,detail:`${Math.min(Math.floor(seconds/60),target/60)} / ${target/60} Min.`,available:true},
  ...(sentencePractice?[{id:'cards',label:'Tageslektion & Wiederholungen',done:remaining===0,skipped:!ids.length&&remaining===0,detail:ids.length?`${ids.length-ids.filter(id=>!completed.has(id)).length} / ${ids.length} Karten${(plan.pendingRetries||[]).length?' · Wiederholung offen':''}`:'Keine Karten fällig',available:ids.length>0}]:[]),
  {id:'vocabulary',label:'Vokabeltrainer',done:!available||vocabDone,skipped:!available&&!vocabDone,detail:vocabDone?'Tagesrunde geschafft':available?`${vocab.completed} / ${vocab.total} Vokabeln erledigt${vocab.repetitions?' · Wiederholungen offen':''}`:'heute nichts fällig',available},
  {id:'story',label:'Hören & Nachsprechen',done:story.done,detail:`Geschichte ${story.heard?'✓':'0 / 1'} · ${story.repeated} / ${story.sentences} Sätze`,available:true}
 ];
 const complete=rows.every(row=>row.done);
 const extraVocabulary=round.extraRound===true&&!round.countsAsDaily&&round.closed===true&&round.ids.length>0&&round.queue.length===0&&round.reviewCount>=round.ids.length;
 const counted=rows.filter(row=>!row.skipped);
 return {day,rows,completed:counted.filter(row=>row.done).length,total:counted.length,complete,bonus:complete&&(seconds>=target*2||extraVocabulary)};
}

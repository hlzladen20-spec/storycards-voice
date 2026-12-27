// Time really spent in the app, shown as „Lernzeit gesamt“. One counter per language course.
export const IDLE_MS=3*60000,STORY_IDLE_MS=10*60000;

// Before this counter existed only parts were measured. They are its starting value.
export function startingSeconds(stats,vocabularyMs=0){
 const number=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;
 const cards=(Array.isArray(stats?.cardLearning)?stats.cardLearning:[]).reduce((sum,day)=>sum+number(day?.seconds),0);
 return Math.round(number(stats?.minutes)*60+number(vocabularyMs)/1000+cards);
}
// A phone left lying around is not learning; a running conversation or story is.
export function countsAsLearning({visible,idleMs,talking,listening}){
 return Boolean(visible)&&(Boolean(talking)||idleMs<=(listening?STORY_IDLE_MS:IDLE_MS));
}
export function timeLabel(seconds){
 const minutes=Math.floor(Math.max(0,Number(seconds)||0)/60);
 return minutes<60?minutes+' min':Math.floor(minutes/60)+' h '+(minutes%60)+' min';
}

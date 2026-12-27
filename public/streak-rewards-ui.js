import {DAILY_POINTS,STREAK_RESCUE_COST,QUICK_DAY_COST,rewardBalance,rewardDailyGoals,rewardEarnedOnDay,streakRescueOffer,rescueStreak} from './streak-rewards.js';
import {confirmDialog,noticeDialog} from './app-dialog.js';

export function setupStreakRewardsUI({host,pointsHost=null,rescueHost=null,onRescue=()=>{},getStats,saveStats,getProgress=()=>null,onLearn=()=>{},isBusy=()=>false,now=()=>new Date(),confirm=confirmDialog,notice=noticeDialog}){
 const area=document.createElement('section');area.className='streak-rewards';area.setAttribute('aria-label','Lernpunkte und Serien-Retter');
 const title=document.createElement('strong'),help=document.createElement('p'),button=document.createElement('button'),status=document.createElement('p');
 button.type='button';button.className='secondary';status.className='streak-rewards-status';status.setAttribute('role','status');
 const details=document.createElement('details'),summary=document.createElement('summary'),headline=document.createElement('h3'),progress=document.createElement('progress'),steps=document.createElement('div'),learn=document.createElement('button');
 summary.textContent='So funktionieren deine Lernpunkte';details.append(summary,help);
 help.textContent=`${DAILY_POINTS} Punkte für dein vollständiges Tagesziel: Sprechen, die geplante Vokabelrunde sowie Hören & Nachsprechen. Weitere ${DAILY_POINTS} Punkte für eine vollständige zusätzliche Sprechlektion oder Vokabelrunde. Jede Gutschrift gibt es einmal pro Tag. Noch keine Vokabeln? Dann ist dieser Teil nicht nötig. ${STREAK_RESCUE_COST} Punkte retten einen ausgelassenen Tag. ${QUICK_DAY_COST} Punkte kostet „Heute wenig Zeit?“. Bereits verdiente Punkte bleiben erhalten.`;
 learn.type='button';learn.className='primary';learn.onclick=onLearn;steps.className='learning-goal-steps';progress.max=3;
 area.append(title,details,button,status,headline,progress,steps,learn);host.after(area);let pending=false;
 if(pointsHost){title.className='learning-points-total';title.setAttribute('aria-live','polite');pointsHost.insertBefore(title,pointsHost.querySelector('small'));}
 const rescueArea=document.createElement('section'),rescueTitle=document.createElement('h3'),rescueText=document.createElement('p'),rescueStatus=document.createElement('p');
 rescueArea.className='streak-rescue profile-card';rescueArea.setAttribute('aria-label','Ausgelassenen Tag mit Lernpunkten schützen');rescueStatus.setAttribute('role','status');
 if(rescueHost){rescueArea.append(rescueTitle,rescueText,button,rescueStatus);rescueHost.after(rescueArea);}
 function refresh(){
  const goal=getProgress(),current=getStats();
  const next=isBusy()?current:rewardDailyGoals(current,goal,now());
  if(next!==current){try{saveStats(next);status.textContent=`🎉 ${goal.bonus?'Tagesziel plus Zusatzrunde':'Alles für heute'} geschafft – heute ${rewardEarnedOnDay(next,goal.day)} Lernpunkte gutgeschrieben!`;}catch{status.textContent='Tagesziel geschafft! Die Punkte konnten noch nicht gespeichert werden. Bitte öffne die Übersicht später erneut.';}}
  const offer=streakRescueOffer(getStats(),now());
  title.textContent=pointsHost?String(rewardBalance(getStats(),now())):`⭐ ${rewardBalance(getStats(),now())} Lernpunkte`;
  const today=goal?.day;
  const earned=getStats().streakRewards?.earnedDays?.includes(today),bonus=getStats().streakRewards?.bonusDays?.includes(today);
  const todayPoints=rewardEarnedOnDay(getStats(),today);
  headline.textContent=bonus?`🎉 Heute ${todayPoints} Lernpunkte verdient!`:earned?(goal?.complete?`✓ Tagesziel geschafft · ${todayPoints} Punkte verdient!`:`Heute bereits ${todayPoints} Punkte gutgeschrieben`):`+${DAILY_POINTS} Lernpunkte für dein Tagesziel`;
  progress.value=goal?.completed||0;progress.max=goal?.total||3;progress.setAttribute('aria-label',`${goal?.completed||0} von ${goal?.total||3} ${goal?.total===1?'Tagesziel':'Tageszielen'} geschafft`);
  if(goal){steps.replaceChildren(...goal.rows.map(row=>{const item=document.createElement('p');item.className=row.skipped?'goal-skipped':row.done?'goal-done':'goal-open';item.textContent=`${row.skipped?'–':row.done?'✓':'○'} ${row.label} · ${row.detail}`;return item;}));}
  // Speaking starts from the button at the top of the page, so it is not offered twice.
  const open=goal?.rows.find(row=>!row.done);
  learn.hidden=Boolean(bonus&&goal?.complete)||open?.id==='speaking';
  learn.textContent=open?.id==='vocabulary'?'Vokabeln üben':open?.id==='story'?'Hören & Nachsprechen starten':earned&&goal?.complete?`Freiwillig weiterlernen · +${DAILY_POINTS} Bonuspunkte`:'Heute weitermachen';
  area.setAttribute('data-complete',String(Boolean(earned)));
  const yesterday=new Date(now());yesterday.setDate(yesterday.getDate()-1);const dateKey=`${yesterday.getFullYear()}-${String(yesterday.getMonth()+1).padStart(2,'0')}-${String(yesterday.getDate()).padStart(2,'0')}`,protectedDay=getStats().streakRewards?.protectedDays?.includes(dateKey);
  rescueArea.hidden=!offer&&!protectedDay;rescueTitle.textContent=protectedDay?'🛡 Deine Serie ist geschützt.':'Eine Pause gehört dazu.';
  rescueText.textContent=offer?`Gestern (${offer.day.split('-').reverse().join('.')}) hast du nicht gelernt. Du hast ${offer.balance} Lernpunkte. Für ${offer.cost} Punkte kannst du diesen Tag für deine Serie schützen. Er bleibt als „mit Punkten geschützt“ markiert und zählt nicht als gelernt.`:'';
  if(protectedDay)rescueText.textContent=`Gestern (${dateKey.split('-').reverse().join('.')}) ist mit deinen Lernpunkten geschützt – nicht als gelernt eingetragen. Heute wartet dein nächster kleiner Schritt. Du hast noch ${rewardBalance(getStats(),now())} Lernpunkte.`;
  button.hidden=!rescueHost||!offer;button.disabled=pending || !offer?.canAfford;
  button.textContent=offer?.canAfford?`🔥 Serie retten · ${STREAK_RESCUE_COST} Punkte`:`Noch ${STREAK_RESCUE_COST-(offer?.balance||0)} Punkte zum Retten nötig`;
 }
 async function ask(manual=false){
  if(!manual||!rescueHost||rescueHost.closest?.('.hidden')||pending || isBusy() || document.hidden || document.querySelector('dialog[open], .app-dialog-overlay'))return;
  const offer=streakRescueOffer(getStats(),now());if(!offer?.canAfford || (!manual && offer.declined))return;
  pending=true;refresh();
  try{
   const approved=await confirm({title:'Deine Lernserie retten?',message:`Du hast gestern (${offer.day.split('-').reverse().join('.')}) ausgesetzt. Möchtest du ${offer.cost} deiner ${offer.balance} Punkte einsetzen, um deine Serie von ${offer.series} Tagen zu erhalten?`,items:[`Danach bleiben ${offer.balance-offer.cost} Punkte übrig.`,'Der gerettete Tag zählt nur für die Serie, nicht als gelernt.','Heute weiterlernen, um die Serie fortzusetzen.'],note:'Du entscheidest. Ohne Bestätigung werden keine Punkte abgezogen.',confirmText:`${offer.cost} Punkte einsetzen`,cancelText:'Nein, danke'});
   // Re-read after the dialog: midnight, another tab or new activity can change eligibility.
   if(isBusy())return;
   const current=getStats(),next=approved?rescueStreak(current,offer.day,now()):current;
   if(next===current){if(approved)status.textContent='Die Voraussetzungen haben sich geändert. Bitte prüfe deinen aktuellen Punktestand.';return;}
   saveStats(next);
   if(approved){rescueStatus.textContent=`🛡 Gestern mit Punkten geschützt. ${offer.cost} Punkte eingesetzt. Noch ${rewardBalance(getStats(),now())} Lernpunkte übrig.`;onRescue();}
  }catch{await notice({title:'Noch nicht gespeichert',message:'Bitte lade die App neu und prüfe deinen Punktestand, bevor du es erneut versuchst.'});}
  finally{pending=false;refresh();}
 }
 button.onclick=()=>ask(true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 window.addEventListener('pageshow',refresh);
 refresh();return {refresh,ask,rescueArea};
}

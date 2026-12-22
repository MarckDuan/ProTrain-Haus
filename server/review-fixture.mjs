// Fresh, synthetic local review data. No production connections or persistent real data.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openBookingStore } from './booking-store.mjs';

export function createReviewFixture(){
 const folder=mkdtempSync(join(tmpdir(),'protrain-review-')),dbFile=join(folder,'review.sqlite');
 const store=openBookingStore(dbFile);
 try{
  const rows=JSON.parse(readFileSync(new URL('../src/data/planned-sessions-2027.json',import.meta.url),'utf8'));
  store.importPlannedSessions(rows);
  const choose=id=>{if(!rows.some(r=>r.id===id))throw Error('Review fixture course is missing: '+id);return id;};
  const event=choose('2027-01-13-0930-special-events');
  const branch=choose('2027-01-15-0930-special-events');
  const single=choose('2027-01-17-0930-healthy-ageing');
  const completed=choose('2027-01-20-0930-chinese-techniques');
  const packageClass=choose('2027-01-22-0930-chinese-pastry');
  const annualClass=choose('2027-01-27-0930-chinese-techniques');
  const february=choose('2027-02-17-0930-chinese-techniques');
  store.assignSessionCentre(branch,'demo-branch','demo-review-manager');
  store.assignSessionCentre(february,'demo-branch','demo-review-manager');
  store.setMemberEvent(event,true,'demo-review-manager');
  for(const id of [event,branch,single,completed,packageClass,annualClass,february])store.setCapacityAndOpen(id,id===event?3:6,'demo-review-manager');
  store.setTestFee(single,true,'demo-review-manager');
  store.setCertificateEligibility(completed,true,'demo-review-manager');
  for(const id of [completed,packageClass,february])store.setSessionEligibility(id,'four_class',true,'demo-review-manager');
  for(const id of [annualClass,february])store.setSessionEligibility(id,'annual',true,'demo-review-manager');
  const learner='demo-review-family',friend='demo-review-friend',actor='demo-review-manager';
  const pack=store.issueEntitlement({product:'four_class',ownerId:learner,startDate:'2027-01-01',reference:'demo-review-package'});
  store.authorizeLearner(pack.id,friend);
  const annual=store.issueEntitlement({product:'annual',ownerId:learner,startDate:'2027-01-01',reference:'demo-review-annual'});
  const guest=store.issueGuestAccess(learner),friendAccess=store.issueGuestAccess(friend);
  const book=(sessionId,learnerId,requestKey)=>store.reserve({sessionId,learnerId,requestKey}).booking;
  const old=book(completed,learner,'demo-review-completed');store.attachEntitlement(old.id,pack.id,1,actor);
  store.changeStatus(old.id,'confirmed',2,actor);store.changeStatus(old.id,'attended',3,actor);
  const certificate=store.issueTestCertificate(old.id,true,actor);
  const paid=book(single,learner,'demo-review-single');store.simulateGuestPayment(guest.code,{bookingId:paid.id,requestKey:'demo-review-pay',outcome:'succeeded'});store.changeStatus(paid.id,'confirmed',2,actor);
  const singleRow=rows.find(r=>r.id===single),reference=new Date(Date.parse(singleRow.date+'T'+singleRow.start+':00Z')-86400000).toISOString().slice(0,16);
  store.prepareReminderPreviews(single,reference,actor);
  const held=book(packageClass,friend,'demo-review-shared');store.attachEntitlement(held.id,pack.id,1,actor);
  const branchBooking=book(branch,'demo-review-branch-learner','demo-review-branch');store.changeStatus(branchBooking.id,'confirmed',1,actor);
  const accounts=[{username:'demo-review-manager',role:'manager'},{username:'demo-review-main-teacher',role:'instructor',centreIds:['demo-main']},{username:'demo-review-branch-teacher',role:'instructor',centreIds:['demo-branch']}].map(a=>({...a,password:randomBytes(20).toString('hex')}));
  const result={folder,dbFile,accounts,guest,friendAccess,certificateCode:certificate.code,learner,friend,ids:{event,branch,single,completed,packageClass,annualClass,february},annualId:annual.id};
  store.close();return result;
 }catch(error){store.close();rmSync(folder,{recursive:true,force:true});throw error;}
}

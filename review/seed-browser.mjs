// Original review-fixture seed logic; browser-only database already opened.
import {randomBytes} from './browser-crypto.mjs';
import rows from '../src/data/planned-sessions-2027.json';
export function seedBrowser(store){
  store.importPlannedSessions(rows);
  const choose=id=>{if(!rows.some(r=>r.id===id))throw Error('Review fixture course is missing: '+id);return id;};
  const event=choose('2027-01-13-0930-special-events');
  const branch=choose('2027-01-15-0930-special-events');
  const single=choose('2027-01-17-0930-healthy-ageing');
  const completed=choose('2027-01-20-0930-chinese-techniques');
  const packageClass=choose('2027-01-22-0930-chinese-pastry');
  const annualClass=choose('2027-01-27-0930-chinese-techniques');
  const walkthrough=choose('2027-01-29-0930-chinese-pastry');
  const february=choose('2027-02-17-0930-chinese-techniques');
  store.assignSessionCentre(branch,'demo-branch','demo-review-manager');
  store.assignSessionCentre(february,'demo-branch','demo-review-manager');
  store.setMemberEvent(event,true,'demo-review-manager');
  for(const id of [event,branch,single,completed,packageClass,annualClass,february,walkthrough])store.setCapacityAndOpen(id,id===event?3:6,'demo-review-manager');
  store.setTestFee(single,true,'demo-review-manager');
  store.setCertificateEligibility(completed,true,'demo-review-manager');
  for(const id of [completed,packageClass,february])store.setSessionEligibility(id,'four_class',true,'demo-review-manager');
  for(const id of [annualClass,february])store.setSessionEligibility(id,'annual',true,'demo-review-manager');
  const learner='demo-review-family',friend='demo-review-friend',actor='demo-review-manager';
  const pack=store.issueEntitlement({product:'four_class',ownerId:learner,startDate:'2027-01-01',reference:'demo-review-package'});
  store.authorizeLearner(pack.id,friend);
  store.issueEntitlement({product:'annual',ownerId:learner,startDate:'2027-01-01',reference:'demo-review-annual'});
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
  return {accounts,guest,friendAccess,certificateCode:certificate.code,learner,friend};
}

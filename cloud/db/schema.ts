import {sql} from 'drizzle-orm';
import {sqliteTable,text,integer,index,uniqueIndex,check} from 'drizzle-orm/sqlite-core';

// Independent synthetic cloud staging. No production identity or customer fields.
export const sessions=sqliteTable('pth_cloud_sessions',{
 id:text('id').primaryKey(),date:text('date').notNull(),start:text('start').notNull(),end:text('end').notNull(),
 programme:text('programme').notNull(),titleEn:text('title_en').notNull(),titleZh:text('title_zh').notNull(),
 centreId:text('centre_id').notNull().default('demo-main'),status:text('status').notNull().default('planned'),capacity:integer('capacity'),scheduleVersion:integer('schedule_version').notNull().default(1),
},t=>[
 check('pth_cloud_session_status',sql`${t.status} in ('planned','open','cancelled')`),
 check('pth_cloud_session_capacity',sql`(${t.capacity} is null or ${t.capacity}>0) and (${t.status}<>'open' or ${t.capacity} is not null)`)
]);
export const bookings=sqliteTable('pth_cloud_bookings',{
 seq:integer('seq').primaryKey({autoIncrement:true}),id:text('id').notNull().unique(),sessionId:text('session_id').notNull().references(()=>sessions.id),
 learnerId:text('learner_id').notNull(),requestKey:text('request_key').notNull().unique(),status:text('status').notNull(),
 version:integer('version').notNull().default(1),lastMutation:text('last_mutation').notNull(),createdAt:text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`),
},t=>[
 check('pth_cloud_booking_status',sql`${t.status} in ('requested','confirmed','waitlisted','cancelled','attended','no_show')`),
 check('pth_cloud_synthetic_id',sql`${t.learnerId} glob 'demo-*'`),
 uniqueIndex('pth_cloud_one_active').on(t.sessionId,t.learnerId).where(sql`${t.status} in ('requested','confirmed','waitlisted','attended','no_show')`),
 index('pth_cloud_session_status_fifo').on(t.sessionId,t.status,t.seq)
]);
export const audit=sqliteTable('pth_cloud_audit',{
 seq:integer('seq').primaryKey({autoIncrement:true}),mutationId:text('mutation_id').notNull().unique(),
 bookingId:text('booking_id').notNull().references(()=>bookings.id),sessionId:text('session_id').notNull().references(()=>sessions.id),
 actor:text('actor').notNull(),action:text('action').notNull(),fromStatus:text('from_status'),toStatus:text('to_status').notNull(),
 at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`),
},t=>[index('pth_cloud_audit_session').on(t.sessionId,t.seq)]);

// Separate synthetic credit ledger. Periods are explicit so D1 can enforce
// eligibility/capacity and reserve the seat + credit together.
export const entitlements=sqliteTable('pth_cloud_entitlements',{
 id:text('id').primaryKey(),product:text('product').notNull(),ownerId:text('owner_id').notNull(),
 reference:text('reference').notNull().unique(),status:text('status').notNull().default('active'),startDate:text('start_date').notNull(),endDate:text('end_date'),
 createdAt:text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[check('pth_cloud_product',sql`${t.product} in ('four_class','annual')`)]);
export const entitlementPeriods=sqliteTable('pth_cloud_entitlement_periods',{
 id:text('id').primaryKey(),entitlementId:text('entitlement_id').notNull().references(()=>entitlements.id),
 period:integer('period').notNull(),startDate:text('start_date').notNull(),endDate:text('end_date'),creditLimit:integer('credit_limit').notNull()
},t=>[uniqueIndex('pth_cloud_period_unique').on(t.entitlementId,t.period),check('pth_cloud_period_credit_limit',sql`${t.creditLimit} in (1,4)`)]);
export const entitlementLearners=sqliteTable('pth_cloud_entitlement_learners',{
 id:text('id').primaryKey(),entitlementId:text('entitlement_id').notNull().references(()=>entitlements.id),learnerId:text('learner_id').notNull()
},t=>[uniqueIndex('pth_cloud_entitled_learner_unique').on(t.entitlementId,t.learnerId)]);
export const entitlementEligibility=sqliteTable('pth_cloud_entitlement_eligibility',{
 id:text('id').primaryKey(),sessionId:text('session_id').notNull().references(()=>sessions.id),product:text('product').notNull()
},t=>[uniqueIndex('pth_cloud_eligible_product_unique').on(t.sessionId,t.product),check('pth_cloud_eligible_product',sql`${t.product} in ('four_class','annual')`)]);
export const entitlementUses=sqliteTable('pth_cloud_entitlement_uses',{
 bookingId:text('booking_id').primaryKey().references(()=>bookings.id),entitlementId:text('entitlement_id').notNull().references(()=>entitlements.id),
 periodId:text('period_id').notNull().references(()=>entitlementPeriods.id),state:text('state').notNull(),
 lastMutation:text('last_mutation').notNull()
},t=>[index('pth_cloud_credit_period_state').on(t.periodId,t.state),check('pth_cloud_credit_state',sql`${t.state} in ('held','redeemed','released','review')`)]);
export const entitlementAudit=sqliteTable('pth_cloud_entitlement_audit',{
 seq:integer('seq').primaryKey({autoIncrement:true}),mutationId:text('mutation_id').notNull().unique(),
 entitlementId:text('entitlement_id').references(()=>entitlements.id),bookingId:text('booking_id').references(()=>bookings.id),
 sessionId:text('session_id').references(()=>sessions.id),action:text('action').notNull(),detail:text('detail').notNull(),actor:text('actor').notNull().default('demo-engineer'),
 at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[index('pth_cloud_credit_audit_entitlement').on(t.entitlementId,t.seq)]);

// Synthetic scenario identities; no real identities or delivery provider.
// Only the existing owner-private outer Sites boundary can enter this layer.
export const reviewActors=sqliteTable('pth_cloud_review_actors',{
 id:text('id').primaryKey(),role:text('role').notNull(),centreId:text('centre_id')
},t=>[check('pth_cloud_review_actor_role',sql`${t.role} in ('manager','instructor','guest')`),check('pth_cloud_review_actor_centre',sql`(${t.role}='instructor' and ${t.centreId} is not null) or (${t.role}<>'instructor' and ${t.centreId} is null)`)]);
export const reviewCodes=sqliteTable('pth_cloud_review_codes',{
 digest:text('digest').primaryKey(),actorId:text('actor_id').notNull().references(()=>reviewActors.id),
 expiresAt:integer('expires_at').notNull(),consumedAt:integer('consumed_at'),consumeNonce:text('consume_nonce')
},t=>[index('pth_cloud_review_code_actor').on(t.actorId,t.expiresAt)]);
export const reviewSessions=sqliteTable('pth_cloud_review_sessions',{
 digest:text('digest').primaryKey(),actorId:text('actor_id').notNull().references(()=>reviewActors.id),
 expiresAt:integer('expires_at').notNull(),revokedAt:integer('revoked_at')
},t=>[index('pth_cloud_review_session_actor').on(t.actorId,t.expiresAt)]);
export const reviewAudit=sqliteTable('pth_cloud_review_audit',{
 id:text('id').primaryKey(),actorId:text('actor_id').notNull().references(()=>reviewActors.id),
 action:text('action').notNull(),at:integer('at').notNull(),issuedBy:text('issued_by').notNull()
});

// Simulated payments and explicit manager refunds, no provider.
export const paymentAttempts=sqliteTable('pth_cloud_payment_attempts',{
 id:text('id').primaryKey(),requestKey:text('request_key').notNull().unique(),learnerId:text('learner_id').notNull(),
 product:text('product').notNull(),bookingId:text('booking_id').references(()=>bookings.id),entitlementId:text('entitlement_id').references(()=>entitlements.id),
 amountCents:integer('amount_cents').notNull(),outcome:text('outcome').notNull(),at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[
 check('pth_cloud_payment_amount',sql`(${t.product}='single' and ${t.amountCents}=15800 and ${t.bookingId} is not null) or (${t.product}='four_class' and ${t.amountCents}=56800 and ${t.bookingId} is null) or (${t.product}='annual' and ${t.amountCents}=99800 and ${t.bookingId} is null)`),
 check('pth_cloud_payment_outcome',sql`${t.outcome} in ('failed','succeeded')`),
 uniqueIndex('pth_cloud_single_success').on(t.bookingId).where(sql`${t.outcome}='succeeded' and ${t.bookingId} is not null`),
 index('pth_cloud_payment_learner').on(t.learnerId)
]);
export const paymentRefunds=sqliteTable('pth_cloud_payment_refunds',{
 id:text('id').primaryKey(),paymentId:text('payment_id').notNull().unique().references(()=>paymentAttempts.id),
 actor:text('actor').notNull(),at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
});
export const reminderOutbox=sqliteTable('pth_cloud_reminder_outbox',{
 id:text('id').primaryKey(),bookingId:text('booking_id').notNull().references(()=>bookings.id),
 kind:text('kind').notNull(),state:text('state').notNull().default('prepared'),actor:text('actor').notNull(),
 at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[
 uniqueIndex('pth_cloud_reminder_kind').on(t.bookingId,t.kind),
 check('pth_cloud_reminder_kind_check',sql`${t.kind} in ('confirmation','cancellation','reminder')`),
 check('pth_cloud_reminder_state',sql`${t.state} in ('prepared','withdrawn')`)
]);

// Explicit member-only activity designation and immutable registration link.
export const memberActivities=sqliteTable('pth_cloud_member_activities',{
 sessionId:text('session_id').primaryKey().references(()=>sessions.id),actor:text('actor').notNull(),
 at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
});
export const activityRegistrations=sqliteTable('pth_cloud_activity_registrations',{
 bookingId:text('booking_id').primaryKey().references(()=>bookings.id),entitlementId:text('entitlement_id').notNull().references(()=>entitlements.id)
},t=>[index('pth_cloud_activity_entitlement').on(t.entitlementId)]);
// Attendance record only, never an accredited qualification.
export const certificateEligibility=sqliteTable('pth_cloud_certificate_eligibility',{
 sessionId:text('session_id').primaryKey().references(()=>sessions.id),enabled:integer('enabled').notNull(),
 actor:text('actor').notNull(),at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[check('pth_cloud_certificate_enabled',sql`${t.enabled} in (0,1)`)]);
export const certificates=sqliteTable('pth_cloud_certificates',{
 bookingId:text('booking_id').primaryKey().references(()=>bookings.id),code:text('code').notNull().unique(),
 issuedBy:text('issued_by').notNull(),issuedAt:text('issued_at').notNull().default(sql`CURRENT_TIMESTAMP`),
 revokedBy:text('revoked_by'),revokedAt:text('revoked_at')
},t=>[check('pth_cloud_certificate_revocation',sql`(${t.revokedBy} is null and ${t.revokedAt} is null) or (${t.revokedBy} is not null and ${t.revokedAt} is not null)`)]);

// Fixed synthetic centre directory and named test staff assignments.
export const centres=sqliteTable('pth_cloud_centres',{
 id:text('id').primaryKey(),nameEn:text('name_en').notNull(),nameZh:text('name_zh').notNull(),createdBy:text('created_by').notNull(),
 createdAt:text('created_at').notNull().default(sql`CURRENT_TIMESTAMP`)
});
export const centreStaff=sqliteTable('pth_cloud_centre_staff',{
 actorId:text('actor_id').primaryKey(),role:text('role').notNull(),centreId:text('centre_id').references(()=>centres.id),
 assignedBy:text('assigned_by').notNull(),assignedAt:text('assigned_at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[check('pth_cloud_staff_scope',sql`(${t.role}='manager' and ${t.centreId} is null) or (${t.role}='instructor' and ${t.centreId} is not null)`)]);
export const scheduleAudit=sqliteTable('pth_cloud_schedule_audit',{
 id:text('id').primaryKey(),sessionId:text('session_id').notNull().references(()=>sessions.id),actor:text('actor').notNull(),
 version:integer('version').notNull(),fromCentre:text('from_centre').notNull(),toCentre:text('to_centre').notNull(),
 fromCapacity:integer('from_capacity'),toCapacity:integer('to_capacity').notNull(),toStatus:text('to_status').notNull(),
 at:text('at').notNull().default(sql`CURRENT_TIMESTAMP`)
},t=>[uniqueIndex('pth_cloud_schedule_version').on(t.sessionId,t.version)]);

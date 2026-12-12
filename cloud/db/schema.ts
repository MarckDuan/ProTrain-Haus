import {sql} from 'drizzle-orm';
import {sqliteTable,text,integer,index,uniqueIndex,check} from 'drizzle-orm/sqlite-core';

// Independent synthetic cloud staging. No production identity or customer fields.
export const sessions=sqliteTable('pth_cloud_sessions',{
 id:text('id').primaryKey(),date:text('date').notNull(),start:text('start').notNull(),end:text('end').notNull(),
 programme:text('programme').notNull(),titleEn:text('title_en').notNull(),titleZh:text('title_zh').notNull(),
 centreId:text('centre_id').notNull().default('demo-main'),status:text('status').notNull().default('planned'),capacity:integer('capacity'),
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

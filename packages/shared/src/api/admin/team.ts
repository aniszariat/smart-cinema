/**
 * Back office: staff accounts and the audit log (docs/01 AD-08, AD-11).
 *
 * - Super admins manage cinema managers and door staff of every cinema; managers manage the door
 *   staff of their own cinema (another role or cinema answers FORBIDDEN or NOT_FOUND).
 * - A new staff member gets an invitation email with a set-password link that works once, for 72
 *   hours; "Send again" sends a new link and the old one stops working (docs/02 §5.4). Once they
 *   chose a password, INVITE_ACCEPTED. An email that already has an account answers EMAIL_TAKEN.
 * - Staff are turned off rather than deleted: they can't sign in any more (their sessions end), and
 *   their past check-ins stay in the history.
 * - The audit log lists every back-office change: who, what and when. Super admins only. Entries
 *   can't be edited or deleted.
 */
import { z } from 'zod';

import { defineEndpoint } from '../../endpoint';
import { localeSchema, userRoleSchema } from '../../enums';
import { idSchema, isoDateSchema, isoDateTimeSchema } from '../../primitives';
import { emailSchema, personNameSchema } from '../auth';
import { namedRefSchema, pageQuery, pagedSchema, staffRoleSchema } from './common';

/* ---------- Staff ---------- */

/** `invited` until they choose a password. */
export const staffStatusSchema = z.enum(['active', 'disabled', 'invited']);
export type StaffStatus = z.infer<typeof staffStatusSchema>;

export const staffMemberSchema = z.object({
  id: idSchema,
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  role: staffRoleSchema,
  cinema: namedRefSchema,
  status: staffStatusSchema,
  /** Door staff: their latest check-in. */
  lastCheckInAt: isoDateTimeSchema.nullable(),
  /** The pending invitation of an `invited` member. */
  invitation: z
    .object({
      sentAt: isoDateTimeSchema,
      expiresAt: isoDateTimeSchema,
      expired: z.boolean(),
    })
    .nullable(),
});
export type StaffMember = z.infer<typeof staffMemberSchema>;

/** Managers first, then door staff; by cinema, then name. */
export const getStaff = defineEndpoint({
  method: 'GET',
  path: '/admin/users',
  query: z.object({ cinemaId: idSchema.optional(), role: staffRoleSchema.optional() }),
  response: z.object({ users: z.array(staffMemberSchema) }),
});

export const inviteStaffBodySchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  role: staffRoleSchema,
  cinemaId: idSchema,
  /** Language of the invitation email: the inviter's interface language. */
  language: localeSchema,
});
export type InviteStaffBody = z.infer<typeof inviteStaffBodySchema>;

/** Creates the account without a password and emails the invitation. Answers 201. */
export const inviteStaff = defineEndpoint({
  method: 'POST',
  path: '/admin/users',
  body: inviteStaffBodySchema,
  response: staffMemberSchema,
});

/** Turns an account off (it can't sign in, its sessions end) or on again. */
export const updateStaff = defineEndpoint({
  method: 'PATCH',
  path: '/admin/users/:id',
  body: z.object({ disabled: z.boolean() }),
  response: staffMemberSchema,
});

/** A new invitation link; the previous one stops working. */
export const resendInvitation = defineEndpoint({
  method: 'POST',
  path: '/admin/users/:id/invite',
  response: staffMemberSchema,
});

/* ---------- Audit log ---------- */

export const auditEntityTypeSchema = z.enum([
  'cinema',
  'screen',
  'layout',
  'price_list',
  'film',
  'showtime',
  'booking',
  'staff',
  'feedback',
]);
export type AuditEntityType = z.infer<typeof auditEntityTypeSchema>;

/** `<entity>.<what happened>`; the web app words each one in the interface language. */
export const auditActionSchema = z.enum([
  'cinema.created',
  'cinema.updated',
  'screen.created',
  'screen.updated',
  'layout.saved',
  'price_list.updated',
  'film.created',
  'film.updated',
  'film.imported',
  'showtime.created',
  'showtime.bulk_created',
  'showtime.cancelled',
  'showtime.seats_blocked',
  'booking.cancelled',
  'staff.invited',
  'staff.invitation_resent',
  'staff.disabled',
  'staff.enabled',
  'feedback.updated',
]);
export type AuditAction = z.infer<typeof auditActionSchema>;

/** A value in the before and after columns: a name, a number, a yes/no, or nothing. */
export const auditValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type AuditValue = z.infer<typeof auditValueSchema>;

export const auditEntrySchema = z.object({
  /** Increasing: newer entries have larger ids. */
  id: z.string().regex(/^\d+$/),
  createdAt: isoDateTimeSchema,
  actor: namedRefSchema.extend({ role: userRoleSchema }),
  action: auditActionSchema,
  entityType: auditEntityTypeSchema,
  entityId: idSchema,
  cinema: namedRefSchema.nullable(),
  /** What it was done to, as named at the time: a film title, a reference, a person's name. */
  subject: z.string(),
  /**
   * More words for the sentence, by action: `screen`, `startsAt`, `count`, `refundTnd`, `version`,
   * `from`, `to`, `time`, `seats`.
   */
  details: z.record(z.string(), auditValueSchema),
  /** Field codes such as `price.3D.standard`, `cleaningMinutes`, `status`, with before and after. */
  changes: z.array(
    z.object({ field: z.string(), before: auditValueSchema, after: auditValueSchema }),
  ),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditQuerySchema = z.object({
  actorId: idSchema.optional(),
  cinemaId: idSchema.optional(),
  entityType: auditEntityTypeSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  ...pageQuery,
});
export type AuditQuery = z.input<typeof auditQuerySchema>;

/** Newest first. `actors` lists everyone with an entry, for the person filter. */
export const getAuditLog = defineEndpoint({
  method: 'GET',
  path: '/admin/audit-log',
  query: auditQuerySchema,
  response: pagedSchema(auditEntrySchema).extend({ actors: z.array(namedRefSchema) }),
});

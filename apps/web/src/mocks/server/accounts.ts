/**
 * Customer accounts of the mock API (docs/02 §5): registration, sign-in, sessions, email links and
 * the profile. Like the API, it keeps only password hashes, rotates the refresh token on every use
 * and answers every sign-in failure the same way.
 *
 * The browser plays the refresh cookie: the mock keeps the current refresh token in its saved state,
 * so a reload stays signed in. Access tokens live in memory only and last 15 minutes (shorter in
 * tests). Emails and text messages go to an outbox and the browser console, with their links and codes.
 */
import {
  type CodeChannel,
  EMAIL_VERIFICATION_LINK_HOURS,
  type Locale,
  type Me,
  PASSWORD_RESET_LINK_MINUTES,
  STAFF_INVITE_LINK_HOURS,
  type Theme,
  type UserRole,
} from '@smart-cinema/shared';

import { MockApiError } from './errors';

export interface StoredUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  salt: string;
  language: Locale;
  theme: Theme;
  verified: boolean;
  genres: string[];
  /** Mobile in E.164, for payment codes (A-07). Missing in accounts saved before it existed. */
  phone?: string | null;
  paymentCodeChannel?: CodeChannel;
  createdAt: string;
  deleted: boolean;
  /** Missing in accounts saved before staff accounts existed: a customer. */
  role?: UserRole;
  /** The cinema of a manager or door staff member. */
  cinemaId?: string | null;
  /** Turned off by a manager or super admin: can't sign in (staff only). */
  disabledAt?: string | null;
}

interface StoredLink {
  token: string;
  userId: string;
  type: 'verify' | 'reset' | 'invite';
  expiresAt: number;
  used: boolean;
  /** When it was sent; missing in links saved before staff invitations existed. */
  createdAt?: number;
}

export interface MockEmail {
  /** An email address, or a mobile number for a text message. */
  to: string;
  /** A text message goes to Mailpit too in development, as `<number>@sms.localhost` (docs/02 §7). */
  channel: CodeChannel;
  subject: 'welcome' | 'verify' | 'reset' | 'invite' | 'ticket' | 'cancellation' | 'payment-code';
  /** Path of the link in the email, e.g. `/fr/auth/verify?token=…`. */
  link: string | null;
  /** The confirmation code of a payment-code message. */
  code?: string;
  sentAt: string;
}

export interface AccountsState {
  users: StoredUser[];
  links: StoredLink[];
  /** The refresh "cookie" of this browser. */
  refresh: { token: string; userId: string } | null;
}

export function emptyAccounts(): AccountsState {
  return { users: [], links: [], refresh: null };
}

interface Session {
  userId: string;
  expiresAt: number;
}

export interface AccountsOptions {
  state: AccountsState;
  /** Called after every change, so the state can be saved. */
  save: () => void;
  now: () => number;
  accessSeconds: number;
  /** The name of a staff member's cinema, for `Me`. */
  cinemaName?: (cinemaId: string) => string | null;
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 of salt and password: enough for a mock that must never keep a password as typed. */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export class MockAccounts {
  readonly outbox: MockEmail[] = [];
  private readonly sessions = new Map<string, Session>();
  private readonly options: AccountsOptions;

  constructor(options: AccountsOptions) {
    this.options = options;
  }

  private get state(): AccountsState {
    return this.options.state;
  }

  /** Starts over with other saved state (dev control); every session ends. */
  replaceState(state: AccountsState): void {
    this.options.state = state;
    this.sessions.clear();
  }

  /** Sets a password without asking for the old one: the demo customers' first start. */
  async initPassword(user: StoredUser, password: string): Promise<void> {
    await this.setPassword(user, password);
  }

  /** Dev control: access tokens stop working, as after 15 minutes; the next request refreshes. */
  expireAccessTokens(): void {
    this.sessions.clear();
  }

  /* ---------- Who is asking ---------- */

  /** The user an access token belongs to; an unknown or expired token answers UNAUTHENTICATED. */
  userForToken(token: string): StoredUser {
    const session = this.sessions.get(token);
    const user = session && this.byId(session.userId);
    if (!session || session.expiresAt <= this.options.now() || !user || !this.canSignIn(user)) {
      this.sessions.delete(token);
      throw new MockApiError('UNAUTHENTICATED', 'Your session has expired. Sign in again.');
    }
    return user;
  }

  byId(id: string): StoredUser | undefined {
    return this.state.users.find((user) => user.id === id);
  }

  byEmail(email: string): StoredUser | undefined {
    return this.state.users.find((user) => !user.deleted && user.email === email);
  }

  /* ---------- Sessions ---------- */

  async register(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    language: Locale;
    theme: Theme;
  }): Promise<{ accessToken: string; user: StoredUser }> {
    if (this.byEmail(input.email)) {
      throw new MockApiError('EMAIL_TAKEN', 'This email already has an account.');
    }
    const user = await this.createUser({ ...input, verified: false, genres: [] });
    this.sendLink(user, 'verify', 'welcome');
    return { accessToken: this.startSession(user), user };
  }

  /** Also used to make the demo customers. */
  async createUser(input: {
    id?: string;
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    language: Locale;
    theme: Theme;
    verified: boolean;
    genres: string[];
  }): Promise<StoredUser> {
    const salt = randomToken();
    const user: StoredUser = {
      id: input.id ?? crypto.randomUUID(),
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      passwordHash: await hashPassword(input.password, salt),
      salt,
      language: input.language,
      theme: input.theme,
      verified: input.verified,
      genres: [...input.genres],
      createdAt: new Date(this.options.now()).toISOString(),
      deleted: false,
    };
    this.state.users.push(user);
    this.options.save();
    return user;
  }

  async signIn(
    email: string,
    password: string,
  ): Promise<{ accessToken: string; user: StoredUser }> {
    const user = this.byEmail(email);
    if (!user || !this.canSignIn(user) || !(await this.passwordMatches(user, password))) {
      throw new MockApiError('INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    return { accessToken: this.startSession(user), user };
  }

  /** A new access token, and a new refresh token in place of the old one. */
  refresh(): { accessToken: string; user: StoredUser } {
    const current = this.state.refresh;
    const user = current && this.byId(current.userId);
    if (!current || !user || !this.canSignIn(user)) {
      throw new MockApiError('UNAUTHENTICATED', 'There is no session to refresh.');
    }
    return { accessToken: this.startSession(user), user };
  }

  signOut(accessToken: string | null): void {
    if (accessToken) this.sessions.delete(accessToken);
    this.state.refresh = null;
    this.options.save();
  }

  /* ---------- Email links ---------- */

  verifyEmail(token: string): void {
    const user = this.useLink(token, 'verify');
    user.verified = true;
    this.options.save();
  }

  resendVerification(user: StoredUser): void {
    if (!user.verified) this.sendLink(user, 'verify', 'verify');
  }

  /** Sends a link only when the email has an account; answers the same either way. */
  forgotPassword(email: string): void {
    const user = this.byEmail(email);
    if (user) this.sendLink(user, 'reset', 'reset');
  }

  /** A reset link, or a staff invitation link: the invited member chooses their first password. */
  async resetPassword(token: string, password: string): Promise<void> {
    const user = this.useLink(token, 'reset', 'invite');
    await this.setPassword(user, password);
    // Every session ends (docs/02 §5.4).
    this.endSessions(user.id);
    if (this.state.refresh?.userId === user.id) this.state.refresh = null;
    this.options.save();
  }

  /* ---------- Profile ---------- */

  /** Payment codes by SMS need a mobile number, given now or saved before (docs/03 CHECK). */
  update(
    user: StoredUser,
    changes: Partial<
      Pick<
        StoredUser,
        'firstName' | 'lastName' | 'language' | 'theme' | 'phone' | 'paymentCodeChannel'
      >
    >,
  ): StoredUser {
    const phone = changes.phone !== undefined ? changes.phone : (user.phone ?? null);
    const channel = changes.paymentCodeChannel ?? user.paymentCodeChannel ?? 'email';
    if (channel === 'sms' && phone === null) {
      throw new MockApiError('VALIDATION_FAILED', 'Payment codes by SMS need a mobile number.', {
        issues: [{ path: 'phone', message: 'Payment codes by SMS need a mobile number' }],
      });
    }
    Object.assign(user, changes);
    this.options.save();
    return user;
  }

  setGenres(user: StoredUser, genres: string[]): StoredUser {
    user.genres = [...genres];
    this.options.save();
    return user;
  }

  /** The other sessions end; this one stays signed in. */
  async changePassword(
    user: StoredUser,
    accessToken: string,
    current: string,
    next: string,
  ): Promise<void> {
    await this.assertPassword(user, current);
    await this.setPassword(user, next);
    this.endSessions(user.id, accessToken);
    this.options.save();
  }

  async assertPassword(user: StoredUser, password: string): Promise<void> {
    if (!(await this.passwordMatches(user, password))) {
      throw new MockApiError('INVALID_CREDENTIALS', 'Your current password is incorrect.');
    }
  }

  /** Anonymizes the account and signs it out everywhere (docs/03 §6). */
  anonymize(user: StoredUser): void {
    user.deleted = true;
    user.email = `deleted-${user.id}@deleted.invalid`;
    user.firstName = '';
    user.lastName = '';
    user.passwordHash = '';
    user.genres = [];
    user.phone = null;
    user.paymentCodeChannel = 'email';
    this.endSessions(user.id);
    if (this.state.refresh?.userId === user.id) this.state.refresh = null;
    this.state.links = this.state.links.filter((link) => link.userId !== user.id);
    this.options.save();
  }

  /* ---------- Staff (docs/01 AD-08) ---------- */

  /** A staff account without a password: it signs in once the invitation is accepted. */
  createStaff(input: {
    id?: string;
    firstName: string;
    lastName: string;
    email: string;
    role: UserRole;
    cinemaId: string | null;
    language: Locale;
  }): StoredUser {
    if (this.byEmail(input.email)) {
      throw new MockApiError('EMAIL_TAKEN', 'This email already has an account.');
    }
    const user: StoredUser = {
      id: input.id ?? crypto.randomUUID(),
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      passwordHash: '',
      salt: '',
      language: input.language,
      theme: 'dark',
      verified: true,
      genres: [],
      createdAt: new Date(this.options.now()).toISOString(),
      deleted: false,
      role: input.role,
      cinemaId: input.cinemaId,
      disabledAt: null,
    };
    this.state.users.push(user);
    this.options.save();
    return user;
  }

  /** Sends the invitation (72 hours, once); a new one replaces the previous link. */
  invite(user: StoredUser): void {
    if (user.passwordHash) {
      throw new MockApiError('INVITE_ACCEPTED', 'This staff member already chose a password.');
    }
    this.sendLink(user, 'invite', 'invite');
  }

  /** The invitation waiting for an invited staff member, if any. */
  invitationOf(user: StoredUser): StoredLink | null {
    if (user.passwordHash) return null;
    return this.state.links.findLast((l) => l.userId === user.id && l.type === 'invite') ?? null;
  }

  /** Turns a staff account off (its sessions end) or on again. */
  setDisabled(user: StoredUser, disabled: boolean): void {
    user.disabledAt = disabled ? new Date(this.options.now()).toISOString() : null;
    if (disabled) {
      this.endSessions(user.id);
      if (this.state.refresh?.userId === user.id) this.state.refresh = null;
    }
    this.options.save();
  }

  me(user: StoredUser): Me {
    const cinemaName = user.cinemaId ? this.options.cinemaName?.(user.cinemaId) : null;
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role ?? 'customer',
      cinema: user.cinemaId && cinemaName ? { id: user.cinemaId, name: cinemaName } : null,
      language: user.language,
      theme: user.theme,
      emailVerified: user.verified,
      favouriteGenres: [...user.genres],
      phone: user.phone ?? null,
      paymentCodeChannel: user.paymentCodeChannel ?? 'email',
    };
  }

  /** Puts an email in the outbox and the console, as Mailpit would show it. */
  sendEmail(user: StoredUser, subject: MockEmail['subject'], link: string | null = null): void {
    const email: MockEmail = {
      to: user.email,
      channel: 'email',
      subject,
      link,
      sentAt: new Date(this.options.now()).toISOString(),
    };
    this.outbox.push(email);
    console.info(`[mock email] ${subject} → ${user.email}${link ? `: ${link}` : ''}`);
  }

  /** A payment confirmation code by email or SMS (P-07), where Mailpit would show it. */
  sendPaymentCode(user: StoredUser, channel: CodeChannel, code: string): void {
    const to = channel === 'sms' && user.phone ? user.phone : user.email;
    this.outbox.push({
      to,
      channel: to === user.email ? 'email' : 'sms',
      subject: 'payment-code',
      link: null,
      code,
      sentAt: new Date(this.options.now()).toISOString(),
    });
    console.info(`[mock ${channel === 'sms' ? 'sms' : 'email'}] payment code ${code} → ${to}`);
  }

  /* ---------- Inside ---------- */

  private startSession(user: StoredUser): string {
    const accessToken = `mock-access-${randomToken()}`;
    this.sessions.set(accessToken, {
      userId: user.id,
      expiresAt: this.options.now() + this.options.accessSeconds * 1000,
    });
    this.state.refresh = { token: randomToken(), userId: user.id };
    this.options.save();
    return accessToken;
  }

  private canSignIn(user: StoredUser): boolean {
    return !user.deleted && !user.disabledAt;
  }

  private endSessions(userId: string, except?: string): void {
    for (const [token, session] of this.sessions) {
      if (session.userId === userId && token !== except) this.sessions.delete(token);
    }
  }

  private async passwordMatches(user: StoredUser, password: string): Promise<boolean> {
    if (!user.passwordHash) return false;
    return (await hashPassword(password, user.salt)) === user.passwordHash;
  }

  private async setPassword(user: StoredUser, password: string): Promise<void> {
    user.salt = randomToken();
    user.passwordHash = await hashPassword(password, user.salt);
  }

  private sendLink(user: StoredUser, type: StoredLink['type'], subject: MockEmail['subject']) {
    const lifetime = {
      verify: EMAIL_VERIFICATION_LINK_HOURS * 3_600_000,
      reset: PASSWORD_RESET_LINK_MINUTES * 60_000,
      invite: STAFF_INVITE_LINK_HOURS * 3_600_000,
    }[type];
    const link: StoredLink = {
      token: randomToken(),
      userId: user.id,
      type,
      expiresAt: this.options.now() + lifetime,
      used: false,
      createdAt: this.options.now(),
    };
    // A new link replaces the older unused ones of the same kind.
    this.state.links = this.state.links.filter((l) => !(l.userId === user.id && l.type === type));
    this.state.links.push(link);
    this.options.save();
    const page = type === 'verify' ? 'verify' : 'reset';
    const invite = type === 'invite' ? '&invite=1' : '';
    this.sendEmail(user, subject, `/${user.language}/auth/${page}?token=${link.token}${invite}`);
  }

  private useLink(token: string, ...types: StoredLink['type'][]): StoredUser {
    const link = this.state.links.find((l) => l.token === token && types.includes(l.type));
    const user = link && this.byId(link.userId);
    if (
      !link ||
      link.used ||
      link.expiresAt <= this.options.now() ||
      !user ||
      !this.canSignIn(user)
    ) {
      throw new MockApiError('LINK_INVALID', 'This link has expired or was already used.');
    }
    link.used = true;
    return user;
  }
}

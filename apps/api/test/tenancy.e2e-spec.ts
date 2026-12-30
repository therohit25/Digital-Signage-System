import type { AuditLogResponse, LoginResponse, UserResponse } from '@signage/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const TEMPORARY = 'temporary-password';
const PASSWORD = 'a-much-better-password';
type Method = 'get' | 'post' | 'patch' | 'delete';

describe('accounts and tenancy', () => {
  let testApp: TestApp;
  let superAdmin: string;
  const acme = { id: '', admin: '', adminId: '', viewer: '', viewerId: '', locationId: '' };
  const globex = { id: '', admin: '', adminId: '', locationId: '' };

  const call = (method: Method, path: string, token?: string, body?: object) => {
    const pending = request(testApp.app.getHttpServer())[method](`/api/v1${path}`);
    if (token) pending.set('Authorization', `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  };
  const login = (email: string, password: string) => call('post', '/auth/login', undefined, { email, password });

  /** Signs in with the temporary password and replaces it. */
  async function activate(email: string): Promise<string> {
    const { token } = (await login(email, TEMPORARY).expect(200)).body as LoginResponse;
    await call('post', '/auth/change-password', token, {
      currentPassword: TEMPORARY,
      newPassword: PASSWORD,
    }).expect(204);
    return token;
  }

  async function addUser(organizationId: string, email: string, role: string): Promise<UserResponse> {
    const response = await call('post', `/organizations/${organizationId}/users`, superAdmin, {
      email,
      name: email.split('@')[0],
      role,
      temporaryPassword: TEMPORARY,
    }).expect(201);
    return response.body as UserResponse;
  }

  async function addOrganization(name: string): Promise<{ id: string; locationId: string }> {
    const organization = await call('post', '/organizations', superAdmin, { name }).expect(201);
    const location = await call('post', `/organizations/${organization.body.id}/locations`, superAdmin, {
      name: 'Lobby',
      timezone: 'Asia/Kolkata',
    }).expect(201);
    return { id: organization.body.id, locationId: location.body.id };
  }

  beforeAll(async () => {
    testApp = await createTestApp();
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', TEMPORARY);
    superAdmin = await activate('root@example.com');

    Object.assign(acme, await addOrganization('Acme'));
    Object.assign(globex, await addOrganization('Globex'));
    acme.adminId = (await addUser(acme.id, 'admin@acme.test', 'org_admin')).id;
    acme.viewerId = (await addUser(acme.id, 'viewer@acme.test', 'viewer')).id;
    globex.adminId = (await addUser(globex.id, 'admin@globex.test', 'org_admin')).id;
    acme.admin = await activate('admin@acme.test');
    acme.viewer = await activate('viewer@acme.test');
    globex.admin = await activate('admin@globex.test');
  });

  afterAll(() => testApp?.close());

  describe('authentication', () => {
    it.each(['/auth/me', '/organizations'])('requires sign-in for %s', async (path) => {
      await call('get', path).expect(401);
      await call('get', path, 'made-up-token').expect(401);
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const wrong = await login('admin@acme.test', 'wrong').expect(401);
      const unknown = await login('nobody@acme.test', 'wrong').expect(401);
      expect(wrong.body.message).toBe(unknown.body.message);
    });

    it('rejects query operators in place of credentials', async () => {
      await call('post', '/auth/login', undefined, { email: { $ne: '' }, password: { $ne: '' } }).expect(400);
    });

    it('accepts any capitalization of the email', async () => {
      await login(' Viewer@ACME.test ', PASSWORD).expect(200);
    });

    it('stores neither passwords nor tokens in readable form', async () => {
      const user = await testApp.connection.collection('users').findOne({ email: 'admin@acme.test' });
      expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
      const sessions = await testApp.connection.collection('sessions').find().toArray();
      expect(JSON.stringify(sessions)).not.toContain(acme.admin);
    });

    it('blocks everything but /auth until a temporary password is replaced', async () => {
      await addUser(acme.id, 'new@acme.test', 'org_admin');
      const { token, user } = (await login('new@acme.test', TEMPORARY).expect(200)).body as LoginResponse;
      expect(user.mustChangePassword).toBe(true);
      await call('get', `/organizations/${acme.id}/locations`, token).expect(403);
      await call('get', '/auth/me', token).expect(200);
      await call('post', '/auth/change-password', token, {
        currentPassword: TEMPORARY,
        newPassword: TEMPORARY,
      }).expect(400);
      await call('post', '/auth/change-password', token, {
        currentPassword: 'not-the-password',
        newPassword: PASSWORD,
      }).expect(400);
    });

    it('ends the session on sign-out', async () => {
      const { token } = (await login('viewer@acme.test', PASSWORD)).body as LoginResponse;
      await call('post', '/auth/logout', token).expect(204);
      await call('get', '/auth/me', token).expect(401);
    });

    it('rejects an expired session', async () => {
      const { token, user } = (await login('viewer@acme.test', PASSWORD)).body as LoginResponse;
      const sessions = testApp.connection.collection('sessions');
      const newest = await sessions.find().sort({ _id: -1 }).limit(1).next();
      expect(String(newest?.userId)).toBe(user.id);
      await sessions.updateOne({ _id: newest?._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      await call('get', '/auth/me', token).expect(401);
    });

    it('ends other sessions when the password changes', async () => {
      await addUser(acme.id, 'two@acme.test', 'viewer');
      const other = ((await login('two@acme.test', TEMPORARY)).body as LoginResponse).token;
      const current = await activate('two@acme.test');
      await call('get', '/auth/me', other).expect(401);
      await call('get', '/auth/me', current).expect(200);
    });

    it('limits password guesses per account', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 11; i += 1) {
        statuses.push((await login('target@acme.test', `guess-${i}`)).status);
      }
      expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
      expect(statuses[10]).toBe(429);
      await login('admin@globex.test', PASSWORD).expect(200);
    });
  });

  describe('tenant isolation', () => {
    const attempts: [Method, () => string, object?][] = [
      ['get', () => `/organizations/${globex.id}`],
      ['get', () => `/organizations/${globex.id}/locations`],
      ['post', () => `/organizations/${globex.id}/locations`, { name: 'X', timezone: 'UTC' }],
      ['get', () => `/organizations/${globex.id}/locations/${globex.locationId}`],
      ['patch', () => `/organizations/${globex.id}/locations/${globex.locationId}`, { name: 'X' }],
      ['delete', () => `/organizations/${globex.id}/locations/${globex.locationId}`],
      ['get', () => `/organizations/${globex.id}/users`],
      ['patch', () => `/organizations/${globex.id}/users/${globex.adminId}`, { active: false }],
      ['get', () => `/organizations/${globex.id}/audit-logs`],
      // The caller's own organization combined with another tenant's record.
      ['get', () => `/organizations/${acme.id}/locations/${globex.locationId}`],
      ['patch', () => `/organizations/${acme.id}/locations/${globex.locationId}`, { name: 'X' }],
      ['delete', () => `/organizations/${acme.id}/locations/${globex.locationId}`],
      ['patch', () => `/organizations/${acme.id}/users/${globex.adminId}`, { active: false }],
      [
        'post',
        () => `/organizations/${acme.id}/users/${globex.adminId}/reset-password`,
        { temporaryPassword: TEMPORARY },
      ],
    ];

    it.each(attempts)('answers 404 to %s across tenants (%#)', async (method, path, body) => {
      await call(method, path(), acme.admin, body).expect(404);
    });

    it('leaves the other tenant unchanged and usable', async () => {
      const locations = await call('get', `/organizations/${globex.id}/locations`, globex.admin).expect(200);
      expect(locations.body).toMatchObject({ total: 1, items: [{ id: globex.locationId, name: 'Lobby' }] });
    });

    it('does not let the body choose the organization', async () => {
      await call('post', `/organizations/${acme.id}/locations`, acme.admin, {
        name: 'Sneaky',
        timezone: 'UTC',
        organizationId: globex.id,
      }).expect(400);
    });
  });

  describe('roles', () => {
    it('lets a viewer read locations but change nothing', async () => {
      const base = `/organizations/${acme.id}`;
      await call('get', `${base}/locations`, acme.viewer).expect(200);
      await call('post', `${base}/locations`, acme.viewer, { name: 'X', timezone: 'UTC' }).expect(403);
      await call('delete', `${base}/locations/${acme.locationId}`, acme.viewer).expect(403);
      await call('get', `${base}/users`, acme.viewer).expect(403);
      await call('get', `${base}/audit-logs`, acme.viewer).expect(403);
    });

    it('keeps organization management to super admins', async () => {
      await call('get', '/organizations', acme.admin).expect(403);
      await call('post', '/organizations', acme.admin, { name: 'X' }).expect(403);
      await call('patch', `/organizations/${acme.id}`, acme.admin, { status: 'suspended' }).expect(403);
    });

    it('does not let an admin create or become a super admin', async () => {
      await call('post', `/organizations/${acme.id}/users`, acme.admin, {
        email: 'evil@acme.test',
        name: 'Evil',
        role: 'super_admin',
        temporaryPassword: TEMPORARY,
      }).expect(400);
      await call('patch', `/organizations/${acme.id}/users/${acme.viewerId}`, acme.admin, {
        role: 'super_admin',
      }).expect(400);
    });

    it('does not let admins lock themselves out', async () => {
      await call('patch', `/organizations/${acme.id}/users/${acme.adminId}`, acme.admin, {
        active: false,
      }).expect(403);
    });
  });

  describe('locations', () => {
    it('supports the full lifecycle', async () => {
      const base = `/organizations/${acme.id}/locations`;
      const created = await call('post', base, acme.admin, {
        name: ' Cafe ',
        timezone: 'Europe/Paris',
        address: '1 Main St',
      }).expect(201);
      expect(created.body).toMatchObject({ name: 'Cafe', organizationId: acme.id });

      const updated = await call('patch', `${base}/${created.body.id}`, acme.admin, {
        timezone: 'UTC',
      }).expect(200);
      expect(updated.body).toMatchObject({ name: 'Cafe', address: '1 Main St', timezone: 'UTC' });

      await call('delete', `${base}/${created.body.id}`, acme.admin).expect(204);
      await call('get', `${base}/${created.body.id}`, acme.admin).expect(404);
    });

    it('validates input', async () => {
      const base = `/organizations/${acme.id}/locations`;
      await call('post', base, acme.admin, { name: 'X', timezone: 'Mars/Base' }).expect(400);
      await call('post', base, acme.admin, { name: '   ', timezone: 'UTC' }).expect(400);
      await call('patch', `${base}/${acme.locationId}`, acme.admin, { name: null }).expect(400);
      await call('get', `${base}/not-an-id`, acme.admin).expect(400);
      await call('get', `${base}?limit=1000`, acme.admin).expect(400);
    });

    it('rejects a duplicate name in any capitalization', async () => {
      const response = await call('post', `/organizations/${acme.id}/locations`, acme.admin, {
        name: 'LOBBY',
        timezone: 'UTC',
      }).expect(409);
      expect(response.body.message).toBe('That name is already in use');
    });

    it('pages through results', async () => {
      const base = `/organizations/${acme.id}/locations`;
      for (const name of ['beta', 'Alpha', 'Gamma']) {
        await call('post', base, acme.admin, { name, timezone: 'UTC' }).expect(201);
      }
      const names = async (page: number) =>
        (await call('get', `${base}?page=${page}&limit=2`, acme.admin)).body.items.map(
          (item: { name: string }) => item.name,
        );
      expect([await names(1), await names(2), await names(3)]).toEqual([
        ['Alpha', 'beta'],
        ['Gamma', 'Lobby'],
        [],
      ]);
    });
  });

  describe('blocking access', () => {
    it('signs a user out at once on deactivation and on password reset', async () => {
      const user = await addUser(acme.id, 'leaver@acme.test', 'viewer');
      const path = `/organizations/${acme.id}/users/${user.id}`;

      const first = await activate('leaver@acme.test');
      await call('patch', path, acme.admin, { active: false }).expect(200);
      await call('get', '/auth/me', first).expect(401);
      await login('leaver@acme.test', PASSWORD).expect(403);
      await login('leaver@acme.test', 'wrong').expect(401);

      await call('patch', path, acme.admin, { active: true }).expect(200);
      const second = ((await login('leaver@acme.test', PASSWORD).expect(200)).body as LoginResponse).token;
      await call('post', `${path}/reset-password`, acme.admin, { temporaryPassword: TEMPORARY }).expect(204);
      await call('get', '/auth/me', second).expect(401);
      await login('leaver@acme.test', PASSWORD).expect(401);
    });

    it('blocks a suspended organization until it is reactivated', async () => {
      await call('patch', `/organizations/${globex.id}`, superAdmin, { status: 'suspended' }).expect(200);
      await call('get', '/auth/me', globex.admin).expect(401);
      await login('admin@globex.test', PASSWORD).expect(403);
      await call('patch', `/organizations/${globex.id}`, superAdmin, { status: 'active' }).expect(200);
      await call('get', '/auth/me', globex.admin).expect(200);
    });
  });

  it('records actions in the audit log without passwords', async () => {
    const response = await call('get', `/organizations/${acme.id}/audit-logs?limit=100`, acme.admin).expect(200);
    const actions = (response.body.items as AuditLogResponse[]).map((entry) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'organization.created',
        'location.deleted',
        'user.created',
        'user.password_reset',
        'auth.login',
        'auth.login_failed',
      ]),
    );
    expect(JSON.stringify(response.body)).not.toMatch(/temporary-password|much-better|argon2/);
  });
});

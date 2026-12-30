import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, closeDb } from '../src/db/index.js';
import {
  registerUser,
  loginUser,
  upsertGoogleUser,
  getUserById,
  generateToken,
  verifyToken,
} from '../src/auth/authService.js';
import { UserRole } from '@aipd/shared-types';

test('Auth Service Tests', async (t) => {
  await initDb();

  await t.test('Registers parent successfully', async () => {
    const parent = await registerUser({
      email: `parent_${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      name: 'Test Parent',
      role: UserRole.PARENT,
    });

    assert.ok(parent.user.id);
    assert.equal(parent.user.role, UserRole.PARENT);
    assert.ok(parent.token);

    const decoded = verifyToken(parent.token);
    assert.equal(decoded.id, parent.user.id);
    assert.equal(decoded.role, UserRole.PARENT);
  });

  await t.test('Registers student successfully', async () => {
    const student = await registerUser({
      email: `student_${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      name: 'Test Student',
      role: UserRole.STUDENT,
    });

    assert.ok(student.user.id);
    assert.equal(student.user.role, UserRole.STUDENT);
    assert.ok(student.token);
  });

  await t.test('Rejects duplicate email registration', async () => {
    const email = `dup_${Date.now()}@example.com`;
    await registerUser({
      email,
      password: 'SecurePassword123!',
      name: 'Original',
      role: UserRole.STUDENT,
    });

    await assert.rejects(
      async () => {
        await registerUser({
          email,
          password: 'AnotherPassword!',
          name: 'Duplicate',
          role: UserRole.STUDENT,
        });
      },
      { statusCode: 409 }
    );
  });

  await t.test('Logs in successfully with correct credentials', async () => {
    const email = `login_${Date.now()}@example.com`;
    const password = 'CorrectPassword123!';
    await registerUser({
      email,
      password,
      name: 'Login User',
      role: UserRole.PARENT,
    });

    const loginRes = await loginUser({ email, password });
    assert.ok(loginRes.token);
    assert.equal(loginRes.user.email, email);
  });

  await t.test('Fails login with incorrect password', async () => {
    const email = `wrongpass_${Date.now()}@example.com`;
    await registerUser({
      email,
      password: 'CorrectPassword123!',
      name: 'Login User',
      role: UserRole.STUDENT,
    });

    await assert.rejects(
      async () => {
        await loginUser({ email, password: 'WrongPassword!' });
      },
      { statusCode: 401 }
    );
  });

  await t.test('Creates and stores a new Google OAuth user in DB', async () => {
    const googleId = `google_sub_${Date.now()}`;
    const email = `google_parent_${Date.now()}@gmail.com`;
    const result = await upsertGoogleUser({
      googleId,
      email,
      name: 'Google Parent',
      avatarUrl: 'https://example.com/avatar.png',
      role: UserRole.PARENT,
    });

    assert.ok(result.token);
    assert.equal(result.user.email, email);
    assert.equal(result.user.role, UserRole.PARENT);
    assert.equal(result.user.auth_provider, 'google');

    const stored = await getUserById(result.user.id);
    assert.equal(stored.email, email);
    assert.equal(stored.avatar_url, 'https://example.com/avatar.png');
    assert.equal(stored.auth_provider, 'google');
  });

  await t.test('Links Google OAuth to an existing local email account', async () => {
    const email = `linked_${Date.now()}@gmail.com`;
    const created = await registerUser({
      email,
      password: 'LocalPassword123!',
      name: 'Existing User',
      role: UserRole.STUDENT,
    });

    const linked = await upsertGoogleUser({
      googleId: `google_sub_link_${Date.now()}`,
      email,
      name: 'Existing User',
      avatarUrl: 'https://example.com/pic2.png',
      role: UserRole.STUDENT,
    });

    assert.equal(linked.user.id, created.user.id);
    assert.equal(linked.user.auth_provider, 'local+google');
  });

  await t.test('Rejects Google OAuth login across mismatched roles (409)', async () => {
    const email = `role_mismatch_${Date.now()}@gmail.com`;
    await upsertGoogleUser({
      googleId: `google_sub_role_${Date.now()}`,
      email,
      name: 'Student Only',
      role: UserRole.STUDENT,
    });

    await assert.rejects(
      async () => {
        await upsertGoogleUser({
          googleId: `google_sub_role_${Date.now()}`,
          email,
          name: 'Student Only',
          role: UserRole.PARENT,
        });
      },
      { statusCode: 409 }
    );
  });
});

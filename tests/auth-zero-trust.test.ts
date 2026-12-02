import assert from 'assert';
import express from 'express';
import type { AddressInfo } from 'net';
import {
  LEGACY_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  deriveCanonicalGoogleUid,
  resolveRequestUserId,
  setSessionCookie,
  signLiveTicket,
  signSessionToken,
  verifyGoogleIdToken,
  verifyLiveTicket,
  verifySessionToken,
} from '../src/server/authSession';
import { createAgentRouter } from '../src/server/routes/agentRoutes';
import { createStorageRouter } from '../src/server/routes/storageRoutes';
import { createStudyRouter } from '../src/server/routes/studyRoutes';
import type { GoogleUserSession } from '../src/types/polyglot';

type TestFn = () => void | Promise<void>;
const tests: Array<{ name: string; fn: TestFn }> = [];

function test(name: string, fn: TestFn): void {
  tests.push({ name, fn });
}

function buildUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' }), 'utf-8').toString('base64url');
  const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  return `${header}.${body}.forged_signature`;
}

async function runSuite(): Promise<void> {
  process.env.AUTH_SESSION_SECRET = 'test-zero-trust-secret-key-32-bytes-minimum';
  const prevGoogleClientId = process.env.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_ID = 'test-client-id-12345.apps.googleusercontent.com';

  const app = express();
  app.use(express.json());
  app.use(createStorageRouter());
  app.use(createStudyRouter());
  app.use(createAgentRouter());

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    test('01. Forged/unsigned JWT sent to POST /api/auth/google is rejected with 401 (fail-closed)', async () => {
      const forgedJwt = buildUnsignedJwt({
        iss: 'https://accounts.google.com',
        sub: '1234567890',
        aud: process.env.GOOGLE_CLIENT_ID,
        email: 'victim@gmail.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      const resp = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: forgedJwt }),
      });

      assert.strictEqual(resp.status, 401, 'Forged JWT must be rejected with HTTP 401');
      const data = (await resp.json()) as { error?: string };
      assert.ok(data.error && data.error.length > 0, 'Error message must be present');
      assert.strictEqual(resp.headers.get('set-cookie'), null, 'No session cookie may be set on failure');
    });

    test('02. Missing GOOGLE_CLIENT_ID fails closed with 401', async () => {
      const savedClientId = process.env.GOOGLE_CLIENT_ID;
      const savedViteClientId = process.env.VITE_GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.VITE_GOOGLE_CLIENT_ID;

      try {
        const result = await verifyGoogleIdToken('a.b.c');
        assert.strictEqual(result.ok, false);
        if (!result.ok) {
          assert.strictEqual(result.status, 401);
        }
      } finally {
        process.env.GOOGLE_CLIENT_ID = savedClientId;
        if (savedViteClientId !== undefined) {
          process.env.VITE_GOOGLE_CLIENT_ID = savedViteClientId;
        }
      }
    });

    test('03. Email-only bypass payload { email: "victim@gmail.com" } is rejected with 400 (strict schema)', async () => {
      const resp = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'victim@gmail.com' }),
      });

      assert.strictEqual(resp.status, 400, 'Email-only bypass must be rejected with HTTP 400');
      const data = (await resp.json()) as { error?: string };
      assert.ok(
        data.error?.includes('Campos não permitidos'),
        `Expected strict schema rejection, got: ${data.error}`
      );
    });

    test('04. Tampered session cookie signature is rejected deterministically', async () => {
      const user: GoogleUserSession = {
        uid: 'google_alice_gmail_com',
        name: 'Alice',
        email: 'alice@gmail.com',
        isGoogleAuthenticated: true,
      };
      const validToken = signSessionToken(user);
      const [payloadPart, sigPart] = validToken.split('.');
      const tamperedSig = `${sigPart.slice(0, -2)}XX`;
      const tamperedToken = `${payloadPart}.${tamperedSig}`;

      assert.strictEqual(verifySessionToken(tamperedToken), null, 'Tampered token must fail verification');

      const meResp = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${tamperedToken}` },
      });
      assert.strictEqual(meResp.status, 200);
      const meData = (await meResp.json()) as { authenticated: boolean; user: unknown };
      assert.strictEqual(meData.authenticated, false);
      assert.strictEqual(meData.user, null);

      const chunksResp = await fetch(`${baseUrl}/api/chunks`, {
        headers: {
          Cookie: `${SESSION_COOKIE_NAME}=${tamperedToken}`,
          'X-User-Id': 'google_alice_gmail_com',
        },
      });
      assert.strictEqual(chunksResp.status, 401, 'Tampered cookie + google_* header must return 401');
    });

    test('05. Spoofed X-User-Id: google_victim_gmail_com without valid cookie is rejected with 401', async () => {
      for (const endpoint of ['/api/chunks', '/api/conversations', '/api/flashcards']) {
        const resp = await fetch(`${baseUrl}${endpoint}`, {
          headers: { 'X-User-Id': 'google_victim_gmail_com' },
        });
        assert.strictEqual(resp.status, 401, `${endpoint} must reject spoofed google_* header with 401`);
        const body = (await resp.json()) as { error?: string };
        assert.strictEqual(body.error, 'Sessão Google autenticada obrigatória.');
      }
    });

    test('06. Valid signed session cookie overrides spoofed X-User-Id header and resolves to signed user', async () => {
      const signedUser: GoogleUserSession = {
        uid: 'google_verified_owner_gmail_com',
        name: 'Verified Owner',
        email: 'verified.owner@gmail.com',
        isGoogleAuthenticated: true,
      };
      const token = signSessionToken(signedUser);

      const resolved = resolveRequestUserId({
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
          'x-user-id': 'google_attacker_spoofed_id',
        },
      });
      assert.strictEqual(resolved.ok, true);
      if (resolved.ok) {
        assert.strictEqual(resolved.userId, signedUser.uid);
        assert.strictEqual(resolved.isAuthenticated, true);
      }

      const meResp = await fetch(`${baseUrl}/api/auth/me`, {
        headers: {
          Cookie: `${SESSION_COOKIE_NAME}=${token}`,
          'X-User-Id': 'google_attacker_spoofed_id',
        },
      });
      assert.strictEqual(meResp.status, 200);
      const meData = (await meResp.json()) as { authenticated: boolean; user?: GoogleUserSession };
      assert.strictEqual(meData.authenticated, true);
      assert.strictEqual(meData.user?.uid, signedUser.uid);

      const logoutResp = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
      assert.strictEqual(logoutResp.status, 200);
      const setCookie = logoutResp.headers.get('set-cookie') || '';
      assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`), 'Logout must clear session cookie');
      assert.ok(setCookie.includes('Max-Age=0'), 'Logout cookie must set Max-Age=0');
    });

    test('07. Valid isolated guest usr_test123 works cleanly and canonical UID fallback works', async () => {
      const resolved = resolveRequestUserId({
        headers: { 'x-user-id': 'usr_test123' },
      });
      assert.strictEqual(resolved.ok, true);
      if (resolved.ok) {
        assert.strictEqual(resolved.userId, 'usr_test123');
        assert.strictEqual(resolved.isAuthenticated, false);
      }

      const resp = await fetch(`${baseUrl}/api/chunks`, {
        headers: { 'X-User-Id': 'usr_test123' },
      });
      assert.strictEqual(resp.status, 200, 'Isolated guest usr_test123 must be allowed on /api/chunks');
      const data = (await resp.json()) as { success?: boolean; chunks?: unknown[] };
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.chunks));

      assert.strictEqual(
        deriveCanonicalGoogleUid({ sub: '999', email: 'User.Name@Gmail.com', emailVerified: true }),
        'google_user_name_gmail_com'
      );
      assert.strictEqual(
        deriveCanonicalGoogleUid({ sub: 'sub-999', email: 'unverified@gmail.com', emailVerified: false }),
        'google_sub-999'
      );
    });

    test('08. POST /api/generate-chunks rejects spoofed X-User-Id: google_* without session cookie (401)', async () => {
      const resp = await fetch(`${baseUrl}/api/generate-chunks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': 'google_victim_spoof',
        },
        body: JSON.stringify({ textOrPrompt: 'Coffee chat', language: 'en-US', count: 3 }),
      });
      assert.strictEqual(resp.status, 401, 'Spoofed google_* header on /api/generate-chunks must return 401');
    });

    test('09. POST /api/live/ticket enforces Zero-Trust identity and issues single-use HMAC WS tickets', async () => {
      const spoofedResp = await fetch(`${baseUrl}/api/live/ticket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': 'google_victim_spoof',
        },
        body: JSON.stringify({}),
      });
      assert.strictEqual(spoofedResp.status, 401, 'Spoofed google_* header on /api/live/ticket must return 401');

      const user: GoogleUserSession = {
        uid: 'google_live_tester',
        name: 'Live Tester',
        email: 'live.tester@gmail.com',
        isGoogleAuthenticated: true,
      };
      const sessionCookie = signSessionToken(user);

      const authResp = await fetch(`${baseUrl}/api/live/ticket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${SESSION_COOKIE_NAME}=${sessionCookie}`,
        },
        body: JSON.stringify({}),
      });
      assert.strictEqual(authResp.status, 200);
      const data = (await authResp.json()) as {
        success?: boolean;
        ticket?: string;
        wsUrl?: string;
      };
      assert.strictEqual(data.success, true);
      assert.ok(typeof data.ticket === 'string' && data.ticket.includes('.'));
      assert.ok(typeof data.wsUrl === 'string' && data.wsUrl.includes('/ws/live?ticket='));

      const firstVerify = verifyLiveTicket(data.ticket);
      assert.strictEqual(firstVerify.ok, true);
      if (firstVerify.ok) {
        assert.strictEqual(firstVerify.userId, user.uid);
        assert.strictEqual(firstVerify.isAuthenticated, true);
      }

      const replayVerify = verifyLiveTicket(data.ticket);
      assert.strictEqual(replayVerify.ok, false, 'Replaying a consumed live WS ticket must be rejected');

      const minted = signLiveTicket('usr_direct', false, 60);
      const tampered = `${minted}tamper`;
      assert.strictEqual(verifyLiveTicket(tampered).ok, false);
    });

    test('10. Malformed/concatenated GOOGLE_CLIENT_ID fails closed on GET /api/auth/config and POST /api/auth/google (zero secret leak)', async () => {
      const savedCid = process.env.GOOGLE_CLIENT_ID;
      try {
        process.env.GOOGLE_CLIENT_ID =
          '1044179901556-abc123.apps.googleusercontent.comAUTH_SESSION_SECRET=leakedsecret123';

        const cfgResp = await fetch(`${baseUrl}/api/auth/config`);
        assert.strictEqual(cfgResp.status, 200);
        const rawText = await cfgResp.text();
        assert.strictEqual(rawText.includes('leakedsecret123'), false, 'Config endpoint must never leak appended env values');
        const cfgJson = JSON.parse(rawText) as { googleClientId?: string };
        assert.strictEqual(cfgJson.googleClientId, '');

        const fakeJwt = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.ZmFrZQ';
        const loginResp = await fetch(`${baseUrl}/api/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential: fakeJwt }),
        });
        assert.strictEqual(loginResp.status, 401);

        const cleanId = '1044179901556-i7e3uovbmip4qngr5aha93rp9qdo30qv.apps.googleusercontent.com';
        process.env.GOOGLE_CLIENT_ID = cleanId;
        const cleanResp = await fetch(`${baseUrl}/api/auth/config`);
        assert.strictEqual(cleanResp.status, 200);
        const cleanJson = (await cleanResp.json()) as { googleClientId?: string };
        assert.strictEqual(cleanJson.googleClientId, cleanId);
      } finally {
        if (savedCid === undefined) {
          delete process.env.GOOGLE_CLIENT_ID;
        } else {
          process.env.GOOGLE_CLIENT_ID = savedCid;
        }
      }
    });

    test('11. Session cookie uses Firebase Hosting __session with private no-store headers and dual clear on logout', async () => {
      assert.strictEqual(SESSION_COOKIE_NAME, '__session');
      assert.strictEqual(LEGACY_SESSION_COOKIE_NAME, 'mytts_session');

      const meResp = await fetch(`${baseUrl}/api/auth/me`);
      assert.strictEqual(meResp.status, 200);
      const meCache = meResp.headers.get('cache-control') || '';
      assert.ok(meCache.includes('private'), `Expected private Cache-Control on /api/auth/me, got: ${meCache}`);
      assert.ok(meCache.includes('no-store'), `Expected no-store Cache-Control on /api/auth/me, got: ${meCache}`);

      const logoutResp = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
      assert.strictEqual(logoutResp.status, 200);
      const logoutCache = logoutResp.headers.get('cache-control') || '';
      assert.ok(logoutCache.includes('private') && logoutCache.includes('no-store'));

      const setCookies =
        typeof logoutResp.headers.getSetCookie === 'function'
          ? logoutResp.headers.getSetCookie()
          : [logoutResp.headers.get('set-cookie') || ''];
      assert.ok(
        setCookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`) && c.includes('Max-Age=0')),
        'Logout must clear __session cookie with Max-Age=0'
      );
      assert.ok(
        setCookies.some((c) => c.startsWith(`${LEGACY_SESSION_COOKIE_NAME}=`) && c.includes('Max-Age=0')),
        'Logout must clear legacy mytts_session cookie with Max-Age=0'
      );
    });

    test('12. Legacy mytts_session upgrades transparently to __session while tampered __session fails closed', async () => {
      const legacyUser: GoogleUserSession = {
        uid: 'google_legacy_user_gmail_com',
        name: 'Legacy User',
        email: 'legacy.user@gmail.com',
        isGoogleAuthenticated: true,
      };
      const validToken = signSessionToken(legacyUser);

      const upgradeResp = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: `${LEGACY_SESSION_COOKIE_NAME}=${validToken}` },
      });
      assert.strictEqual(upgradeResp.status, 200);
      const upgradeBody = (await upgradeResp.json()) as { authenticated: boolean; user?: GoogleUserSession };
      assert.strictEqual(upgradeBody.authenticated, true);
      assert.strictEqual(upgradeBody.user?.uid, legacyUser.uid);

      const upgradeCookies =
        typeof upgradeResp.headers.getSetCookie === 'function'
          ? upgradeResp.headers.getSetCookie()
          : [upgradeResp.headers.get('set-cookie') || ''];
      assert.ok(
        upgradeCookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=${validToken}`)),
        'GET /api/auth/me must migrate legacy mytts_session to __session'
      );
      assert.ok(
        upgradeCookies.some((c) => c.startsWith(`${LEGACY_SESSION_COOKIE_NAME}=;`) && c.includes('Max-Age=0')),
        'GET /api/auth/me must expire legacy mytts_session after upgrading to __session'
      );

      const [payloadPart, sigPart] = validToken.split('.');
      const tamperedPrimary = `${payloadPart}.${sigPart.slice(0, -2)}ZZ`;

      const failClosedMe = await fetch(`${baseUrl}/api/auth/me`, {
        headers: {
          Cookie: `${SESSION_COOKIE_NAME}=${tamperedPrimary}; ${LEGACY_SESSION_COOKIE_NAME}=${validToken}`,
        },
      });
      assert.strictEqual(failClosedMe.status, 200);
      const failClosedData = (await failClosedMe.json()) as { authenticated: boolean; user: unknown };
      assert.strictEqual(failClosedData.authenticated, false, 'Tampered __session must not fall back to legacy cookie');
      assert.strictEqual(failClosedData.user, null);

      const failClosedChunks = await fetch(`${baseUrl}/api/chunks`, {
        headers: {
          Cookie: `${SESSION_COOKIE_NAME}=${tamperedPrimary}; ${LEGACY_SESSION_COOKIE_NAME}=${validToken}`,
          'X-User-Id': legacyUser.uid,
        },
      });
      assert.strictEqual(failClosedChunks.status, 401, 'Tampered __session + google_* header must return 401');
    });

    test('13. setSessionCookie derives Secure flag from HTTPS proxy headers and avoids Secure on local HTTP', () => {
      const user: GoogleUserSession = {
        uid: 'google_secure_flag_tester',
        name: 'Secure Tester',
        email: 'secure.tester@gmail.com',
        isGoogleAuthenticated: true,
      };
      const prevNodeEnv = process.env.NODE_ENV;
      const prevKService = process.env.K_SERVICE;
      try {
        delete process.env.K_SERVICE;
        process.env.NODE_ENV = 'production';

        const httpsCookies: string[] = [];
        const httpsRes = {
          append: (name: string, value: string) => {
            if (name.toLowerCase() === 'set-cookie') httpsCookies.push(value);
          },
        } as unknown as express.Response;
        setSessionCookie(httpsRes, user, {
          secure: false,
          headers: { 'x-forwarded-proto': 'https', host: 'mytts.web.app' },
        });
        assert.ok(
          httpsCookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`) && c.includes('; Secure')),
          'HTTPS forwarded requests must set ; Secure on __session'
        );

        const localHttpCookies: string[] = [];
        const localHttpRes = {
          append: (name: string, value: string) => {
            if (name.toLowerCase() === 'set-cookie') localHttpCookies.push(value);
          },
        } as unknown as express.Response;
        setSessionCookie(localHttpRes, user, {
          secure: false,
          headers: { host: '127.0.0.1:3002' },
        });
        assert.ok(
          localHttpCookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`) && !c.includes('; Secure')),
          'Local HTTP host must omit ; Secure when K_SERVICE is unset'
        );
      } finally {
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
        if (prevKService === undefined) delete process.env.K_SERVICE;
        else process.env.K_SERVICE = prevKService;
      }
    });

    let passed = 0;
    for (const item of tests) {
      await item.fn();
      passed += 1;
      console.log(`PASS: ${item.name}`);
    }
    console.log(`\nZero-Trust Auth Suite: ${passed}/${tests.length} passed.`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevGoogleClientId === undefined) {
      delete process.env.GOOGLE_CLIENT_ID;
    } else {
      process.env.GOOGLE_CLIENT_ID = prevGoogleClientId;
    }
  }
}

runSuite().catch((err: unknown) => {
  console.error('Zero-Trust Auth Suite FAILED:', err);
  process.exit(1);
});

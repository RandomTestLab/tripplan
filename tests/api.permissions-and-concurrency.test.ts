import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Runs against a live local or preview server:
 *   TEST_BASE_URL=http://127.0.0.1:3000 npx vitest run tests/api.permissions-and-concurrency.test.ts
 */
const BASE_URL = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3000';

interface ApiResult<T = any> {
  status: number;
  body: T;
}

async function api<T = any>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['X-Member-Token'] = options.token;
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

beforeAll(async () => {
  try {
    const health = await api('/api/health');
    if (health.status !== 200 || !health.body?.ok) {
      throw new Error(`Health check failed with status ${health.status}`);
    }
  } catch (err) {
    throw new Error(
      `API integration tests require a running server at ${BASE_URL}. Start it with "npm run dev" first. Underlying error: ${String(err)}`
    );
  }
});

describe('API Permissions (Admin vs Member, Override, Last-Admin, Closed Trip)', () => {
  let tripId: string;
  let joinCode: string;
  let adminToken: string;
  let adminId: string;
  let memberToken: string;
  let memberId: string;
  let lateJoinerId: string;

  it('creates a trip (creator = ADMIN) and lets two members join via joinCode', async () => {
    const created = await api('/api/trips', {
      method: 'POST',
      body: {
        name: 'Perm Test Trip',
        origin: 'Delhi',
        destination: 'Manali',
        startDate: '2026-12-01',
        endDate: '2026-12-05',
        baseCurrency: 'INR',
        timezone: 'Asia/Kolkata',
        creatorName: 'Admin Alice',
      },
    });
    expect(created.status).toBe(201);
    tripId = created.body.trip.id;
    joinCode = created.body.trip.joinCode;
    adminToken = created.body.memberToken;
    adminId = created.body.member.id;
    expect(created.body.member.role).toBe('ADMIN');
    expect(created.body.stops).toHaveLength(2);
    expect(created.body.legs).toHaveLength(1);

    const joinedBob = await api(`/api/join/${joinCode}`, {
      method: 'POST',
      body: { name: 'Member Bob' },
    });
    expect(joinedBob.status).toBe(201);
    memberToken = joinedBob.body.memberToken;
    memberId = joinedBob.body.member.id;
    expect(joinedBob.body.member.role).toBe('MEMBER');

    const joinedCara = await api(`/api/join/${joinCode}`, {
      method: 'POST',
      body: { name: 'Late Cara' },
    });
    expect(joinedCara.status).toBe(201);
    lateJoinerId = joinedCara.body.member.id;

    // Admin sets Alice & Bob joined Dec 1, Cara joined Dec 3
    const snap = await api(`/api/trips/${tripId}`, { token: adminToken });
    const membersById = new Map<string, any>(snap.body.members.map((m: any) => [m.id, m]));

    for (const [id, joinedAt] of [
      [adminId, '2026-12-01T09:00:00+05:30'],
      [memberId, '2026-12-01T09:00:00+05:30'],
      [lateJoinerId, '2026-12-03T10:00:00+05:30'],
    ] as const) {
      const patch = await api(`/api/trips/${tripId}/members/${id}`, {
        method: 'PATCH',
        token: adminToken,
        body: {
          joinedAt,
          expectedVersion: membersById.get(id).version,
        },
      });
      expect(patch.status).toBe(200);
    }
  });

  it('rejects unauthenticated requests with 401 and Member-attempted Admin actions with 403', async () => {
    expect((await api(`/api/trips/${tripId}`)).status).toBe(401);

    // Member cannot edit join/exit timestamps or promote roles
    const snap = await api(`/api/trips/${tripId}`, { token: memberToken });
    const cara = snap.body.members.find((m: any) => m.id === lateJoinerId);
    const forbiddenMemberPatch = await api(`/api/trips/${tripId}/members/${lateJoinerId}`, {
      method: 'PATCH',
      token: memberToken,
      body: { role: 'ADMIN', expectedVersion: cara.version },
    });
    expect(forbiddenMemberPatch.status).toBe(403);

    // Member cannot close trip
    const forbiddenClose = await api(`/api/trips/${tripId}/close`, {
      method: 'POST',
      token: memberToken,
      body: { expectedVersion: snap.body.trip.version },
    });
    expect(forbiddenClose.status).toBe(403);
  });

  it('enforces Admin-only late-joiner override and expense edit/delete ownership', async () => {
    // Member tries to include Late Cara on a Day 2 expense -> 403 FORBIDDEN_OVERRIDE
    const memberOverrideAttempt = await api(`/api/trips/${tripId}/expenses`, {
      method: 'POST',
      token: memberToken,
      body: {
        title: 'Day 2 Dinner',
        amountMinor: 90000,
        category: 'food',
        expenseAt: '2026-12-02T20:00:00+05:30',
        paidByMemberId: memberId,
        splitType: 'EQUAL',
        isUpfront: false,
        participantIds: [adminId, memberId, lateJoinerId],
      },
    });
    expect(memberOverrideAttempt.status).toBe(403);
    expect(memberOverrideAttempt.body.error.code).toBe('FORBIDDEN_OVERRIDE');

    // Admin overrides and includes Late Cara on Day 2 -> 201 with isOverride=true for Cara
    const adminOverride = await api(`/api/trips/${tripId}/expenses`, {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Day 2 Shared Cab (Override)',
        amountMinor: 90000,
        category: 'transport',
        expenseAt: '2026-12-02T20:00:00+05:30',
        paidByMemberId: adminId,
        splitType: 'EQUAL',
        isUpfront: false,
        participantIds: [adminId, memberId, lateJoinerId],
      },
    });
    expect(adminOverride.status).toBe(201);
    const caraSplit = adminOverride.body.expense.splits.find(
      (s: any) => s.memberId === lateJoinerId
    );
    expect(caraSplit.isOverride).toBe(true);
    expect(caraSplit.shareMinor).toBe(30000);

    // Member cannot delete Admin's expense -> 403
    const forbiddenDelete = await api(
      `/api/trips/${tripId}/expenses/${adminOverride.body.expense.id}`,
      { method: 'DELETE', token: memberToken }
    );
    expect(forbiddenDelete.status).toBe(403);

    // Member creates own expense and CAN delete it -> 200
    const ownExp = await api(`/api/trips/${tripId}/expenses`, {
      method: 'POST',
      token: memberToken,
      body: {
        title: 'Coffee',
        amountMinor: 20000,
        category: 'food',
        expenseAt: '2026-12-02T11:00:00+05:30',
        paidByMemberId: memberId,
        splitType: 'EQUAL',
        isUpfront: false,
        participantIds: [adminId, memberId],
      },
    });
    expect(ownExp.status).toBe(201);
    const ownDelete = await api(
      `/api/trips/${tripId}/expenses/${ownExp.body.expense.id}`,
      { method: 'DELETE', token: memberToken }
    );
    expect(ownDelete.status).toBe(200);
  });

  it('enforces Last-Admin protection and locks mutations when trip is CLOSED (reopenable by Admin)', async () => {
    const snap1 = await api(`/api/trips/${tripId}`, { token: adminToken });
    const adminRec = snap1.body.members.find((m: any) => m.id === adminId);

    // Sole Admin cannot demote self -> 400 LAST_ADMIN_REQUIRED
    const demoteSelf = await api(`/api/trips/${tripId}/members/${adminId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'MEMBER', expectedVersion: adminRec.version },
    });
    expect(demoteSelf.status).toBe(400);
    expect(demoteSelf.body.error.code).toBe('LAST_ADMIN_REQUIRED');

    // Close trip -> 200
    const closed = await api(`/api/trips/${tripId}/close`, {
      method: 'POST',
      token: adminToken,
      body: { expectedVersion: snap1.body.trip.version },
    });
    expect(closed.status).toBe(200);
    expect(closed.body.trip.status).toBe('CLOSED');

    // Adding expense while CLOSED -> 409 TRIP_CLOSED
    const blockedExp = await api(`/api/trips/${tripId}/expenses`, {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Blocked',
        amountMinor: 10000,
        category: 'other',
        expenseAt: '2026-12-03T12:00:00+05:30',
        paidByMemberId: adminId,
        splitType: 'EQUAL',
        isUpfront: false,
        participantIds: [adminId],
      },
    });
    expect(blockedExp.status).toBe(409);
    expect(blockedExp.body.error.code).toBe('TRIP_CLOSED');

    // Reopen trip -> 200
    const reopened = await api(`/api/trips/${tripId}/reopen`, {
      method: 'POST',
      token: adminToken,
      body: { expectedVersion: closed.body.trip.version },
    });
    expect(reopened.status).toBe(200);
    expect(reopened.body.trip.status).toBe('OPEN');
  });
});

describe('API Route Concurrency, Leg Integrity & Stale-Version Conflicts (S5.7, S5.8, S5.9)', () => {
  let tripId: string;
  let adminToken: string;
  let memberToken: string;
  let originId: string;
  let destId: string;

  beforeAll(async () => {
    const created = await api('/api/trips', {
      method: 'POST',
      body: {
        name: 'Concurrency Trip',
        origin: 'Mumbai',
        destination: 'Palolem',
        startDate: '2026-12-01',
        endDate: '2026-12-04',
        baseCurrency: 'INR',
        creatorName: 'User A',
      },
    });
    expect(created.status).toBe(201);
    tripId = created.body.trip.id;
    adminToken = created.body.memberToken;
    originId = created.body.stops[0].id;
    destId = created.body.stops[1].id;

    const joined = await api(`/api/join/${created.body.trip.joinCode}`, {
      method: 'POST',
      body: { name: 'User B' },
    });
    expect(joined.status).toBe(201);
    memberToken = joined.body.memberToken;
  });

  it('handles two users inserting a stop at the exact same position concurrently with zero data loss', async () => {
    // First set the initial Mumbai -> Palolem leg mode to 'train' to verify inheritance
    const before = await api(`/api/trips/${tripId}`, { token: adminToken });
    const leg0 = before.body.legs[0];
    const modePatch = await api(`/api/trips/${tripId}/legs/${leg0.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { travelMode: 'train', expectedVersion: leg0.version },
    });
    expect(modePatch.status).toBe(200);
    expect(modePatch.body.leg.travelMode).toBe('train');

    // Concurrent mid-route inserts from User A and User B between Mumbai and Palolem
    const [resA, resB] = await Promise.all([
      api(`/api/trips/${tripId}/stops`, {
        method: 'POST',
        token: adminToken,
        body: { name: 'Ratnagiri', afterStopId: originId, beforeStopId: destId },
      }),
      api(`/api/trips/${tripId}/stops`, {
        method: 'POST',
        token: memberToken,
        body: { name: 'Panaji', afterStopId: originId, beforeStopId: destId },
      }),
    ]);

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);

    // Fetch authoritative state and verify strict topology invariant
    const after = await api(`/api/trips/${tripId}`, { token: adminToken });
    const stops: any[] = after.body.stops;
    const legs: any[] = after.body.legs;

    expect(stops).toHaveLength(4);
    expect(stops[0].id).toBe(originId);
    expect(stops[3].id).toBe(destId);
    expect(stops.map((s) => s.name).sort()).toEqual(['Mumbai', 'Palolem', 'Panaji', 'Ratnagiri']);

    // Every orderRank strictly increasing and unique
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i - 1].orderRank < stops[i].orderRank).toBe(true);
    }

    // Legs form an unbroken chain of length N - 1 = 3, all inheriting 'train'
    expect(legs).toHaveLength(3);
    for (let i = 0; i < legs.length; i++) {
      expect(legs[i].fromStopId).toBe(stops[i].id);
      expect(legs[i].toStopId).toBe(stops[i + 1].id);
      expect(legs[i].travelMode).toBe('train');
    }
  });

  it('rejects stale-version edits on stops and legs with 409 VERSION_CONFLICT', async () => {
    const snap = await api(`/api/trips/${tripId}`, { token: adminToken });
    const stop = snap.body.stops[1];
    const leg = snap.body.legs[0];

    // User A edits stop name (version 1 -> 2)
    const editA = await api(`/api/trips/${tripId}/stops/${stop.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { name: `${stop.name} Station`, expectedVersion: stop.version },
    });
    expect(editA.status).toBe(200);
    expect(editA.body.stop.version).toBe(stop.version + 1);

    // User B submits stale expectedVersion -> 409 VERSION_CONFLICT
    const staleStopEdit = await api(`/api/trips/${tripId}/stops/${stop.id}`, {
      method: 'PATCH',
      token: memberToken,
      body: { name: 'Clobbered Name', expectedVersion: stop.version },
    });
    expect(staleStopEdit.status).toBe(409);
    expect(staleStopEdit.body.error.code).toBe('VERSION_CONFLICT');

    // User A changes leg travel mode to 'bike' (version -> version + 1)
    const legEditA = await api(`/api/trips/${tripId}/legs/${leg.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { travelMode: 'bike', expectedVersion: leg.version },
    });
    expect(legEditA.status).toBe(200);

    // User B submits stale leg version -> 409 VERSION_CONFLICT
    const staleLegEdit = await api(`/api/trips/${tripId}/legs/${leg.id}`, {
      method: 'PATCH',
      token: memberToken,
      body: { travelMode: 'flight', expectedVersion: leg.version },
    });
    expect(staleLegEdit.status).toBe(409);
    expect(staleLegEdit.body.error.code).toBe('VERSION_CONFLICT');
  });

  it('blocks a reorder racing against a delete via routeVersion conflict (409)', async () => {
    const snap = await api(`/api/trips/${tripId}`, { token: adminToken });
    const staleRouteVersion = snap.body.trip.routeVersion;
    const stopIds = snap.body.stops.map((s: any) => s.id);
    const stopToDelete = stopIds[2];

    // User A deletes stop[2] (bumps routeVersion)
    const del = await api(`/api/trips/${tripId}/stops/${stopToDelete}`, {
      method: 'DELETE',
      token: adminToken,
    });
    expect(del.status).toBe(200);
    expect(del.body.stops).toHaveLength(3);
    expect(del.body.legs).toHaveLength(2);

    // User B attempts reorder with stale routeVersion -> 409 VERSION_CONFLICT
    const reversed = [...stopIds].reverse();
    const staleReorder = await api(`/api/trips/${tripId}/stops/reorder`, {
      method: 'POST',
      token: memberToken,
      body: { stopIds: reversed, expectedRouteVersion: staleRouteVersion },
    });
    expect(staleReorder.status).toBe(409);
    expect(staleReorder.body.error.code).toBe('VERSION_CONFLICT');

    // Verify route still has 3 stops and 2 valid chained legs
    const finalSnap = await api(`/api/trips/${tripId}`, { token: adminToken });
    expect(finalSnap.body.stops).toHaveLength(3);
    expect(finalSnap.body.legs).toHaveLength(2);
    expect(finalSnap.body.legs[0].toStopId).toBe(finalSnap.body.stops[1].id);
    expect(finalSnap.body.legs[1].fromStopId).toBe(finalSnap.body.stops[1].id);
  });
});
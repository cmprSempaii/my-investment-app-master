const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createDatabase } = require('./database');
const { createApiServer } = require('./server');

const createAdminSession = async baseUrl => {
  const response = await fetch(`${baseUrl}/auth/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'admin',
      displayName: 'Test Administrator',
      password: 'Strong-password-2026',
    }),
  });
  assert.equal(response.status, 201);
  return (await response.json()).token;
};

const authenticated = token => ({ Authorization: `Bearer ${token}` });

const withApi = async (run, { legacyData = null } = {}) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'investment-app-'));
  const databasePath = path.join(directory, 'test.sqlite');
  const legacyJsonPath = path.join(directory, 'db.json');
  if (legacyData) fs.writeFileSync(legacyJsonPath, JSON.stringify(legacyData));
  const db = createDatabase({ databasePath, legacyJsonPath });
  const server = createApiServer(db);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await run(baseUrl, db);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    db.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

const legacyFixture = {
  employees: [{ id: '1', lastName: 'Test', firstName: 'Employee', middleName: '', position: 'Manager' }],
  projects: [{
    id: '2',
    name: 'Legacy project',
    plannedStart: '2026-01-01',
    plannedEnd: '2026-12-31',
    actualStart: null,
    actualEnd: null,
    managerId: '1',
    initialInvestment: 10000,
    annualCashFlow: 3000,
    discountRate: 10,
    usefulLifeYears: 5,
    salvageValue: 1000,
    isArchived: false,
  }],
  projectBudgets: [],
  expertReviews: [{
    id: 'legacy-review-abc',
    projectId: '2',
    reviewerId: '1',
    status: 'pending',
    conclusion: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    reviewedAt: null,
  }],
  projectApprovals: [],
};

test('imports existing JSON data once, normalizing IDs and booleans', async () => {
  await withApi(async baseUrl => {
    const token = await createAdminSession(baseUrl);
    const response = await fetch(`${baseUrl}/projects?isArchived=false`, {
      headers: authenticated(token),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{
      ...legacyFixture.projects[0],
      id: 2,
      managerId: 1,
      isArchived: false,
    }]);
    const reviews = await fetch(`${baseUrl}/expertReviews?projectId=2`, {
      headers: authenticated(token),
    });
    const [review] = await reviews.json();
    assert.equal(review.projectId, 2);
    assert.notEqual(review.id, 'legacy-review-abc');
  }, { legacyData: legacyFixture });
});

test('supports database-backed create, filter, update, and delete operations', async () => {
  await withApi(async baseUrl => {
    const token = await createAdminSession(baseUrl);
    const projectResponse = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        name: 'API project',
        plannedStart: '2026-01-01',
        plannedEnd: '2026-12-31',
        managerId: 1,
      }),
    });
    assert.equal(projectResponse.status, 201);
    const project = await projectResponse.json();
    assert.equal(project.isArchived, false);

    const budgetResponse = await fetch(`${baseUrl}/projectBudgets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: String(project.id),
        article: 'Equipment',
        plannedDate: '2026-03-01',
        amount: 1250,
      }),
    });
    assert.equal(budgetResponse.status, 201);
    const budget = await budgetResponse.json();
    assert.equal(budget.projectId, project.id);
    assert.equal(budget.description, '');

    const filtered = await fetch(`${baseUrl}/projectBudgets?projectId=${project.id}&_sort=plannedDate`, {
      headers: authenticated(token),
    });
    assert.deepEqual(await filtered.json(), [budget]);

    const updated = await fetch(`${baseUrl}/projectBudgets/${budget.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ amount: 1500 }),
    });
    assert.equal((await updated.json()).amount, 1500);

    const deleted = await fetch(`${baseUrl}/projectBudgets/${budget.id}`, {
      method: 'DELETE',
      headers: authenticated(token),
    });
    assert.equal(deleted.status, 204);
    const remaining = await fetch(`${baseUrl}/projectBudgets`, { headers: authenticated(token) });
    assert.deepEqual(await remaining.json(), []);
  }, { legacyData: { employees: legacyFixture.employees } });
});

test('rejects deleting referenced records and invalid foreign keys', async () => {
  await withApi(async baseUrl => {
    const token = await createAdminSession(baseUrl);
    const budget = await fetch(`${baseUrl}/projectBudgets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: 2,
        article: 'Linked budget',
        plannedDate: '2026-03-01',
        amount: 1250,
      }),
    });
    assert.equal(budget.status, 201);

    const invalid = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        name: 'Invalid project',
        plannedStart: '2026-01-01',
        plannedEnd: '2026-12-31',
        managerId: 999,
      }),
    });
    assert.equal(invalid.status, 409);

    const response = await fetch(`${baseUrl}/projects/2`, {
      method: 'DELETE',
      headers: authenticated(token),
    });
    assert.equal(response.status, 409);
  }, { legacyData: legacyFixture });
});

test('requires authentication and enforces administrator-only actions', async () => {
  await withApi(async baseUrl => {
    const status = await fetch(`${baseUrl}/auth/status`);
    assert.deepEqual(await status.json(), { configured: false });

    const unauthenticated = await fetch(`${baseUrl}/projects`);
    assert.equal(unauthenticated.status, 401);

    const adminToken = await createAdminSession(baseUrl);
    const setupAgain = await fetch(`${baseUrl}/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'other',
        displayName: 'Other Administrator',
        password: 'Strong-password-2026',
      }),
    });
    assert.equal(setupAgain.status, 409);

    const adminUserResponse = await fetch(`${baseUrl}/auth/me`, { headers: authenticated(adminToken) });
    assert.equal((await adminUserResponse.json()).user.role, 'admin');

    const createUserResponse = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(adminToken) },
      body: JSON.stringify({
        username: 'analyst',
        displayName: 'Project Analyst',
        password: 'Analyst-password-2026',
        role: 'user',
      }),
    });
    assert.equal(createUserResponse.status, 201);
    const createdUser = await createUserResponse.json();
    assert.equal(createdUser.role, 'user');
    assert.equal(Object.hasOwn(createdUser, 'passwordHash'), false);

    const loginResponse = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ANALYST', password: 'Analyst-password-2026' }),
    });
    assert.equal(loginResponse.status, 200);
    const userToken = (await loginResponse.json()).token;
    assert.equal((await (await fetch(`${baseUrl}/projects`, { headers: authenticated(userToken) })).json()).length, 1);

    const additionalLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'analyst', password: 'Analyst-password-2026' }),
    });
    const additionalToken = (await additionalLogin.json()).token;
    const profileUpdate = await fetch(`${baseUrl}/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(userToken) },
      body: JSON.stringify({
        username: ' analyst-updated ',
        displayName: 'Updated Analyst',
        password: 'Updated-password-2026',
      }),
    });
    assert.equal(profileUpdate.status, 200);
    const updatedProfile = await profileUpdate.json();
    assert.equal(updatedProfile.user.username, 'analyst-updated');
    assert.equal(updatedProfile.user.displayName, 'Updated Analyst');
    assert.equal(updatedProfile.user.role, 'user');
    assert.equal(Object.hasOwn(updatedProfile.user, 'passwordHash'), false);
    assert.equal((await fetch(`${baseUrl}/auth/me`, { headers: authenticated(userToken) })).status, 200);
    assert.equal((await fetch(`${baseUrl}/auth/me`, { headers: authenticated(additionalToken) })).status, 401);

    const updatedLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ANALYST-UPDATED', password: 'Updated-password-2026' }),
    });
    assert.equal(updatedLogin.status, 200);
    assert.equal((await updatedLogin.json()).user.displayName, 'Updated Analyst');

    const deniedDirectoryWrite = await fetch(`${baseUrl}/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(userToken) },
      body: JSON.stringify({ lastName: 'Test', firstName: 'Blocked', middleName: '', position: 'Analyst' }),
    });
    assert.equal(deniedDirectoryWrite.status, 403);

    const deniedUserList = await fetch(`${baseUrl}/users`, { headers: authenticated(userToken) });
    assert.equal(deniedUserList.status, 403);

    const adminUsers = await fetch(`${baseUrl}/users`, { headers: authenticated(adminToken) });
    const listedUsers = await adminUsers.json();
    assert.equal(listedUsers.length, 2);
    assert.equal(listedUsers.some(item => Object.hasOwn(item, 'passwordHash')), false);

    const logout = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: authenticated(userToken),
    });
    assert.equal(logout.status, 204);
    const revokedSession = await fetch(`${baseUrl}/projects`, { headers: authenticated(userToken) });
    assert.equal(revokedSession.status, 401);

    const disableLastAdmin = await fetch(`${baseUrl}/users?id=1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(adminToken) },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(disableLastAdmin.status, 400);
  }, { legacyData: { employees: legacyFixture.employees, projects: legacyFixture.projects } });
});

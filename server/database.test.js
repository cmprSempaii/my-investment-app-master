const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Database = require('better-sqlite3');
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

test('migrates existing SQLite data with optional asset settings and budget object links', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'investment-app-schema-'));
  const databasePath = path.join(directory, 'legacy.sqlite');
  const legacyDb = new Database(databasePath);
  legacyDb.exec(`
    CREATE TABLE employees (id INTEGER PRIMARY KEY, lastName TEXT, firstName TEXT, middleName TEXT, position TEXT);
    CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE objectTypes (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE projects (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, plannedStart TEXT NOT NULL, plannedEnd TEXT NOT NULL,
      actualStart TEXT, actualEnd TEXT, managerId INTEGER NOT NULL, initialInvestment REAL, annualCashFlow REAL,
      discountRate REAL, usefulLifeYears INTEGER, salvageValue REAL, isArchived INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE investmentObjects (
      id INTEGER PRIMARY KEY, parentId INTEGER, name TEXT NOT NULL, projectId INTEGER NOT NULL,
      departmentId INTEGER NOT NULL, objectTypeId INTEGER NOT NULL, plannedTotalCost REAL NOT NULL,
      plannedStart TEXT NOT NULL, actualStart TEXT, plannedEnd TEXT NOT NULL, actualEnd TEXT,
      responsibleId INTEGER NOT NULL, isArchived INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE projectBudgets (
      id INTEGER PRIMARY KEY, projectId INTEGER NOT NULL, article TEXT NOT NULL, plannedDate TEXT NOT NULL,
      amount REAL NOT NULL, description TEXT NOT NULL DEFAULT ''
    );
    INSERT INTO employees VALUES (1, 'Test', 'User', '', 'Manager');
    INSERT INTO departments VALUES (1, 'Plant');
    INSERT INTO objectTypes VALUES (1, 'Equipment');
    INSERT INTO projects (id, name, plannedStart, plannedEnd, managerId, isArchived)
      VALUES (1, 'Legacy project', '2026-01-01', '2026-12-31', 1, 0);
    INSERT INTO investmentObjects (
      id, name, projectId, departmentId, objectTypeId, plannedTotalCost, plannedStart, plannedEnd, responsibleId
    ) VALUES (1, 'Legacy asset', 1, 1, 1, 5000, '2026-01-01', '2026-12-31', 1);
    INSERT INTO projectBudgets (id, projectId, article, plannedDate, amount)
      VALUES (1, 1, 'Services', '2026-02-01', 250);
  `);
  legacyDb.close();

  try {
    const db = createDatabase({ databasePath, legacyJsonPath: path.join(directory, 'missing.json') });
    try {
      const object = db.prepare('SELECT * FROM investmentObjects WHERE id = 1').get();
      const budget = db.prepare('SELECT * FROM projectBudgets WHERE id = 1').get();
      assert.equal(object.name, 'Legacy asset');
      assert.equal(object.usefulLifeYears, null);
      assert.equal(object.salvageValue, 0);
      assert.equal(budget.amount, 250);
      assert.equal(budget.objectId, null);
      assert.equal(db.prepare('SELECT name FROM schemaMigrations WHERE name = ?').get('object-finance-and-procurement-v1').name,
        'object-finance-and-procurement-v1');
      assert.deepEqual(db.pragma('foreign_key_check'), []);
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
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

test('filters active and archived projects and tasks separately', async () => {
  await withApi(async baseUrl => {
    const token = await createAdminSession(baseUrl);
    const createProject = async name => {
      const response = await fetch(`${baseUrl}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authenticated(token) },
        body: JSON.stringify({
          name,
          plannedStart: '2026-01-01',
          plannedEnd: '2026-12-31',
          managerId: 1,
        }),
      });
      assert.equal(response.status, 201);
      return response.json();
    };
    const activeProject = await createProject('Active project');
    const archivedProject = await createProject('Archived project');
    const projectArchiveResponse = await fetch(`${baseUrl}/projects/${archivedProject.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ isArchived: true }),
    });
    assert.equal(projectArchiveResponse.status, 200);

    const createTask = async name => {
      const response = await fetch(`${baseUrl}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authenticated(token) },
        body: JSON.stringify({
          name,
          projectId: activeProject.id,
          executorId: 1,
          startDate: '2026-01-01',
          endDate: '2026-01-02',
          statusId: 1,
        }),
      });
      assert.equal(response.status, 201);
      return response.json();
    };
    await createTask('Active task');
    const archivedTask = await createTask('Archived task');
    const taskArchiveResponse = await fetch(`${baseUrl}/tasks/${archivedTask.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ isArchived: true }),
    });
    assert.equal(taskArchiveResponse.status, 200);

    for (const [table, activeName, archivedName] of [
      ['projects', 'Active project', 'Archived project'],
      ['tasks', 'Active task', 'Archived task'],
    ]) {
      const activeResponse = await fetch(`${baseUrl}/${table}?isArchived=false`, {
        headers: authenticated(token),
      });
      const archivedResponse = await fetch(`${baseUrl}/${table}?isArchived=true`, {
        headers: authenticated(token),
      });
      assert.deepEqual((await activeResponse.json()).map(record => record.name), [activeName]);
      assert.deepEqual((await archivedResponse.json()).map(record => record.name), [archivedName]);
    }
  }, {
    legacyData: {
      employees: legacyFixture.employees,
      taskStatuses: [{ id: '1', name: 'Planned' }],
    },
  });
});

test('plans procurement against a project and investment object', async () => {
  const legacyData = {
    ...legacyFixture,
    projects: [
      ...legacyFixture.projects,
      {
        id: '3',
        name: 'Other project',
        plannedStart: '2026-01-01',
        plannedEnd: '2026-12-31',
        managerId: '1',
        isArchived: false,
      },
    ],
    departments: [{ id: '1', name: 'Plant' }],
    objectTypes: [{ id: '1', name: 'Equipment' }],
    investmentObjects: [{
      id: '1',
      parentId: null,
      name: 'Assembly line',
      projectId: '2',
      departmentId: '1',
      objectTypeId: '1',
      plannedTotalCost: 5000,
      plannedStart: '2026-01-01',
      actualStart: null,
      plannedEnd: '2026-12-31',
      actualEnd: null,
      responsibleId: '1',
      isArchived: false,
    }],
  };
  await withApi(async baseUrl => {
    const token = await createAdminSession(baseUrl);
    const createBudget = await fetch(`${baseUrl}/projectBudgets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: 2,
        objectId: 1,
        article: 'Installation',
        plannedDate: '2026-03-01',
        amount: 800,
      }),
    });
    assert.equal(createBudget.status, 201);
    const budget = await createBudget.json();
    assert.equal(budget.objectId, 1);

    const createProcurement = await fetch(`${baseUrl}/procurementItems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: 2,
        objectId: 1,
        itemName: 'Steel sheets',
        category: 'material',
        quantity: 4,
        unit: 't',
        unitPrice: 125,
        plannedDate: '2026-04-15',
        supplier: 'Steel supplier',
      }),
    });
    assert.equal(createProcurement.status, 201);
    const procurement = await createProcurement.json();
    assert.equal(procurement.objectId, 1);
    assert.equal(procurement.description, '');

    const updateProcurement = await fetch(`${baseUrl}/procurementItems/${procurement.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ quantity: 5, unitPrice: 130 }),
    });
    assert.equal(updateProcurement.status, 200);
    assert.equal((await updateProcurement.json()).quantity, 5);

    const objectUpdate = await fetch(`${baseUrl}/investmentObjects/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ usefulLifeYears: 10, salvageValue: 200 }),
    });
    assert.equal(objectUpdate.status, 200);
    const updatedObject = await objectUpdate.json();
    assert.equal(updatedObject.usefulLifeYears, 10);
    assert.equal(updatedObject.salvageValue, 200);

    const invalidAsset = await fetch(`${baseUrl}/investmentObjects/1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ salvageValue: 6000 }),
    });
    assert.equal(invalidAsset.status, 400);

    const wrongProject = await fetch(`${baseUrl}/procurementItems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: 3,
        objectId: 1,
        itemName: 'Invalid allocation',
        category: 'equipment',
        quantity: 1,
        unit: 'pcs',
        unitPrice: 10,
        plannedDate: '2026-04-15',
      }),
    });
    assert.equal(wrongProject.status, 400);

    const invalidCategory = await fetch(`${baseUrl}/procurementItems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: 2,
        itemName: 'Unknown category',
        category: 'other',
        quantity: 1,
        unit: 'pcs',
        unitPrice: 10,
        plannedDate: '2026-04-15',
      }),
    });
    assert.equal(invalidCategory.status, 400);

    const protectedObjectDelete = await fetch(`${baseUrl}/investmentObjects/1`, {
      method: 'DELETE',
      headers: authenticated(token),
    });
    assert.equal(protectedObjectDelete.status, 409);

    const deleted = await fetch(`${baseUrl}/procurementItems/${procurement.id}`, {
      method: 'DELETE',
      headers: authenticated(token),
    });
    assert.equal(deleted.status, 204);

    const deletedBudget = await fetch(`${baseUrl}/projectBudgets/${budget.id}`, {
      method: 'DELETE',
      headers: authenticated(token),
    });
    assert.equal(deletedBudget.status, 204);

    const deletedObject = await fetch(`${baseUrl}/investmentObjects/1`, {
      method: 'DELETE',
      headers: authenticated(token),
    });
    assert.equal(deletedObject.status, 204);
  }, { legacyData });
});

test('completes expert review and electronic approval workflows', async () => {
  await withApi(async baseUrl => {
    const token = await createAdminSession(baseUrl);
    const reviewResponse = await fetch(`${baseUrl}/expertReviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        projectId: 2,
        reviewerId: 1,
        status: 'pending',
        conclusion: '',
        createdAt: '2026-03-01T10:00:00.000Z',
        reviewedAt: null,
      }),
    });
    assert.equal(reviewResponse.status, 201);
    const review = await reviewResponse.json();

    const approvalPayload = {
      projectId: 2,
      approverId: 1,
      status: 'pending',
      requestComment: 'Прошу согласовать проект',
      decisionComment: '',
      requestedAt: '2026-03-03T10:00:00.000Z',
      decidedAt: null,
    };
    const approvalBeforeReview = await fetch(`${baseUrl}/projectApprovals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify(approvalPayload),
    });
    assert.equal(approvalBeforeReview.status, 400);

    const invalidReviewStatus = await fetch(`${baseUrl}/expertReviews/${review.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ status: 'unknown' }),
    });
    assert.equal(invalidReviewStatus.status, 400);

    const reviewUpdate = await fetch(`${baseUrl}/expertReviews/${review.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        status: 'approved',
        conclusion: 'Положительное заключение',
        reviewedAt: '2026-03-02T10:00:00.000Z',
      }),
    });
    assert.equal(reviewUpdate.status, 200);
    assert.equal((await reviewUpdate.json()).status, 'approved');

    const invalidApprovalStatus = await fetch(`${baseUrl}/projectApprovals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({ ...approvalPayload, status: 'unknown' }),
    });
    assert.equal(invalidApprovalStatus.status, 400);

    const approvalResponse = await fetch(`${baseUrl}/projectApprovals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify(approvalPayload),
    });
    assert.equal(approvalResponse.status, 201);
    const approval = await approvalResponse.json();

    const approvalUpdate = await fetch(`${baseUrl}/projectApprovals/${approval.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authenticated(token) },
      body: JSON.stringify({
        status: 'approved',
        decisionComment: 'Согласовано',
        decidedAt: '2026-03-04T10:00:00.000Z',
      }),
    });
    assert.equal(approvalUpdate.status, 200);
    assert.equal((await approvalUpdate.json()).decisionComment, 'Согласовано');

    const approvals = await fetch(`${baseUrl}/projectApprovals?projectId=2`, {
      headers: authenticated(token),
    });
    assert.equal((await approvals.json())[0].status, 'approved');
  }, { legacyData: legacyFixture });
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

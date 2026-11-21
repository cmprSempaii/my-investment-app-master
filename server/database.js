const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const definitions = {
  projects: {
    fields: {
      name: { type: 'TEXT', required: true },
      plannedStart: { type: 'TEXT', required: true },
      plannedEnd: { type: 'TEXT', required: true },
      actualStart: { type: 'TEXT', nullable: true },
      actualEnd: { type: 'TEXT', nullable: true },
      managerId: { type: 'INTEGER', required: true, references: 'employees' },
      initialInvestment: { type: 'REAL', nullable: true },
      annualCashFlow: { type: 'REAL', nullable: true },
      discountRate: { type: 'REAL', nullable: true },
      usefulLifeYears: { type: 'INTEGER', nullable: true },
      salvageValue: { type: 'REAL', nullable: true },
      isArchived: { type: 'BOOLEAN', default: false },
    },
  },
  investmentObjects: {
    fields: {
      parentId: { type: 'INTEGER', nullable: true, references: 'investmentObjects' },
      name: { type: 'TEXT', required: true },
      projectId: { type: 'INTEGER', required: true, references: 'projects' },
      departmentId: { type: 'INTEGER', required: true, references: 'departments' },
      objectTypeId: { type: 'INTEGER', required: true, references: 'objectTypes' },
      plannedTotalCost: { type: 'REAL', required: true },
      plannedStart: { type: 'TEXT', required: true },
      actualStart: { type: 'TEXT', nullable: true },
      plannedEnd: { type: 'TEXT', required: true },
      actualEnd: { type: 'TEXT', nullable: true },
      responsibleId: { type: 'INTEGER', required: true, references: 'employees' },
      usefulLifeYears: { type: 'INTEGER', nullable: true },
      salvageValue: { type: 'REAL', default: 0 },
      isArchived: { type: 'BOOLEAN', default: false },
    },
  },
  tasks: {
    fields: {
      parentTaskId: { type: 'INTEGER', nullable: true, references: 'tasks' },
      name: { type: 'TEXT', required: true },
      description: { type: 'TEXT', nullable: true },
      document: { type: 'TEXT', nullable: true },
      projectId: { type: 'INTEGER', required: true, references: 'projects' },
      objectId: { type: 'INTEGER', nullable: true, references: 'investmentObjects' },
      executorId: { type: 'INTEGER', required: true, references: 'employees' },
      startDate: { type: 'TEXT', required: true },
      endDate: { type: 'TEXT', required: true },
      statusId: { type: 'INTEGER', required: true, references: 'taskStatuses' },
      isArchived: { type: 'BOOLEAN', default: false },
    },
  },
  employees: {
    fields: {
      lastName: { type: 'TEXT', required: true },
      firstName: { type: 'TEXT', required: true },
      middleName: { type: 'TEXT', required: true },
      position: { type: 'TEXT', required: true },
    },
  },
  objectTypes: { fields: { name: { type: 'TEXT', required: true } } },
  departments: { fields: { name: { type: 'TEXT', required: true } } },
  taskStatuses: { fields: { name: { type: 'TEXT', required: true } } },
  projectBudgets: {
    fields: {
      projectId: { type: 'INTEGER', required: true, references: 'projects' },
      objectId: { type: 'INTEGER', nullable: true, references: 'investmentObjects' },
      article: { type: 'TEXT', required: true },
      plannedDate: { type: 'TEXT', required: true },
      amount: { type: 'REAL', required: true },
      description: { type: 'TEXT', default: '' },
    },
  },
  procurementItems: {
    fields: {
      projectId: { type: 'INTEGER', required: true, references: 'projects' },
      objectId: { type: 'INTEGER', nullable: true, references: 'investmentObjects' },
      itemName: { type: 'TEXT', required: true },
      category: { type: 'TEXT', required: true },
      quantity: { type: 'REAL', required: true },
      unit: { type: 'TEXT', required: true },
      unitPrice: { type: 'REAL', required: true },
      plannedDate: { type: 'TEXT', required: true },
      supplier: { type: 'TEXT', nullable: true },
      description: { type: 'TEXT', default: '' },
    },
  },
  expertReviews: {
    fields: {
      projectId: { type: 'INTEGER', required: true, references: 'projects' },
      reviewerId: { type: 'INTEGER', required: true, references: 'employees' },
      status: { type: 'TEXT', required: true },
      conclusion: { type: 'TEXT', default: '' },
      createdAt: { type: 'TEXT', required: true },
      reviewedAt: { type: 'TEXT', nullable: true },
    },
  },
  projectApprovals: {
    fields: {
      projectId: { type: 'INTEGER', required: true, references: 'projects' },
      approverId: { type: 'INTEGER', required: true, references: 'employees' },
      status: { type: 'TEXT', required: true },
      requestComment: { type: 'TEXT', default: '' },
      decisionComment: { type: 'TEXT', default: '' },
      requestedAt: { type: 'TEXT', required: true },
      decidedAt: { type: 'TEXT', nullable: true },
    },
  },
  users: {
    fields: {
      username: { type: 'TEXT', required: true },
      displayName: { type: 'TEXT', required: true },
      passwordHash: { type: 'TEXT', required: true },
      role: { type: 'TEXT', required: true },
      isActive: { type: 'BOOLEAN', default: true },
      createdAt: { type: 'TEXT', required: true },
    },
  },
};

const tableNames = Object.keys(definitions);
const apiTableNames = tableNames.filter(table => table !== 'users');
const quoteIdentifier = identifier => `"${identifier.replaceAll('"', '""')}"`;

const toDatabaseValue = (value, field, key) => {
  if (value === undefined) {
    if (Object.hasOwn(field, 'default')) return field.type === 'BOOLEAN' ? Number(field.default) : field.default;
    if (field.nullable) return null;
    throw new Error(`Поле "${key}" обязательно`);
  }
  if (value === null) {
    if (field.nullable) return null;
    throw new Error(`Поле "${key}" не может быть пустым`);
  }
  if (field.type === 'BOOLEAN') {
    if (value === true || value === 1 || value === '1' || value === 'true') return 1;
    if (value === false || value === 0 || value === '0' || value === 'false') return 0;
    throw new Error(`Поле "${key}" должно иметь логическое значение`);
  }
  if (field.type === 'INTEGER') {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) throw new Error(`Поле "${key}" должно быть целым числом`);
    return number;
  }
  if (field.type === 'REAL') {
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`Поле "${key}" должно быть числом`);
    return number;
  }
  if (typeof value !== 'string') throw new Error(`Поле "${key}" должно быть строкой`);
  return value;
};

const fromDatabaseRow = (table, row) => {
  const record = { ...row };
  for (const [key, field] of Object.entries(definitions[table].fields)) {
    if (field.type === 'BOOLEAN') record[key] = Boolean(record[key]);
  }
  return record;
};

const createSchema = db => {
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS schemaMigrations (
      name TEXT PRIMARY KEY,
      appliedAt TEXT NOT NULL
    );
  `);

  for (const [table, definition] of Object.entries(definitions)) {
    const columns = ['"id" INTEGER PRIMARY KEY AUTOINCREMENT'];
    for (const [key, field] of Object.entries(definition.fields)) {
      let column = `${quoteIdentifier(key)} ${field.type}`;
      if (field.required || Object.hasOwn(field, 'default')) column += ' NOT NULL';
      if (Object.hasOwn(field, 'default')) {
        const defaultValue = field.type === 'BOOLEAN'
          ? Number(field.default)
          : typeof field.default === 'string' ? `'${field.default.replaceAll("'", "''")}'` : field.default;
        column += ` DEFAULT ${defaultValue}`;
      }
      if (field.references) column += ` REFERENCES ${quoteIdentifier(field.references)}("id") ON DELETE RESTRICT`;
      columns.push(column);
    }
    db.exec(`CREATE TABLE IF NOT EXISTS ${quoteIdentifier(table)} (${columns.join(', ')});`);
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_objects_project ON investmentObjects(projectId);
    CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(projectId);
    CREATE INDEX IF NOT EXISTS idx_budgets_project_date ON projectBudgets(projectId, plannedDate);
    CREATE INDEX IF NOT EXISTS idx_procurement_project_date ON procurementItems(projectId, plannedDate);
    CREATE INDEX IF NOT EXISTS idx_reviews_project_date ON expertReviews(projectId, createdAt);
    CREATE INDEX IF NOT EXISTS idx_approvals_project_date ON projectApprovals(projectId, requestedAt);
    CREATE TABLE IF NOT EXISTS authSessions (
      tokenHash TEXT PRIMARY KEY,
      userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expiresAt TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON authSessions(expiresAt);
  `);
};

const migrateSchema = db => {
  const columnsFor = table => new Set(db.prepare(`PRAGMA table_info(${quoteIdentifier(table)})`).all().map(column => column.name));
  const objectColumns = columnsFor('investmentObjects');
  const budgetColumns = columnsFor('projectBudgets');
  const migrations = db.transaction(() => {
    if (!objectColumns.has('usefulLifeYears')) {
      db.exec('ALTER TABLE investmentObjects ADD COLUMN usefulLifeYears INTEGER;');
    }
    if (!objectColumns.has('salvageValue')) {
      db.exec('ALTER TABLE investmentObjects ADD COLUMN salvageValue REAL NOT NULL DEFAULT 0;');
    }
    if (!budgetColumns.has('objectId')) {
      db.exec('ALTER TABLE projectBudgets ADD COLUMN objectId INTEGER REFERENCES investmentObjects("id") ON DELETE RESTRICT;');
    }
    db.prepare('INSERT OR IGNORE INTO schemaMigrations (name, appliedAt) VALUES (?, ?)')
      .run('object-finance-and-procurement-v1', new Date().toISOString());
  });
  migrations();
};

const importLegacyJson = (db, jsonPath) => {
  if (!fs.existsSync(jsonPath)) return;
  const migration = db.prepare('SELECT name FROM schemaMigrations WHERE name = ?').get('legacy-db-json');
  if (migration) return;

  const legacyData = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const importTransaction = db.transaction(() => {
    for (const table of [
      'employees',
      'objectTypes',
      'departments',
      'taskStatuses',
      'projects',
      'investmentObjects',
      'tasks',
      'projectBudgets',
      'procurementItems',
      'expertReviews',
      'projectApprovals',
    ]) {
      const rows = legacyData[table] ?? [];
      if (!Array.isArray(rows)) throw new Error(`Источник миграции: "${table}" должен быть массивом`);
      for (const row of rows) {
        const properties = Object.keys(definitions[table].fields).filter(key => row[key] !== undefined);
        const values = properties.map(key => toDatabaseValue(row[key], definitions[table].fields[key], key));
        const numericId = Number(row.id);
        if (row.id !== undefined && Number.isSafeInteger(numericId)) {
          const columns = ['id', ...properties].map(quoteIdentifier).join(', ');
          const placeholders = ['?', ...properties.map(() => '?')].join(', ');
          db.prepare(`INSERT INTO ${quoteIdentifier(table)} (${columns}) VALUES (${placeholders})`).run(numericId, ...values);
        } else {
          const columns = properties.map(quoteIdentifier).join(', ');
          const placeholders = properties.map(() => '?').join(', ');
          db.prepare(`INSERT INTO ${quoteIdentifier(table)} (${columns}) VALUES (${placeholders})`).run(...values);
        }
      }
    }
    db.prepare('INSERT INTO schemaMigrations (name, appliedAt) VALUES (?, ?)').run(
      'legacy-db-json',
      new Date().toISOString(),
    );
  });
  importTransaction();
  console.info(`Imported legacy data from ${jsonPath}`);
};

const createDatabase = ({
  databasePath = process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'investment.sqlite'),
  legacyJsonPath = path.resolve(process.cwd(), 'db.json'),
} = {}) => {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  createSchema(db);
  migrateSchema(db);
  importLegacyJson(db, legacyJsonPath);
  return db;
};

module.exports = {
  createDatabase,
  definitions,
  fromDatabaseRow,
  apiTableNames,
  tableNames,
  toDatabaseValue,
};

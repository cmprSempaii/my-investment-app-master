const http = require('node:http');
const {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} = require('node:crypto');
const {
  apiTableNames,
  definitions,
  fromDatabaseRow,
  toDatabaseValue,
} = require('./database');

const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;
const PASSWORD_MIN_LENGTH = 12;
const USER_ROLES = new Set(['admin', 'user']);
const quoteIdentifier = identifier => `"${identifier.replaceAll('"', '""')}"`;

const jsonResponse = (response, status, value) => {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(value === undefined ? '' : JSON.stringify(value));
};

const readJsonBody = request => new Promise((resolve, reject) => {
  let body = '';
  request.on('data', chunk => {
    body += chunk;
    if (Buffer.byteLength(body) > 1024 * 1024) {
      reject(new Error('Размер запроса превышает 1 МБ'));
      request.destroy();
    }
  });
  request.on('end', () => {
    if (!body) {
      resolve({});
      return;
    }
    try {
      resolve(JSON.parse(body));
    } catch {
      reject(new Error('Некорректный JSON в теле запроса'));
    }
  });
  request.on('error', reject);
});

const hashPassword = password => {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
};

const verifyPassword = (password, passwordHash) => {
  const [saltHex, hashHex] = passwordHash.split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const safeUser = user => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName,
  role: user.role,
  isActive: Boolean(user.isActive),
  createdAt: user.createdAt,
});

const tokenDigest = token => createHash('sha256').update(token).digest('hex');

const createSession = (db, userId) => {
  const token = randomBytes(32).toString('base64url');
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SESSION_LIFETIME_MS).toISOString();
  db.prepare('INSERT INTO authSessions (tokenHash, userId, expiresAt, createdAt) VALUES (?, ?, ?, ?)')
    .run(tokenDigest(token), userId, expiresAt, createdAt.toISOString());
  return token;
};

const validateCredentials = ({ username, displayName, password }, { includeDisplayName = false } = {}) => {
  if (typeof username !== 'string' || username.trim().length < 3 || username.trim().length > 64) {
    throw new Error('Логин должен содержать от 3 до 64 символов');
  }
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH || password.length > 256) {
    throw new Error(`Пароль должен содержать от ${PASSWORD_MIN_LENGTH} до 256 символов`);
  }
  if (includeDisplayName && (typeof displayName !== 'string' || !displayName.trim() || displayName.trim().length > 120)) {
    throw new Error('Укажите имя пользователя длиной не более 120 символов');
  }
};

const normalizeUsername = username => username.trim().toLocaleLowerCase('ru-RU');

const validateProperties = (table, input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Тело запроса должно быть JSON-объектом');
  }
  const allowed = new Set(Object.keys(definitions[table].fields));
  const unknown = Object.keys(input).filter(key => !allowed.has(key));
  if (unknown.length) throw new Error(`Неизвестные поля: ${unknown.join(', ')}`);
};

const normalizeRecord = (table, input, { partial = false } = {}) => {
  const values = {};
  for (const [key, field] of Object.entries(definitions[table].fields)) {
    if (partial && !Object.hasOwn(input, key)) continue;
    values[key] = toDatabaseValue(input[key], field, key);
  }
  return values;
};

const validateRecordSemantics = (db, table, values, existing = {}) => {
  const record = { ...existing, ...values };
  if (table === 'investmentObjects') {
    if (record.usefulLifeYears !== null && record.usefulLifeYears !== undefined &&
      (!Number.isSafeInteger(record.usefulLifeYears) || record.usefulLifeYears <= 0)) {
      throw new Error('Некорректная запись: срок амортизации объекта должен быть положительным целым числом');
    }
    if (record.salvageValue < 0 || record.salvageValue > record.plannedTotalCost) {
      throw new Error('Некорректная запись: ликвидационная стоимость должна быть от нуля до стоимости объекта');
    }
  }

  if (['projectBudgets', 'procurementItems'].includes(table) && record.objectId !== null && record.objectId !== undefined) {
    const investmentObject = db.prepare('SELECT projectId FROM investmentObjects WHERE id = ?').get(record.objectId);
    if (!investmentObject || Number(investmentObject.projectId) !== Number(record.projectId)) {
      throw new Error('Некорректная запись: объект должен относиться к выбранному проекту');
    }
  }

  if (table === 'procurementItems') {
    if (!record.itemName.trim() || !record.unit.trim()) {
      throw new Error('Некорректная запись: укажите наименование закупки и единицу измерения');
    }
    if (!['material', 'equipment'].includes(record.category)) {
      throw new Error('Некорректная запись: выберите категорию «Материал» или «Оборудование»');
    }
    if (record.quantity <= 0 || record.unitPrice < 0) {
      throw new Error('Некорректная запись: количество должно быть положительным, цена не может быть отрицательной');
    }
  }

  if (table === 'expertReviews' && !['pending', 'approved', 'revision'].includes(record.status)) {
    throw new Error('Некорректная запись: недопустимый статус экспертной проверки');
  }

  if (table === 'projectApprovals') {
    if (!['pending', 'approved', 'rejected'].includes(record.status)) {
      throw new Error('Некорректная запись: недопустимый статус согласования');
    }
    if (!existing.id) {
      const latestReview = db.prepare(`
        SELECT status FROM expertReviews
        WHERE projectId = ?
        ORDER BY createdAt DESC, id DESC
        LIMIT 1
      `).get(record.projectId);
      if (latestReview?.status !== 'approved') {
        throw new Error('Некорректная запись: согласование доступно после положительной экспертной проверки');
      }
    }
  }
};

const findRecords = (db, table, searchParams) => {
  const fields = definitions[table].fields;
  const conditions = [];
  const parameters = [];

  for (const [key, value] of searchParams) {
    if (key.startsWith('_')) continue;
    if (key.endsWith('_like')) {
      const fieldName = key.slice(0, -5);
      if (!Object.hasOwn(fields, fieldName)) continue;
      conditions.push(`${quoteIdentifier(fieldName)} LIKE ?`);
      parameters.push(`%${value}%`);
      continue;
    }
    if (!Object.hasOwn(fields, key)) continue;
    conditions.push(`${quoteIdentifier(key)} = ?`);
    parameters.push(toDatabaseValue(value, fields[key], key));
  }

  const requestedSort = searchParams.get('_sort');
  const sortField = requestedSort && (requestedSort === 'id' || Object.hasOwn(fields, requestedSort))
    ? requestedSort
    : 'id';
  const order = searchParams.get('_order')?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(
    `SELECT * FROM ${quoteIdentifier(table)} ${whereClause} ORDER BY ${quoteIdentifier(sortField)} ${order}`,
  ).all(...parameters);
  return rows.map(row => fromDatabaseRow(table, row));
};

const authenticate = (db, request) => {
  const authorization = request.headers.authorization;
  const match = typeof authorization === 'string' && authorization.match(/^Bearer ([A-Za-z0-9_-]{40,})$/);
  if (!match) return null;

  const digest = tokenDigest(match[1]);
  const row = db.prepare(`
    SELECT users.*, authSessions.expiresAt
    FROM authSessions
    INNER JOIN users ON users.id = authSessions.userId
    WHERE authSessions.tokenHash = ?
  `).get(digest);
  if (!row) return null;
  if (row.expiresAt <= new Date().toISOString() || !row.isActive) {
    db.prepare('DELETE FROM authSessions WHERE tokenHash = ?').run(digest);
    return null;
  }
  return { ...row, tokenHash: digest };
};

const requireAuthentication = (db, request, response) => {
  const user = authenticate(db, request);
  if (!user) jsonResponse(response, 401, { error: 'Требуется вход в систему' });
  return user;
};

const requireAdmin = (user, response) => {
  if (user.role === 'admin') return true;
  jsonResponse(response, 403, { error: 'Недостаточно прав для этого действия' });
  return false;
};

const routeAuth = async (db, request, response, url) => {
  if (url.pathname === '/auth/status' && request.method === 'GET') {
    const userCount = db.prepare('SELECT count(*) AS count FROM users').get().count;
    jsonResponse(response, 200, { configured: userCount > 0 });
    return true;
  }

  if (url.pathname === '/auth/setup' && request.method === 'POST') {
    const body = await readJsonBody(request);
    validateCredentials(body, { includeDisplayName: true });
    const username = normalizeUsername(body.username);
    const passwordHash = hashPassword(body.password);
    const createFirstAdmin = db.transaction(() => {
      if (db.prepare('SELECT count(*) AS count FROM users').get().count > 0) return null;
      const createdAt = new Date().toISOString();
      const result = db.prepare(`
        INSERT INTO users (username, displayName, passwordHash, role, isActive, createdAt)
        VALUES (?, ?, ?, 'admin', 1, ?)
      `).run(username, body.displayName.trim(), passwordHash, createdAt);
      const token = createSession(db, Number(result.lastInsertRowid));
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
      return { token, user: safeUser(user) };
    }).immediate();
    if (!createFirstAdmin) {
      jsonResponse(response, 409, { error: 'Первый администратор уже создан' });
      return true;
    }
    jsonResponse(response, 201, createFirstAdmin);
    return true;
  }

  if (url.pathname === '/auth/login' && request.method === 'POST') {
    const body = await readJsonBody(request);
    if (typeof body.username !== 'string' || typeof body.password !== 'string' ||
      body.username.length > 64 || body.password.length > 256) {
      jsonResponse(response, 400, { error: 'Введите логин и пароль' });
      return true;
    }
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(normalizeUsername(body.username));
    const passwordHash = user?.passwordHash ?? hashPassword('invalid-login-placeholder');
    const passwordMatches = verifyPassword(body.password, passwordHash);
    if (!user || !passwordMatches || !user.isActive) {
      jsonResponse(response, 401, { error: 'Неверный логин или пароль' });
      return true;
    }
    db.prepare('DELETE FROM authSessions WHERE expiresAt <= ?').run(new Date().toISOString());
    const token = createSession(db, user.id);
    jsonResponse(response, 200, { token, user: safeUser(user) });
    return true;
  }

  return false;
};

const routeUsers = async (db, request, response, url, user) => {
  if (url.pathname !== '/users') return false;
  if (!requireAdmin(user, response)) return true;
  const userId = Number(url.searchParams.get('id'));

  if (request.method === 'GET' && !url.searchParams.has('id')) {
    const users = db.prepare(`
      SELECT id, username, displayName, role, isActive, createdAt
      FROM users ORDER BY displayName COLLATE NOCASE
    `).all();
    jsonResponse(response, 200, users.map(safeUser));
    return true;
  }

  if (request.method === 'POST' && !url.searchParams.has('id')) {
    const body = await readJsonBody(request);
    validateCredentials(body, { includeDisplayName: true });
    if (!USER_ROLES.has(body.role ?? 'user')) throw new Error('Неизвестная роль пользователя');
    const username = normalizeUsername(body.username);
    const createdAt = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO users (username, displayName, passwordHash, role, isActive, createdAt)
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(username, body.displayName.trim(), hashPassword(body.password), body.role ?? 'user', createdAt);
    const createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    jsonResponse(response, 201, safeUser(createdUser));
    return true;
  }

  if (request.method === 'PATCH' && url.searchParams.has('id')) {
    const body = await readJsonBody(request);
    if (!Number.isSafeInteger(userId) || userId < 1) throw new Error('Некорректный идентификатор пользователя');
    const allowed = new Set(['displayName', 'role', 'isActive', 'password']);
    const unknown = Object.keys(body).filter(key => !allowed.has(key));
    if (unknown.length) throw new Error(`Неизвестные поля: ${unknown.join(', ')}`);
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!existing) {
      jsonResponse(response, 404, { error: 'Пользователь не найден' });
      return true;
    }
    if (body.role !== undefined && !USER_ROLES.has(body.role)) throw new Error('Неизвестная роль пользователя');
    if (body.displayName !== undefined && (
      typeof body.displayName !== 'string' || !body.displayName.trim() || body.displayName.trim().length > 120
    )) throw new Error('Укажите имя пользователя длиной не более 120 символов');
    if (body.isActive !== undefined && typeof body.isActive !== 'boolean') throw new Error('Некорректный статус пользователя');
    if (body.password !== undefined && (
      typeof body.password !== 'string' || body.password.length < PASSWORD_MIN_LENGTH || body.password.length > 256
    )) throw new Error(`Пароль должен содержать от ${PASSWORD_MIN_LENGTH} до 256 символов`);

    const becomesInactiveAdmin = existing.role === 'admin' &&
      ((body.role !== undefined && body.role !== 'admin') || body.isActive === false);
    if (becomesInactiveAdmin) {
      if (existing.id === user.id) throw new Error('Нельзя изменить роль или отключить собственную учётную запись администратора');
      const activeAdmins = db.prepare("SELECT count(*) AS count FROM users WHERE role = 'admin' AND isActive = 1").get().count;
      if (activeAdmins <= 1) throw new Error('Нельзя отключить последнего активного администратора');
    }

    const updates = {};
    if (body.displayName !== undefined) updates.displayName = body.displayName.trim();
    if (body.role !== undefined) updates.role = body.role;
    if (body.isActive !== undefined) updates.isActive = Number(body.isActive);
    if (body.password !== undefined) updates.passwordHash = hashPassword(body.password);
    if (!Object.keys(updates).length) throw new Error('В запросе нет полей для обновления');
    db.prepare(`UPDATE users SET ${Object.keys(updates).map(key => `${quoteIdentifier(key)} = ?`).join(', ')} WHERE id = ?`)
      .run(...Object.values(updates), userId);
    if (updates.passwordHash) {
      db.prepare('DELETE FROM authSessions WHERE userId = ? AND tokenHash != ?')
        .run(userId, user.tokenHash);
    } else if (updates.isActive === 0) {
      db.prepare('DELETE FROM authSessions WHERE userId = ?').run(userId);
    }
    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    jsonResponse(response, 200, safeUser(updatedUser));
    return true;
  }

  jsonResponse(response, 405, { error: 'Method not allowed' });
  return true;
};

const createApiServer = db => http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/health') {
    jsonResponse(response, 200, { status: 'ok', database: 'sqlite' });
    return;
  }

  try {
    if (await routeAuth(db, request, response, url)) return;
    const user = requireAuthentication(db, request, response);
    if (!user) return;

    if (url.pathname === '/auth/me' && request.method === 'GET') {
      jsonResponse(response, 200, { user: safeUser(user) });
      return;
    }
    if (url.pathname === '/auth/profile' && request.method === 'PATCH') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new Error('Тело запроса должно быть JSON-объектом');
      }
      const allowed = new Set(['username', 'displayName', 'password']);
      const unknown = Object.keys(body).filter(key => !allowed.has(key));
      if (unknown.length) throw new Error(`Неизвестные поля: ${unknown.join(', ')}`);

      const updates = {};
      if (body.username !== undefined) {
        if (typeof body.username !== 'string' || body.username.trim().length < 3 || body.username.trim().length > 64) {
          throw new Error('Логин должен содержать от 3 до 64 символов');
        }
        updates.username = normalizeUsername(body.username);
      }
      if (body.displayName !== undefined) {
        if (typeof body.displayName !== 'string' || !body.displayName.trim() || body.displayName.trim().length > 120) {
          throw new Error('Укажите имя пользователя длиной не более 120 символов');
        }
        updates.displayName = body.displayName.trim();
      }
      if (body.password !== undefined) {
        if (typeof body.password !== 'string' || body.password.length < PASSWORD_MIN_LENGTH || body.password.length > 256) {
          throw new Error(`Пароль должен содержать от ${PASSWORD_MIN_LENGTH} до 256 символов`);
        }
        updates.passwordHash = hashPassword(body.password);
      }
      if (!Object.keys(updates).length) throw new Error('В запросе нет полей для обновления');

      db.prepare(`UPDATE users SET ${Object.keys(updates).map(key => `${quoteIdentifier(key)} = ?`).join(', ')} WHERE id = ?`)
        .run(...Object.values(updates), user.id);
      if (updates.passwordHash) {
        db.prepare('DELETE FROM authSessions WHERE userId = ? AND tokenHash != ?')
          .run(user.id, user.tokenHash);
      }
      const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      jsonResponse(response, 200, { user: safeUser(updatedUser) });
      return;
    }
    if (url.pathname === '/auth/logout' && request.method === 'POST') {
      db.prepare('DELETE FROM authSessions WHERE tokenHash = ?').run(user.tokenHash);
      response.writeHead(204);
      response.end();
      return;
    }
    if (await routeUsers(db, request, response, url, user)) return;

    const match = url.pathname.match(/^\/([^/]+)(?:\/([^/]+))?\/?$/);
    const table = match?.[1];
    const recordId = match?.[2];
    if (!table || !apiTableNames.includes(table)) {
      jsonResponse(response, 404, { error: 'API route not found' });
      return;
    }

    if (['employees', 'objectTypes', 'departments', 'taskStatuses'].includes(table) &&
      request.method !== 'GET' && !requireAdmin(user, response)) return;

    if (request.method === 'GET') {
      const records = findRecords(db, table, url.searchParams);
      if (recordId === undefined) {
        jsonResponse(response, 200, records);
        return;
      }
      const record = records.find(item => item.id === Number(recordId));
      if (!record) {
        jsonResponse(response, 404, { error: 'Record not found' });
        return;
      }
      jsonResponse(response, 200, record);
      return;
    }

    if (request.method === 'POST' && recordId === undefined) {
      const body = await readJsonBody(request);
      validateProperties(table, body);
      const values = normalizeRecord(table, body);
      validateRecordSemantics(db, table, values);
      const properties = Object.keys(values);
      const result = db.prepare(
        `INSERT INTO ${quoteIdentifier(table)} (${properties.map(quoteIdentifier).join(', ')}) VALUES (${properties.map(() => '?').join(', ')})`,
      ).run(...Object.values(values));
      const record = db.prepare(`SELECT * FROM ${quoteIdentifier(table)} WHERE id = ?`).get(result.lastInsertRowid);
      jsonResponse(response, 201, fromDatabaseRow(table, record));
      return;
    }

    if (request.method === 'PATCH' && recordId !== undefined) {
      const body = await readJsonBody(request);
      validateProperties(table, body);
      const values = normalizeRecord(table, body, { partial: true });
      if (!Object.keys(values).length) {
        jsonResponse(response, 400, { error: 'В запросе нет полей для обновления' });
        return;
      }
      const existing = db.prepare(`SELECT * FROM ${quoteIdentifier(table)} WHERE id = ?`).get(Number(recordId));
      if (!existing) {
        jsonResponse(response, 404, { error: 'Record not found' });
        return;
      }
      validateRecordSemantics(db, table, values, existing);
      const result = db.prepare(
        `UPDATE ${quoteIdentifier(table)} SET ${Object.keys(values).map(key => `${quoteIdentifier(key)} = ?`).join(', ')} WHERE id = ?`,
      ).run(...Object.values(values), Number(recordId));
      if (!result.changes) {
        jsonResponse(response, 404, { error: 'Record not found' });
        return;
      }
      const record = db.prepare(`SELECT * FROM ${quoteIdentifier(table)} WHERE id = ?`).get(Number(recordId));
      jsonResponse(response, 200, fromDatabaseRow(table, record));
      return;
    }

    if (request.method === 'DELETE' && recordId !== undefined) {
      const result = db.prepare(`DELETE FROM ${quoteIdentifier(table)} WHERE id = ?`).run(Number(recordId));
      if (!result.changes) {
        jsonResponse(response, 404, { error: 'Record not found' });
        return;
      }
      response.writeHead(204);
      response.end();
      return;
    }

    jsonResponse(response, 405, { error: 'Method not allowed' });
  } catch (error) {
    if (error.code?.startsWith('SQLITE_CONSTRAINT')) {
      jsonResponse(response, 409, { error: 'Операция нарушает ограничения базы данных или логин уже занят' });
      return;
    }
    if (error.message.startsWith('Поле "') || error.message.startsWith('Неизвестные поля:') ||
      error.message.startsWith('Тело запроса') || error.message.startsWith('Некорректный JSON') ||
      error.message.startsWith('Размер запроса') || error.message.startsWith('В запросе нет полей') ||
      error.message.startsWith('Логин ') || error.message.startsWith('Пароль ') ||
      error.message.startsWith('Укажите имя') || error.message.startsWith('Неизвестная роль') ||
      error.message.startsWith('Некорректный статус') || error.message.startsWith('Нельзя изменить') ||
      error.message.startsWith('Нельзя отключить') || error.message.startsWith('Некорректный идентификатор') ||
      error.message.startsWith('Некорректная запись:')) {
      jsonResponse(response, 400, { error: error.message });
      return;
    }
    console.error('SQLite API request failed:', error);
    jsonResponse(response, 500, { error: 'Внутренняя ошибка сервера' });
  }
});

module.exports = {
  createApiServer,
  hashPassword,
  verifyPassword,
};

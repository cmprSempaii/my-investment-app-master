const { createApiServer } = require('./server');
const { createDatabase } = require('./database');

const port = Number(process.env.API_PORT || 4000);
const db = createDatabase();
const server = createApiServer(db);

server.listen(port, '127.0.0.1', () => {
  console.info(`SQLite API listening on http://127.0.0.1:${port}`);
  console.info(`Database: ${process.env.DATABASE_PATH || 'data/investment.sqlite'}`);
});

const shutdown = () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

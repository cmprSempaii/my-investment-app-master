const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const sourceRoot = path.resolve(__dirname, '..', 'src', 'utils');
const moduleCache = new Map();

const loadTypeScriptModule = filePath => {
  if (moduleCache.has(filePath)) return moduleCache.get(filePath).exports;
  const module = { exports: {} };
  moduleCache.set(filePath, module);
  const source = fs.readFileSync(filePath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const moduleRequire = dependency => dependency === './helpers'
    ? loadTypeScriptModule(path.join(sourceRoot, 'helpers.ts'))
    : require(dependency);
  new Function('exports', 'require', 'module', outputText)(module.exports, moduleRequire, module);
  return module.exports;
};

const {
  aggregateAssetBalances,
  aggregateCashOutflows,
  buildAssetBalanceRows,
  buildCashOutflowRows,
} = loadTypeScriptModule(path.join(sourceRoot, 'financialReports.ts'));
const {
  calculateAmortizationSchedule,
  calculateIRR,
  calculateNPV,
  calculatePlannedAmortization,
  calculateROI,
} = loadTypeScriptModule(path.join(sourceRoot, 'helpers.ts'));

test('calculates investment metrics and straight-line amortization', () => {
  assert.equal(calculateROI(1000, 600, 2, 100), 0.3);
  assert.ok(Math.abs(calculateNPV(1000, 10, 600, 2, 100) - 123.96694214876) < 1e-8);

  const irr = calculateIRR(1000, 600, 2, 100);
  assert.ok(irr !== null && irr > 0);
  assert.ok(Math.abs(calculateNPV(1000, irr * 100, 600, 2, 100)) < 1e-5);

  assert.deepEqual(calculateAmortizationSchedule(1000, 100, 3), [
    { year: 1, openingValue: 1000, depreciation: 300, closingValue: 700 },
    { year: 2, openingValue: 700, depreciation: 300, closingValue: 400 },
    { year: 3, openingValue: 400, depreciation: 300, closingValue: 100 },
  ]);
  assert.equal(calculatePlannedAmortization(1000, 100, 3), 300);
  assert.equal(calculateROI(0, 600, 2), null);
  assert.equal(calculateNPV(1000, -100, 600, 2), null);
  assert.equal(calculateIRR(1000, -100, 2), null);
  assert.deepEqual(calculateAmortizationSchedule(1000, 1001, 3), []);
});

test('aggregates integrated budgets, procurement and asset balances at each reporting level', () => {
  const projects = [
    { id: 1, name: 'Plant upgrade', plannedStart: '2026-01-01', usefulLifeYears: 2, initialInvestment: 1400, salvageValue: 100 },
    { id: 2, name: 'Office upgrade', plannedStart: '2025-01-01', usefulLifeYears: 1, initialInvestment: 500, salvageValue: 0 },
  ];
  const departments = [
    { id: 1, name: 'Workshop A' },
    { id: 2, name: 'Workshop B' },
  ];
  const objects = [
    {
      id: 11, name: 'Press', projectId: 1, departmentId: 1, plannedTotalCost: 1000,
      plannedStart: '2026-01-01', usefulLifeYears: 2, salvageValue: 100, isArchived: false,
    },
    {
      id: 12, name: 'Conveyor', projectId: 1, departmentId: 2, plannedTotalCost: 400,
      plannedStart: '2027-01-01', usefulLifeYears: null, salvageValue: 0, isArchived: false,
    },
    {
      id: 13, name: 'Archived asset', projectId: 1, departmentId: 1, plannedTotalCost: 200,
      plannedStart: '2026-01-01', usefulLifeYears: 2, salvageValue: 0, isArchived: true,
    },
  ];
  const budgets = [
    { id: 1, projectId: 1, objectId: 11, article: 'Installation', plannedDate: '2026-05-01', amount: 200, description: '' },
    { id: 2, projectId: 1, objectId: null, article: 'Consulting', plannedDate: '2026-05-01', amount: 50, description: '' },
  ];
  const procurement = [{
    id: 1, projectId: 1, objectId: 11, itemName: 'Steel', category: 'material',
    quantity: 2, unit: 't', unitPrice: 100, plannedDate: '2027-03-01', supplier: null, description: '',
  }];

  const outflows = buildCashOutflowRows(projects, objects, departments, budgets, procurement);
  assert.equal(outflows.reduce((sum, row) => sum + row.amount, 0), 450);
  assert.equal(outflows.find(row => row.article === 'Steel').departmentName, 'Workshop A');
  assert.equal(aggregateCashOutflows(outflows, 'enterprise').length, 3);
  assert.equal(
    aggregateCashOutflows(outflows, 'department')
      .filter(row => row.departmentName === 'Workshop A')
      .reduce((sum, row) => sum + row.amount, 0),
    400,
  );
  assert.equal(
    aggregateCashOutflows(outflows, 'object')
      .filter(row => row.objectName === 'Press')
      .reduce((sum, row) => sum + row.amount, 0),
    400,
  );

  const assetRows = buildAssetBalanceRows(projects, objects, departments);
  assert.equal(assetRows.some(row => row.objectName === 'Archived asset'), false);
  assert.equal(assetRows.find(row => row.objectName === 'Press' && row.year === 2027).closingValue, 100);
  assert.equal(assetRows.find(row => row.objectName === 'Conveyor' && row.year === 2028).closingValue, 0);
  assert.equal(assetRows.find(row => row.objectName === 'Инвестиции проекта').year, 2025);
  const enterprise2027 = aggregateAssetBalances(assetRows, 'enterprise').find(row => row.year === 2027);
  assert.equal(enterprise2027.openingValue, 950);
  assert.equal(enterprise2027.depreciation, 650);
  assert.equal(enterprise2027.closingValue, 300);
  assert.equal(aggregateAssetBalances(assetRows, 'department').some(row => row.departmentName === 'Workshop B'), true);
  assert.equal(aggregateAssetBalances(assetRows, 'object').some(row => row.objectName === 'Conveyor'), true);
});

export const formatCurrency = (value?: number | null) => {
  if (value === undefined || value === null || Number.isNaN(value)) return '-';
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value);
};

export const formatPercent = (value?: number | null) => {
  if (value === undefined || value === null || Number.isNaN(value)) return '-';
  return `${(value * 100).toFixed(2)}%`;
};

const buildCashFlows = (annualCashFlow: number, years: number, salvageValue = 0) => {
  if (!Number.isInteger(years) || years <= 0 || !Number.isFinite(annualCashFlow) || !Number.isFinite(salvageValue)) return [];
  return Array.from({ length: years }, (_, index) => (index === years - 1 ? annualCashFlow + salvageValue : annualCashFlow));
};

const isValidInvestment = (initialInvestment: number, years: number, salvageValue: number) =>
  Number.isFinite(initialInvestment) &&
  initialInvestment > 0 &&
  Number.isInteger(years) &&
  years > 0 &&
  Number.isFinite(salvageValue) &&
  salvageValue >= 0;

export const calculateROI = (
  initialInvestment: number,
  annualCashFlow: number,
  usefulLifeYears: number,
  salvageValue = 0,
) => {
  if (!isValidInvestment(initialInvestment, usefulLifeYears, salvageValue) || !Number.isFinite(annualCashFlow)) return null;
  const totalIncome = annualCashFlow * usefulLifeYears + salvageValue;
  return (totalIncome - initialInvestment) / initialInvestment;
};

export const calculateNPV = (
  initialInvestment: number,
  discountRate: number,
  annualCashFlow: number,
  usefulLifeYears: number,
  salvageValue = 0,
) => {
  if (
    !isValidInvestment(initialInvestment, usefulLifeYears, salvageValue) ||
    !Number.isFinite(annualCashFlow) ||
    !Number.isFinite(discountRate) ||
    discountRate <= -100
  ) return null;
  const rate = discountRate / 100;
  const cashFlows = buildCashFlows(annualCashFlow, usefulLifeYears, salvageValue);
  const presentValue = cashFlows.reduce((sum, cash, index) => sum + cash / Math.pow(1 + rate, index + 1), 0);
  return presentValue - initialInvestment;
};

export const calculateIRR = (
  initialInvestment: number,
  annualCashFlow: number,
  usefulLifeYears: number,
  salvageValue = 0,
) => {
  if (
    !isValidInvestment(initialInvestment, usefulLifeYears, salvageValue) ||
    !Number.isFinite(annualCashFlow)
  ) return null;
  const cashFlows = buildCashFlows(annualCashFlow, usefulLifeYears, salvageValue);
  const npv = (rate: number) => cashFlows.reduce((sum, cash, index) => sum + cash / Math.pow(1 + rate, index + 1), -initialInvestment);

  let low = -0.9999;
  let high = 1;
  let npvLow = npv(low);
  let npvHigh = npv(high);

  while (npvLow * npvHigh > 0 && high < 1_000_000) {
    high *= 2;
    npvHigh = npv(high);
  }
  if (!Number.isFinite(npvLow) || !Number.isFinite(npvHigh) || npvLow * npvHigh > 0) return null;

  for (let i = 0; i < 100; i += 1) {
    const mid = (low + high) / 2;
    const npvMid = npv(mid);
    if (Math.abs(npvMid) < 1e-6) return mid;
    if (npvLow * npvMid <= 0) {
      high = mid;
      npvHigh = npvMid;
    } else {
      low = mid;
      npvLow = npvMid;
    }
  }

  return (low + high) / 2;
};

export interface AmortizationPeriod {
  year: number;
  openingValue: number;
  depreciation: number;
  closingValue: number;
}

export const calculateAmortizationSchedule = (
  initialInvestment: number,
  salvageValue: number,
  usefulLifeYears: number,
): AmortizationPeriod[] => {
  if (
    !Number.isFinite(initialInvestment) ||
    initialInvestment <= 0 ||
    !Number.isFinite(salvageValue) ||
    salvageValue < 0 ||
    salvageValue > initialInvestment ||
    !Number.isInteger(usefulLifeYears) ||
    usefulLifeYears <= 0
  ) return [];

  const annualDepreciation = (initialInvestment - salvageValue) / usefulLifeYears;
  let openingValue = initialInvestment;

  return Array.from({ length: usefulLifeYears }, (_, index) => {
    const depreciation = index === usefulLifeYears - 1
      ? openingValue - salvageValue
      : Math.min(annualDepreciation, openingValue - salvageValue);
    const closingValue = Math.max(salvageValue, openingValue - depreciation);
    const period = {
      year: index + 1,
      openingValue: Math.round(openingValue * 100) / 100,
      depreciation: Math.round(depreciation * 100) / 100,
      closingValue: Math.round(closingValue * 100) / 100,
    };
    openingValue = period.closingValue;
    return period;
  });
};

export const calculatePlannedAmortization = (
  initialInvestment: number,
  salvageValue: number,
  usefulLifeYears: number,
) => {
  const schedule = calculateAmortizationSchedule(initialInvestment, salvageValue || 0, usefulLifeYears);
  return schedule.length ? schedule[0].depreciation : null;
};

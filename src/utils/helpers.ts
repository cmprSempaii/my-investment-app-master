export const formatCurrency = (value?: number | null) => {
  if (value === undefined || value === null || Number.isNaN(value)) return '-';
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value);
};

export const formatPercent = (value?: number | null) => {
  if (value === undefined || value === null || Number.isNaN(value)) return '-';
  return `${(value * 100).toFixed(2)}%`;
};

const buildCashFlows = (annualCashFlow: number, years: number, salvageValue = 0) => {
  if (years <= 0 || annualCashFlow === undefined || annualCashFlow === null) return [];
  return Array.from({ length: years }, (_, index) => (index === years - 1 ? annualCashFlow + salvageValue : annualCashFlow));
};

export const calculateROI = (
  initialInvestment: number,
  annualCashFlow: number,
  usefulLifeYears: number,
  salvageValue = 0,
) => {
  if (!initialInvestment || !usefulLifeYears || annualCashFlow === undefined || annualCashFlow === null) return null;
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
  if (!initialInvestment || !usefulLifeYears || annualCashFlow === undefined || annualCashFlow === null) return null;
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
  if (!initialInvestment || !usefulLifeYears || annualCashFlow === undefined || annualCashFlow === null) return null;
  const cashFlows = buildCashFlows(annualCashFlow, usefulLifeYears, salvageValue);
  const npv = (rate: number) => cashFlows.reduce((sum, cash, index) => sum + cash / Math.pow(1 + rate, index + 1), -initialInvestment);

  let low = -0.9999;
  let high = 1.0;
  let npvLow = npv(low);
  let npvHigh = npv(high);

  if (npvLow * npvHigh > 0) {
    high = 10;
    npvHigh = npv(high);
    if (npvLow * npvHigh > 0) return null;
  }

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

export const calculatePlannedAmortization = (
  initialInvestment: number,
  salvageValue: number,
  usefulLifeYears: number,
) => {
  if (!initialInvestment || !usefulLifeYears) return null;
  return (initialInvestment - (salvageValue || 0)) / usefulLifeYears;
};

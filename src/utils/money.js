// Display rate. The server charges the same rate in create_paystack_order.
export const USD_TO_GHS_RATE = 11.34;

// Whole cents and pesewas, rounded half up with GHS 1 as the smallest payment, exactly as the server
// charges. Multiplying the dollar float directly showed some totals one pesewa low.
export function ghsMinor(usdAmount) {
  const cents = Math.round(Number(usdAmount || 0) * 100);
  return cents <= 0 ? 0 : Math.max(100, Math.floor((cents * 1134 + 50) / 100));
}

export function formatGhs(usdAmount) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
    minimumFractionDigits: 2,
  }).format(ghsMinor(usdAmount) / 100);
}

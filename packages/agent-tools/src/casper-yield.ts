import {
  fetchAuctionMetrics,
  fetchRatesSummary,
  fetchTopValidators,
} from "@immortal/opportunity-engine";

export async function getAuctionMetrics() {
  const metrics = await fetchAuctionMetrics();
  if (!metrics) {
    return { error: "Auction metrics unavailable — set CASPER_CLOUD_API_KEY on worker" };
  }
  return metrics;
}

export async function getValidators(limit = 5) {
  const validators = await fetchTopValidators(limit);
  if (validators.length === 0) {
    return { error: "Validators unavailable — set CASPER_CLOUD_API_KEY on worker" };
  }
  return { count: validators.length, validators };
}

export async function getIndexedRatesSummary() {
  const summary = await fetchRatesSummary();
  if (!summary) {
    return { error: "Rates unavailable — set CASPER_CLOUD_API_KEY on worker" };
  }
  return summary;
}

export { fetchAuctionMetrics, fetchTopValidators, fetchRatesSummary };

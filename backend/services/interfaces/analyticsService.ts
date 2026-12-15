import {
  ContactClickPointDTO,
  FarmContactClicksDTO,
  SiteTrafficDTO,
  TrafficGranularity,
} from '@/types';

interface IAnalyticsService {
  /**
   * Record a click on a farm's "Contact Farm" button.
   * Repeat clicks from the same visitor session on the same farm within the
   * duplicate window are ignored so the counts are not inflated.
   * @param farmId id of the farm whose contact button was clicked
   * @param sessionId opaque per-visitor session id (set as a cookie by the frontend)
   * @returns true if the click was counted, false if it was ignored
   */
  trackContactClick(farmId: string, sessionId: string): Promise<boolean>;

  /**
   * Count contact clicks per farm, highest first. Farms with no clicks are left out.
   * @param from ISO timestamp, inclusive lower bound (omit for all time)
   * @param to ISO timestamp, exclusive upper bound (omit for now)
   */
  getContactClicksByFarm(from?: string, to?: string): Promise<FarmContactClicksDTO[]>;

  /**
   * Contact clicks over time, one zero-filled point per hour/day/week/month bucket,
   * with buckets following the calendar in `timeZone` (IANA name, default UTC).
   * @param from ISO timestamp; omit for all time (the series then starts at the first click)
   * @param to ISO timestamp, exclusive upper bound
   */
  getContactClickSeries(
    from: string | undefined,
    to: string,
    granularity: TrafficGranularity,
    timeZone?: string
  ): Promise<ContactClickPointDTO[]>;

  /**
   * Site traffic from Vercel Web Analytics for the given range, with totals for the
   * equally long period before it (for change badges) and a time series bucketed by
   * `granularity`. Returns `configured: false` when the Vercel API credentials are not set.
   */
  getSiteTraffic(
    from: string,
    to: string,
    granularity?: TrafficGranularity
  ): Promise<SiteTrafficDTO>;
}

export default IAnalyticsService;

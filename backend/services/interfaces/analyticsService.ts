import {
  ContactClickPointDTO,
  FarmContactClicksDTO,
  SiteTrafficDTO,
  TrafficGranularity,
} from '@/types';

interface IAnalyticsService {
  /**
   * Record a click on a farm's "Contact Farm" button, ignoring repeats within the duplicate window
   * @param farmId farm's id
   * @param sessionId visitor's session id
   * @returns true if the click was counted, false if it was ignored
   */
  trackContactClick(farmId: string, sessionId: string): Promise<boolean>;

  /**
   * Count contact clicks per farm, highest first
   * @param from inclusive ISO start (omit for all time)
   * @param to exclusive ISO end (omit for now)
   */
  getContactClicksByFarm(from?: string, to?: string): Promise<FarmContactClicksDTO[]>;

  /**
   * Contact clicks over time, zero-filled per bucket
   * @param from inclusive ISO start (omit to start at the first click)
   * @param to exclusive ISO end
   * @param timeZone IANA time zone for buckets, default UTC
   */
  getContactClickSeries(
    from: string | undefined,
    to: string,
    granularity: TrafficGranularity,
    timeZone?: string
  ): Promise<ContactClickPointDTO[]>;

  /**
   * Site traffic from Vercel Web Analytics, with totals for the previous period
   * @returns configured: false when the Vercel credentials are not set
   */
  getSiteTraffic(
    from: string,
    to: string,
    granularity?: TrafficGranularity
  ): Promise<SiteTrafficDTO>;
}

export default IAnalyticsService;

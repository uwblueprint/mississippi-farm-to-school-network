import { AuthContext, GraphQLContext } from '@/middlewares/auth';
import AnalyticsService from '@/services/implementations/analyticsService';
import IAnalyticsService from '@/services/interfaces/analyticsService';
import {
  ContactClickPointDTO,
  FarmContactClicksDTO,
  Role,
  SiteTrafficDTO,
  TrafficGranularity,
} from '@/types';
import authHelper from '@/utilities/authHelpers';
import { RateLimiter } from '@/utilities/rateLimiter';
import { getTrackedClientIp } from '@/utilities/trackingRequest';

/** Contact clicks counted per visitor IP in each window; the rest are ignored. */
export const CONTACT_CLICK_LIMIT = 20;
export const CONTACT_CLICK_LIMIT_WINDOW_MS = 60_000;

const analyticsService: IAnalyticsService = new AnalyticsService();
const contactClickLimiter = new RateLimiter(CONTACT_CLICK_LIMIT, CONTACT_CLICK_LIMIT_WINDOW_MS);

const analyticsResolvers = {
  Query: {
    contactClicksByFarm: async (
      _parent: undefined,
      { from, to }: { from: string; to: string },
      context: AuthContext
    ): Promise<FarmContactClicksDTO[]> => {
      await authHelper.requireRole(context, [Role.ADMIN]);
      return analyticsService.getContactClicksByFarm(from, to);
    },
    contactClickSeries: async (
      _parent: undefined,
      {
        from,
        to,
        granularity,
        timeZone,
      }: {
        from: string;
        to: string;
        granularity: TrafficGranularity;
        timeZone?: string | null;
      },
      context: AuthContext
    ): Promise<ContactClickPointDTO[]> => {
      await authHelper.requireRole(context, [Role.ADMIN]);
      return analyticsService.getContactClickSeries(from, to, granularity, timeZone ?? undefined);
    },
    siteTraffic: async (
      _parent: undefined,
      { from, to, granularity }: { from: string; to: string; granularity: TrafficGranularity },
      context: AuthContext
    ): Promise<SiteTrafficDTO> => {
      await authHelper.requireRole(context, [Role.ADMIN]);
      return analyticsService.getSiteTraffic(from, to, granularity);
    },
  },
  Mutation: {
    trackContactClick: async (
      _parent: undefined,
      { farmId, sessionId }: { farmId: string; sessionId: string },
      context: GraphQLContext
    ): Promise<boolean> => {
      // Sessions are easy to reset, so also limit by IP before touching Firestore.
      if (!contactClickLimiter.allow(getTrackedClientIp(context.req))) return false;
      return analyticsService.trackContactClick(farmId, sessionId);
    },
  },
};

export default analyticsResolvers;

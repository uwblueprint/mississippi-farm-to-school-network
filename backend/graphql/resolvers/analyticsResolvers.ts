import { AuthContext } from '@/middlewares/auth';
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

const analyticsService: IAnalyticsService = new AnalyticsService();

const analyticsResolvers = {
  Query: {
    contactClicksByFarm: async (
      _parent: undefined,
      { from, to }: { from?: string | null; to?: string | null },
      context: AuthContext
    ): Promise<FarmContactClicksDTO[]> => {
      await authHelper.requireRole(context, [Role.ADMIN]);
      return analyticsService.getContactClicksByFarm(from ?? undefined, to ?? undefined);
    },
    contactClickSeries: async (
      _parent: undefined,
      {
        from,
        to,
        granularity,
        timeZone,
      }: {
        from?: string | null;
        to: string;
        granularity: TrafficGranularity;
        timeZone?: string | null;
      },
      context: AuthContext
    ): Promise<ContactClickPointDTO[]> => {
      await authHelper.requireRole(context, [Role.ADMIN]);
      return analyticsService.getContactClickSeries(
        from ?? undefined,
        to,
        granularity,
        timeZone ?? undefined
      );
    },
    siteTraffic: async (
      _parent: undefined,
      {
        from,
        to,
        granularity,
      }: { from: string; to: string; granularity?: TrafficGranularity | null },
      context: AuthContext
    ): Promise<SiteTrafficDTO> => {
      await authHelper.requireRole(context, [Role.ADMIN]);
      return analyticsService.getSiteTraffic(from, to, granularity ?? undefined);
    },
  },
  Mutation: {
    // Public on purpose: anonymous map visitors click the contact button. The service
    // only counts approved, visible farms and drops repeat clicks per session.
    trackContactClick: async (
      _parent: undefined,
      { farmId, sessionId }: { farmId: string; sessionId: string }
    ): Promise<boolean> => analyticsService.trackContactClick(farmId, sessionId),
  },
};

export default analyticsResolvers;

import { gql } from 'apollo-server';

const analyticsType = gql`
  type Query {
    "Contact-button clicks per farm, most clicked first. Admin only."
    contactClicksByFarm(from: String, to: String): [FarmContactClicksDTO!]!
    "Contact-button clicks over time, zero-filled per bucket. Admin only."
    contactClickSeries(
      from: String
      to: String!
      granularity: TrafficGranularity!
      "IANA time zone the buckets follow, e.g. America/Toronto. Defaults to UTC."
      timeZone: String
    ): [ContactClickPointDTO!]!
    "Site traffic from Vercel Web Analytics. Admin only."
    siteTraffic(from: String!, to: String!, granularity: TrafficGranularity): SiteTrafficDTO!
  }

  type Mutation {
    "Public: records a click on a farm's Contact Farm button. Returns false for an ignored repeat."
    trackContactClick(farmId: ID!, sessionId: String!): Boolean!
  }

  enum TrafficGranularity {
    hour
    day
    week
    month
  }

  type FarmContactClicksDTO {
    farmId: ID!
    farmName: String!
    clicks: Int!
  }

  type ContactClickPointDTO {
    date: String!
    clicks: Int!
  }

  type TrafficCountDTO {
    label: String!
    pageViews: Int!
    visitors: Int!
  }

  type TrafficPointDTO {
    date: String!
    pageViews: Int!
    visitors: Int!
  }

  type SiteTrafficDTO {
    configured: Boolean!
    visitors: Int!
    pageViews: Int!
    previousVisitors: Int
    previousPageViews: Int
    dataSince: String!
    granularity: TrafficGranularity!
    visitorsOverTime: [TrafficPointDTO!]!
    topPages: [TrafficCountDTO!]!
    topRoutes: [TrafficCountDTO!]!
    topReferrers: [TrafficCountDTO!]!
    topCountries: [TrafficCountDTO!]!
    topDevices: [TrafficCountDTO!]!
    topBrowsers: [TrafficCountDTO!]!
    topOperatingSystems: [TrafficCountDTO!]!
  }
`;

export default analyticsType;

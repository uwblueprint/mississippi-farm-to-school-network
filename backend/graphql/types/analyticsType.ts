import { gql } from 'apollo-server';

const analyticsType = gql`
  type Query {
    "Contact clicks per farm, most clicked first. Admin only."
    contactClicksByFarm(from: String, to: String): [FarmContactClicksDTO!]!
    "Contact clicks over time. Admin only."
    contactClickSeries(
      from: String
      to: String!
      granularity: TrafficGranularity!
      "IANA time zone for buckets. Defaults to UTC."
      timeZone: String
    ): [ContactClickPointDTO!]!
    "Site traffic from Vercel Web Analytics. Admin only."
    siteTraffic(from: String!, to: String!, granularity: TrafficGranularity): SiteTrafficDTO!
  }

  type Mutation {
    "Records a Contact Farm click. Returns false for an ignored repeat."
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

import { gql } from 'apollo-server';

const analyticsType = gql`
  type Query {
    "Contact clicks per farm, most clicked first. Admin only."
    contactClicksByFarm(from: String!, to: String!): [FarmContactClicksDTO!]!
    "Contact clicks over time. Admin only."
    contactClickSeries(
      from: String!
      to: String!
      granularity: TrafficGranularity!
      "IANA time zone for buckets. Defaults to UTC."
      timeZone: String
    ): [ContactClickPointDTO!]!
    "Site traffic from Vercel Web Analytics. Admin only."
    siteTraffic(from: String!, to: String!, granularity: TrafficGranularity!): SiteTrafficDTO!
    "Map survey answers per option, in the order asked, zeros included. Admin only."
    visitorSurveyTotals(from: String!, to: String!): [VisitorSurveyCountDTO!]!
  }

  type Mutation {
    "Records a Contact Farm click. Returns false for an ignored repeat."
    trackContactClick(farmId: ID!, sessionId: String!): Boolean!
    "Records an answer to the map survey. Returns false when ignored by the rate limit."
    submitVisitorSurvey(answer: VisitorSurveyAnswer!): Boolean!
  }

  enum VisitorSurveyAnswer {
    EDUCATOR
    FARMER
    CHILD_NUTRITION_PROFESSIONAL
    COMMUNITY_PARTNER
    EARLY_CHILDCARE_PROFESSIONAL
    OTHER
  }

  type VisitorSurveyCountDTO {
    answer: VisitorSurveyAnswer!
    responses: Int!
  }

  enum TrafficGranularity {
    hour
    day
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

import type { Config } from 'apollo-server';

import logger from '@/utilities/logger';

type ApolloPlugin = NonNullable<Config['plugins']>[number];

const log = logger(__filename);

export const requestTimingPlugin: ApolloPlugin = {
  async requestDidStart() {
    const start = process.hrtime.bigint();
    return {
      async willSendResponse({ operationName, errors }) {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        const status = errors?.length ? 'error' : 'ok';
        log.info(`op=${operationName ?? 'anonymous'} ms=${ms.toFixed(1)} status=${status}`);
      },
    };
  },
};

import { test } from './support/test.js';
import { zoneSpaceTests } from './support/zone-space.js';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

zoneSpaceTests({ scrollbarsTakeRoom: true });

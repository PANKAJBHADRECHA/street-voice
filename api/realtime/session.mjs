import { createPreviewRealtimeHandler } from '../../realtime-server.mjs';

export default { fetch: createPreviewRealtimeHandler('/api/realtime/session') };

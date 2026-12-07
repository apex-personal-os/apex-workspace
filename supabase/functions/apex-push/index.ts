import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const origin = 'https://apex-personal-os.github.io';
const url = Deno.env.get('SUPABASE_URL')!;
const publishable = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const hosts = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com',
  'notify.windows.com', 'wns2-par02p.notify.windows.com']);
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

Deno.serve(async (request) => {
  if (request.headers.get('Origin') !== origin) return json({ error: 'Origin not permitted' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const authorization = request.headers.get('Authorization') || '';
    if (!authorization.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const client = createClient(url, publishable, { global: { headers: { Authorization: authorization } } });
    const [account, allowed] = await Promise.all([client.auth.getUser(authorization.slice(7)), client.rpc('apex_workspace_can_access')]);
    const owner = account.data.user?.id;
    if (!owner || allowed.data !== true) return json({ error: 'Workspace access required' }, 403);
    const publicKey = Deno.env.get('APEX_VAPID_PUBLIC_KEY');
    const privateKey = Deno.env.get('APEX_VAPID_PRIVATE_KEY');
    const subject = Deno.env.get('APEX_VAPID_SUBJECT');
    if (!publicKey || !privateKey || !subject) return json({ error: 'Push is not configured' }, 503);
    const { endpoint } = await request.json();
    if (typeof endpoint !== 'string' || endpoint.length > 2048) return json({ error: 'Invalid device' }, 400);
    const destination = new URL(endpoint);
    if (destination.protocol !== 'https:' || destination.port || destination.username || destination.password ||
      destination.hash || !hosts.has(destination.hostname)) return json({ error: 'Unsupported push provider' }, 400);
    const { data, error } = await client.from('apex_workspace_push_devices')
      .select('subscription').eq('owner_id', owner).eq('endpoint', endpoint).single();
    if (error || data.subscription.endpoint !== endpoint) return json({ error: 'Device not found' }, 404);
    try {
      await webpush.sendNotification(data.subscription, JSON.stringify({
        title: 'APEX', body: 'Your device can receive APEX notifications.', tag: 'apex-test', path: '#/notifications',
      }), { TTL: 60, timeout: 8000, vapidDetails: { subject, publicKey, privateKey } });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await admin.from('apex_workspace_push_devices').delete().eq('owner_id', owner).eq('endpoint', endpoint);
        return json({ error: 'Device subscription expired' }, 410);
      }
      return json({ error: 'Push provider did not accept the message' }, 502);
    }
    return json({ accepted: true });
  } catch {
    return json({ error: 'Push could not be processed' }, 400);
  }
});

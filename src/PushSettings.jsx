import React, { useState } from 'react';
import { backend } from './backend';
const key = import.meta.env.VITE_APEX_VAPID_PUBLIC_KEY;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export default function PushSettings({ owner }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function operate(action) {
    setBusy(true);
    setStatus('');
    try {
      if (action === 'enable' && await Notification.requestPermission() !== 'granted') throw new Error('Enable notifications in your device settings.');
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw new Error('The APEX service worker is starting. Reopen APEX and try again.');
      let subscription = await registration.pushManager.getSubscription();
      const devices = backend.from('apex_workspace_push_devices');
      if (action === 'enable') {
        subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        const { error } = await devices.upsert({
          owner_id: owner, endpoint: subscription.endpoint, subscription: subscription.toJSON(), updated_at: new Date().toISOString(),
        });
        if (error) throw error;
        setStatus('Notifications enabled for this device.');
      } else if (!subscription) {
        setStatus('Enable notifications on this device first.');
      } else if (action === 'disable') {
        const { error } = await devices.delete().eq('endpoint', subscription.endpoint);
        if (error) throw error;
        await subscription.unsubscribe();
        setStatus('Notifications disabled for this device.');
      } else {
        const { error } = await backend.functions.invoke('apex-push', { body: { endpoint: subscription.endpoint } });
        if (error) throw error;
        setStatus('Test message accepted by the push provider.');
      }
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="card">
    <h2>Device notifications</h2>
    {key && supported() ? <div className="actions">
      <button disabled={busy} onClick={() => operate('enable')}>Enable on this device</button>
      <button disabled={busy} onClick={() => operate('test')}>Send test</button>
      <button disabled={busy} onClick={() => operate('disable')}>Disable</button>
    </div> : <p>{key ? 'Install APEX on a supported device to enable push.' : 'Push setup is pending.'}</p>}
    <p role="status">{status}</p>
  </section>;
}

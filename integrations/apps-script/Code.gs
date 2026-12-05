function installApexTrigger() {
  const config = apexConfig();
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== config.sender) throw new Error('Use the dedicated APEX sender account');
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pollApexEmail');
  if (triggers.length) return;
  ScriptApp.newTrigger('pollApexEmail').timeBased().everyMinutes(1).create();
}

function apexConfig() {
  const props = PropertiesService.getScriptProperties();
  const config = {
    endpoint: props.getProperty('APEX_ENDPOINT') || '',
    sender: (props.getProperty('APEX_SENDER') || '').toLowerCase(),
    recipient: (props.getProperty('APEX_RECIPIENT') || '').toLowerCase(),
    credential: props.getProperty('APEX_WORKER_TOKEN') || '',
  };
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/apex-email$/.test(config.endpoint) ||
      !config.credential || !config.sender || !config.recipient || config.sender === config.recipient) {
    throw new Error('Check the APEX sender, recipient, HTTPS endpoint and worker token in Script Properties');
  }
  return config;
}

function apexRequest(config, body) {
  const response = UrlFetchApp.fetch(config.endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + config.credential },
    payload: JSON.stringify(body),
    followRedirects: false,
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) throw new Error('APEX worker HTTP ' + response.getResponseCode());
  return JSON.parse(response.getContentText());
}

function pollApexEmail() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const config = apexConfig();
    if (Session.getEffectiveUser().getEmail().toLowerCase() !== config.sender) throw new Error('Unexpected APEX sender account');
    const available = MailApp.getRemainingDailyQuota();
    const { jobs } = apexRequest(config, { action: 'claim', count: Math.min(3, available), sender: config.sender });
    for (const job of jobs) {
      const envelope = { id: job.id, lease: job.lease, sender: config.sender };
      if (String(job.to).toLowerCase() !== config.recipient) {
        apexRequest(config, { ...envelope, action: 'reject' });
        continue;
      }
      const claim = apexRequest(config, { ...envelope, action: 'begin' });
      if (!claim.send) continue;
      let outcome = 'sent';
      try {
        MailApp.sendEmail({ to: config.recipient, subject: job.subject, body: job.body, htmlBody: job.htmlBody });
      } catch (_) {
        outcome = 'ambiguous';
      }
      // Expired jobs in the sending state require reconciliation if this call fails.
      apexRequest(config, { ...envelope, action: 'finish', outcome });
    }
  } finally {
    lock.releaseLock();
  }
}

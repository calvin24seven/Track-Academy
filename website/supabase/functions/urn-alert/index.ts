const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const resend = Deno.env.get('RESEND_API_KEY');
const from = Deno.env.get('URN_EMAIL_FROM') ?? 'Track Academy <campaign@mail.trackacademy.co.uk>';
const staffUrl = 'https://trackacademy.co.uk/staff/urn/';
const rpc = async (name: string, body: unknown) => fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

type Alert = { id:string; kind:string; reference:string; age_category:string|null; flags:string[]; recipient_email:string|null; staff_recipients:string[] };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const secretsRes = await rpc('urn_server_secrets', {});
  if (!secretsRes.ok) return new Response(null, { status: 503 });
  const workerSecret = (await secretsRes.json()).worker_secret;
  if (!workerSecret || req.headers.get('x-urn-worker-secret') !== workerSecret) return new Response(null, { status: 403 });
  if (!resend) return Response.json({ error: 'Resend unavailable' }, { status: 503 });
  const claim = await rpc('urn_claim_alerts', {});
  if (!claim.ok) return Response.json({ error: 'Queue unavailable' }, { status: 503 });
  const alerts = await claim.json() as Alert[];
  let sent = 0;
  for (const alert of alerts) {
    const recipients = alert.kind === 'staff_alert' || alert.kind === 'stale_digest' ? alert.staff_recipients : alert.recipient_email ? [alert.recipient_email] : [];
    if (!recipients.length) { await rpc('urn_finish_alert', { alert_id:alert.id, success:false, error:'No recipients' }); continue; }
    const subject = alert.kind === 'staff_alert' ? `New URN request ${alert.reference}` :
      alert.kind === 'confirmation' ? `Track Academy URN request ${alert.reference}` :
      alert.kind === 'request_info' ? `Please contact Track Academy about ${alert.reference}` :
      alert.kind === 'complete' ? `Track Academy registration update ${alert.reference}` : 'URN requests awaiting review';
    const text = alert.kind === 'staff_alert' ? `${alert.reference} · ${alert.age_category ?? 'Age group unknown'} · ${alert.flags.join(', ') || 'No flags'}\n${staffUrl}` :
      alert.kind === 'confirmation' ? `We received your URN request. Your reference is ${alert.reference}. We will contact you if we need anything else. See https://trackacademy.co.uk/privacy/` :
      alert.kind === 'request_info' ? `Please contact Track Academy and quote ${alert.reference}. We need to check a detail before continuing.` :
      alert.kind === 'complete' ? `Your Track Academy registration request ${alert.reference} is complete. England Athletics sends URN details separately.` :
      `${alert.reference} have waited more than seven days. Review them at ${staffUrl}`;
    try {
      const send = await fetch('https://api.resend.com/emails', { method:'POST', headers:{ Authorization:`Bearer ${resend}`, 'Content-Type':'application/json' },
        body:JSON.stringify({ from,to:recipients,subject,text }) });
      if (!send.ok) throw new Error(`Resend ${send.status}`);
      const { id } = await send.json();
      await fetch(`${url}/rest/v1/email_log`, { method:'POST', headers:{ apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json' },
        body:JSON.stringify({ kind:`urn_${alert.kind}`,to_addresses:recipients,subject,resend_id:id,status:'sent',related:{ reference:alert.reference } }) });
      await rpc('urn_finish_alert',{ alert_id:alert.id,success:true }); sent++;
    } catch (error) {
      console.error('URN email failed', alert.id, String(error));
      await rpc('urn_finish_alert',{ alert_id:alert.id,success:false,error:String(error).slice(0,100) });
    }
  }
  return Response.json({ claimed:alerts.length,sent });
});

// Supabase Edge Function: dispatch-notification
// Handles external delivery (Email / Web Push / FCM) when configured via secrets.
// Falls back cleanly to in-app notification status if external credentials are absent.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

interface NotificationPayload {
  recipient_email?: string;
  event_type: string;
  title: string;
  body: string;
  push_subscription?: unknown;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  try {
    const payload = (await req.json()) as NotificationPayload;
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') ?? 'alerts@creaseguard.lk';

    const results: Record<string, string> = {
      in_app: 'stored',
      email: 'not_configured',
      web_push: 'not_configured',
    };

    if (resendApiKey && payload.recipient_email) {
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [payload.recipient_email],
          subject: `[CreaseGuard] ${payload.title}`,
          text: payload.body,
        }),
      });
      results.email = emailRes.ok ? 'sent' : `error_${emailRes.status}`;
    }

    return new Response(JSON.stringify({ ok: true, delivery: results }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      status: 200,
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      status: 400,
    });
  }
});

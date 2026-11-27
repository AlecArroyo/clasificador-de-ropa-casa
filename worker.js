/**
 * Cloudflare Worker para servir la PWA estática (dist/) y hacer proxy seguro
 * de POST /api/decisions hacia Gemini Decisions API sin exponer GEMINI_API_KEY.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/decisions') {
      if (request.method !== 'POST') {
        return new Response('Method Not Allowed', { status: 405 });
      }

      const apiKey = env.GEMINI_API_KEY;
      if (!apiKey) {
        return Response.json(
          {
            error:
              'Falta configurar GEMINI_API_KEY en Cloudflare (Settings -> Variables and Secrets).',
          },
          { status: 500 }
        );
      }

      try {
        const body = await request.text();
        const upstream = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/decisions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body,
          }
        );

        return new Response(upstream.body, {
          status: upstream.status,
          headers: { 'Content-Type': 'application/json' },
        });
      } catch (error) {
        return Response.json(
          {
            error: 'Error al contactar Gemini Decisions API.',
            details: error instanceof Error ? error.message : String(error),
          },
          { status: 502 }
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};

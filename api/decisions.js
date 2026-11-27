/**
 * Vercel Serverless Function opcional para hacer proxy seguro hacia
 * Gemini Decisions API (gemini-decision-1) sin exponer GEMINI_API_KEY al navegador.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Falta configurar la variable de entorno GEMINI_API_KEY en el servidor.',
    });
  }

  try {
    const upstream = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/decisions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(req.body),
      }
    );

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json');
    return res.send(text);
  } catch (error) {
    return res.status(502).json({
      error: 'Error al contactar Gemini Decisions API.',
      details: error instanceof Error ? error.message : String(error),
    });
  }
}

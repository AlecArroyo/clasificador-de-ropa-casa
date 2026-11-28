/**
 * Cloudflare Worker para:
 * 1. Servir la PWA estática (dist/)
 * 2. Proxy seguro de POST /api/decisions hacia Gemini Decisions API
 * 3. CRUD del catálogo compartido (/api/catalog y /api/owners) sobre Cloudflare D1 (SQLite)
 */

function mapRowToItem(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    owner: row.owner,
    dataUrl: row.data_url,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    createdAt: row.created_at,
  };
}

async function handleOwnersRequest(request, env) {
  if (!env.DB) {
    return Response.json(
      { error: 'Base de datos D1 no configurada (binding DB).' },
      { status: 503 }
    );
  }

  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT id, name, created_at FROM owners ORDER BY id ASC'
    ).all();
    return Response.json({ owners: results || [] });
  }

  return new Response('Method Not Allowed', { status: 405 });
}

async function handleCatalogRequest(request, env, pathname) {
  if (!env.DB) {
    return Response.json(
      { error: 'Base de datos D1 no configurada (binding DB).' },
      { status: 503 }
    );
  }

  // GET /api/catalog -> lista todas las prendas con el nombre del propietario
  if (pathname === '/api/catalog' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT g.id, g.owner_id, o.name AS owner, g.data_url, g.byte_size, g.width, g.height, g.created_at
       FROM garments g
       INNER JOIN owners o ON o.id = g.owner_id
       ORDER BY g.created_at DESC`
    ).all();

    return Response.json({ items: (results || []).map(mapRowToItem) });
  }

  // POST /api/catalog -> guarda una prenda comprimida asociada al owner_id
  if (pathname === '/api/catalog' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'JSON inválido.' }, { status: 400 });
    }

    const { id, owner, dataUrl, byteSize, width, height, createdAt } = body || {};
    if (
      typeof id !== 'string' ||
      !id ||
      typeof owner !== 'string' ||
      !owner.trim() ||
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:image/')
    ) {
      return Response.json(
        { error: 'Datos de prenda inválidos (id, owner o dataUrl).' },
        { status: 400 }
      );
    }

    const ownerName = owner.trim();
    const ownerRow = await env.DB.prepare(
      'SELECT id, name FROM owners WHERE name = ?'
    )
      .bind(ownerName)
      .first();

    if (!ownerRow) {
      return Response.json(
        { error: `El propietario "${ownerName}" no existe en la tabla owners.` },
        { status: 400 }
      );
    }

    const item = {
      id,
      ownerId: ownerRow.id,
      owner: ownerRow.name,
      dataUrl,
      byteSize: Number(byteSize) || 0,
      width: Number(width) || 0,
      height: Number(height) || 0,
      createdAt: Number(createdAt) || Date.now(),
    };

    await env.DB.prepare(
      `INSERT OR REPLACE INTO garments (id, owner_id, data_url, byte_size, width, height, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        item.id,
        item.ownerId,
        item.dataUrl,
        item.byteSize,
        item.width,
        item.height,
        item.createdAt
      )
      .run();

    return Response.json({ item }, { status: 201 });
  }

  // DELETE /api/catalog/:id -> elimina una prenda por ID
  if (pathname.startsWith('/api/catalog/') && request.method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/catalog/'.length)).trim();
    if (!id) {
      return Response.json({ error: 'Falta el ID de la prenda.' }, { status: 400 });
    }

    await env.DB.prepare('DELETE FROM garments WHERE id = ?').bind(id).run();
    return Response.json({ deleted: true, id });
  }

  return new Response('Method Not Allowed', { status: 405 });
}

async function handleDecisionsRequest(request, env) {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/decisions') {
      return handleDecisionsRequest(request, env);
    }

    if (url.pathname === '/api/owners') {
      return handleOwnersRequest(request, env);
    }

    if (url.pathname === '/api/catalog' || url.pathname.startsWith('/api/catalog/')) {
      return handleCatalogRequest(request, env, url.pathname);
    }

    return env.ASSETS.fetch(request);
  },
};

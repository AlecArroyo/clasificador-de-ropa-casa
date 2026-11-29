/**
 * Cloudflare Worker:
 * 1. Proxy seguro hacia Gemini Decisions API (/api/decisions)
 * 2. API del catálogo compartido sobre Cloudflare D1 (/api/owners, /api/catalog)
 * 3. Entrega de archivos estáticos de la PWA (dist/)
 */

const GEMINI_DECISIONS_URL =
  'https://generativelanguage.googleapis.com/v1beta/decisions';

// ---------------------------------------------------------------------------
// Entrypoint & Router
// ---------------------------------------------------------------------------

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const { method } = request;

    // 1. Clasificación con Gemini Decisions API
    if (pathname === '/api/decisions') {
      return method === 'POST'
        ? handleDecisions(request, env)
        : methodNotAllowed();
    }

    // 2. Dueños / Propietarios (D1)
    if (pathname === '/api/owners') {
      if (method === 'GET') return listOwners(env);
      if (method === 'POST') return createOwner(request, env);
      return methodNotAllowed();
    }

    if (pathname.startsWith('/api/owners/')) {
      return method === 'DELETE'
        ? deleteOwner(pathname, env)
        : methodNotAllowed();
    }

    // 3. Catálogo de prendas (D1)
    if (pathname === '/api/catalog') {
      if (method === 'GET') return listCatalog(env);
      if (method === 'POST') return createCatalogItem(request, env);
      return methodNotAllowed();
    }

    if (pathname.startsWith('/api/catalog/')) {
      return method === 'DELETE'
        ? deleteCatalogItem(pathname, env)
        : methodNotAllowed();
    }

    // 4. Frontend estático (React + Tailwind)
    return env.ASSETS.fetch(request);
  },
};

// ---------------------------------------------------------------------------
// Gemini Decisions Proxy
// ---------------------------------------------------------------------------

async function handleDecisions(request, env) {
  if (!env.GEMINI_API_KEY) {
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
    const upstream = await fetch(GEMINI_DECISIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body,
    });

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

// ---------------------------------------------------------------------------
// Dueños / Propietarios (D1: tabla owners)
// ---------------------------------------------------------------------------

async function listOwners(env) {
  const dbError = requireDatabase(env);
  if (dbError) return dbError;

  const { results } = await env.DB.prepare(
    'SELECT id, name, created_at FROM owners ORDER BY id ASC'
  ).all();

  return Response.json({
    owners: (results || []).map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
    })),
  });
}

async function createOwner(request, env) {
  const dbError = requireDatabase(env);
  if (dbError) return dbError;

  const body = await parseJsonBody(request);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';

  if (!name || name.length > 40) {
    return Response.json(
      { error: 'Ingresa un nombre válido (1 a 40 caracteres).' },
      { status: 400 }
    );
  }

  const existing = await env.DB.prepare(
    'SELECT id, name, created_at FROM owners WHERE LOWER(name) = LOWER(?)'
  )
    .bind(name)
    .first();

  if (existing) {
    return Response.json(
      { error: `El dueño "${existing.name}" ya existe.` },
      { status: 409 }
    );
  }

  const createdAt = Date.now();
  const result = await env.DB.prepare(
    'INSERT INTO owners (name, created_at) VALUES (?, ?)'
  )
    .bind(name, createdAt)
    .run();

  const owner = {
    id: result?.meta?.last_row_id,
    name,
    createdAt,
  };

  return Response.json({ owner }, { status: 201 });
}

async function deleteOwner(pathname, env) {
  const dbError = requireDatabase(env);
  if (dbError) return dbError;

  const idParam = decodeURIComponent(pathname.slice('/api/owners/'.length)).trim();
  const ownerId = Number(idParam);
  if (!Number.isInteger(ownerId) || ownerId <= 0) {
    return Response.json({ error: 'ID de dueño inválido.' }, { status: 400 });
  }

  // Eliminar prendas asociadas primero para garantizar limpieza sin depender de PRAGMA foreign_keys
  await env.DB.prepare('DELETE FROM garments WHERE owner_id = ?')
    .bind(ownerId)
    .run();
  await env.DB.prepare('DELETE FROM owners WHERE id = ?').bind(ownerId).run();

  return Response.json({ deleted: true, id: ownerId });
}

// ---------------------------------------------------------------------------
// Catálogo de prendas (D1: tabla garments)
// ---------------------------------------------------------------------------

async function listCatalog(env) {
  const dbError = requireDatabase(env);
  if (dbError) return dbError;

  const { results } = await env.DB.prepare(
    `SELECT g.id, g.owner_id, o.name AS owner, g.data_url, g.byte_size, g.width, g.height, g.created_at
     FROM garments g
     INNER JOIN owners o ON o.id = g.owner_id
     ORDER BY g.created_at DESC`
  ).all();

  return Response.json({ items: (results || []).map(mapGarmentRow) });
}

async function createCatalogItem(request, env) {
  const dbError = requireDatabase(env);
  if (dbError) return dbError;

  const body = await parseJsonBody(request);
  if (!body) {
    return Response.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const { id, owner, dataUrl, byteSize, width, height, createdAt } = body;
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
    'SELECT id, name FROM owners WHERE LOWER(name) = LOWER(?)'
  )
    .bind(ownerName)
    .first();

  if (!ownerRow) {
    return Response.json(
      { error: `El dueño "${ownerName}" no existe en la tabla owners.` },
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

async function deleteCatalogItem(pathname, env) {
  const dbError = requireDatabase(env);
  if (dbError) return dbError;

  const id = decodeURIComponent(pathname.slice('/api/catalog/'.length)).trim();
  if (!id) {
    return Response.json({ error: 'Falta el ID de la prenda.' }, { status: 400 });
  }

  await env.DB.prepare('DELETE FROM garments WHERE id = ?').bind(id).run();
  return Response.json({ deleted: true, id });
}

// ---------------------------------------------------------------------------
// Helpers compartidos
// ---------------------------------------------------------------------------

function requireDatabase(env) {
  if (env.DB) return null;
  return Response.json(
    { error: 'Base de datos D1 no configurada (binding DB).' },
    { status: 503 }
  );
}

function methodNotAllowed() {
  return new Response('Method Not Allowed', { status: 405 });
}

async function parseJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function mapGarmentRow(row) {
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

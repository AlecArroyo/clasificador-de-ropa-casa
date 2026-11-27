# Clasificador de Ropa AR (Alec vs. Andhy)

Aplicación web progresiva (**PWA / Mobile-First**) en React + Vite + Tailwind CSS que usa la cámara en tiempo real y la **Gemini Decisions API (`gemini-decision-1`)** para identificar si una prenda pertenece a **Alec** o a **Andhy**, sin botones de captura manual.

## Características implementadas

- **Escaneo automático con máquina de estados (`MOVING` → `STABILIZING` → `ANALYZING` → `LOCKED`):**
  - Comparación ligera de fotogramas cada `200ms` sobre un `<canvas>` de `64x64px`.
  - Dispara el análisis automáticamente tras `700ms` de estabilidad.
  - **Bloqueo de parpadeo (0 llamadas redundantes):** una vez bloqueada la etiqueta en `LOCKED`, no vuelve a llamar a la API hasta detectar movimiento significativo hacia otra prenda.
- **Catálogo local en `IndexedDB` (`idb-keyval`):**
  - Pestañas `Todas` | `Alec` | `Andhy`, cuadrícula de 2 columnas y botón flotante `+ Agregar Prenda` (cámara o galería).
  - Compresión automática en cliente a máx. `512x512px`, JPEG calidad `0.7` garantizando `<= 150 KB` por imagen.
- **Integración con Gemini Decisions API (`gemini-decision-1`):**
  - Envía pares multimodales etiquetados (`Referencia de Alec`, `Referencia de Andhy`, `Prenda escaneada en vivo`) al endpoint `POST /v1beta/decisions`.
  - Incluye proxy local en Vite (`/api/decisions`) y función serverless lista para Vercel en `api/decisions.js`.

## Configuración y ejecución local

1. Instala las dependencias:
   ```bash
   npm install
   ```

2. Crea tu archivo `.env` a partir de `.env.example` y coloca tu clave de Gemini:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY=tu_api_key_de_gemini
   ```

3. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```

> **Nota para pruebas desde el celular:** Los navegadores móviles solo permiten `getUserMedia` (acceso a cámara) en `localhost` o bajo **HTTPS**. Para probar en tu teléfono, despliega en Vercel (incluye `api/decisions.js` automáticamente) o expón el puerto local mediante un túnel HTTPS.

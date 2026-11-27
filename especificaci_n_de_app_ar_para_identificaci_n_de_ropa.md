# Especificación Técnica: App AR de Identificación de Ropa (Alec vs. Andhy)

## 1. Objetivo del Proyecto
Construir una aplicación web progresiva (PWA / Mobile-First) en **React** y **Tailwind CSS** que utilice la cámara del dispositivo en tiempo real (sin botón de captura manual) para identificar si una prenda pertenece a **Alec** o a **Andhy**. 

Cuando el usuario apunta con la cámara a una prenda y estabiliza el teléfono, la app captura un fotograma silencioso, lo envía a la **Gemini Decisions API (`gemini-decision-1`)** junto con el catálogo de fotos de referencia, y muestra una etiqueta flotante tipo Realidad Aumentada (AR) en pantalla con el nombre del dueño y su porcentaje de confianza.

---

## 2. Stack Tecnológico
* **Frontend:** React 18+ (Vite), Tailwind CSS, Lucide React (iconos).
* **Visión Local (Detección de movimiento/estabilidad):** API nativa `navigator.mediaDevices.getUserMedia` + `<canvas>` oculto para análisis de diferencia de píxeles en tiempo real (evita dependencias pesadas y funciona 100% en el navegador).
* **Backend / Proxy API (Recomendado por seguridad):** Endpoint ligero (Node.js/Express, Vercel Serverless o Firebase Functions) o llamada directa configurada por variable de entorno `VITE_GEMINI_API_KEY` para desarrollo local.
* **Almacenamiento Local:** `IndexedDB` (vía `idb-keyval`) para guardar las fotos de referencia del catálogo en base64 sin saturar `localStorage`.

---

## 3. Arquitectura y Flujo de Datos

### A. Catálogo de Referencia (Modo Configuración)
1. Una pantalla o modal accesible mediante un botón discreto (`"Catálogo"`).
2. Permite subir o tomar fotos de prendas y etiquetarlas con un selector binario: **`Alec`** o **`Andhy`**.
3. Las imágenes deben comprimirse en el cliente (máx. `512x512px`, formato JPEG calidad `0.7`) antes de guardarse en `IndexedDB` para optimizar el envío de tokens y la velocidad de red.

### B. Escáner en Tiempo Real con "Bloqueo de Parpadeo" (Debounce Inteligente)
Para evitar enviar 30 peticiones por segundo a la API (ya que `gemini-decision-1` no usa *context caching* y cobra por todas las imágenes enviadas en cada llamada), implementar una máquina de estados de 4 fases sobre el stream de video:

1. **`MOVING` (Buscando / En movimiento):**
   * Comparar fotogramas consecutivos en un `<canvas>` pequeño (`64x64px`) cada `200ms`.
   * Si la diferencia de píxeles supera un umbral, la cámara se está moviendo. Mostrar retícula blanca punteada y texto sutil: *"Apunta a una prenda..."*.
2. **`STABILIZING` (Enfocando):**
   * Cuando la imagen se mantiene quieto/estable durante `700ms` consecutivos, cambiar el aro de enfoque a color ámbar/amarillo indicando *"Analizando..."*.
3. **`ANALYZING` (Consultando Decisions API):**
   * Capturar 1 fotograma en resolución media (`512x512px`, base64).
   * Enviar la petición a la Gemini Decisions API con las fotos de referencia + la foto actual.
4. **`LOCKED` (Etiqueta Fija / Bloqueada):**
   * Mostrar la etiqueta flotante en el centro de la pantalla con el resultado (`"De Alec"`, `"De Andhy"` o `"No identificada"`).
   * **Regla crítica de ahorro:** Mientras la cámara siga apuntando a la misma escena (sin cambios bruscos de movimiento), **NO volver a llamar a la API**. Mantener la etiqueta fija en pantalla hasta que el usuario mueva el teléfono hacia otra prenda (vuelve al estado `MOVING`).

---

## 4. Integración con Gemini Decisions API (`gemini-decision-1`)

### Estructura del Payload
El servicio debe construir el payload enviando las imágenes de referencia etiquetadas seguidas de la imagen objetivo a evaluar, restringiendo la salida exclusivamente a las opciones válidas:

* **Modelo:** `gemini-decision-1`
* **Opciones (`choices`):** `["Alec", "Andhy", "Desconocido"]`
* **Prompt / Contexto del sistema:**
  > *"Eres un clasificador visual de ropa. A continuación se muestran fotos de referencia de prendas que pertenecen a 'Alec' y prendas que pertenecen a 'Andhy'. Analiza la ÚLTIMA imagen proporcionada (capturada por la cámara en vivo) y decide a quién pertenece comparando patrones, colores, logos, texturas y corte. Si la prenda no coincide con ninguna referencia o no hay ropa clara en la imagen, elige 'Desconocido'."*
* **Contenido multimodal (`contents`):**
  * Pares de `[Texto: "Referencia de Alec:", Imagen Base64]` para cada prenda de Alec.
  * Pares de `[Texto: "Referencia de Andhy:", Imagen Base64]` para cada prenda de Andhy.
  * Par final: `[Texto: "Prenda escaneada en vivo:", Imagen Base64 actual]`.

---

## 5. Diseño de Interfaz (UI/UX Mobile-First)

### Pantalla Principal (Visor AR)
* **Fondo:** `<video>` a pantalla completa (`100dvh`, `object-cover`, cámara trasera `facingMode: "environment"`).
* **HUD Superior (Minimalista):**
  * Indicador de estado en vivo (ej. punto verde *"Cámara activa"*).
  * Botón tipo píldora semitransparente (`backdrop-blur-md bg-black/40`) para abrir el **Catálogo** con contador de prendas guardadas (ej. `Catálogo (12)`).
* **Visor Central (Retícula AR):**
  * Un marco de esquinas redondeadas que reacciona al estado:
    * `MOVING`: Borde blanco tenue (`border-white/40`).
    * `STABILIZING`: Borde amarillo pulsante (`border-amber-400 animate-pulse`).
    * `LOCKED`: Borde verde o azul según el dueño.
* **Etiqueta Flotante de Resultado (Tarjeta AR):**
  * Aparece con animación suave (`scale-95` a `scale-100`) en el centro del visor cuando el estado es `LOCKED`:
    * **Si es Alec:** Tarjeta con acento **Esmeralda/Verde** (`bg-emerald-500/90 text-white`), texto grande **"Alec"** y subtexto con probabilidad (ej. `94% de coincidencia`).
    * **Si es Andhy:** Tarjeta con acento **Azul/Índigo** (`bg-blue-600/90 text-white`), texto grande **"Andhy"** y subtexto con probabilidad.
    * **Si es Desconocido:** Tarjeta neutra (`bg-zinc-800/90 text-zinc-200`) con texto **"Prenda no registrada"**.

### Modal / Vista de Catálogo
* Pestañas filtrables: `Todas` | `Alec` | `Andhy`.
* Botón flotante grande **`+ Agregar Prenda`** que permite elegir dueño (`Alec` / `Andhy`) y tomar foto directa con la cámara o subir desde galería.
* Cuadrícula (Grid de 2 columnas) con miniaturas de las prendas y botón de eliminar.

---

## 6. Estructura de Archivos Sugerida

```text
src/
├── components/
│   ├── CameraScanner.jsx      # Manejo de stream de video, detección de estabilidad y HUD AR
│   ├── ResultBadge.jsx        # Etiqueta flotante animada (Alec / Andhy / Desconocido)
│   └── CatalogModal.jsx       # Gestión de fotos de referencia (agregar/eliminar)
├── services/
│   ├── decisionsApi.js        # Construcción del payload y llamada a gemini-decision-1
│   └── storageService.js      # Persistencia en IndexedDB y compresión de imágenes en Canvas
├── utils/
│   └── motionDetector.js      # Algoritmo ligero de comparación de frames para el debounce
├── App.jsx                    # Estado global, permisos de cámara y navegación entre vistas
└── main.jsx
```

---

## 7. Criterios de Aceptación
1. **Cero clics para escanear:** Al abrir la app y conceder permiso de cámara, el escaneo funciona automáticamente al apuntar y detener el teléfono sobre una prenda.
2. **Ahorro de llamadas:** Mientras el teléfono apunte fijo a la misma prenda ya identificada, la consola de red debe mostrar **0 llamadas adicionales** hasta que la cámara se mueva significativamente.
3. **Resiliencia:** Si el catálogo está vacío, mostrar un aviso amigable invitando a agregar al menos 1 prenda de Alec y 1 de Andhy antes de activar la clasificación.
4. **Optimización de imágenes:** Ninguna imagen enviada a la API debe pesar más de `150 KB` gracias a la compresión previa en cliente.
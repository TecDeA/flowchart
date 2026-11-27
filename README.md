# FlowStudio — PWA (Editor de Diagramas de Flujo)

Aplicación PWA instalable, alojada en `https://tecdea.github.io/flowchart/`.

## Estructura

```
flowchart/
├── index.html        # Aplicación (con metadatos PWA y registro del SW)
├── manifest.json     # Manifiesto (scope limitado a /flowchart/)
├── sw.js             # Service Worker (scope: /flowchart/)
└── img/              # Iconos de la PWA
    ├── favicon.ico
    ├── favicon-16.png
    ├── favicon-32.png
    ├── apple-touch-icon.png
    ├── icon-192.png
    ├── icon-512.png
    ├── icon-maskable-192.png
    └── icon-maskable-512.png
```

## Despliegue en GitHub Pages

1. En el repositorio `tecdea/tecdea.github.io`, copia la carpeta `flowchart/`
   completa en la raíz (rama `main`).
2. Confirma y sube los cambios. La app quedará disponible en:
   `https://tecdea.github.io/flowchart/`

No hay que configurar nada más: GitHub Pages sirve los archivos con los
MIME types correctos y el registro del Service Worker usa rutas relativas.

## Por qué no interfiere con el Service Worker del portal raíz

- **Ubicación y scope**: el SW reside en `/flowchart/sw.js` y se registra con
  `scope: './'`. El navegador limita automáticamente su control a la carpeta
  `/flowchart/`; un SW nunca puede controlar rutas por encima de su propio
  directorio. Las páginas del portal raíz (`/`, `/otra-app/`, …) quedan bajo
  el control exclusivo del SW del portal, si lo tiene.
- **Filtrado en `fetch`**: el SW solo atiende peticiones GET de su propio
  scope más una lista cerrada de CDNs (Tailwind y Google Fonts). Cualquier
  otra petición se ignora sin llamar a `respondWith`.
- **Cachés con prefijo propio**: todas las cachés se llaman
  `flowstudio-app-*` / `flowstudio-cdn-*`, y la limpieza en `activate` solo
  borra cachés con ese prefijo. Nunca toca las cachés del portal.
- **Manifiesto independiente**: `manifest.json` usa `scope` y `start_url`
  relativos (`./`), de modo que la instalación de la PWA queda anclada a
  `/flowchart/` y no afecta a la del portal.

## Funcionamiento offline

- Al instalar, se guarda en caché el *shell* de la aplicación (HTML,
  manifiesto e iconos).
- En tiempo de ejecución se cachean los recursos de los CDNs (Tailwind y
  Google Fonts) con la estrategia *stale-while-revalidate*.
- Las navegaciones usan *cache-first* con actualización en segundo plano:
  la app abre al instante y sin conexión.

## Responsividad y multiplataforma (v1.1.0)

La aplicación es **fuertemente responsiva** y funciona igual en móvil,
tablet, escritorio y como PWA instalada:

- **Viewport dinámico** (`100dvh`): la barra de URL de los navegadores
  móviles ya no recorta la app.
- **Safe areas** (`env(safe-area-inset-*)`): respeta notch y barras del
  sistema en iOS/Android.
- **Cabecera adaptativa**: en móvil estrecho (<520px) los botones de zoom
  se ocultan (el zoom se hace con pellizco) y la búsqueda a <400px;
  "Organizar" aparece desde `lg`.
- **Paneles laterales**: en móvil son cajones deslizantes limitados al 85%
  del ancho de pantalla, con botón de cierre propio y cierre automático
  tras añadir una forma; en `lg` vuelven a ser columnas fijas.
- **Controles táctiles**: objetivo mínimo de 40px en pantallas de toque
  (`@media (pointer: coarse)`).

### Gestos y entrada multiplataforma

- **Pellizco** (dos dedos) para zoom del lienzo, con pan simultáneo.
- **Doble toque** en un nodo o flecha para editar su texto/etiqueta.
- **Arrastre táctil** de la paleta al lienzo (el `dragstart` HTML5 no
  funciona en móvil; se emula con eventos táctiles).
- **Trackpad**: el pellizco de precisión (`wheel` + ctrlKey) escala suave.
- **Puntero/lápiz**: toda la interacción usa Pointer Events; el arrastre
  de nodos y las conexiones funcionan con ratón, dedo y lápiz.
- **Atajos**: Ctrl/Cmd+Z / Y (deshacer/rehacer), Ctrl/Cmd+F (buscar),
  Ctrl/Cmd+D (duplicar), Supr (borrar), Escape (cerrar modales y paneles).
- **Tema**: arranca sincronizado con el del sistema (`prefers-color-scheme`)
  y respeta la elección manual posterior.

## Ayuda integrada (v1.2.0)

- **Botón de ayuda** (icono de interrogación) en la cabecera: abre un
  modal con los primeros pasos (crear nodos, conectar, editar, moverse
  por el lienzo), los atajos de teclado y cómo exportar.
- **Primera visita**: el modal se muestra automáticamente (una vez);
  con la casilla "No mostrar al iniciar" o tras cerrarlo no vuelve a
  abrirse solo (recordado en `localStorage`).
- **Atajo**: Ctrl/Cmd + `?` abre la ayuda; Escape la cierra.
- El modal es responsivo (scroll interno en móvil, altura máxima
  `85dvh`) y funciona con tema claro y oscuro.

## Publicar una nueva versión

Al cambiar `index.html`, `manifest.json` o los iconos, incrementa la
constante `VERSION` al principio de `sw.js` (por ejemplo de `1.0.0` a
`1.1.0`). Con ello, en la próxima visita:

1. Se instala el nuevo SW y se crea una caché nueva.
2. En `activate` se borran las cachés `flowstudio-*` antiguas.
3. El usuario recibe el contenido actualizado tras la siguiente recarga.

## Prueba local

```bash
# sirve la carpeta padre de flowchart/ y abre http://localhost:8123/flowchart/
python3 -m http.server 8123
```

El Service Worker requiere un contexto seguro: `localhost` o HTTPS
(GitHub Pages ya lo es).

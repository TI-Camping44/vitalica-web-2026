# Traer los números de Analytics al panel

La pantalla **Área interna → Analítica** ya está hecha. Le falta una sola cosa:
una llave de Google que le dé permiso de **lectura** sobre la propiedad.

Son dos archivos que se suben una vez por cPanel y no se tocan nunca más.

---

## Por qué hace falta una llave

Google no deja leer los datos de una cuenta desde un servidor sin permiso
explícito. Para una persona, el permiso se da apretando "permitir" en una
pantalla; para un servidor que consulta solo, el camino es una **cuenta de
servicio**: un usuario que no es una persona, al que se le da acceso de lectura
igual que se lo darías a un empleado nuevo.

La llave es el archivo `.json` que Google entrega al crearla.

---

## Paso 1 — Crear la cuenta de servicio

1. Entrá a <https://console.cloud.google.com/>
2. Arriba, elegí o creá un proyecto (si creás uno nuevo, llamalo `vitalica-web`).
3. Buscá **APIs y servicios → Biblioteca**, buscá **Google Analytics Data API**
   y tocá **Habilitar**.
4. Andá a **APIs y servicios → Credenciales → Crear credenciales → Cuenta de
   servicio**.
   - Nombre: `panel-vitalica`
   - No hace falta darle ningún rol del proyecto. **Saltealo.**
5. Entrá a la cuenta recién creada → pestaña **Claves** → **Agregar clave →
   Crear clave nueva → JSON**.
   Se descarga un archivo. **Ese es la llave.**

> **Cuidado con ese archivo.** Con él se leen los datos de la cuenta. No se
> manda por WhatsApp ni se sube a Drive compartido: va directo al servidor por
> cPanel. Si alguna vez se filtra, se borra la clave desde esa misma pantalla y
> se crea otra.

---

## Paso 2 — Darle permiso en Analytics

1. Abrí el `.json` con el Bloc de notas y copiá el valor de `client_email`.
   Es algo como `panel-vitalica@vitalica-web.iam.gserviceaccount.com`.
2. En **Google Analytics → Administrar → Gestión de accesos a la propiedad**,
   tocá **+** y agregá ese correo con el rol **Lector**.

   Elegí la propiedad **cuyos datos querés ver**. Si no estás seguro de cuál
   está recibiendo las visitas del sitio, mirá primero el punto "Qué propiedad
   es" más abajo.

---

## Paso 3 — Subir los dos archivos

Por cPanel, a la carpeta `public_html/api/`:

1. El `.json` descargado, **renombrado** a:

       analytics-credenciales.json

2. Un archivo nuevo llamado `analytics.ini` con este contenido:

       propiedad = 524954337
       credenciales = ""

   El número de `propiedad` es el **ID numérico** de la propiedad, el que
   aparece en **Administrar → Detalles de la propiedad** (no es el `G-...`).
   `credenciales` vacío significa "el .json está al lado, con el nombre de
   arriba".

Listo. Entrá a **Área interna → Analítica** y los números aparecen.

---

## Qué propiedad es

El 12/10/2026 aparecieron dos propiedades y no estaba claro cuál recibe las
visitas del sitio:

| Propiedad | ID de cuenta / propiedad |
|---|---|
| Vitalica E.A.S | `a384780653` / `p524954337` |
| La del informe mensual | `a276510302` / `p394523812` |

El sitio manda a **un solo** identificador de medición, que la pantalla de
Analítica muestra arriba. Para saber a cuál corresponde:

**Analytics → Administrar → Flujos de datos → (el flujo web)** y compará el
`G-...` que figura ahí con el que muestra la pantalla. El que coincida es la
propiedad que está recibiendo.

Si la que recibe no es la de Vitalica, avisá: se cambia una línea en
`assets/js/data.js` y desde ese día los datos van a la propia. Ojo que **el
historial no se muda**: la propiedad nueva arranca desde cero y la vieja queda
con lo de antes.

---

## Lo que ya está resuelto

- **Se cachea una hora.** La API tiene cupo diario y el panel se abre muchas
  veces. El botón "Actualizar" saltea la caché cuando hace falta ver algo
  recién publicado.
- **Si Google no responde**, se muestra el último dato que se pudo traer, con
  la fecha a la vista. Un número de ayer sirve; una pantalla en blanco no.
- **No la ve solo el administrador.** Marketing entra con su usuario normal:
  mirar cuánta gente visitó la web no es una decisión, es información.
- **Los dos archivos están excluidos** del paquete de producción y del
  repositorio, igual que las credenciales de Odoo. Un despliegue nunca los pisa
  ni los publica.

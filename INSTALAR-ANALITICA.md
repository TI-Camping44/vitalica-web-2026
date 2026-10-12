# Conectar el panel con Google Analytics

La pantalla **Área interna → Analítica** ya está hecha y con el diseño del
sitio. Le falta una sola cosa: que Google le deje leer la propiedad.

Se hace **una vez**, desde el navegador, y no hay que subir ningún archivo
secreto por cPanel.

---

## Por qué no usamos una llave

El camino clásico es bajar un archivo `.json` de una **cuenta de servicio**.
No se puede: la organización `camping44.com.py` tiene una política que prohíbe
crear esas llaves (`iam.disableServiceAccountKeyCreation`). Y está bien puesta:
una llave filtrada la usa cualquiera, desde cualquier lado, y no se nota.

En vez de eso, una persona entra con su cuenta de Google y le concede al sitio
permiso de **solo lectura** sobre Analytics. Google devuelve un permiso
renovable, atado a esa cuenta, que se puede quitar cuando se quiera desde
**cuenta de Google → Seguridad → Accesos de terceros**.

El código sigue aceptando el `.json` si algún día la política cambia: si el
archivo está, gana él.

---

## Paso 1 — Crear el cliente de OAuth

1. Entrá a <https://console.cloud.google.com/auth/clients?project=vitalica-web-511417>
2. Si pide configurar la pantalla de consentimiento primero:
   - Tipo de usuario: **Interno** (solo cuentas de camping44.com.py).
   - Nombre de la app: `Panel Vitalica`. Correo de contacto: el tuyo.
3. **Crear cliente** → tipo **Aplicación web** → nombre `Panel Vitalica`.
4. En **URI de redireccionamiento autorizados**, pegá exactamente:

       https://vitalica.com.py/api/analitica-autorizar.php

   Tiene que coincidir carácter por carácter. La misma dirección aparece
   escrita en la pantalla del paso 3, para copiarla de ahí.
5. Guardá. Google muestra el **ID de cliente** y el **secreto del cliente**.
   Dejá esa ventana abierta.

---

## Paso 2 — Habilitar la API

En <https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com?project=vitalica-web-511417>
tocá **Habilitar**. Sin esto, Google responde que la API está apagada.

---

## Paso 3 — Pegarlos en el panel

1. Entrá al área interna como administrador y abrí
   **vitalica.com.py/api/analitica-autorizar.php**
   (también se llega desde Analítica, en el aviso naranja de arriba).
2. Pegá el **ID de cliente** y el **secreto**, dejá el número de propiedad
   `524954337` y tocá **Guardar**.
3. Tocá **Conectar con Google** y elegí la cuenta que tenga acceso a la
   propiedad **Vitalica E.A.S**.

Listo. La pantalla de Analítica trae los números sola.

---

## Qué propiedad es

Ya está confirmado: el sitio manda a **G-TE97P39PW1**, que es el flujo web de
**Vitalica E.A.S** — cuenta `384780653`, propiedad `524954337`.

La otra propiedad que circulaba (`a276510302p394523812`) es la de Camping 44;
de ahí salían los informes mensuales que se mandaban por WhatsApp. Por eso los
números no se parecen: son dos sitios distintos.

---

## Lo que ya está resuelto

- **Se cachea una hora.** La API tiene cupo diario y el panel se abre muchas
  veces. El botón "Actualizar" saltea la caché cuando hace falta ver algo
  recién publicado.
- **Si Google no responde**, se muestra el último dato que se pudo traer, con
  la fecha a la vista. Un número de ayer sirve; una pantalla en blanco no.
- **No la ve solo el administrador.** Marketing entra con su usuario normal:
  mirar cuánta gente visitó la web no es una decisión, es información. Conectar
  la cuenta de Google sí lo es, y esa pantalla es solo de administrador.
- **`api/analytics.ini` está excluido** del paquete de producción y del
  repositorio, igual que las credenciales de Odoo. Un despliegue nunca lo pisa
  ni lo publica.

---

## El informe de Looker Studio

Aparte quedó armado el mismo resumen en Looker Studio, que sirve para lo que el
panel no hace: filtrar fechas a mano y bajarlo en PDF para mandar por WhatsApp.

<https://lookerstudio.google.com/reporting/c52cf02f-c20b-43ea-a2dd-262154adc3a9>

Está compartido como **oculto**: lo ve cualquiera que tenga el enlace, sin
cuenta de Google. Son datos de tráfico, no de clientes, pero conviene no
pegarlo en lugares públicos.

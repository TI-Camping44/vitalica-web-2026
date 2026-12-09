<?php
/* ============================================================================
   VITALICA — admin.php  ·  CONFIGURACIÓN DEL SITIO
   ----------------------------------------------------------------------------
   Antes era admin.html y pedía la clave desde JavaScript. Eso no protegía
   nada: la clave viajaba dentro del archivo que descarga cualquier visitante,
   y la pantalla se salteaba escribiendo una línea en la consola.

   Ahora la verificación ocurre en el servidor. Sin sesión válida, PHP corta
   acá y ni siquiera manda el HTML de abajo.
   ============================================================================ */
require_once __DIR__ . '/api/sesion.php';

/* ADMIN, no solo con sesión.  Corregido el 2/10/2026.
   Antes alcanzaba con sesion_exigir(), así que alguien con permiso "Pedidos"
   podía abrir esta pantalla, editar media hora y recién enterarse al tocar
   Publicar, cuando api/guardar-sitio.php lo rechazaba. Media hora de trabajo
   tirada y ninguna explicación en pantalla.

   La puerta va acá: si no puede publicar, no debería poder entrar a editar.
   El menú ya le muestra Configuración solo a los administradores; esto es lo
   que lo hace cumplir, porque esconder un enlace no protege nada. */
sesion_exigir_admin();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex">
  <title>Panel de administrador · Vitalica</title>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@700;800&display=swap" rel="stylesheet">

  <link rel="stylesheet" href="assets/css/styles.css?v=229">
</head>
<body class="admin-body">

  <!-- =====================================================================
       BARRA DEL AREA INTERNA
       ---------------------------------------------------------------------
       Este era el UNICO panel sin forma de volver al menu: se entraba y se
       quedaba encerrado, con el boton de atras del navegador como unica
       salida. Los otros tres ya la tenian.

       Va escrita en PHP y no la arma admin.js a proposito: si un dia el
       JavaScript falla, la pantalla queda en blanco pero la salida sigue
       estando. Una barra de navegacion que depende de que todo lo demas
       funcione no sirve justamente el dia que hace falta.
       ===================================================================== -->
  <nav class="barra-interna">
    <strong>VITALICA</strong>
    <span class="barra-interna__aqui">Configuración</span>
    <a href="api/acceso.php">← Menú</a>
    <a href="api/panel.php">Pedidos</a>
    <a href="api/blog.php">Noticias</a>
    <a href="api/equipo.php">Equipo</a>
    <a href="index.html" target="_blank" rel="noopener">Ver el sitio ↗</a>
    <a href="api/acceso.php?salir=1" class="barra-interna__salir">Salir</a>
  </nav>

  <style>
    /* Autocontenida: no depende de styles.css, que es la hoja del sitio
       publico y podria cambiar por otro motivo. */
    .barra-interna {
      /* Fija arriba. Sin esto se iba al bajar y quedaba un hueco blanco de
         41px sobre la cabecera del panel, que si es sticky. Peor todavia:
         para volver al menu habia que subir hasta el principio, que es
         justo lo que se queria evitar. */
      position: sticky; top: 0;
      z-index: 60;               /* la cabecera del panel usa 50 */
      /* Alto FIJO, y el mismo numero mas abajo para bajar la cabecera.
         Antes el padding decidia el alto: daba 36px y yo habia escrito 41
         a ojo, asi que al bajar quedaba una franja blanca de 5px entre las
         dos barras. Con un alto declarado, los dos numeros no pueden
         desincronizarse. */
      box-sizing: border-box;
      height: 42px;
      display: flex; align-items: center; gap: 18px;
      overflow-x: auto;          /* en pantallas angostas se desliza, no se apila */
      scrollbar-width: none;
      background: #16191D; color: #fff;
      padding: 0 20px;
      font: 500 13.5px/1 Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
      white-space: nowrap;
    }
    .barra-interna::-webkit-scrollbar { display: none; }
    .barra-interna strong { letter-spacing: 1.5px; font-weight: 800; }
    .barra-interna__aqui {
      color: #EF7D2A; font-weight: 700;
      padding-right: 18px; border-right: 1px solid #333;
    }
    .barra-interna a { color: #C9CDD4; text-decoration: none; }
    .barra-interna a:hover { color: #fff; }
    .barra-interna__salir { margin-left: auto; }
    /* La cabecera del panel es sticky con top:0. Sin esto se monta encima
       de la barra al bajar y tapa la salida. Los 42px son EL ALTO DE LA
       BARRA de arriba: si se cambia uno, se cambia el otro. */
    .admin-top { top: 42px !important; }
  </style>


  <!-- El panel completo lo arma admin.js (incluye la portada con clave) -->
  <div data-admin-app></div>

  <!-- PHP ya validó la sesión: admin.js no vuelve a pedir clave. -->
  <script>window.VITALICA_ADMIN_AUTORIZADO = true;</script>

  <!-- data.js trae los valores actuales (ya con overrides aplicados). admin.js edita y guarda. -->
  <!-- Lo publicado, para que el panel arranque mostrando el estado real del sitio.

       EL NUMERO ES LA FECHA DEL ARCHIVO, NO LA VERSION DEL SITIO  ·  27/11/2026
       ------------------------------------------------------------------------
       Con ?v=226 fijo, el navegador se guardaba este archivo y no lo volvia a
       pedir. Resultado: cuando marketing publicaba algo, Facu seguia viendo lo
       de antes y creia que el panel no habia guardado. Lo venia resolviendo
       entrando en incognito, que es tapar el agujero en vez de cerrarlo.

       Publicar reescribe data-overrides.js, asi que su fecha cambia, y con
       ella esta direccion: el navegador se ve obligado a pedirlo de nuevo.
       Entre publicacion y publicacion lo sigue cacheando, que es lo correcto.

       El @ y el valor de respaldo son a proposito: si el archivo no existiera
       --instalacion nueva, sin nada publicado-- filemtime avisa y rompe la
       pagina. Mejor cargar algo que no cargar el panel. -->
  <script src="assets/js/data-overrides.js?v=<?php echo @filemtime(__DIR__ . '/assets/js/data-overrides.js') ?: '225'; ?>"></script>
  <script src="assets/js/data.js?v=226"></script>
  <!-- Las fichas tecnicas y las precauciones viven en su propio archivo.
       El panel no lo cargaba, asi que esas dos secciones salian vacias. -->
  <script src="assets/js/data-fichas.js?v=226"></script>
  <!-- NUEVO: las fotos de la ficha estilo BPN, para poder editarlas -->
  <script src="assets/js/data-fotos-ficha.js?v=226"></script>
  <script src="assets/js/data-fotos-ficha-panel.js?v=226"></script>
  <script src="assets/js/pages/admin.js?v=229"></script>

</body>
</html>

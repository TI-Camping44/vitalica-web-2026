<?php
/* ============================================================================
   VITALICA — api/analitica.php  ·  LOS NÚMEROS DE LA WEB, PARA MARKETING
   ----------------------------------------------------------------------------
   Una pantalla en el área interna con los accesos a Google Analytics y a
   Search Console, más el glosario de qué significa cada métrica.

   POR QUÉ EXISTE
   --------------
   Hasta ahora, para ver cómo venía la web había que pedirle el enlace a
   alguien o buscarlo en un chat. Marketing entra al área interna todos los
   días para cargar noticias; que los números estén en el mismo lugar es la
   diferencia entre mirarlos cada semana y mirarlos cuando alguien se acuerda.

   NO ES SOLO ADMIN. sesion_exigir() y no sesion_exigir_admin(): mirar cuánta
   gente entró no es una decisión, es información. Marketing tiene que poder
   abrirla sin depender de que le den permisos de administrador.

   LO QUE ESTA PANTALLA TODAVÍA NO HACE
   ------------------------------------
   Mostrar los números acá adentro, sin salir. Para eso hay que leer la API de
   Google Analytics, y eso necesita una credencial de servicio con permiso de
   lectura sobre la propiedad: no se puede sacar del navegador de quien mira.
   Cuando esa credencial exista, este archivo es el lugar donde van los
   números y el glosario de abajo ya está escrito.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';

if (isset($_GET['salir'])) { sesion_salir(); header('Location: acceso.php'); exit; }
sesion_exigir();

$yo = sesion_usuario();

/* --- Dónde mirar ------------------------------------------------------------
   Estos enlaces no son secretos: llevan a Google, que pide su propio usuario.
   Si mañana cambia la propiedad, se cambian acá y en ningún otro lado.

   OJO CON LAS DOS PROPIEDADES. El 12/10/2026 aparecieron dos: la del informe
   que venía circulando (a276510302) y una llamada "Vitalica E.A.S"
   (a384780653), que figuraba sin datos. El sitio manda a UN identificador de
   medición —el G- de abajo— y hay que confirmar a cuál de las dos corresponde.
   Mientras eso no esté claro, los dos enlaces quedan a la vista. */
$PROPIEDADES = [
    [
        'nombre' => 'Vitalica E.A.S',
        'url'    => 'https://analytics.google.com/analytics/web/#/a384780653p524954337/reports/intelligenthome',
        'nota'   => 'La propiedad a nombre de Vitalica.',
    ],
    [
        'nombre' => 'Propiedad del informe mensual',
        'url'    => 'https://analytics.google.com/analytics/web/#/a276510302p394523812/reports/intelligenthome',
        'nota'   => 'De donde salen los informes que circulan por WhatsApp.',
    ],
];

$SEARCH_CONSOLE = 'https://search.google.com/search-console?resource_id=sc-domain:vitalica.com.py';

/* El identificador que el sitio manda hoy. Vive en assets/js/data.js y se lee
   desde ahí para que no haya dos verdades: si alguien lo cambia allá, esta
   pantalla lo refleja sola. */
$idMedicion = '(no se pudo leer)';
$ruta = dirname(__DIR__) . '/assets/js/data.js';
if (is_readable($ruta)) {
    $js = (string)file_get_contents($ruta);
    if (preg_match("/ga4:\s*'([^']*)'/", $js, $m)) {
        $idMedicion = $m[1] !== '' ? $m[1] : '(vacío: el sitio no mide)';
    }
}

$GLOSARIO = [
    ['Usuarios activos', 'Personas distintas que visitaron el sitio en el período. Es el tamaño real de la audiencia.'],
    ['Usuarios nuevos',  'Los que entraron por primera vez. Dice si estamos llegando a gente nueva o siempre a la misma.'],
    ['Sesiones',         'Visitas totales. Una misma persona puede generar varias.'],
    ['Tiempo de interacción', 'Cuánto se queda alguien mirando de verdad. Si baja de golpe, algo se rompió o se volvió lento.'],
    ['Orgánica',         'Llegaron buscando en Google, sin que paguemos. Es el tráfico que más barato sale y más tarda en construirse.'],
    ['Directo',          'Escribieron la dirección o entraron por un marcador. Suele ser gente que ya nos conoce.'],
    ['Referido',         'Llegaron desde otro sitio: Linktree, Instagram, un blog.'],
];

$e = fn($t): string => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Analítica · Vitalica</title>
<style>
  body{margin:0;padding:28px 18px 60px;background:#F7F8FA;color:#16191D;
       font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  .caja{max-width:860px;margin:0 auto}
  h1{font-size:22px;margin:0 0 2px}
  .sub{color:#5B6270;font-size:14px;margin:0 0 22px}
  .sub a{color:#A85410}
  h2{font-size:16px;margin:28px 0 10px}
  .tarjeta{display:block;background:#fff;border:1px solid #E4E7EC;border-radius:12px;
           padding:16px 18px;margin-bottom:10px;text-decoration:none;color:inherit;
           box-shadow:0 6px 20px -16px rgba(16,25,45,.3)}
  .tarjeta:hover{border-color:#C9CFD8}
  .tarjeta strong{display:block;font-size:15px}
  .tarjeta span{color:#5B6270;font-size:14px}
  .dato{background:#fff;border:1px solid #E4E7EC;border-radius:12px;padding:16px 18px;margin-bottom:10px}
  .dato code{font-family:ui-monospace,Consolas,monospace;background:#F2F4F7;
             padding:2px 7px;border-radius:5px;font-size:14px}
  .ojo{background:#FFF4E5;color:#8A5300;border-radius:10px;padding:14px 16px;
       font-size:14px;margin-bottom:16px}
  dl{margin:0;background:#fff;border:1px solid #E4E7EC;border-radius:12px;padding:6px 18px}
  dt{font-weight:700;margin-top:12px;font-size:14px}
  dd{margin:2px 0 12px;color:#5B6270;font-size:14px}
</style>
</head>
<body>
<div class="caja">

  <h1>Analítica de la web</h1>
  <p class="sub">
    Entraste como <?= $e($yo['nombre'] ?: $yo['usuario']) ?> ·
    <a href="acceso.php">← Menú</a> ·
    <a href="?salir=1">Salir</a>
  </p>

  <div class="ojo">
    <strong>Hay dos propiedades de Analytics dando vueltas.</strong>
    El sitio manda sus visitas a un solo identificador y todavía no está confirmado
    a cuál de las dos corresponde. Hasta aclararlo, entrá a las dos: la que tenga
    datos de los últimos días es la que está recibiendo.
  </div>

  <h2>Dónde mirar</h2>

  <?php foreach ($PROPIEDADES as $p): ?>
    <a class="tarjeta" href="<?= $e($p['url']) ?>" target="_blank" rel="noopener">
      <strong><?= $e($p['nombre']) ?> →</strong>
      <span><?= $e($p['nota']) ?></span>
    </a>
  <?php endforeach; ?>

  <a class="tarjeta" href="<?= $e($SEARCH_CONSOLE) ?>" target="_blank" rel="noopener">
    <strong>Search Console →</strong>
    <span>Con qué palabras nos encuentra la gente en Google, y qué páginas aparecen.
          Es lo que Analytics no cuenta: lo que pasa ANTES del clic.</span>
  </a>

  <h2>Qué manda el sitio</h2>
  <div class="dato">
    Identificador de medición: <code><?= $e($idMedicion) ?></code><br>
    <span style="color:#5B6270;font-size:14px">
      Se configura en <code>assets/js/data.js</code> y se lee desde ahí, así que lo
      que ves acá es lo que el sitio está mandando de verdad. Solo se carga
      después de que el visitante acepta el cartel de cookies: quien rechaza no
      se mide.
    </span>
  </div>

  <h2>Qué significa cada número</h2>
  <dl>
    <?php foreach ($GLOSARIO as $g): ?>
      <dt><?= $e($g[0]) ?></dt>
      <dd><?= $e($g[1]) ?></dd>
    <?php endforeach; ?>
  </dl>

</div>
</body>
</html>

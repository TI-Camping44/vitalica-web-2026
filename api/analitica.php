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
require_once __DIR__ . '/analitica-datos.php';

if (isset($_GET['salir'])) { sesion_salir(); header('Location: acceso.php'); exit; }
sesion_exigir();

$yo = sesion_usuario();

/* El período que se mira. 30 días es como se lee el mes; 7 sirve para ver si
   una campaña movió algo esta semana. */
$dias = (int)($_GET['dias'] ?? 30);
if (!in_array($dias, [7, 30, 90], true)) $dias = 30;

/* "Actualizar" saltea la caché. Existe porque alguien que acaba de publicar
   algo quiere ver si movió, y esperar una hora no es una opción. */
$resumen = analitica_resumen($dias, isset($_GET['actualizar']));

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

  /* --- Los números --------------------------------------------------------
     Cuatro bloques grandes arriba de todo, como en el informe que marketing
     ya conoce: si la pantalla se parece al PDF que vienen leyendo, no hay que
     explicar nada. */
  .periodo{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;font-size:14px}
  .periodo a{color:#5B6270;text-decoration:none;padding:6px 12px;border-radius:999px;
             border:1px solid #E4E7EC;background:#fff}
  .periodo a.es-actual{background:#16191D;color:#fff;border-color:#16191D;font-weight:700}
  .periodo .refrescar{margin-left:auto;color:#A85410;border-color:#F0DCC8}

  .numeros{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
           gap:10px;margin-bottom:8px}
  .num{background:#2B2F36;color:#fff;border-radius:12px;padding:16px 18px}
  .num strong{display:block;font-size:30px;line-height:1.1;font-weight:800}
  .num span{font-size:13px;color:#C7CCD4}

  .cuando{color:#8A919E;font-size:13px;margin:0 0 6px}

  table{width:100%;border-collapse:collapse;font-size:14px;background:#fff;
        border:1px solid #E4E7EC;border-radius:12px;overflow:hidden}
  th,td{padding:10px 14px;text-align:left;border-bottom:1px solid #EEF0F3}
  th{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#5B6270;background:#FBFCFD}
  tr:last-child td{border-bottom:0}
  td.n{text-align:right;font-weight:700;white-space:nowrap}
  /* La barrita va DEBAJO del nombre, no en una columna aparte: así la tabla
     entra en un celular sin que nada se corte. */
  td i{display:block;height:4px;margin-top:6px;border-radius:2px;background:#D64545;min-width:2px}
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

  <?php if ($resumen['estado'] === 'ok'): ?>

    <div class="periodo">
      <?php foreach ([7 => 'Últimos 7 días', 30 => 'Últimos 30 días', 90 => 'Últimos 90 días'] as $d => $txt): ?>
        <a href="?dias=<?= $d ?>" class="<?= $d === $dias ? 'es-actual' : '' ?>"><?= $e($txt) ?></a>
      <?php endforeach; ?>
      <a class="refrescar" href="?dias=<?= $dias ?>&actualizar=1">Actualizar</a>
    </div>

    <?php if (!empty($resumen['viejo'])): ?>
      <div class="ojo">
        <strong>Estos números son los últimos que se pudieron traer.</strong>
        Google no respondió recién. Se vuelve a intentar solo; mientras tanto,
        preferimos mostrarte un dato de antes y decírtelo, que dejarte sin nada.
      </div>
    <?php endif; ?>

    <div class="numeros">
      <div class="num">
        <strong><?= $e(analitica_corto($resumen['totales']['usuarios'])) ?></strong>
        <span>Usuarios activos</span>
      </div>
      <div class="num">
        <strong><?= $e(analitica_corto($resumen['totales']['nuevos'])) ?></strong>
        <span>Usuarios nuevos</span>
      </div>
      <div class="num">
        <strong><?= $e(analitica_duracion($resumen['totales']['tiempoSeg'])) ?></strong>
        <span>Tiempo de interacción</span>
      </div>
      <div class="num">
        <strong><?= $e(analitica_corto($resumen['totales']['sesiones'])) ?></strong>
        <span>Sesiones</span>
      </div>
    </div>
    <p class="cuando">Traído de Google el <?= $e($resumen['cuando']) ?>.
       Se actualiza solo una vez por hora.</p>

    <?php if ($resumen['fuentes']): ?>
      <h2>De dónde viene la gente</h2>
      <?php $mayor = max(array_column($resumen['fuentes'], 'sesiones')) ?: 1; ?>
      <table>
        <tr><th>Fuente / medio</th><th>Sesiones</th></tr>
        <?php foreach ($resumen['fuentes'] as $f): ?>
          <tr>
            <td>
              <?= $e($f['fuente']) ?>
              <?php /* La barra es la que hace legible la tabla de un vistazo:
                       sin ella hay que comparar números a mano. */ ?>
              <i style="width: <?= (int)round($f['sesiones'] / $mayor * 100) ?>%"></i>
            </td>
            <td class="n"><?= $e(number_format($f['sesiones'], 0, ',', '.')) ?></td>
          </tr>
        <?php endforeach; ?>
      </table>
    <?php endif; ?>

  <?php elseif ($resumen['estado'] === 'sin-credencial'): ?>

    <div class="ojo">
      <strong>Falta la llave de Google para traer los números acá.</strong>
      La pantalla está lista: en cuanto exista, los datos aparecen solos.
      Mientras tanto quedan los accesos de abajo. Los pasos están en
      <code>INSTALAR-ANALITICA.md</code>.
    </div>

  <?php else: ?>

    <div class="ojo">
      <strong>No se pudo hablar con Google.</strong>
      Puede ser que la llave haya caducado o que le hayan sacado el permiso de
      lectura sobre la propiedad. Los accesos de abajo siguen funcionando.
    </div>

  <?php endif; ?>

  <h2>Mirarlo en Google</h2>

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

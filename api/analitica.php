<?php
/* ============================================================================
   VITALICA — api/analitica.php  ·  LOS NÚMEROS DE LA WEB, PARA MARKETING
   ----------------------------------------------------------------------------
   El informe mensual que marketing venía armando a mano, pero adentro del
   área interna y actualizado solo.

   POR QUÉ EXISTE
   --------------
   Hasta ahora, para ver cómo venía la web había que pedirle el enlace a
   alguien o buscarlo en un chat. Marketing entra al área interna todos los
   días para cargar noticias; que los números estén en el mismo lugar es la
   diferencia entre mirarlos cada semana y mirarlos cuando alguien se acuerda.

   NO ES SOLO ADMIN. sesion_exigir() y no sesion_exigir_admin(): mirar cuánta
   gente entró no es una decisión, es información. Marketing tiene que poder
   abrirla sin depender de que le den permisos de administrador.

   POR QUÉ ESTÁ OSCURA
   -------------------
   Es la misma paleta del sitio (negro de marca + naranja Vitalica). Una
   pantalla gris claro con un recuadro de Google adentro se veía prestada;
   esta se ve parte de la casa, que es lo que mira marketing todos los días.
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

   Ya está confirmado cuál es: el sitio manda a G-TE97P39PW1, que es el flujo
   web de "Vitalica E.A.S" (cuenta 384780653, propiedad 524954337). La otra
   propiedad que circulaba (a276510302) es la de Camping 44. */
$PROPIEDAD_GA   = 'https://analytics.google.com/analytics/web/#/a384780653p524954337/reports/intelligenthome';
$SEARCH_CONSOLE = 'https://search.google.com/search-console?resource_id=sc-domain:vitalica.com.py';

/* El mismo resumen armado en Looker Studio, por si alguien quiere jugar con
   los filtros o bajarlo en PDF para mandar por WhatsApp. */
$LOOKER = 'https://lookerstudio.google.com/reporting/c52cf02f-c20b-43ea-a2dd-262154adc3a9';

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

/* Los cuatro números de arriba, en el mismo orden que el informe que marketing
   ya viene leyendo. Se arma acá para que el HTML de abajo sea una sola línea
   repetida y no cuatro bloques casi iguales. */
$ok = ($resumen['estado'] === 'ok');
$TARJETAS = [
    ['Usuarios activos',      $ok ? analitica_corto($resumen['totales']['usuarios'])     : '—'],
    ['Usuarios nuevos',       $ok ? analitica_corto($resumen['totales']['nuevos'])       : '—'],
    ['Tiempo de interacción', $ok ? analitica_duracion($resumen['totales']['tiempoSeg']) : '—'],
    ['Sesiones',              $ok ? analitica_corto($resumen['totales']['sesiones'])     : '—'],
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
<link rel="icon" href="../favicon.ico" sizes="any">
<style>
  /* La paleta es la del sitio: negro de marca + naranja Vitalica. */
  :root{
    --negro:#0F0F10; --panel:#17181B; --panel2:#1E2024; --linea:#2A2D33;
    --naranja:#EF7D2A; --naranja-claro:#FFA765;
    --texto:#F3F4F6; --apagado:#9BA2AD;
  }
  *{box-sizing:border-box}
  body{margin:0;padding:0 0 70px;background:var(--negro);color:var(--texto);
       font:15px/1.65 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;
       -webkit-font-smoothing:antialiased}
  a{color:inherit}
  .caja{max-width:1040px;margin:0 auto;padding:0 20px}

  /* --- Banda de arriba ---------------------------------------------------
     El informe que circula por WhatsApp arranca con una banda negra y el
     título en mayúsculas. Se mantiene, porque es lo que marketing reconoce. */
  .banda{background:linear-gradient(120deg,#121316 0%,#1B1D22 55%,#241A12 100%);
         border-bottom:1px solid var(--linea);padding:30px 0 26px;margin-bottom:28px}
  .banda .caja{display:flex;align-items:flex-end;gap:18px;flex-wrap:wrap}
  .banda h1{font-size:13px;letter-spacing:.18em;text-transform:uppercase;
            color:var(--naranja);margin:0 0 6px;font-weight:700}
  .banda p{margin:0;font-size:27px;font-weight:800;letter-spacing:-.02em;line-height:1.1}
  .quien{margin-left:auto;font-size:13px;color:var(--apagado);text-align:right}
  .quien a{color:var(--naranja-claro);text-decoration:none}
  .quien a:hover{text-decoration:underline}

  /* --- Selector de período ------------------------------------------------ */
  .periodo{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:18px}
  .periodo a{font-size:13.5px;color:var(--apagado);text-decoration:none;
             padding:7px 15px;border-radius:999px;border:1px solid var(--linea);
             background:var(--panel);transition:.15s}
  .periodo a:hover{border-color:#3A3E46;color:var(--texto)}
  .periodo a.es-actual{background:var(--naranja);border-color:var(--naranja);
                       color:#1A0D03;font-weight:700}
  .periodo .refrescar{margin-left:auto;color:var(--naranja-claro);
                      border-color:#46341F;background:#1C1611}

  /* --- Los cuatro números ------------------------------------------------- */
  .numeros{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
           gap:14px;margin-bottom:12px}
  .num{position:relative;background:var(--panel);border:1px solid var(--linea);
       border-radius:16px;padding:22px 22px 20px;overflow:hidden}
  .num::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;
               background:linear-gradient(90deg,var(--naranja),#FFC48A)}
  .num strong{display:block;font-size:40px;line-height:1;font-weight:800;
              letter-spacing:-.03em}
  .num span{display:block;margin-top:9px;font-size:12.5px;letter-spacing:.06em;
            text-transform:uppercase;color:var(--apagado)}
  .cuando{color:#6E757F;font-size:12.5px;margin:0 0 30px}

  /* --- Secciones ---------------------------------------------------------- */
  h2{font-size:12.5px;letter-spacing:.16em;text-transform:uppercase;
     color:var(--apagado);margin:34px 0 14px;font-weight:700}

  .panel{background:var(--panel);border:1px solid var(--linea);border-radius:16px;
         overflow:hidden}

  /* --- Tabla de fuentes ---------------------------------------------------
     La barra va DEBAJO del nombre, no en una columna aparte: así entra en un
     celular sin que se corte nada. */
  table{width:100%;border-collapse:collapse;font-size:14.5px}
  th,td{padding:13px 20px;text-align:left;border-bottom:1px solid #212429}
  th{font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;
     color:#767D88;background:#131417;font-weight:700}
  tr:last-child td{border-bottom:0}
  td.n{text-align:right;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
  td i{display:block;height:5px;margin-top:8px;border-radius:3px;min-width:3px;
       background:linear-gradient(90deg,var(--naranja),#FFB873)}

  /* --- Tarjetas de enlace -------------------------------------------------- */
  .enlaces{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}
  .tarjeta{display:block;background:var(--panel);border:1px solid var(--linea);
           border-radius:14px;padding:18px 20px;text-decoration:none;color:inherit;
           transition:.15s}
  .tarjeta:hover{border-color:var(--naranja);background:var(--panel2)}
  .tarjeta strong{display:block;font-size:15px;margin-bottom:4px}
  .tarjeta span{color:var(--apagado);font-size:13.5px;line-height:1.55}

  /* --- Glosario ------------------------------------------------------------ */
  .glosario{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));
            gap:12px;margin:0}
  .glosario div{background:var(--panel);border:1px solid var(--linea);
                border-radius:14px;padding:16px 18px}
  .glosario dt{font-weight:700;font-size:14px;margin:0 0 3px}
  .glosario dd{margin:0;color:var(--apagado);font-size:13.5px;line-height:1.55}

  /* --- Avisos --------------------------------------------------------------- */
  .ojo{background:#1C1611;border:1px solid #46341F;color:#F0D5B6;
       border-radius:14px;padding:16px 18px;font-size:14px;margin-bottom:20px}
  .ojo strong{color:#FFC48A}
  .ojo code{font-family:ui-monospace,Consolas,monospace;background:#241B12;
            padding:2px 7px;border-radius:5px;font-size:13px}

  .dato{background:var(--panel);border:1px solid var(--linea);border-radius:14px;
        padding:18px 20px;font-size:14px}
  .dato code{font-family:ui-monospace,Consolas,monospace;background:#121316;
             border:1px solid var(--linea);padding:3px 9px;border-radius:6px;
             font-size:13.5px;color:var(--naranja-claro)}
  .dato p{margin:8px 0 0;color:var(--apagado);font-size:13.5px;line-height:1.6}

  @media (max-width:620px){
    .banda p{font-size:22px}
    .num strong{font-size:32px}
    .quien{margin-left:0;text-align:left;width:100%}
  }
</style>
</head>
<body>

<div class="banda">
  <div class="caja">
    <div>
      <h1>Página web · Resultados Google Analytics</h1>
      <p>Cómo viene vitalica.com.py</p>
    </div>
    <div class="quien">
      <?= $e($yo['nombre'] ?: $yo['usuario']) ?><br>
      <a href="acceso.php">← Menú</a> · <a href="?salir=1">Salir</a>
    </div>
  </div>
</div>

<div class="caja">

  <div class="periodo">
    <?php foreach ([7 => 'Últimos 7 días', 30 => 'Últimos 30 días', 90 => 'Últimos 90 días'] as $d => $txt): ?>
      <a href="?dias=<?= $d ?>" class="<?= $d === $dias ? 'es-actual' : '' ?>"><?= $e($txt) ?></a>
    <?php endforeach; ?>
    <a class="refrescar" href="?dias=<?= $dias ?>&amp;actualizar=1">Actualizar</a>
  </div>

  <?php if (!empty($resumen['viejo'])): ?>
    <div class="ojo">
      <strong>Estos números son los últimos que se pudieron traer.</strong>
      Google no respondió recién. Se vuelve a intentar solo; mientras tanto,
      preferimos mostrarte un dato de antes y decírtelo, que dejarte sin nada.
    </div>
  <?php elseif ($resumen['estado'] === 'sin-credencial'): ?>
    <div class="ojo">
      <strong>Falta el permiso de Google para traer los números acá.</strong>
      La pantalla está terminada: en cuanto el servidor pueda leer la propiedad,
      los números aparecen solos en los recuadros de abajo.
      <?php if (sesion_es_admin()): ?>
        Se conecta una sola vez desde
        <a href="analitica-autorizar.php" style="color:#FFC48A">Conectar con Google</a>.
      <?php else: ?>
        Se conecta una sola vez desde el área interna; pedíselo a quien administra.
      <?php endif; ?>
    </div>
  <?php elseif (!$ok): ?>
    <div class="ojo">
      <strong>No se pudo hablar con Google.</strong>
      Puede ser que el permiso haya caducado o que le hayan sacado la lectura
      sobre la propiedad. Los accesos de más abajo siguen funcionando.
    </div>
  <?php endif; ?>

  <div class="numeros">
    <?php foreach ($TARJETAS as $t): ?>
      <div class="num">
        <strong><?= $e($t[1]) ?></strong>
        <span><?= $e($t[0]) ?></span>
      </div>
    <?php endforeach; ?>
  </div>

  <?php if ($ok): ?>
    <p class="cuando">Traído de Google el <?= $e($resumen['cuando']) ?>.
       Se actualiza solo una vez por hora.</p>
  <?php else: ?>
    <p class="cuando">Todavía sin conexión con Google.</p>
  <?php endif; ?>

  <?php if ($ok && $resumen['fuentes']): ?>
    <h2>Principales fuentes de adquisición de tráfico</h2>
    <?php $mayor = max(array_column($resumen['fuentes'], 'sesiones')) ?: 1; ?>
    <div class="panel">
      <table>
        <tr><th>Fuente / medio de la sesión</th><th style="text-align:right">Sesiones</th></tr>
        <?php foreach ($resumen['fuentes'] as $f): ?>
          <tr>
            <td>
              <?= $e($f['fuente']) ?>
              <i style="width: <?= (int)round($f['sesiones'] / $mayor * 100) ?>%"></i>
            </td>
            <td class="n"><?= $e(number_format($f['sesiones'], 0, ',', '.')) ?></td>
          </tr>
        <?php endforeach; ?>
      </table>
    </div>
  <?php endif; ?>

  <h2>Mirarlo en Google</h2>
  <div class="enlaces">
    <a class="tarjeta" href="<?= $e($PROPIEDAD_GA) ?>" target="_blank" rel="noopener">
      <strong>Google Analytics →</strong>
      <span>La propiedad Vitalica E.A.S, con todo el detalle: páginas, países,
            dispositivos, embudos.</span>
    </a>
    <a class="tarjeta" href="<?= $e($LOOKER) ?>" target="_blank" rel="noopener">
      <strong>Informe para compartir →</strong>
      <span>El mismo resumen en Looker Studio, con filtros de fecha y descarga
            en PDF para mandar por WhatsApp.</span>
    </a>
    <a class="tarjeta" href="<?= $e($SEARCH_CONSOLE) ?>" target="_blank" rel="noopener">
      <strong>Search Console →</strong>
      <span>Con qué palabras nos encuentra la gente en Google. Es lo que
            Analytics no cuenta: lo que pasa ANTES del clic.</span>
    </a>
  </div>

  <h2>Qué manda el sitio</h2>
  <div class="dato">
    Identificador de medición: <code><?= $e($idMedicion) ?></code>
    <p>Se configura en <code>assets/js/data.js</code> y se lee desde ahí, así que
       lo que ves acá es lo que el sitio está mandando de verdad. Solo se carga
       después de que el visitante acepta el cartel de cookies: quien rechaza no
       se mide.</p>
  </div>

  <h2>Qué significa cada número</h2>
  <dl class="glosario">
    <?php foreach ($GLOSARIO as $g): ?>
      <div>
        <dt><?= $e($g[0]) ?></dt>
        <dd><?= $e($g[1]) ?></dd>
      </div>
    <?php endforeach; ?>
  </dl>

</div>
</body>
</html>

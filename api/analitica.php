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

   SE LEE POR MES, NO POR "ÚLTIMOS N DÍAS"
   ---------------------------------------
   El informe que circula se arma por mes —"durante agosto la web registró"—
   y así es como lo piden. Los últimos 7 / 30 / 90 días quedan abajo, que para
   mirar si una campaña movió algo esta semana siguen siendo lo práctico.

   CADA NÚMERO VIENE CON SU COMPARACIÓN
   ------------------------------------
   Un número solo no dice nada: 240 sesiones puede ser una fiesta o un
   desastre. Al lado va contra cuánto fue el mismo tramo del mes anterior, que
   es la única forma de que alguien pueda decidir algo mirando esto.

   NO ES SOLO ADMIN. sesion_exigir() y no sesion_exigir_admin(): mirar cuánta
   gente entró no es una decisión, es información. Marketing tiene que poder
   abrirla sin depender de que le den permisos de administrador.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/analitica-datos.php';

if (isset($_GET['salir'])) { sesion_salir(); header('Location: acceso.php'); exit; }
sesion_exigir();

$yo = sesion_usuario();

/* Qué período se mira, y contra cuál se compara. Toda esa cuenta vive en
   analitica-datos.php: acá solo se dibuja. */
$periodo = analitica_periodo($_GET);

/* "Actualizar" saltea la caché. Existe porque alguien que acaba de publicar
   algo quiere ver si movió, y esperar una hora no es una opción. */
$resumen = analitica_resumen($periodo, isset($_GET['actualizar']));

/* --- Dónde mirar ------------------------------------------------------------
   Estos enlaces no son secretos: llevan a Google, que pide su propio usuario.
   Si mañana cambia la propiedad, se cambian acá y en ningún otro lado.

   Ya está confirmado cuál es: el sitio manda a G-TE97P39PW1, que es el flujo
   web de "Vitalica E.A.S" (cuenta 384780653, propiedad 524954337). La otra
   propiedad que circulaba (a276510302) es la de Camping 44. */
$PROPIEDAD_GA   = 'https://analytics.google.com/analytics/web/#/a384780653p524954337/reports/intelligenthome';
$SEARCH_CONSOLE = 'https://search.google.com/search-console?resource_id=sc-domain:vitalica.com.py';
$LOOKER         = 'https://lookerstudio.google.com/reporting/c52cf02f-c20b-43ea-a2dd-262154adc3a9';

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

/* Los nombres que Google guarda son los que puso el programador. Para marketing
   no significan nada, así que se traducen. Lo que no esté acá se muestra tal
   cual: es preferible un nombre raro a esconder un evento. */
$NOMBRE_EVENTO = [
    'page_view'        => 'Páginas vistas',
    'session_start'    => 'Sesiones iniciadas',
    'first_visit'      => 'Primera visita al sitio',
    'user_engagement'  => 'Interacción con la página',
    'scroll'           => 'Bajaron hasta el final',
    'click'            => 'Clics que salen del sitio',
    'file_download'    => 'Descargas (catálogo PDF)',
    'form_start'       => 'Empezaron un formulario',
    'form_submit'      => 'Enviaron un formulario',
    'pedido_whatsapp'  => 'Pedidos por WhatsApp',
    'popup_mostrado'   => 'Pop-up mostrado',
    'view_item'        => 'Fichas de producto abiertas',
    'add_to_cart'      => 'Agregados al carrito',
    'begin_checkout'   => 'Empezaron a comprar',
    'purchase'         => 'Compras',
    'view_item_list'   => 'Listados de productos vistos',
    'search'           => 'Búsquedas en el sitio',
];

$NOMBRE_EQUIPO = ['mobile' => 'Celular', 'desktop' => 'Computadora',
                  'tablet' => 'Tablet',  'smart tv' => 'Smart TV'];

$GLOSARIO = [
    ['Usuarios activos', 'Personas distintas que visitaron el sitio en el período. Es el tamaño real de la audiencia.'],
    ['Usuarios nuevos',  'Los que entraron por primera vez. Dice si estamos llegando a gente nueva o siempre a la misma.'],
    ['Sesiones',         'Visitas totales. Una misma persona puede generar varias.'],
    ['Tiempo de interacción', 'Cuánto se queda alguien mirando de verdad. Si baja de golpe, algo se rompió o se volvió lento.'],
    ['Páginas por sesión', 'Cuántas pantallas mira cada visita. Si es 1, entran y se van sin recorrer nada.'],
    ['Orgánica',         'Llegaron buscando en Google, sin que paguemos. Es el tráfico que más barato sale y más tarda en construirse.'],
    ['Directo',          'Escribieron la dirección o entraron por un marcador. Suele ser gente que ya nos conoce.'],
    ['Referido',         'Llegaron desde otro sitio: Linktree, Instagram, un blog.'],
    ['Apariciones',      'Cuántas veces salimos en los resultados de Google, aunque nadie haya entrado. Mide si Google nos muestra.'],
    ['Puesto promedio',  'En qué lugar de la lista aparecemos. Del 1 al 10 es la primera página; del 11 para arriba casi nadie llega.'],
];

$ok  = ($resumen['estado'] === 'ok');
$T   = $ok ? $resumen['totales'] : [];
$P   = $ok ? ($resumen['previos'] ?? null) : null;
$eve = $ok ? ($resumen['eventos'] ?? []) : [];

/* Los cuatro de arriba, en el mismo orden que el informe que marketing ya lee. */
$TARJETAS = [
    ['Usuarios activos',      $ok ? analitica_corto($T['usuarios']) : '—',
     $ok ? analitica_variacion($T['usuarios'], $P['usuarios'] ?? null) : null],
    ['Usuarios nuevos',       $ok ? analitica_corto($T['nuevos']) : '—',
     $ok ? analitica_variacion($T['nuevos'], $P['nuevos'] ?? null) : null],
    ['Tiempo de interacción', $ok ? analitica_duracion($T['tiempoSeg']) : '—',
     $ok ? analitica_variacion($T['tiempoSeg'], $P['tiempoSeg'] ?? null) : null],
    ['Sesiones',              $ok ? analitica_corto($T['sesiones']) : '—',
     $ok ? analitica_variacion($T['sesiones'], $P['sesiones'] ?? null) : null],
];

/* Páginas por sesión: no viene de Google, se divide acá. */
$porSesion = ($ok && $T['sesiones'] > 0)
    ? number_format($T['vistas'] / $T['sesiones'], 1, ',', '.') : '—';

$pedidos = analitica_evento($eve, 'pedido_whatsapp');

/* El enlace de cada botón del selector conserva el resto de la dirección. */
$link = function (array $cambios): string {
    $q = array_merge(array_intersect_key($_GET, ['mes' => 1, 'dias' => 1]), $cambios);
    $q = array_filter($q, fn($v) => $v !== null);
    return '?' . http_build_query($q);
};

$e = fn($t): string => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');

/* Para las barras: el valor más alto manda el 100 %. */
$tope = function (array $filas, string $campo): int {
    $m = 0;
    foreach ($filas as $f) $m = max($m, (int)$f[$campo]);
    return $m ?: 1;
};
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
    --verde:#3FB984; --rojo:#E4705F;
    --texto:#F3F4F6; --apagado:#9BA2AD;
  }
  *{box-sizing:border-box}
  body{margin:0;padding:0 0 70px;background:var(--negro);color:var(--texto);
       font:15px/1.65 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;
       -webkit-font-smoothing:antialiased}
  a{color:inherit}
  .caja{max-width:1100px;margin:0 auto;padding:0 20px}

  /* --- Banda de arriba ---------------------------------------------------
     El informe que circula por WhatsApp arranca con una banda negra y el
     título en mayúsculas. Se mantiene, porque es lo que marketing reconoce. */
  .banda{background:linear-gradient(120deg,#121316 0%,#1B1D22 55%,#241A12 100%);
         border-bottom:1px solid var(--linea);padding:30px 0 26px;margin-bottom:24px}
  .banda .caja{display:flex;align-items:flex-end;gap:18px;flex-wrap:wrap}
  .banda h1{font-size:13px;letter-spacing:.18em;text-transform:uppercase;
            color:var(--naranja);margin:0 0 6px;font-weight:700}
  .banda p{margin:0;font-size:27px;font-weight:800;letter-spacing:-.02em;line-height:1.1}
  .banda .rango{display:block;margin-top:5px;font-size:13.5px;font-weight:400;
                color:var(--apagado);letter-spacing:0}
  .quien{margin-left:auto;font-size:13px;color:var(--apagado);text-align:right}
  .quien a{color:var(--naranja-claro);text-decoration:none}
  .quien a:hover{text-decoration:underline}

  /* --- Selector de período ------------------------------------------------ */
  /* Se acomodan en varias filas en vez de scrollear. Chrome en Windows dibuja
     la barra de scroll siempre, no solo al pasar el mouse: quedaba una franja
     gris cruzando la pantalla, y encima dejaba meses escondidos a la derecha. */
  .meses{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:12px}
  .meses a{font-size:13.5px;color:var(--apagado);text-decoration:none;
           padding:7px 14px;border-radius:999px;border:1px solid var(--linea);
           background:var(--panel);white-space:nowrap;transition:.15s}
  .meses a:hover{border-color:#3A3E46;color:var(--texto)}
  .meses a.es-actual{background:var(--naranja);border-color:var(--naranja);
                     color:#1A0D03;font-weight:700}
  .rapidos{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-bottom:22px;
           font-size:13px}
  .rapidos span{color:#6E757F;margin-right:4px}
  .rapidos a{color:var(--apagado);text-decoration:none;padding:5px 12px;
             border-radius:999px;border:1px solid var(--linea);background:var(--panel)}
  .rapidos a.es-actual{background:#24262B;color:var(--texto);border-color:#3A3E46}
  .rapidos .refrescar{margin-left:auto;color:var(--naranja-claro);
                      border-color:#46341F;background:#1C1611}

  /* --- Los cuatro números ------------------------------------------------- */
  .numeros{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));
           gap:14px;margin-bottom:14px}
  .num{position:relative;background:var(--panel);border:1px solid var(--linea);
       border-radius:16px;padding:22px 22px 20px;overflow:hidden}
  .num::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;
               background:linear-gradient(90deg,var(--naranja),#FFC48A)}
  .num strong{display:block;font-size:40px;line-height:1;font-weight:800;
              letter-spacing:-.03em}
  .num span{display:block;margin-top:9px;font-size:12.5px;letter-spacing:.06em;
            text-transform:uppercase;color:var(--apagado)}
  .var{display:inline-block;margin-top:10px;font-size:12.5px;font-weight:700;
       padding:3px 9px;border-radius:999px}
  .var.sube{background:#10261D;color:var(--verde)}
  .var.baja{background:#2A1715;color:var(--rojo)}
  .var.igual{background:#1F2126;color:var(--apagado)}
  .var em{font-style:normal;font-weight:400;color:var(--apagado)}

  /* --- Segunda fila, más chica -------------------------------------------- */
  .chicos{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));
          gap:14px;margin-bottom:10px}
  .chico{background:var(--panel);border:1px solid var(--linea);border-radius:14px;
         padding:16px 18px;display:flex;align-items:baseline;gap:10px}
  .chico b{font-size:24px;font-weight:800;letter-spacing:-.02em}
  .chico span{font-size:13px;color:var(--apagado)}
  .chico.destacado{border-color:#46341F;background:#1C1611}
  .chico.destacado b{color:var(--naranja-claro)}
  .cuando{color:#6E757F;font-size:12.5px;margin:0 0 30px}

  /* --- Secciones ---------------------------------------------------------- */
  h2{font-size:12.5px;letter-spacing:.16em;text-transform:uppercase;
     color:var(--apagado);margin:34px 0 14px;font-weight:700}
  /* Dos columnas, no tres: con cuatro paneles, tres columnas dejan uno solo
     colgando abajo. A 2x2 cierra parejo, y en celular se apilan igual. */
  .dos{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px}
  .dos h2{margin-top:0}
  .panel{background:var(--panel);border:1px solid var(--linea);border-radius:16px;
         overflow:hidden}

  /* --- Gráfico de barras por día ------------------------------------------
     Sin librerías: son divs con una altura en porcentaje. Una dependencia de
     300 KB para dibujar treinta barritas no se paga. */
  .grafico{display:flex;align-items:flex-end;gap:3px;height:140px;padding:16px 18px 10px}
  .grafico div{flex:1;min-width:3px;border-radius:3px 3px 0 0;
               background:linear-gradient(180deg,#FFB873,var(--naranja));
               min-height:2px;position:relative}
  .grafico div:hover{background:#FFD3AB}
  .pieGrafico{display:flex;justify-content:space-between;padding:0 18px 14px;
              font-size:11.5px;color:#6E757F}

  /* --- Tablas -------------------------------------------------------------
     La barra va DEBAJO del nombre, no en una columna aparte: así entra en un
     celular sin que se corte nada. */
  table{width:100%;border-collapse:collapse;font-size:14.5px}
  th,td{padding:12px 18px;text-align:left;border-bottom:1px solid #212429}
  th{font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;
     color:#767D88;background:#131417;font-weight:700}
  tr:last-child td{border-bottom:0}
  td.n{text-align:right;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
  td .nom{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
          max-width:360px}
  td i{display:block;height:5px;margin-top:8px;border-radius:3px;min-width:3px;
       background:linear-gradient(90deg,var(--naranja),#FFB873)}
  td i.azul{background:linear-gradient(90deg,#4C8DD6,#7FB3E8)}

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
    td .nom{max-width:190px}
  }
</style>
</head>
<body>

<div class="banda">
  <div class="caja">
    <div>
      <h1>Página web · Resultados Google Analytics</h1>
      <p><?= $e($periodo['titulo']) ?>
        <span class="rango">vitalica.com.py ·
          <?= $e(date('d/m/Y', strtotime($periodo['desde']))) ?> al
          <?= $e(date('d/m/Y', strtotime($periodo['hasta']))) ?></span>
      </p>
    </div>
    <div class="quien">
      <?= $e($yo['nombre'] ?: $yo['usuario']) ?><br>
      <a href="acceso.php">← Menú</a> · <a href="?salir=1">Salir</a>
    </div>
  </div>
</div>

<div class="caja">

  <div class="meses">
    <?php foreach (analitica_meses(12) as $m): ?>
      <a href="?mes=<?= $e($m['clave']) ?>"
         class="<?= ($periodo['modo'] === 'mes' && $periodo['mes'] === $m['clave']) ? 'es-actual' : '' ?>"
      ><?= $e($m['etiqueta']) ?></a>
    <?php endforeach; ?>
  </div>

  <div class="rapidos">
    <span>O por tramo:</span>
    <?php foreach ([7 => '7 días', 30 => '30 días', 90 => '90 días'] as $d => $txt): ?>
      <a href="?dias=<?= $d ?>"
         class="<?= ($periodo['modo'] === 'dias' && $periodo['dias'] === $d) ? 'es-actual' : '' ?>"
      ><?= $e($txt) ?></a>
    <?php endforeach; ?>
    <a class="refrescar" href="<?= $e($link(['actualizar' => 1])) ?>">Actualizar</a>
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
      los números aparecen solos.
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
        <?php if ($t[2]): ?>
          <span class="var <?= $e($t[2]['signo']) ?>"><?= $e($t[2]['texto']) ?>
            <em>vs <?= $e($periodo['pTitulo']) ?></em></span>
        <?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>

  <?php if ($ok): ?>
    <div class="chicos">
      <div class="chico destacado">
        <b><?= $e(number_format($pedidos, 0, ',', '.')) ?></b>
        <span>pedidos por WhatsApp</span>
      </div>
      <div class="chico">
        <b><?= $e(analitica_corto($T['vistas'])) ?></b>
        <span>páginas vistas</span>
      </div>
      <div class="chico">
        <b><?= $e($porSesion) ?></b>
        <span>páginas por sesión</span>
      </div>
    </div>

    <p class="cuando">Traído de Google el <?= $e($resumen['cuando']) ?>.
       Se actualiza solo una vez por hora.</p>
  <?php else: ?>
    <p class="cuando">Todavía sin conexión con Google.</p>
  <?php endif; ?>

  <?php if ($ok && count($resumen['diario']) > 1): ?>
    <h2>Sesiones día por día</h2>
    <?php $maxDia = $tope($resumen['diario'], 'sesiones'); ?>
    <div class="panel">
      <div class="grafico">
        <?php foreach ($resumen['diario'] as $d): ?>
          <div style="height: <?= (int)round($d['sesiones'] / $maxDia * 100) ?>%"
               title="<?= $e($d['fecha'] . ': ' . $d['sesiones'] . ' sesiones') ?>"></div>
        <?php endforeach; ?>
      </div>
      <div class="pieGrafico">
        <span><?= $e($resumen['diario'][0]['fecha']) ?></span>
        <span>máximo: <?= $e($maxDia) ?> sesiones en un día</span>
        <span><?= $e(end($resumen['diario'])['fecha']) ?></span>
      </div>
    </div>
  <?php endif; ?>

  <?php if ($ok): ?>
    <div class="dos" style="margin-top:34px">

      <?php if ($resumen['fuentes']): ?>
        <div>
          <h2>De dónde viene la gente</h2>
          <?php $mx = $tope($resumen['fuentes'], 'sesiones'); ?>
          <div class="panel">
            <table>
              <tr><th>Fuente / medio</th><th style="text-align:right">Sesiones</th></tr>
              <?php foreach ($resumen['fuentes'] as $f): ?>
                <tr>
                  <td><span class="nom"><?= $e($f['fuente']) ?></span>
                      <i style="width: <?= (int)round($f['sesiones'] / $mx * 100) ?>%"></i></td>
                  <td class="n"><?= $e(number_format($f['sesiones'], 0, ',', '.')) ?></td>
                </tr>
              <?php endforeach; ?>
            </table>
          </div>
        </div>
      <?php endif; ?>

      <?php if ($resumen['paginas']): ?>
        <div>
          <h2>Qué miran</h2>
          <?php $mx = $tope($resumen['paginas'], 'numero'); ?>
          <div class="panel">
            <table>
              <tr><th>Página</th><th style="text-align:right">Vistas</th></tr>
              <?php foreach ($resumen['paginas'] as $p): ?>
                <tr>
                  <td><span class="nom"><?= $e($p['clave']) ?></span>
                      <i class="azul" style="width: <?= (int)round($p['numero'] / $mx * 100) ?>%"></i></td>
                  <td class="n"><?= $e(number_format($p['numero'], 0, ',', '.')) ?></td>
                </tr>
              <?php endforeach; ?>
            </table>
          </div>
        </div>
      <?php endif; ?>

      <?php if ($resumen['equipos']): ?>
        <div>
          <h2>Con qué entran</h2>
          <?php
            $totalEq = 0;
            foreach ($resumen['equipos'] as $q) $totalEq += $q['numero'];
            $totalEq = $totalEq ?: 1;
          ?>
          <div class="panel">
            <table>
              <tr><th>Dispositivo</th><th style="text-align:right">Sesiones</th></tr>
              <?php foreach ($resumen['equipos'] as $q): ?>
                <tr>
                  <td><span class="nom"><?= $e($NOMBRE_EQUIPO[$q['clave']] ?? $q['clave']) ?>
                      · <?= (int)round($q['numero'] / $totalEq * 100) ?> %</span>
                      <i style="width: <?= (int)round($q['numero'] / $totalEq * 100) ?>%"></i></td>
                  <td class="n"><?= $e(number_format($q['numero'], 0, ',', '.')) ?></td>
                </tr>
              <?php endforeach; ?>
            </table>
          </div>
        </div>
      <?php endif; ?>

      <?php if ($resumen['ciudades']): ?>
        <div>
          <h2>Desde dónde</h2>
          <?php $mx = $tope($resumen['ciudades'], 'numero'); ?>
          <div class="panel">
            <table>
              <tr><th>Ciudad</th><th style="text-align:right">Usuarios</th></tr>
              <?php foreach ($resumen['ciudades'] as $c): ?>
                <tr>
                  <td><span class="nom"><?= $e($c['clave'] !== '(not set)' ? $c['clave'] : 'Sin determinar') ?></span>
                      <i class="azul" style="width: <?= (int)round($c['numero'] / $mx * 100) ?>%"></i></td>
                  <td class="n"><?= $e(number_format($c['numero'], 0, ',', '.')) ?></td>
                </tr>
              <?php endforeach; ?>
            </table>
          </div>
        </div>
      <?php endif; ?>

    </div>

    <?php /* --- Search Console ----------------------------------------------
             Analytics empieza a contar cuando la persona ya entró. Esto es lo
             que pasó ANTES: qué escribió en Google, cuántas veces aparecimos y
             en qué puesto. Es lo único de toda la pantalla sobre lo que se
             puede actuar escribiendo algo. */ ?>
    <h2>Con qué palabras nos buscan en Google</h2>
    <?php if ($resumen['buscado'] === null): ?>
      <div class="ojo">
        <strong>Search Console todavía no está conectado.</strong>
        <?php if (sesion_es_admin()): ?>
          El permiso que se concedió es el de Analytics nada más. Entrá a
          <a href="analitica-autorizar.php" style="color:#FFC48A">Conectar con Google</a>
          y autorizá de nuevo: ahora se piden los dos juntos, y no hay que
          volver a cargar el ID ni el secreto.
        <?php else: ?>
          Hay que volver a autorizar desde el área interna para que se sumen los
          datos de búsqueda. Pedíselo a quien administra.
        <?php endif; ?>
      </div>
    <?php elseif (!$resumen['busquedas']): ?>
      <div class="panel" style="padding:18px 20px;color:var(--apagado);font-size:14px">
        Search Console contestó, pero todavía no hay búsquedas registradas en
        este período. Los datos tardan dos o tres días en consolidarse.
      </div>
    <?php else: ?>
      <div class="chicos" style="margin-bottom:14px">
        <div class="chico destacado">
          <b><?= $e(number_format($resumen['buscado']['clics'], 0, ',', '.')) ?></b>
          <span>clics desde la búsqueda</span>
        </div>
        <div class="chico">
          <b><?= $e(analitica_corto($resumen['buscado']['impresiones'])) ?></b>
          <span>veces que aparecimos</span>
        </div>
        <div class="chico">
          <b><?= $e(number_format($resumen['buscado']['posicion'], 1, ',', '.')) ?></b>
          <span>puesto promedio</span>
        </div>
      </div>
      <?php $mx = $tope($resumen['busquedas'], 'impresiones'); ?>
      <div class="panel">
        <table>
          <tr>
            <th>Lo que escribieron</th>
            <th style="text-align:right">Clics</th>
            <th style="text-align:right">Apariciones</th>
            <th style="text-align:right">Puesto</th>
          </tr>
          <?php foreach ($resumen['busquedas'] as $b): ?>
            <tr>
              <td><span class="nom"><?= $e($b['texto']) ?></span>
                  <i class="azul" style="width: <?= (int)round($b['impresiones'] / $mx * 100) ?>%"></i></td>
              <td class="n"><?= $e(number_format($b['clics'], 0, ',', '.')) ?></td>
              <td class="n"><?= $e(number_format($b['impresiones'], 0, ',', '.')) ?></td>
              <td class="n"><?= $e(number_format($b['posicion'], 1, ',', '.')) ?></td>
            </tr>
          <?php endforeach; ?>
        </table>
      </div>
      <p class="cuando" style="margin-top:10px">Search Console tarda dos o tres días
         en consolidar, así que los últimos días del período pueden venir cortos.</p>
    <?php endif; ?>

    <?php if ($eve): ?>
      <h2>Qué hace la gente en el sitio</h2>
      <?php $mx = $tope($eve, 'numero'); ?>
      <div class="panel">
        <table>
          <tr><th>Acción</th><th style="text-align:right">Veces</th></tr>
          <?php foreach ($eve as $v): ?>
            <tr>
              <td><span class="nom"><?= $e($NOMBRE_EVENTO[$v['clave']] ?? $v['clave']) ?></span>
                  <i style="width: <?= (int)round($v['numero'] / $mx * 100) ?>%"></i></td>
              <td class="n"><?= $e(number_format($v['numero'], 0, ',', '.')) ?></td>
            </tr>
          <?php endforeach; ?>
        </table>
      </div>
    <?php endif; ?>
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

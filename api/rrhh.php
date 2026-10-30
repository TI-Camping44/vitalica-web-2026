<?php
/* ============================================================================
   VITALICA — api/rrhh.php  ·  POSTULACIONES
   ----------------------------------------------------------------------------
   Lo que entra por trabaja-con-nosotros.html, para capital humano.

   QUIÉN ENTRA
   El rol 'rrhh' y los administradores. Ver el comentario en api/usuarios.php:
   quien selecciona no tiene por qué ver los pedidos de los clientes, y quien
   despacha pedidos no tiene por qué leer los CV.

   CÓMO GUARDA
   Igual que los pedidos: postulaciones.jsonl no se toca nunca --es lo que la
   persona mandó y tiene que quedar tal cual-- y los cambios (estado, nota,
   quién la miró) van a postulaciones-estados.json, indexado por id.

   EL CV NO ES UN ENLACE, ES UNA DESCARGA DEL SERVIDOR
   El archivo vive en almacen/cv/, que no es alcanzable desde internet
   (verificado: 403, incluso para una ruta que todavía no existe). Para verlo
   hay que pasar por acá, con sesión iniciada. El nombre del archivo sale
   SIEMPRE del registro, nunca de la URL: lo único que viaja en la URL es el
   id de la postulación.

   SE PUEDE BORRAR UN CV
   A propósito. Un buzón de postulaciones que nunca olvida a nadie es un
   problema esperando: son datos personales de gente que ni siquiera trabaja
   acá. Borrar el CV deja la ficha --para saber que esa persona se postuló y
   cuándo-- y se lleva el archivo pesado, que es donde está casi todo el dato
   sensible.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/usuarios.php';
sesion_exigir_rol(['rrhh'], 'capital humano');

$cfg     = sesion_config();
$carpeta = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');
$dirCv   = $carpeta . '/cv';
$yo      = sesion_usuario();

/* El orden es el del proceso: define el botón "siguiente paso". 'descartado'
   queda fuera del flujo, igual que 'cancelado' en el panel de pedidos. */
$FLUJO = ['nueva', 'vista', 'contactado', 'entrevista', 'tomado'];
$ESTADOS = [
    'nueva'      => ['Nueva',      'Entró y nadie la miró todavía'],
    'vista'      => ['Vista',      'Alguien la leyó'],
    'contactado' => ['Contactado', 'Le escribimos o lo llamamos'],
    'entrevista' => ['Entrevista', 'Quedó una entrevista coordinada'],
    'tomado'     => ['Tomado',     'Entró a trabajar'],
    'descartado' => ['Descartado', 'No sigue en este proceso'],
];

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

/** La hora de acá. Ver api/aviso-cobro.php. */
function rrhh_cuando(string $formato = 'c'): string {
    try {
        return (new DateTimeImmutable('now', new DateTimeZone('America/Asuncion')))->format($formato);
    } catch (Throwable $e) {
        return date($formato);
    }
}

/**
 * Una fecha guardada, mostrada en hora de Asunción.
 *
 * NO ALCANZA CON date($fmt, strtotime($iso)). El .jsonl guarda la hora con su
 * huso ("...T16:31:04-03:00"), strtotime lo entiende bien, pero date() después
 * la escribe en el huso del SERVIDOR. En la prueba local eso mostraba las
 * 19:31 para algo que entró a las 16:31. Tres horas de diferencia en una
 * pantalla donde se mira "¿hace cuánto que esta persona espera respuesta?".
 */
function rrhh_fecha(?string $iso, string $fmt = 'd/m/Y H:i'): string {
    if (!$iso) return '—';
    try {
        return (new DateTimeImmutable($iso))
               ->setTimezone(new DateTimeZone('America/Asuncion'))
               ->format($fmt);
    } catch (Throwable $e) {
        $t = strtotime($iso);
        return $t ? date($fmt, $t) : '—';
    }
}

function rrhh_leer_estados(string $c): array {
    $f = $c . '/postulaciones-estados.json';
    if (!file_exists($f)) return [];
    $d = json_decode((string)@file_get_contents($f), true);
    return is_array($d) ? $d : [];
}

function rrhh_guardar_estados(string $c, array $e): bool {
    return @file_put_contents($c . '/postulaciones-estados.json',
        json_encode($e, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX) !== false;
}

/**
 * Lee el .jsonl entero. Una línea rota no tira abajo el listado: se saltea.
 * Un archivo de postulaciones no crece como el de pedidos --son decenas al
 * año, no miles al mes--, así que leerlo entero es honesto acá.
 */
function rrhh_leer_postulaciones(string $c): array {
    $f = $c . '/postulaciones.jsonl';
    if (!file_exists($f)) return [];
    $out = [];
    foreach (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $linea) {
        $d = json_decode($linea, true);
        if (is_array($d) && isset($d['id'])) $out[(string)$d['id']] = $d;
    }
    return $out;
}

$postulaciones = rrhh_leer_postulaciones($carpeta);
$estados       = rrhh_leer_estados($carpeta);

/* ---------------------------------------------------------------------------
   Descargar un CV
   ---------------------------------------------------------------------------
   Lo único que viaja en la URL es el id. El nombre del archivo sale del
   registro y se le pasa por basename() igual: si alguna vez se guardara un
   nombre con una barra adentro, acá se queda.
   --------------------------------------------------------------------------- */
if (isset($_GET['cv'])) {
    $id = (string)$_GET['cv'];
    $p  = $postulaciones[$id] ?? null;
    $nombreArchivo = $p ? basename((string)($p['archivo'] ?? '')) : '';

    if (!$p || $nombreArchivo === '' || !empty($estados[$id]['cvBorrado'])) {
        http_response_code(404);
        exit('No hay un CV para esa postulación.');
    }

    $ruta = $dirCv . '/' . $nombreArchivo;
    if (!is_file($ruta)) {
        http_response_code(404);
        exit('El archivo ya no está en el servidor.');
    }

    /* El nombre con el que se baja se arma de cero con el nombre de la
       persona, no con el que trajo el archivo: así en la compu de quien
       selecciona los CV quedan ordenados y legibles. */
    $ext    = strtolower((string)pathinfo($nombreArchivo, PATHINFO_EXTENSION));
    $limpio = preg_replace('/[^A-Za-z0-9]+/', '-',
                  ($p['nombre'] ?? '') . ' ' . ($p['apellido'] ?? '')) ?: 'postulante';
    $bajaComo = 'CV-' . trim($limpio, '-') . '.' . $ext;

    $tipos = ['pdf' => 'application/pdf',
              'doc' => 'application/msword',
              'docx'=> 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

    header('Content-Type: ' . ($tipos[$ext] ?? 'application/octet-stream'));
    header('Content-Disposition: attachment; filename="' . $bajaComo . '"');
    header('Content-Length: ' . (string)filesize($ruta));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    readfile($ruta);
    exit;
}

/* ---------------------------------------------------------------------------
   Acciones
   --------------------------------------------------------------------------- */
$aviso = '';
$error = '';
$accion = (string)($_POST['accion'] ?? '');

if ($accion !== '') {
    $id = (string)($_POST['id'] ?? '');
    if (!isset($postulaciones[$id])) {
        $error = 'Esa postulación no existe.';
    } else {
        $actual = $estados[$id] ?? [];

        if ($accion === 'estado') {
            $nuevo = (string)($_POST['estado'] ?? '');
            if (!isset($ESTADOS[$nuevo])) {
                $error = 'Ese estado no existe.';
            } else {
                $actual['estado'] = $nuevo;
                $actual['quien']  = $yo['nombre'];
                $actual['cuando'] = rrhh_cuando('c');
                $estados[$id] = $actual;
                if (rrhh_guardar_estados($carpeta, $estados)) $aviso = 'Estado actualizado.';
                else $error = 'No se pudo guardar el estado.';
            }
        }

        if ($accion === 'nota') {
            $nota = trim((string)($_POST['nota'] ?? ''));
            $nota = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $nota);
            $actual['nota']   = mb_substr((string)$nota, 0, 2000);
            $actual['quien']  = $yo['nombre'];
            $actual['cuando'] = rrhh_cuando('c');
            $estados[$id] = $actual;
            if (rrhh_guardar_estados($carpeta, $estados)) $aviso = 'Nota guardada.';
            else $error = 'No se pudo guardar la nota.';
        }

        if ($accion === 'borrar_cv') {
            $nombreArchivo = basename((string)($postulaciones[$id]['archivo'] ?? ''));
            if ($nombreArchivo !== '' && is_file($dirCv . '/' . $nombreArchivo)) {
                @unlink($dirCv . '/' . $nombreArchivo);
            }
            $actual['cvBorrado']   = true;
            $actual['cvBorradoPor']= $yo['nombre'];
            $actual['cvBorradoEl'] = rrhh_cuando('c');
            $estados[$id] = $actual;
            if (rrhh_guardar_estados($carpeta, $estados)) $aviso = 'El CV se borró del servidor. La ficha queda.';
            else $error = 'No se pudo registrar el borrado.';
        }
    }
}

/* ---------------------------------------------------------------------------
   Filtros y orden
   --------------------------------------------------------------------------- */
$filtro = (string)($_GET['estado'] ?? '');
$busca  = mb_strtolower(trim((string)($_GET['q'] ?? '')));

/* Más nuevas arriba: lo que entró hoy es lo que hay que mirar hoy. */
uasort($postulaciones, fn($a, $b) => strcmp((string)($b['fecha'] ?? ''), (string)($a['fecha'] ?? '')));

$conteo = ['' => count($postulaciones)];
foreach ($ESTADOS as $k => $_) $conteo[$k] = 0;
foreach ($postulaciones as $id => $p) {
    $e = (string)($estados[$id]['estado'] ?? 'nueva');
    if (isset($conteo[$e])) $conteo[$e]++;
}

$lista = [];
foreach ($postulaciones as $id => $p) {
    $e = (string)($estados[$id]['estado'] ?? 'nueva');
    if ($filtro !== '' && $e !== $filtro) continue;
    if ($busca !== '') {
        $heno = mb_strtolower(implode(' ', [
            $p['nombre'] ?? '', $p['apellido'] ?? '', $p['email'] ?? '',
            $p['telefono'] ?? '', $p['ciudad'] ?? '', $p['puesto'] ?? '',
        ]));
        if (strpos($heno, $busca) === false) continue;
    }
    $lista[$id] = $p;
}

$abierta = (string)($_GET['ver'] ?? '');
if ($abierta !== '' && !isset($postulaciones[$abierta])) $abierta = '';

function rrhh_hace(?string $iso): string {
    if (!$iso) return '—';
    $t = strtotime($iso); if (!$t) return '—';
    $d = time() - $t;
    if ($d < 3600)  return 'hace ' . max(1, (int)($d / 60)) . ' min';
    if ($d < 86400) return 'hace ' . (int)($d / 3600) . ' h';
    if ($d < 7 * 86400) return 'hace ' . (int)($d / 86400) . ' d';
    return rrhh_fecha($iso, 'd/m/Y');
}

/** El link de WhatsApp al postulante, con el número normalizado a Paraguay. */
function rrhh_whatsapp(string $tel): string {
    $n = preg_replace('/\D+/', '', $tel);
    if ($n === '') return '';
    if (strpos($n, '595') !== 0) $n = '595' . ltrim($n, '0');
    return 'https://wa.me/' . $n;
}
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Postulaciones · Vitalica</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  :root{
    --naranja:#EF7D2A; --naranja-txt:#A85410; --naranja-suave:#FDEEE1;
    --navy:#0B55A3; --navy-suave:#E7F0FA;
    --tinta:#16191D; --suave:#5B6270; --tenue:#8A919E;
    --linea:#E4E7EC; --fondo:#F7F8FA; --blanco:#fff;
    --verde:#1F7A4C; --verde-bg:#E3F3EA;
    --rojo:#A3342F; --rojo-bg:#FBE7E5;
    --sombra:0 1px 2px rgba(16,25,45,.04), 0 4px 16px -8px rgba(16,25,45,.12);
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--fondo);color:var(--tinta);
       font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:14.5px;line-height:1.55;
       -webkit-font-smoothing:antialiased}
  a{color:inherit;text-decoration:none}
  button,input,select,textarea{font:inherit}

  .top{background:var(--blanco);border-bottom:1px solid var(--linea);padding:0 20px;
       position:sticky;top:0;z-index:10}
  .top__in{max-width:1080px;margin:0 auto;display:flex;align-items:center;gap:14px;height:60px;flex-wrap:wrap}
  .marca{font-weight:800;letter-spacing:1.5px;font-size:15px}
  .marca span{color:var(--naranja)}
  .top__sep{flex:1}
  .quien{color:var(--tenue);font-size:13px}

  .btn{display:inline-flex;align-items:center;gap:7px;padding:8px 14px;border-radius:8px;
       border:1px solid var(--linea);background:var(--blanco);color:var(--tinta);
       font-weight:600;font-size:13.5px;cursor:pointer;transition:.15s}
  .btn:hover{border-color:var(--tenue)}
  .btn--p{background:var(--naranja);border-color:var(--naranja);color:#16191D}
  .btn--p:hover{background:#e0701f;border-color:#e0701f}
  .btn--sm{padding:6px 11px;font-size:12.5px}
  .btn--peligro{color:var(--rojo);border-color:#F0C9C6}
  .btn--peligro:hover{background:var(--rojo-bg);border-color:var(--rojo)}

  .wrap{max-width:1080px;margin:0 auto;padding:24px 20px 60px}
  h1{font-size:20px;margin:0 0 4px}
  .intro{color:var(--suave);margin:0 0 20px;max-width:64ch}

  .aviso{padding:11px 16px;border-radius:8px;margin-bottom:16px;font-weight:600}
  .aviso--ok{background:var(--verde-bg);color:var(--verde)}
  .aviso--mal{background:var(--rojo-bg);color:var(--rojo)}

  .barra{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:18px}
  .chip{padding:6px 12px;border-radius:20px;border:1px solid var(--linea);background:var(--blanco);
        font-size:13px;font-weight:600;color:var(--suave);white-space:nowrap}
  .chip--on{background:var(--tinta);border-color:var(--tinta);color:#fff}
  .chip b{font-weight:800}
  .buscador{margin-left:auto;display:flex;gap:8px}
  .buscador input{padding:8px 12px;border:1px solid var(--linea);border-radius:8px;min-width:200px}

  .grid{display:grid;grid-template-columns:1fr;gap:12px}

  .ficha{background:var(--blanco);border:1px solid var(--linea);border-radius:10px;
         box-shadow:var(--sombra);overflow:hidden}
  .ficha__cab{display:flex;align-items:center;gap:13px;padding:14px 18px;cursor:pointer}
  .av{width:38px;height:38px;border-radius:50%;background:var(--navy-suave);color:var(--navy);
      display:grid;place-items:center;font-weight:700;font-size:13px;flex-shrink:0}
  .ficha__mid{flex:1;min-width:0}
  .ficha__n{font-weight:700;display:block}
  .ficha__d{color:var(--tenue);font-size:12.5px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .et{padding:3px 10px;border-radius:20px;font-size:11.5px;font-weight:700;white-space:nowrap}
  .et--nueva{background:var(--naranja-suave);color:var(--naranja-txt)}
  .et--vista{background:var(--navy-suave);color:var(--navy)}
  .et--contactado{background:var(--navy-suave);color:var(--navy)}
  .et--entrevista{background:#EDE7FB;color:#5B3BB0}
  .et--tomado{background:var(--verde-bg);color:var(--verde)}
  .et--descartado{background:#EEF0F3;color:var(--tenue)}
  .sincv{color:var(--tenue);font-size:12px}

  .detalle{border-top:1px solid var(--linea);padding:18px;display:grid;
           grid-template-columns:1.1fr .9fr;gap:22px}
  @media(max-width:820px){ .detalle{grid-template-columns:1fr} }
  .dato{display:flex;gap:10px;padding:6px 0;border-bottom:1px dashed var(--linea);font-size:13.5px}
  .dato:last-child{border-bottom:0}
  .dato b{min-width:92px;color:var(--tenue);font-weight:700;font-size:11.5px;
          text-transform:uppercase;letter-spacing:.05em;padding-top:2px}
  .mensaje{margin-top:14px;padding:12px 14px;background:var(--fondo);border-radius:8px;
           white-space:pre-wrap;font-size:13.5px}
  .acciones{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
  .campo{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}
  .campo label{font-size:11.5px;font-weight:700;color:var(--tenue);text-transform:uppercase;letter-spacing:.05em}
  .campo textarea,.campo select{padding:9px 12px;border:1px solid var(--linea);border-radius:8px;background:var(--blanco)}
  .campo textarea{min-height:92px;resize:vertical}
  .pista{font-size:12px;color:var(--tenue)}

  .vacio{background:var(--blanco);border:1px dashed var(--linea);border-radius:10px;
         padding:48px 20px;text-align:center;color:var(--tenue)}
  .nota{margin-top:22px;padding:14px 16px;background:var(--naranja-suave);
        border-radius:8px;font-size:13px;line-height:1.6}
</style>
</head>
<body>

<div class="top"><div class="top__in">
  <span class="marca">VITA<span>LICA</span></span>
  <span class="quien">Postulaciones</span>
  <span class="top__sep"></span>
  <span class="quien"><?= h($yo['nombre']) ?></span>
  <a class="btn btn--sm" href="acceso.php">← Menú</a>
  <a class="btn btn--sm" href="acceso.php?salir=1">Salir</a>
</div></div>

<div class="wrap">

  <h1>Postulaciones</h1>
  <p class="intro">
    Lo que entra por <a href="../trabaja-con-nosotros.html" target="_blank" rel="noopener"
       style="color:var(--naranja-txt);font-weight:600">Trabajá con nosotros</a>.
    El CV no viaja por correo: se descarga desde acá, con sesión iniciada.
  </p>

  <?php if ($aviso): ?><div class="aviso aviso--ok">✓ <?= h($aviso) ?></div><?php endif; ?>
  <?php if ($error): ?><div class="aviso aviso--mal"><?= h($error) ?></div><?php endif; ?>

  <div class="barra">
    <a class="chip <?= $filtro === '' ? 'chip--on' : '' ?>"
       href="?<?= $busca !== '' ? 'q=' . urlencode($busca) : '' ?>">Todas <b><?= $conteo[''] ?></b></a>
    <?php foreach ($ESTADOS as $k => $d): if (!$conteo[$k]) continue; ?>
      <a class="chip <?= $filtro === $k ? 'chip--on' : '' ?>"
         href="?estado=<?= $k ?><?= $busca !== '' ? '&q=' . urlencode($busca) : '' ?>"
         title="<?= h($d[1]) ?>"><?= h($d[0]) ?> <b><?= $conteo[$k] ?></b></a>
    <?php endforeach; ?>
    <form class="buscador" method="get">
      <?php if ($filtro !== ''): ?><input type="hidden" name="estado" value="<?= h($filtro) ?>"><?php endif; ?>
      <input type="search" name="q" value="<?= h($busca) ?>" placeholder="Nombre, correo, ciudad…">
      <button class="btn btn--sm" type="submit">Buscar</button>
    </form>
  </div>

  <?php if (!$lista): ?>
    <div class="vacio">
      <?php if ($postulaciones): ?>
        No hay postulaciones que coincidan con ese filtro.
      <?php else: ?>
        Todavía no entró ninguna postulación.<br>
        Cuando alguien complete el formulario de la web, aparece acá y le llega
        un aviso a selección.
      <?php endif; ?>
    </div>
  <?php else: ?>

  <div class="grid">
    <?php foreach ($lista as $id => $p):
      $e      = (string)($estados[$id]['estado'] ?? 'nueva');
      $est    = $ESTADOS[$e] ?? ['Nueva', ''];
      $ini    = mb_strtoupper(mb_substr(($p['nombre'] ?? '?'), 0, 1) . mb_substr(($p['apellido'] ?? ''), 0, 1));
      $tieneCv= !empty($p['archivo']) && empty($estados[$id]['cvBorrado']);
      $esta   = ($abierta === $id);
      /* El enlace alterna: si ya está abierta, lleva al listado sin ninguna
         abierta. Así el mismo clic abre y cierra. */
      $qs = ($filtro !== '' ? 'estado=' . urlencode($filtro) . '&' : '')
          . ($busca  !== '' ? 'q=' . urlencode($busca) . '&' : '');
    ?>
      <div class="ficha" id="p-<?= h($id) ?>">
        <a class="ficha__cab" href="?<?= $qs ?><?= $esta ? '' : 'ver=' . urlencode($id) ?>#p-<?= h($id) ?>">
          <span class="av"><?= h($ini) ?></span>
          <span class="ficha__mid">
            <span class="ficha__n"><?= h(($p['nombre'] ?? '') . ' ' . ($p['apellido'] ?? '')) ?></span>
            <span class="ficha__d">
              <?= h(rrhh_hace($p['fecha'] ?? null)) ?>
              <?= !empty($p['puesto']) ? ' · ' . h($p['puesto']) : '' ?>
              <?= !empty($p['ciudad']) ? ' · ' . h($p['ciudad']) : '' ?>
              <?= $tieneCv ? ' · con CV' : ' · <span class="sincv">sin CV</span>' ?>
            </span>
          </span>
          <span class="et et--<?= h($e) ?>"><?= h($est[0]) ?></span>
        </a>

        <?php if ($esta): ?>
        <div class="detalle">

          <div>
            <div class="dato"><b>Correo</b><span><a href="mailto:<?= h($p['email'] ?? '') ?>"
                 style="color:var(--navy)"><?= h($p['email'] ?? '') ?></a></span></div>
            <div class="dato"><b>Teléfono</b><span>
              <?= h($p['telefono'] ?? '') ?>
              <?php $wa = rrhh_whatsapp((string)($p['telefono'] ?? '')); if ($wa): ?>
                · <a href="<?= h($wa) ?>" target="_blank" rel="noopener"
                     style="color:var(--verde);font-weight:600">WhatsApp</a>
              <?php endif; ?>
            </span></div>
            <?php if (!empty($p['ciudad'])): ?>
              <div class="dato"><b>Ciudad</b><span><?= h($p['ciudad']) ?></span></div><?php endif; ?>
            <?php if (!empty($p['puesto'])): ?>
              <div class="dato"><b>Le interesa</b><span><?= h($p['puesto']) ?></span></div><?php endif; ?>
            <div class="dato"><b>Entró</b><span><?= h(rrhh_fecha($p['fecha'] ?? null)) ?></span></div>
            <?php if (!empty($estados[$id]['quien'])): ?>
              <div class="dato"><b>Último toque</b><span>
                <?= h($estados[$id]['quien']) ?>, <?= h(rrhh_hace($estados[$id]['cuando'] ?? null)) ?>
              </span></div><?php endif; ?>

            <?php if (!empty($p['mensaje'])): ?>
              <div class="mensaje"><?= h($p['mensaje']) ?></div>
            <?php endif; ?>

            <div class="acciones">
              <?php if ($tieneCv): ?>
                <a class="btn btn--p" href="?cv=<?= urlencode($id) ?>">Descargar el CV</a>
                <form method="post" onsubmit="return confirm('¿Borrar el CV de <?= h(($p['nombre'] ?? '') . ' ' . ($p['apellido'] ?? '')) ?>? El archivo se elimina del servidor y no se puede recuperar. La ficha queda.')">
                  <input type="hidden" name="accion" value="borrar_cv">
                  <input type="hidden" name="id" value="<?= h($id) ?>">
                  <button class="btn btn--peligro" type="submit">Borrar el CV</button>
                </form>
              <?php elseif (!empty($estados[$id]['cvBorrado'])): ?>
                <span class="pista">El CV lo borró <?= h($estados[$id]['cvBorradoPor'] ?? 'alguien') ?>,
                      <?= h(rrhh_hace($estados[$id]['cvBorradoEl'] ?? null)) ?>.</span>
              <?php else: ?>
                <span class="pista">No adjuntó CV<?= !empty($p['archivoOriginal']) ? '' : '.' ?></span>
              <?php endif; ?>
            </div>
          </div>

          <div>
            <form method="post">
              <input type="hidden" name="accion" value="estado">
              <input type="hidden" name="id" value="<?= h($id) ?>">
              <div class="campo">
                <label>En qué está</label>
                <select name="estado" onchange="this.form.submit()">
                  <?php foreach ($ESTADOS as $k => $d): ?>
                    <option value="<?= $k ?>" <?= $e === $k ? 'selected' : '' ?>><?= h($d[0]) ?> — <?= h($d[1]) ?></option>
                  <?php endforeach; ?>
                </select>
                <span class="pista">Se guarda al elegir. Queda anotado quién lo cambió.</span>
              </div>
              <noscript><button class="btn btn--sm" type="submit">Guardar estado</button></noscript>
            </form>

            <form method="post">
              <input type="hidden" name="accion" value="nota">
              <input type="hidden" name="id" value="<?= h($id) ?>">
              <div class="campo">
                <label>Nota interna</label>
                <textarea name="nota" placeholder="Qué se habló, qué quedó pendiente…"><?= h($estados[$id]['nota'] ?? '') ?></textarea>
                <span class="pista">La ve solo el equipo. El postulante no la recibe.</span>
              </div>
              <button class="btn btn--sm" type="submit">Guardar nota</button>
            </form>
          </div>

        </div>
        <?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>

  <?php endif; ?>

  <div class="nota">
    <strong>Los CV son datos personales de gente que no trabaja acá.</strong>
    No salen por correo y no están al alcance de internet: se bajan desde esta
    pantalla, con sesión iniciada. Cuando una búsqueda se cierra, conviene
    borrar los CV de quienes no entraron — la ficha queda, con el nombre y la
    fecha, para saber que se postularon.
  </div>

</div>

</body>
</html>

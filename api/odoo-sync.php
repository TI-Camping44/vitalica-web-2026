<?php
/* ============================================================================
   VITALICA — api/odoo-sync.php  ·  TRAER LOS PRECIOS, MIRANDO ANTES
   ----------------------------------------------------------------------------
   Pantalla para correr el sync de listas de precios de Odoo. Dos pasos a
   propósito: primero MUESTRA lo que encontró, y recién si alguien lo mira y
   acepta, lo guarda.

   Por qué no un botón solo: estos precios son los que va a ver un comercio y
   los que va a pagar. Una lista a medio cargar en Odoo, un cero de más, una
   promo vencida que se coló, se ven en dos segundos en una tabla y no se ven
   nunca si el sync escribe directo y avisa "listo, 240 precios".

   SOLO ADMINISTRADOR. Marketing mira números; esto cambia precios.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/odoo-precios.php';

sesion_exigir_admin();

$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$odoo = $cfg['odoo'] ?? [];

$resultado = null;
$guardado  = null;
$error     = '';
$generado  = '';

/* Lo que dejó herramientas/sync-mayorista.php y subió con el paquete. */
$archivoDatos = __DIR__ . '/datos-mayorista.php';
$hayArchivo   = is_readable($archivoDatos);
$fechaArchivo = $hayArchivo ? date('d/m/Y H:i', (int)filemtime($archivoDatos)) : '';

/* Token por sesión: sin esto, un enlace preparado podría hacer que quien está
   conectado reescriba los precios sin enterarse. */
if (empty($_SESSION['odoo_sync_token'])) {
    $_SESSION['odoo_sync_token'] = bin2hex(random_bytes(16));
}
$token = (string)$_SESSION['odoo_sync_token'];

if (($_POST['accion'] ?? '') !== '') {
    if (!hash_equals($token, (string)($_POST['token'] ?? ''))) {
        $error = 'La página expiró. Volvé a cargarla y probá de nuevo.';
    } elseif ($_POST['accion'] === 'archivo') {
        /* La fuente normal desde el 15/10/2026. El archivo lo genera
           herramientas/sync-mayorista.php en la máquina de sistemas y sube con
           el paquete, porque este servidor no puede salir a Odoo: su firewall
           rechaza la conexión en 2 ms, antes de que el paquete salga.
           Ver api/odoo-diagnostico.php. */
        if (!is_readable($archivoDatos)) {
            $error = 'No está api/datos-mayorista.php. Lo genera '
                   . 'herramientas/sync-mayorista.php y sube con el paquete.';
        } else {
            $d = require $archivoDatos;
            $filas = is_array($d) ? (array)($d['filas'] ?? []) : [];
            if (!$filas) {
                $error = 'El archivo está pero no tiene precios adentro. Volvé a generarlo.';
            } else {
                $resultado = ['ok' => true, 'filas' => $filas,
                              'listas' => (array)($d['listas'] ?? []),
                              'salteadas' => [], 'avisos' => []];
                $generado = (string)($d['generado'] ?? '');
                $_SESSION['odoo_sync_filas'] = $filas;
            }
        }
    } elseif ($_POST['accion'] === 'leer') {
        $resultado = odoo_precios_leer($odoo);
        if (empty($resultado['ok'])) { $error = (string)$resultado['error']; $resultado = null; }
        else { $_SESSION['odoo_sync_filas'] = $resultado['filas']; }
    } elseif ($_POST['accion'] === 'guardar') {
        $filas = (array)($_SESSION['odoo_sync_filas'] ?? []);
        if (!$filas) {
            /* Pasa al recargar la página después de guardar: la tanda ya se
               escribió y la sesión se vació. Decía "leé de Odoo primero" y
               mandaba al botón que hoy no funciona. */
            $error = 'No hay nada preparado para guardar. Si ya guardaste, está hecho: '
                   . 'mirá el número de arriba. Si no, apretá «Leer del archivo».';
        } else {
            $guardado = odoo_precios_guardar($filas);
            if (empty($guardado['ok'])) { $error = (string)$guardado['error']; $guardado = null; }
            else { unset($_SESSION['odoo_sync_filas']); }
        }
    }
}

/* Cuántos precios hay cargados hoy, para saber contra qué se compara. */
$hoy = 0;
try { $hoy = (int)db_valor('SELECT COUNT(*) FROM precios_mayorista'); } catch (Throwable $e) {}

$e = fn($t): string => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
$gs = fn($n): string => 'Gs. ' . number_format((float)$n, 0, ',', '.');
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Precios de Odoo · Vitalica</title>
<link rel="icon" href="../favicon.ico" sizes="any">
<style>
  :root{--papel:#F5F7F9;--tarjeta:#fff;--tinta:#10131A;--suave:#5A626E;
        --linea:#DCE1E7;--naranja:#C85F13;--verde:#1F7A52;--rojo:#B3402F}
  *{box-sizing:border-box}
  body{margin:0;padding:0 0 70px;background:var(--papel);color:var(--tinta);
       font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  .caja{max-width:880px;margin:0 auto;padding:36px 20px}
  h1{font-size:23px;margin:0 0 4px}
  .sub{color:var(--suave);font-size:14px;margin:0 0 24px}
  .sub a{color:var(--naranja)}
  h2{font-size:16px;margin:28px 0 10px}
  .panel{background:var(--tarjeta);border:1px solid var(--linea);border-radius:12px;
         padding:18px 20px;margin-bottom:14px}
  .aviso{border-radius:10px;padding:14px 16px;margin-bottom:16px;font-size:14px}
  .aviso--mal{background:#FBECE9;border:1px solid #E7B8AF;color:#8A2E22}
  .aviso--ok{background:#E8F4EE;border:1px solid #9FD3BA;color:#14543A}
  .aviso--ojo{background:#FDF1E3;border:1px solid #EAC59B;color:#7A3F0C}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th,td{padding:8px 12px;text-align:left;border-bottom:1px solid #EEF1F4}
  th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--suave)}
  td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  button{padding:11px 20px;border-radius:999px;border:0;font-weight:700;font-size:14.5px;
         cursor:pointer}
  .btn-leer{background:#24262B;color:#fff}
  .btn-guardar{background:var(--naranja);color:#fff}
  .nota{color:var(--suave);font-size:13.5px;line-height:1.55}
  code{font-family:ui-monospace,Consolas,monospace;background:#EEF1F4;padding:2px 6px;
       border-radius:4px;font-size:13px}
  ul{margin:8px 0 0;padding-left:20px}
  li{margin-bottom:4px}
</style>
</head>
<body>
<div class="caja">

  <h1>Precios de Odoo</h1>
  <p class="sub">
    <a href="acceso.php">← Menú</a> ·
    <a href="mayoristas.php">Mayoristas</a> ·
    Hoy hay <strong><?= $e($hoy) ?></strong> precios cargados.
  </p>

  <?php if ($error): ?>
    <div class="aviso aviso--mal"><?= $e($error) ?></div>
  <?php endif; ?>

  <?php if ($guardado): ?>
    <div class="aviso aviso--ok">
      <strong>Guardado.</strong> <?= $e($guardado['escritas']) ?> precios en las listas
      <?= $e(implode(', ', $guardado['listas'])) ?>. Los comercios aprobados ya los ven.
    </div>
  <?php endif; ?>

  <?php if (empty($odoo['url']) || empty($odoo['api_key'])): ?>
    <div class="aviso aviso--ojo">
      <strong>Faltan las credenciales de Odoo.</strong> Van en
      <code>api/config.php</code>, en el bloque <code>odoo</code>: url, db, usuario y
      api_key. No hace falta poner <code>activo</code> en true: eso es otra cosa
      —crear presupuestos cuando entra un pedido— y esta pantalla no lo necesita,
      porque solo lee.
    </div>
  <?php endif; ?>

  <div class="panel">
    <h2 style="margin-top:0">1 · Mirar los precios</h2>
    <p class="nota">No cambia nada. Son las listas
      <strong><?= $e(implode(', ', ODOO_PRECIOS_LISTAS)) ?></strong>, para que las revises
      antes de que entren a la web.</p>

    <?php if ($hayArchivo): ?>
      <form method="post">
        <input type="hidden" name="token" value="<?= $e($token) ?>">
        <button class="btn-leer" type="submit" name="accion" value="archivo">
          Leer del archivo
        </button>
      </form>
      <p class="nota" style="margin-top:10px">
        <code>datos-mayorista.php</code>, subido el <strong><?= $e($fechaArchivo) ?></strong>.
        Lo genera <code>herramientas/sync-mayorista.php</code> desde la máquina de
        sistemas y viaja en el paquete.
      </p>
    <?php else: ?>
      <div class="aviso aviso--ojo" style="margin:0">
        <strong>Falta <code>api/datos-mayorista.php</code>.</strong>
        Se genera corriendo <code>php herramientas/sync-mayorista.php</code> en la
        máquina de sistemas, y sube con el paquete como cualquier otro archivo.
      </div>
    <?php endif; ?>
  </div>

  <details class="panel">
    <summary style="cursor:pointer;font-weight:600;font-size:14.5px">
      Leer directo de Odoo (hoy no funciona)
    </summary>
    <p class="nota" style="margin-top:10px">
      Este servidor no puede salir a Odoo: su propio firewall rechaza la conexión
      en 2 ms, antes de que el paquete salga —
      <a href="odoo-diagnostico.php">ver el diagnóstico</a>. Por eso los precios
      se traen desde la máquina de sistemas, que sí llega.
      El día que el hosting lo destrabe, este botón empieza a andar solo y el
      paso del archivo deja de hacer falta.
    </p>
    <form method="post">
      <input type="hidden" name="token" value="<?= $e($token) ?>">
      <button class="btn-leer" type="submit" name="accion" value="leer">Leer de Odoo</button>
    </form>
  </details>

  <?php if ($resultado): ?>

    <?php if (!empty($resultado['avisos'])): ?>
      <div class="aviso aviso--ojo">
        <?php foreach ($resultado['avisos'] as $a): ?><div><?= $e($a) ?></div><?php endforeach; ?>
      </div>
    <?php endif; ?>

    <h2><?= count($resultado['filas']) ?> precios encontrados</h2>
    <?php if ($generado): ?>
      <p class="nota" style="margin:-4px 0 10px">
        Leídos de Odoo el <?= $e(date('d/m/Y \a \l\a\s H:i', strtotime($generado))) ?>.
        Si en Odoo cambió algo después de esa hora, acá no está: hay que volver a
        generar el archivo.
      </p>
    <?php endif; ?>

    <?php if (!$resultado['filas']): ?>
      <div class="aviso aviso--mal">
        Las listas existen pero no tienen ninguna regla de precio fijo que se pueda
        traer. Puede ser que estén vacías, o que calculen el precio con un porcentaje
        o una fórmula sobre otra lista, que es lo que esta pantalla no trae.
      </div>
    <?php else: ?>
      <div class="panel" style="padding:0;overflow:auto;max-height:520px">
        <table>
          <tr><th>Lista</th><th>Producto</th><th>Código</th>
              <th class="n">Desde</th><th class="n">Precio</th></tr>
          <?php foreach ($resultado['filas'] as $f): ?>
            <tr>
              <td><?= $e($f['lista']) ?></td>
              <td><?= $e($f['nombre']) ?></td>
              <td><code><?= $e($f['codigo']) ?></code></td>
              <td class="n"><?= $e($f['desde']) ?> un.</td>
              <td class="n"><?= $e($gs($f['precio'])) ?></td>
            </tr>
          <?php endforeach; ?>
        </table>
      </div>

      <form method="post" style="margin-top:14px">
        <input type="hidden" name="token" value="<?= $e($token) ?>">
        <button class="btn-guardar" type="submit" name="accion" value="guardar">
          Guardar estos <?= count($resultado['filas']) ?> precios en la web
        </button>
      </form>
      <p class="nota" style="margin-top:10px">
        Reemplaza por completo las listas que aparecen arriba. Un precio que se borró
        en Odoo desaparece de la web; las listas que no vinieron se dejan como están.
      </p>
    <?php endif; ?>

    <?php if (!empty($resultado['salteadas'])): ?>
      <h2><?= count($resultado['salteadas']) ?> reglas que no se trajeron</h2>
      <div class="panel">
        <p class="nota">No es un error: son reglas que esta pantalla no sabe traducir
          sin arriesgarse a mostrar un precio distinto del que factura Odoo. Si alguna
          de estas tenía que estar, hay que cargarla en Odoo como precio fijo sobre el
          producto.</p>
        <ul>
          <?php
            /* Se agrupan por motivo: treinta líneas que dicen lo mismo no se leen.  */
            $porMotivo = [];
            foreach ($resultado['salteadas'] as $s) {
                $k = $s['lista'] . ' · ' . $s['motivo'];
                $porMotivo[$k] = ($porMotivo[$k] ?? 0) + 1;
            }
            arsort($porMotivo);
          ?>
          <?php foreach ($porMotivo as $texto => $cuantas): ?>
            <li><?= $e($texto) ?><?= $cuantas > 1 ? ' (' . $cuantas . ' veces)' : '' ?></li>
          <?php endforeach; ?>
        </ul>
      </div>
    <?php endif; ?>

  <?php endif; ?>

</div>
</body>
</html>

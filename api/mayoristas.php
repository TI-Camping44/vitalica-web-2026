<?php
/* ============================================================================
   VITALICA — api/mayoristas.php  ·  SOLICITUDES DE CUENTA MAYORISTA
   ----------------------------------------------------------------------------
   La pantalla donde Diego aprueba o rechaza a los comercios que pidieron
   precios mayoristas desde su cuenta.

   POR QUÉ ES UNA PÁGINA PHP Y NO UNA PANTALLA MÁS DEL PANEL EN JAVASCRIPT
   ----------------------------------------------------------------------
   Es el mismo molde que api/panel.php, el de pedidos: HTML armado en el
   servidor y formularios que mandan POST. No hace falta nada más —son dos
   botones por fila— y así la pantalla funciona aunque el JavaScript falle,
   que para una decisión que cambia precios es la diferencia entre "no anda"
   y "anda y no me di cuenta de que no guardó".

   SOLO ADMINISTRADORES
   --------------------
   sesion_exigir_admin(), no sesion_exigir(). Aprobar un mayorista es decidir
   a qué precio le vendemos a alguien: no es una tarea de logística. Quien
   tiene permiso "Pedidos" puede ver y trabajar pedidos, no fijar precios.

   LO QUE SE VE ACÁ SON DATOS DE CLIENTES REALES: nombre, teléfono, ciudad.
   Vale la misma regla que el panel de pedidos — además de la contraseña,
   conviene "Privacidad de directorios" de cPanel sobre esta carpeta.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/clientes.php';

if (isset($_GET['salir'])) { sesion_salir(); header('Location: acceso.php'); exit; }
sesion_exigir_admin();

$yo = sesion_usuario();

/* --- Token de formulario ---------------------------------------------------
   La cookie de sesión del área interna no es SameSite=Lax como la de los
   clientes, así que un formulario preparado en otro sitio podría mandar un
   POST acá con la sesión de Diego abierta. Con el token, ese POST llega sin
   él y no hace nada.

   Mismo criterio que guardar-sitio.php: se genera uno por sesión y se compara
   con hash_equals. */
if (empty($_SESSION['may_token'])) {
    $_SESSION['may_token'] = bin2hex(random_bytes(16));
}
$token = (string)$_SESSION['may_token'];

$aviso = '';
$error = '';

/* --- Resolver una solicitud ------------------------------------------------ */
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (!hash_equals($token, (string)($_POST['token'] ?? ''))) {
        $error = 'La sesión caducó. Volvé a entrar y probá de nuevo.';
    } else {
        $id       = (int)($_POST['id'] ?? 0);
        $decision = (string)($_POST['decision'] ?? '');
        $lista    = trim((string)($_POST['lista'] ?? ''));

        try {
            $r = clientes_resolver_mayorista($id, $decision, $lista);
            if (isset($r['error'])) {
                $error = $r['error'];
            } else {
                $aviso = $decision === 'aprobado'
                    ? 'Listo. Ya ve sus precios mayoristas la próxima vez que entre.'
                    : 'Rechazado. Sigue comprando a precio de lista, sin que le aparezca nada.';
            }
        } catch (Throwable $ex) {
            /* Lo mismo que más abajo: si la base todavía no tiene las columnas,
               el botón no puede terminar en una pantalla en blanco. */
            $error = 'La base todavía no está preparada. Abrí esquema.php una vez y volvé.';
        }
    }
}

/* --- Leer, sabiendo que las tablas pueden no existir todavía ---------------
   Las columnas de mayorista y la tabla de precios se crean abriendo
   esquema.php. Si alguien llega acá antes de hacerlo, PDO tira una excepción
   y Diego ve un error 500 en crudo, sin ninguna pista de qué hacer.

   Entonces se atrapa y se explica. Un 500 no le dice a nadie "abrí esta otra
   página"; este aviso sí. */
$pendientes = [];
$aprobados  = [];
$listas     = [];
$conPrecios = 0;
$faltaTabla = false;

/* LAS LISTAS DE PRECIOS DE VITALICA EN ODOO  ·  13/10/2026
   --------------------------------------------------------------------------
   Están escritas acá para que Diego pueda asignar una ANTES de que exista el
   sync. Cuando el sync corra, las listas van a salir de precios_mayorista y
   esta lista pasa a ser solo el respaldo de los nombres.

   SOLO LAS DE GUARANÍES. En Odoo hay además Retail 1/2/3 USD, Embajadores USD
   y Público USD. La web cobra en guaraníes: ofrecerlas acá solo serviría para
   que alguien le asigne por error una lista en dólares a un comercio que paga
   en Gs.

   PROMO16 TAMPOCO. Es una campaña, no una lista de cliente. Una promo se
   vence; un comercio asignado a ella quedaría pegado a precios viejos.

   PÚBLICO tampoco está: asignar "Público" es lo mismo que no asignar nada, y
   para eso ya existe la opción General.

   OJO: el orden es el de Odoo, no un ranking. Nadie confirmó todavía si
   Retail 1 es el mejor precio o el peor. */
const MAYORISTAS_LISTAS = ['Retail 1', 'Retail 2', 'Retail 3', 'Embajadores'];

/**
 * Con qué lista le factura Odoo hoy a ese documento, o '' si no es cliente.
 *
 * Sale de api/datos-clientes.php, la copia que genera
 * herramientas/sync-clientes.php. No se consulta a Odoo en vivo: este
 * servidor no puede salir, y aunque pudiera, esta pantalla no es lugar para
 * esperar catorce segundos.
 *
 * Si no está la copia, devuelve '' y el desplegable queda como antes. Que
 * falte un archivo no puede dejar a Diego sin poder aprobar a nadie.
 */
function mayoristas_lista_de_odoo(string $documento): string
{
    require_once __DIR__ . '/datos-fuente.php';
    $datos = fuente_clientes();
    if (!$datos) return '';

    /* Se busca igual que en api/ruc.php: por RUC con guión y, si no está, por
       el número pelado. La misma persona escribe su documento de las dos
       formas según el día. */
    $d = preg_replace('/[^0-9\-]/', '', trim($documento));
    if ($d === '') return '';

    $f = $datos['rucs'][$d] ?? ($datos['ci'][explode('-', $d)[0]] ?? null);
    $lista = is_array($f) ? trim((string)($f['l'] ?? '')) : '';

    /* Solo si esa lista existe entre las que esta pantalla ofrece. Si en Odoo
       le pusieron una que la web no maneja —una en dólares, una promo— no se
       sugiere nada: mejor que Diego elija a que aparezca preseleccionada una
       opción que no está en el desplegable. */
    return in_array($lista, MAYORISTAS_LISTAS, true) ? $lista : '';
}

try {
    $pendientes = clientes_mayoristas_pendientes();

    $aprobados = db_filas(
        "SELECT id, nombre, comercio, email, telefono, ciudad, lista_odoo, may_resuelto
           FROM clientes
          WHERE mayorista = 'aprobado'
          ORDER BY comercio ASC, nombre ASC");

    /* Cuántos precios hay cargados. Si no hay ninguno, aprobar a alguien no le
       cambia nada en pantalla, y es mejor avisarlo arriba que dejar que Diego
       apruebe a diez comercios y después le llamen porque no ven nada. */
    $conPrecios = (int)db_valor('SELECT COUNT(*) FROM precios_mayorista');
    $listas = db_filas('SELECT DISTINCT lista FROM precios_mayorista ORDER BY lista ASC');

    /* Se juntan las que tienen precios con las que sabemos que existen en
       Odoo. Así el desplegable sirve desde hoy, y el día que el sync traiga
       una lista nueva aparece sola sin tocar este archivo. */
    $nombres = array_column($listas, 'lista');
    foreach (MAYORISTAS_LISTAS as $n) {
        if (!in_array($n, $nombres, true)) $nombres[] = $n;
    }
    $nombres = array_values(array_filter($nombres, fn($n) => $n !== '' && $n !== 'general'));
    sort($nombres);
} catch (Throwable $ex) {
    $faltaTabla = true;
    $nombres = MAYORISTAS_LISTAS;
}

$e = function ($t): string { return htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8'); };

/** "hace 3 días", que es lo que importa de una solicitud sin responder. */
$hace = function (?string $f) use ($e): string {
    if (!$f) return '';
    $t = strtotime($f);
    if (!$t) return $e($f);
    $d = (int)floor((time() - $t) / 86400);
    if ($d <= 0) return 'hoy';
    if ($d === 1) return 'ayer';
    return "hace $d días";
};
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Mayoristas · Vitalica</title>
<style>
  body{margin:0;padding:28px 18px 60px;background:#F7F8FA;color:#16191D;
       font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  .caja{max-width:980px;margin:0 auto}
  h1{font-size:22px;margin:0 0 2px}
  .sub{color:#5B6270;font-size:14px;margin:0 0 20px}
  .sub a{color:#A85410}
  .aviso{padding:12px 16px;border-radius:10px;margin-bottom:18px;font-size:14px}
  .aviso--ok{background:#E8F4EE;color:#1F6B4A}
  .aviso--mal{background:#FBE7E5;color:#A3342F}
  .aviso--ojo{background:#FFF4E5;color:#8A5300}
  h2{font-size:16px;margin:26px 0 10px}
  .ficha{background:#fff;border:1px solid #E4E7EC;border-radius:12px;padding:18px 20px;
         margin-bottom:12px;box-shadow:0 6px 20px -14px rgba(16,25,45,.2)}
  .ficha__top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;
              align-items:baseline;margin-bottom:6px}
  .ficha__comercio{font-size:17px;font-weight:700;margin:0}
  .ficha__cuando{color:#8A919E;font-size:13px;white-space:nowrap}
  .ficha__datos{color:#5B6270;font-size:14px;margin:0 0 4px}
  .ficha__nota{background:#F7F8FA;border-left:3px solid #E4E7EC;padding:8px 12px;
               border-radius:0 8px 8px 0;margin:10px 0 0;font-size:14px}
  .acciones{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:14px}
  button{font:inherit;font-weight:700;border:0;border-radius:8px;padding:9px 16px;cursor:pointer}
  .si{background:#1F6B4A;color:#fff}
  .no{background:#fff;color:#A3342F;border:1px solid #E4C4C1}
  select{font:inherit;padding:8px 10px;border:1px solid #D6DAE1;border-radius:8px;background:#fff}
  label{font-size:13px;color:#5B6270}
  /* De dónde salió la lista preseleccionada. En verde porque es una ayuda,
     no una advertencia: Diego puede cambiarla igual. */
  .sugerida{margin:6px 0 0;font-size:12.5px;line-height:1.45;color:#1F7A4C}
  table{width:100%;border-collapse:collapse;font-size:14px;background:#fff;
        border:1px solid #E4E7EC;border-radius:12px;overflow:hidden}
  th,td{padding:10px 14px;text-align:left;border-bottom:1px solid #EEF0F3}
  th{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#5B6270;background:#FBFCFD}
  tr:last-child td{border-bottom:0}
  .vacio{color:#8A919E;font-size:14px;background:#fff;border:1px dashed #D6DAE1;
         border-radius:12px;padding:22px;text-align:center}
</style>
</head>
<body>
<div class="caja">

  <h1>Cuentas mayoristas</h1>
  <p class="sub">
    Entraste como <?= $e($yo['nombre'] ?: $yo['usuario']) ?> ·
    <a href="panel.php">Pedidos</a> ·
    <a href="?salir=1">Salir</a>
  </p>

  <?php if ($aviso): ?><div class="aviso aviso--ok"><?= $e($aviso) ?></div><?php endif; ?>
  <?php if ($error): ?><div class="aviso aviso--mal"><?= $e($error) ?></div><?php endif; ?>

  <?php if ($faltaTabla): ?>
    <div class="aviso aviso--mal">
      <strong>Falta preparar la base de datos.</strong>
      Las tablas de mayoristas todavía no existen.
      Abrí <a href="esquema.php">esquema.php</a> una vez y volvé: crea lo que falta
      y no toca nada de lo que ya está.
    </div>
  <?php elseif ($conPrecios === 0): ?>
    <div class="aviso aviso--ojo">
      <strong>Todavía no hay precios mayoristas cargados.</strong>
      Podés aprobar comercios y asignarles su lista igual: la asignación queda
      guardada. Pero hasta que lleguen los precios desde Odoo, el comercio va a
      seguir viendo los de siempre.
      <a href="odoo-sync.php">Traerlos ahora →</a>
    </div>
  <?php endif; ?>

  <h2>Esperando respuesta<?= $pendientes ? ' (' . count($pendientes) . ')' : '' ?></h2>

  <?php if (!$pendientes): ?>
    <p class="vacio">No hay solicitudes sin responder.</p>
  <?php else: foreach ($pendientes as $p): ?>
    <div class="ficha">
      <div class="ficha__top">
        <p class="ficha__comercio"><?= $e($p['comercio'] ?: $p['nombre']) ?><?php
          if (trim((string)($p['may_fantasia'] ?? '')) !== ''): ?>
            <span style="font-weight:400"> — <?= $e($p['may_fantasia']) ?></span>
        <?php endif; ?></p>
        <span class="ficha__cuando"><?= $e($hace($p['may_pedido'])) ?></span>
      </div>
      <?php /* Primero el comercio, después quién lo gestiona. Diego decide
               sobre el comercio; la persona es con quien después habla. */ ?>
      <p class="ficha__datos">
        <?php $datosComercio = array_filter([
                (($p['doc_tipo'] ?? '') === 'ruc' && ($p['documento'] ?? '') !== '')
                    ? 'RUC ' . $p['documento'] : 'sin RUC',
                $p['may_rubro'] ?? '',
                $p['ciudad'] ?: '',
                $p['may_direccion'] ?? '',
              ]); ?>
        <?= $e(implode(' · ', $datosComercio)) ?><br>
        <?= $e($p['nombre']) ?> ·
        <?= $e($p['telefono'] ?: 'sin teléfono') ?> ·
        <?= $e($p['email']) ?>
        <?php if (($p['may_yacompra'] ?? '') !== ''): ?>
          <br><?= ($p['may_yacompra'] === 'si') ? 'Ya nos compran' : 'Sería su primera compra' ?>
        <?php endif; ?>
      </p>
      <?php if (trim((string)$p['may_nota']) !== ''): ?>
        <p class="ficha__nota"><?= $e($p['may_nota']) ?></p>
      <?php endif; ?>

      <form method="post" class="acciones">
        <input type="hidden" name="token" value="<?= $e($token) ?>">
        <input type="hidden" name="id" value="<?= (int)$p['id'] ?>">

        <?php /* El desplegable se muestra siempre, aunque todavía no haya
                 precios: asignar la lista es una decisión comercial y se puede
                 tomar antes de que existan los números. */ ?>
        <?php
          /* LA LISTA QUE YA TIENE EN ODOO  ·  19/10/2026
             ----------------------------------------------------------------
             Si ese RUC ya es cliente de Vitalica, Odoo sabe con qué lista se
             le factura. Diego la estaba eligiendo a dedo de un desplegable,
             y ahí hay dos formas de equivocarse: darle una peor que la que ya
             tiene -queda facturando distinto de lo que ve en la web- o elegir
             "Embajadores" creyendo que es premium, cuando es la MÁS CARA de
             las cuatro.

             Se preselecciona la de Odoo. Diego sigue decidiendo: puede
             cambiarla, y el cartelito le dice de dónde salió. */
          $sugerida = mayoristas_lista_de_odoo((string)($p['documento'] ?? ''));
        ?>
        <label for="l<?= (int)$p['id'] ?>">Lista de precios</label>
        <select id="l<?= (int)$p['id'] ?>" name="lista">
          <option value="">General — sin lista propia</option>
          <?php foreach ($nombres as $n): ?>
            <option value="<?= $e($n) ?>"<?= $n === $sugerida ? ' selected' : '' ?>><?= $e($n) ?></option>
          <?php endforeach; ?>
        </select>
        <?php if ($sugerida !== ''): ?>
          <p class="sugerida">En Odoo ya se le factura con <strong><?= $e($sugerida) ?></strong>.
            Viene elegida por eso; cambiala si corresponde otra.</p>
        <?php endif; ?>

        <button class="si" type="submit" name="decision" value="aprobado">Aprobar</button>
        <button class="no" type="submit" name="decision" value="rechazado">Rechazar</button>
      </form>
    </div>
  <?php endforeach; endif; ?>

  <h2>Mayoristas activos<?= $aprobados ? ' (' . count($aprobados) . ')' : '' ?></h2>

  <?php if (!$aprobados): ?>
    <p class="vacio">Todavía ninguno.</p>
  <?php else: ?>
    <table>
      <tr><th>Comercio</th><th>Contacto</th><th>Ciudad</th><th>Lista</th><th></th></tr>
      <?php foreach ($aprobados as $a): ?>
        <tr>
          <td><strong><?= $e($a['comercio'] ?: $a['nombre']) ?></strong></td>
          <td><?= $e($a['nombre']) ?><br><?= $e($a['telefono']) ?></td>
          <td><?= $e($a['ciudad']) ?></td>
          <td><?= $e($a['lista_odoo'] ?: 'general') ?></td>
          <td>
            <form method="post" onsubmit="return confirm('¿Sacarle la cuenta mayorista a este comercio?');">
              <input type="hidden" name="token" value="<?= $e($token) ?>">
              <input type="hidden" name="id" value="<?= (int)$a['id'] ?>">
              <button class="no" type="submit" name="decision" value="rechazado">Dar de baja</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
    </table>
  <?php endif; ?>

</div>
</body>
</html>

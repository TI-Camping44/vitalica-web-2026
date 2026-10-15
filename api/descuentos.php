<?php
/* ============================================================================
   VITALICA — api/descuentos.php  ·  CARGAR Y APAGAR CUPONES
   ----------------------------------------------------------------------------
   La pantalla donde se crean los cupones que el checkout acepta. La lógica
   —validar, calcular, contar usos— vive en api/cupones.php y no se repite acá.

   SOLO ADMINISTRADOR. Un cupón es plata: marketing mira números, esto los
   cambia.

   Se puede APAGAR pero no borrar. Un cupón borrado deja pedidos viejos
   diciendo "Cupón VERANO20" sin nada detrás, y cuando alguien revise por qué
   ese pedido salió más barato no va a encontrar la respuesta. Apagado deja de
   aceptarse y el historial sigue entero.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/cupones.php';

sesion_exigir_admin();

$aviso = '';
$error = '';

if (empty($_SESSION['cupones_token'])) {
    $_SESSION['cupones_token'] = bin2hex(random_bytes(16));
}
$token = (string)$_SESSION['cupones_token'];

if (($_POST['accion'] ?? '') !== '') {
    if (!hash_equals($token, (string)($_POST['token'] ?? ''))) {
        $error = 'La página expiró. Volvé a cargarla y probá de nuevo.';

    } elseif ($_POST['accion'] === 'crear') {
        $codigo = cupones_limpiar((string)($_POST['codigo'] ?? ''));
        $tipo   = ((string)($_POST['tipo'] ?? '') === 'monto') ? 'monto' : 'porcentaje';
        $valor  = (int)($_POST['valor'] ?? 0);
        $minimo = (int)($_POST['minimo'] ?? 0);
        $usos   = (int)($_POST['usos_max'] ?? 0);
        $nota   = mb_substr(trim((string)($_POST['nota'] ?? '')), 0, 190);
        $hasta  = trim((string)($_POST['hasta'] ?? ''));

        if ($codigo === '') {
            $error = 'Falta el código.';
        } elseif ($valor <= 0) {
            $error = 'El valor tiene que ser mayor que cero.';
        } elseif ($tipo === 'porcentaje' && $valor > 100) {
            $error = 'Un porcentaje no puede pasar de 100.';
        } else {
            try {
                /* La fecha llega del <input type="date"> como 2026-12-31. Se
                   guarda con la hora al final del día: si no, un cupón que
                   "vence el 31" deja de andar a las 00:00 de ese mismo día. */
                $hastaSql = $hasta !== '' ? ($hasta . ' 23:59:59') : null;

                db_consulta(
                    'INSERT INTO cupones (codigo, tipo, valor, minimo, desde, hasta,
                                          usos_max, usos, activo, nota, una_vez, creado)
                     VALUES (?, ?, ?, ?, NULL, ?, ?, 0, 1, ?, ?, ?)',
                    [$codigo, $tipo, $valor, $minimo, $hastaSql, $usos, $nota,
                     ((string)($_POST['una_vez'] ?? '1') === '0' ? 0 : 1), db_ahora()]);
                $aviso = 'Cupón ' . $codigo . ' creado.';
            } catch (Throwable $e) {
                $error = str_contains($e->getMessage(), 'uq_cupones_codigo')
                      || str_contains(strtolower($e->getMessage()), 'unique')
                    ? 'Ya existe un cupón con ese código.'
                    : 'No se pudo guardar: ' . $e->getMessage();
            }
        }

    } elseif ($_POST['accion'] === 'alternar') {
        $id = (int)($_POST['id'] ?? 0);
        try {
            db_consulta('UPDATE cupones SET activo = 1 - activo WHERE id = ?', [$id]);
            $aviso = 'Listo.';
        } catch (Throwable $e) {
            $error = 'No se pudo cambiar: ' . $e->getMessage();
        }
    }
}

$cupones = [];
$sinTabla = false;
try {
    $cupones = db_filas('SELECT * FROM cupones ORDER BY activo DESC, id DESC');
} catch (Throwable $e) {
    $sinTabla = true;
}

$e  = fn($t): string => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
$gs = fn($n): string => 'Gs. ' . number_format((float)$n, 0, ',', '.');
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Cupones · Vitalica</title>
<link rel="icon" href="../favicon.ico" sizes="any">
<style>
  :root{--papel:#F5F7F9;--tarjeta:#fff;--tinta:#10131A;--suave:#5A626E;
        --linea:#DCE1E7;--naranja:#C85F13;--verde:#1F7A52;--rojo:#B3402F}
  *{box-sizing:border-box}
  body{margin:0;padding:0 0 70px;background:var(--papel);color:var(--tinta);
       font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  .caja{max-width:980px;margin:0 auto;padding:36px 20px}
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
  th,td{padding:9px 10px;text-align:left;border-bottom:1px solid #EEF1F4}
  th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--suave)}
  td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .rejilla{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
  label{display:block;font-size:13px;font-weight:600;margin-bottom:4px}
  input,select{width:100%;padding:9px 11px;border:1px solid var(--linea);
               border-radius:8px;font:inherit}
  button{padding:10px 18px;border-radius:999px;border:0;font-weight:700;font-size:14px;
         cursor:pointer;background:var(--naranja);color:#fff}
  button.apagar{background:#EEF1F4;color:var(--tinta);padding:6px 14px;font-size:13px}
  .nota{color:var(--suave);font-size:13.5px;line-height:1.55}
  code{font-family:ui-monospace,Consolas,monospace;background:#EEF1F4;padding:2px 6px;
       border-radius:4px;font-size:13px}
  .off{opacity:.5}
  .pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:700}
  .pill--on{background:#E8F4EE;color:var(--verde)}
  .pill--off{background:#EEF1F4;color:var(--suave)}
</style>
</head>
<body>
<div class="caja">

  <h1>Cupones</h1>
  <p class="sub">
    <a href="acceso.php">← Menú</a> ·
    Los que estén encendidos los acepta el checkout en el momento.
  </p>

  <?php if ($error): ?><div class="aviso aviso--mal"><?= $e($error) ?></div><?php endif; ?>
  <?php if ($aviso): ?><div class="aviso aviso--ok"><?= $e($aviso) ?></div><?php endif; ?>

  <?php if ($sinTabla): ?>
    <div class="aviso aviso--ojo">
      <strong>Falta la tabla <code>cupones</code>.</strong>
      Entrá una vez a <a href="esquema.php">esquema.php</a> y se crea sola.
    </div>
  <?php endif; ?>

  <div class="panel">
    <h2 style="margin-top:0">Crear uno</h2>
    <form method="post">
      <input type="hidden" name="token" value="<?= $e($token) ?>">
      <div class="rejilla">
        <div>
          <label for="f-codigo">Código</label>
          <input id="f-codigo" name="codigo" maxlength="32" placeholder="VERANO20"
                 style="text-transform:uppercase" required>
        </div>
        <div>
          <label for="f-tipo">Tipo</label>
          <select id="f-tipo" name="tipo">
            <option value="porcentaje">Porcentaje</option>
            <option value="monto">Monto fijo</option>
          </select>
        </div>
        <div>
          <label for="f-valor">Valor</label>
          <input id="f-valor" name="valor" type="number" min="1" placeholder="20" required>
        </div>
        <div>
          <label for="f-minimo">Compra mínima</label>
          <input id="f-minimo" name="minimo" type="number" min="0" value="0">
        </div>
        <div>
          <label for="f-usos">Usos máximos</label>
          <input id="f-usos" name="usos_max" type="number" min="0" value="0">
        </div>
        <div>
          <label for="f-hasta">Vence el</label>
          <input id="f-hasta" name="hasta" type="date">
        </div>
        <div>
          <label for="f-unavez">Uno por persona</label>
          <select id="f-unavez" name="una_vez">
            <option value="1">Sí — una sola vez cada uno</option>
            <option value="0">No — se puede repetir</option>
          </select>
        </div>
      </div>
      <div style="margin-top:12px">
        <label for="f-nota">Para qué es</label>
        <input id="f-nota" name="nota" maxlength="190" placeholder="Campaña día del padre">
      </div>
      <p class="nota" style="margin:10px 0 14px">
        En <strong>porcentaje</strong>, el valor es el % que se descuenta del subtotal.
        En <strong>monto fijo</strong>, son guaraníes.
        <strong>Usos máximos</strong> y <strong>compra mínima</strong> en 0 quieren decir
        sin límite y sin mínimo. Sin fecha, no vence.
        El cupón nunca descuenta el envío.
        <br><br>
        <strong>Uno por persona</strong> se resuelve por el documento: la cédula o el RUC
        que cargó al comprar, sin el dígito verificador, así <code>4696950</code> y
        <code>4696950-0</code> cuentan como la misma persona. El correo queda como
        segunda llave. Los dos campos son obligatorios en el checkout, así que siempre
        hay con qué.
      </p>
      <button type="submit" name="accion" value="crear">Crear cupón</button>
    </form>
  </div>

  <h2><?= count($cupones) ?> cupones</h2>

  <?php if (!$cupones): ?>
    <div class="panel"><p class="nota" style="margin:0">Todavía no hay ninguno.</p></div>
  <?php else: ?>
    <div class="panel" style="padding:0;overflow:auto">
      <table>
        <tr><th>Código</th><th>Descuento</th><th class="n">Mínimo</th>
            <th class="n">Usos</th><th>Vence</th><th>Nota</th><th></th></tr>
        <?php foreach ($cupones as $c): ?>
          <tr class="<?= $c['activo'] ? '' : 'off' ?>">
            <td><code><?= $e($c['codigo']) ?></code><br>
                <span class="pill pill--<?= $c['activo'] ? 'on' : 'off' ?>">
                  <?= $c['activo'] ? 'Encendido' : 'Apagado' ?></span>
                <?php if ((int)($c['una_vez'] ?? 1) === 0): ?>
                  <br><span class="nota">se puede repetir</span>
                <?php endif; ?></td>
            <td><?= $e(cupones_etiqueta($c)) ?></td>
            <td class="n"><?= (int)$c['minimo'] > 0 ? $e($gs($c['minimo'])) : '—' ?></td>
            <td class="n"><?= (int)$c['usos'] ?><?= (int)$c['usos_max'] > 0
                  ? ' / ' . (int)$c['usos_max'] : '' ?></td>
            <td><?= $c['hasta'] ? $e(date('d/m/Y', strtotime((string)$c['hasta']))) : '—' ?></td>
            <td class="nota"><?= $e($c['nota']) ?></td>
            <td>
              <form method="post" style="margin:0">
                <input type="hidden" name="token" value="<?= $e($token) ?>">
                <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
                <button class="apagar" type="submit" name="accion" value="alternar">
                  <?= $c['activo'] ? 'Apagar' : 'Encender' ?>
                </button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
      </table>
    </div>
    <p class="nota">No se borran, se apagan. Un cupón borrado deja pedidos viejos
      nombrando algo que ya no existe, y cuando alguien revise por qué ese pedido
      salió más barato no va a encontrar la respuesta.</p>
  <?php endif; ?>

</div>
</body>
</html>

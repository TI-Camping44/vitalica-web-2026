<?php
/* ============================================================================
   VITALICA — api/cuentas.php  ·  LAS CUENTAS DE CLIENTES DE LA WEB
   ----------------------------------------------------------------------------
   Todas las personas que se registraron en el sitio, con una sola pregunta
   contestada por fila: ¿por qué ve el precio que ve?

   POR QUÉ EXISTE  ·  21/10/2026
   -----------------------------
   Faltaba. Había pantalla para el equipo interno (equipo.php) y para los
   comercios que PIDIERON precio mayorista (mayoristas.php), pero no había
   ninguna para ver las cuentas comunes. Y eso se notó con un caso concreto:
   Sergio Gabriel Divano tiene Retail 3 en Odoo y en la web seguía viendo
   precio de góndola. Sin esta pantalla, averiguar por qué era leer código.

   LO QUE RESUELVE NO ES "VER LA LISTA", ES VER POR QUÉ NO SE APLICA
   -----------------------------------------------------------------
   Para que la lista de Odoo entre sola tienen que coincidir DOS cosas: el
   documento y el correo (ver clientes_mayorista_desde_odoo). Es a propósito:
   un RUC está impreso en todas las facturas de esa empresa, así que solo con
   el documento cualquiera se registraría con el RUC de un comercio conocido y
   compraría a su precio. El correo de la cuenta está verificado —es por donde
   entró— y el de Odoo lo cargó Vitalica.

   El problema es que cuando NO coinciden, desde afuera se ve igual que "no
   tiene lista": precio de góndola y nada más. Esta pantalla separa los casos
   y dice cuál es cada uno. Casi siempre la respuesta va a ser la misma: se
   registró con un correo distinto al que figura en Odoo.

   Y CUANDO ODOO NO ALCANCE, SE PONE A MANO
   ----------------------------------------
   Lo pidió Facundo: "poder cambiar o algo su lista de precios si no trae bien
   de odoo". Asignar a mano escribe lo mismo que escribiría una aprobación del
   panel de mayoristas —mayorista='aprobado' y lista_odoo—, así que el resto
   del sitio no se entera de la diferencia y no hay un segundo camino que
   mantener.

   OJO CON UNA COSA: una lista puesta a mano GANA sobre Odoo para siempre.
   clientes_mayorista_desde_odoo() no toca a quien ya está 'aprobado' o
   'rechazado', y eso está bien —una decisión tomada manda sobre la
   automática— pero significa que si después en Odoo le cambian la lista, acá
   no cambia. Por eso la pantalla lo avisa en cada fila que tiene lista manual
   y Odoo dice otra cosa.

   SOLO ADMINISTRADORES
   --------------------
   Acá se ven correos, teléfonos y documentos de clientes reales, y se deciden
   precios. No es una tarea de logística.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/clientes.php';

if (isset($_GET['salir'])) { sesion_salir(); header('Location: acceso.php'); exit; }
sesion_exigir_admin();

$yo = sesion_usuario();

/* Token de formulario, mismo criterio que mayoristas.php: la cookie del área
   interna no es SameSite=Lax, así que sin esto un POST preparado en otro
   sitio podría asignar listas con la sesión abierta. */
if (empty($_SESSION['cuentas_token'])) {
    $_SESSION['cuentas_token'] = bin2hex(random_bytes(16));
}
$token = (string)$_SESSION['cuentas_token'];

$aviso = '';
$error = '';

/* ---------------------------------------------------------------------------
   Asignar o quitar una lista a mano
   --------------------------------------------------------------------------- */
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (!hash_equals($token, (string)($_POST['token'] ?? ''))) {
        $error = 'La sesión caducó. Volvé a entrar y probá de nuevo.';
    } else {
        $id     = (int)($_POST['id'] ?? 0);
        $accion = (string)($_POST['accion'] ?? '');
        $lista  = trim((string)($_POST['lista'] ?? ''));

        try {
            if ($accion === 'asignar' && $id > 0 && $lista !== '') {
                $r = clientes_resolver_mayorista($id, 'aprobado', $lista);
                $aviso = empty($r['error'])
                    ? 'Listo. Le queda la lista ' . $lista . ', y la va a ver la próxima vez que entre.'
                    : '';
                $error = (string)($r['error'] ?? '');

            } elseif ($accion === 'quitar' && $id > 0) {
                /* Vuelve a 'no', no a 'rechazado'. La diferencia importa:
                   'rechazado' es una decisión comercial que además BLOQUEA que
                   la lista de Odoo entre sola después. 'no' es simplemente
                   "esta cuenta no tiene nada puesto a mano", y deja que el
                   sync vuelva a hacer su trabajo si algún día coinciden el
                   documento y el correo. */
                db_consulta(
                    "UPDATE clientes SET mayorista = 'no', lista_odoo = '', may_resuelto = ?
                      WHERE id = ?",
                    [db_ahora(), $id]);
                $aviso = 'Lista quitada. Vuelve a precio de góndola, y si en Odoo coincide '
                       . 'documento y correo, el sync se la va a aplicar sola.';
            } else {
                $error = 'Faltó elegir la lista.';
            }
        } catch (Throwable $e) {
            $error = 'No se pudo guardar. Probá de nuevo.';
        }
    }
}

/* ---------------------------------------------------------------------------
   Lo que se busca
   --------------------------------------------------------------------------- */
$busca = trim((string)($_GET['q'] ?? ''));

/* ---------------------------------------------------------------------------
   Las listas que se pueden asignar.
   Salen de los precios que trajo el sync, así que el día que Odoo tenga una
   lista nueva aparece sola. 'general' no se ofrece: es el precio de góndola,
   que es lo que ya ve quien no tiene nada.
   --------------------------------------------------------------------------- */
$listas = [];
$cuentas = [];
$total = 0;
$fallo = '';

try {
    $listas = array_values(array_filter(
        array_column(db_filas('SELECT DISTINCT lista FROM precios_mayorista ORDER BY lista ASC'), 'lista'),
        fn($n) => $n !== '' && $n !== 'general'
    ));

    $total = (int)db_valor('SELECT COUNT(*) FROM clientes');

    if ($busca !== '') {
        $como = '%' . $busca . '%';
        $cuentas = db_filas(
            "SELECT id, nombre, email, telefono, ciudad, doc_tipo, documento,
                    estado, mayorista, lista_odoo, may_resuelto, creado
               FROM clientes
              WHERE nombre LIKE ? OR email LIKE ? OR documento LIKE ? OR telefono LIKE ?
              ORDER BY id DESC
              LIMIT 100",
            [$como, $como, $como, $como]);
    } else {
        /* Sin búsqueda, las últimas 60. La lista entera son miles y nadie la
           lee de arriba abajo: para encontrar a alguien se busca. */
        $cuentas = db_filas(
            "SELECT id, nombre, email, telefono, ciudad, doc_tipo, documento,
                    estado, mayorista, lista_odoo, may_resuelto, creado
               FROM clientes
              ORDER BY id DESC
              LIMIT 60");
    }
} catch (Throwable $e) {
    $fallo = 'No se pudo leer la base de clientes.';
}

/* ---------------------------------------------------------------------------
   EL DIAGNÓSTICO, y es de SOLO LECTURA
   ---------------------------------------------------------------------------
   clientes_mayorista_desde_odoo() hace lo mismo pero ESCRIBE: si encuentra
   coincidencia, aprueba. Acá no puede pasar eso: abrir una pantalla para mirar
   no tiene que cambiar los precios de nadie. Así que se repite la lectura,
   sin el UPDATE.

   Devuelve: estado, lista que dice Odoo, y la explicación en castellano.
   --------------------------------------------------------------------------- */
require_once __DIR__ . '/datos-fuente.php';
$copia = fuente_clientes();
$copiaFecha = is_array($copia) ? fuente_fecha($copia) : '';

function cuentas_diagnostico(array $c, $copia): array
{
    /* ¿Ya la tiene puesta? Cambia cómo se redacta todo lo de abajo: no es lo
       mismo "le corresponde Retail 3" que "le corresponde y además ya la
       tiene". Sin esta distinción la pantalla decía "se la va a aplicar sola
       la próxima vez que entre" a alguien que la tenía aplicada hace días, y
       quien lo lee sale a buscar un problema que no existe. */
    $yaLaTiene = ((string)($c['mayorista'] ?? 'no') === 'aprobado')
                 && trim((string)($c['lista_odoo'] ?? '')) !== '';
    $doc  = preg_replace('/[^0-9\-]/', '', (string)($c['documento'] ?? ''));
    $mail = mb_strtolower(trim((string)($c['email'] ?? '')));

    if (!$copia) {
        return ['estado' => 'sincopia', 'lista' => '',
                'texto' => 'Todavía no hay copia de Odoo en el servidor.'];
    }
    if ($doc === '') {
        return ['estado' => 'sindoc', 'lista' => '',
                'texto' => 'No cargó cédula ni RUC, así que no hay con qué atarlo a una ficha de Odoo.'
                         . ($yaLaTiene ? ' La lista que tiene es manual.' : '')];
    }

    $f = $copia['rucs'][$doc] ?? ($copia['ci'][explode('-', $doc)[0]] ?? null);
    if (!is_array($f)) {
        return ['estado' => 'noesta', 'lista' => '',
                'texto' => 'Ese documento no figura en Odoo. Todavía no es cliente del sistema.'
                         . ($yaLaTiene ? ' La lista que tiene es manual.' : '')];
    }

    $lista = trim((string)($f['l'] ?? ''));
    $hash  = trim((string)($f['e'] ?? ''));

    if ($lista === '') {
        return ['estado' => 'sinlista', 'lista' => '',
                'texto' => 'Está en Odoo, pero sin lista de precios asignada en su ficha.'
                         . ($yaLaTiene ? ' La que tiene acá es manual.' : '')];
    }
    if ($hash === '') {
        return ['estado' => 'sinmail', 'lista' => $lista,
                'texto' => 'Tiene ' . $lista . ' en Odoo, pero su ficha de Odoo no tiene correo cargado, '
                         . 'así que no hay con qué comprobar que esta cuenta es suya.'];
    }
    if (!hash_equals($hash, hash('sha256', $mail))) {
        return ['estado' => 'maildistinto', 'lista' => $lista,
                'texto' => 'Tiene ' . $lista . ' en Odoo, pero se registró en la web con un correo '
                         . 'distinto al que figura en su ficha de Odoo, así que sola no se le aplica.'
                         . ($yaLaTiene
                            ? ' La que tiene puesta hoy es manual, de esta misma pantalla o del panel de mayoristas.'
                            : '')];
    }

    /* OJO CON ESTE CASO, que a simple vista parece un error de la pantalla:
       la etiqueta de la derecha puede seguir diciendo "precio de góndola"
       aunque acá diga que le corresponde una lista.

       No es una contradicción. La lista de Odoo se aplica recién cuando la
       persona ENTRA A SU CUENTA: ahí corre clientes_mayorista_desde_odoo(),
       que es la que escribe. Esta pantalla solo mira, a propósito —abrir una
       pantalla para revisar no tiene por qué cambiarle el precio a nadie—.

       Así que se dice las dos cosas: qué le corresponde, y que falta que
       entre. Sin esa segunda frase, cualquiera la lee como un error y le
       asigna la lista a mano, que es justo lo que no hace falta. */
    return ['estado' => 'coincide', 'lista' => $lista,
            'texto' => $yaLaTiene
                ? 'Coincide documento y correo con su ficha de Odoo, y ya tiene ' . $lista
                  . ' aplicada. Si igual ve precio de góndola es porque está comprando sin '
                  . 'entrar a su cuenta: el precio acordado solo se muestra con la sesión abierta.'
                : 'Coincide documento y correo con su ficha de Odoo: le corresponde ' . $lista
                  . '. Se la va a aplicar sola la próxima vez que entre a su cuenta.'];
}

function cuentas_esc(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

/* Lo que el sitio le aplica HOY, que no siempre es lo que dice Odoo. */
function cuentas_aplicada(array $c): array
{
    $est = (string)($c['mayorista'] ?? 'no');
    $lis = trim((string)($c['lista_odoo'] ?? ''));

    if ($est === 'aprobado' && $lis !== '') return ['lista' => $lis,   'tono' => 'ok'];
    if ($est === 'aprobado')                return ['lista' => 'mayorista sin lista', 'tono' => 'ojo'];
    if ($est === 'pendiente')               return ['lista' => 'pidió, sin resolver',  'tono' => 'ojo'];
    if ($est === 'rechazado')               return ['lista' => 'rechazado',            'tono' => 'mal'];
    return ['lista' => 'precio de góndola', 'tono' => 'neutro'];
}
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Clientes de la web · Vitalica</title>
<style>
  body{margin:0;padding:28px 18px 60px;background:#F7F8FA;color:#16191D;
       font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  .caja{max-width:1080px;margin:0 auto}
  h1{font-size:22px;margin:0 0 2px}
  .sub{color:#5B6270;font-size:14px;margin:0 0 20px}
  .sub a{color:#A85410}
  .aviso{padding:12px 16px;border-radius:10px;margin-bottom:18px;font-size:14px}
  .aviso--ok{background:#E8F4EE;color:#1F6B4A}
  .aviso--mal{background:#FBE7E5;color:#A3342F}
  .aviso--ojo{background:#FFF4E5;color:#8A5300}
  .buscador{display:flex;gap:8px;margin:0 0 18px;flex-wrap:wrap}
  .buscador input{flex:1;min-width:220px;padding:10px 13px;border:1px solid #E4E7EC;
                  border-radius:9px;font:inherit}
  .btn{padding:9px 16px;border-radius:9px;border:1px solid transparent;font:inherit;
       font-weight:600;cursor:pointer;text-decoration:none;display:inline-block}
  .btn--principal{background:#E07B1A;color:#fff}
  .btn--claro{background:#fff;border-color:#E4E7EC;color:#16191D}
  .btn--sm{padding:6px 12px;font-size:13.5px}
  .ficha{background:#fff;border:1px solid #E4E7EC;border-radius:12px;padding:16px 18px;
         margin-bottom:10px;box-shadow:0 6px 20px -14px rgba(16,25,45,.2)}
  .ficha__top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;
              align-items:baseline}
  .ficha__nombre{font-size:16.5px;font-weight:700;margin:0}
  .ficha__datos{color:#5B6270;font-size:13.5px;margin:2px 0 0}
  .pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:12.5px;
        font-weight:600;white-space:nowrap}
  .pill--ok{background:#E8F4EE;color:#1F6B4A}
  .pill--ojo{background:#FFF4E5;color:#8A5300}
  .pill--mal{background:#FBE7E5;color:#A3342F}
  .pill--neutro{background:#EEF0F4;color:#5B6270}
  .diag{margin:10px 0 0;padding:9px 12px;border-radius:0 8px 8px 0;font-size:13.5px;
        background:#F7F8FA;border-left:3px solid #E4E7EC;color:#3C434F}
  .diag--maildistinto{background:#FFF4E5;border-left-color:#E0A33D;color:#7A4C00}
  .diag--coincide{background:#E8F4EE;border-left-color:#4C9E78;color:#1F6B4A}
  .acciones{display:flex;gap:8px;align-items:center;margin:12px 0 0;flex-wrap:wrap}
  .acciones select{padding:7px 10px;border:1px solid #E4E7EC;border-radius:8px;font:inherit}
  .acciones form{display:flex;gap:8px;align-items:center;margin:0}
  .nada{color:#8A919E;padding:24px 0}
  .pie{color:#8A919E;font-size:13px;margin-top:26px}
</style>
</head>
<body>
<div class="caja">

  <h1>Clientes de la web</h1>
  <p class="sub">
    Las cuentas creadas en el sitio, y por qué cada una ve el precio que ve.
    · <a href="acceso.php">Volver al menú</a>
    · <a href="mayoristas.php">Solicitudes de mayorista</a>
  </p>

  <?php if ($aviso !== ''): ?>
    <div class="aviso aviso--ok"><?= cuentas_esc($aviso) ?></div>
  <?php endif; ?>
  <?php if ($error !== ''): ?>
    <div class="aviso aviso--mal"><?= cuentas_esc($error) ?></div>
  <?php endif; ?>
  <?php if ($fallo !== ''): ?>
    <div class="aviso aviso--mal"><?= cuentas_esc($fallo) ?></div>
  <?php endif; ?>

  <?php if (!$copia): ?>
    <div class="aviso aviso--ojo">
      No hay copia de Odoo en el servidor, así que no se puede decir qué lista le
      corresponde a cada uno. La trae el sync todos los días a las 4.
    </div>
  <?php elseif ($copiaFecha): ?>
    <div class="aviso aviso--ojo">
      La copia de Odoo que se está usando es del <?= cuentas_esc($copiaFecha) ?>.
      Si a alguien le cambiaron la lista en Odoo después de esa fecha, acá todavía
      no se ve.
    </div>
  <?php endif; ?>

  <form class="buscador" method="get">
    <input type="text" name="q" value="<?= cuentas_esc($busca) ?>"
           placeholder="Buscar por nombre, correo, documento o teléfono">
    <button class="btn btn--principal" type="submit">Buscar</button>
    <?php if ($busca !== ''): ?>
      <a class="btn btn--claro" href="cuentas.php">Ver las últimas</a>
    <?php endif; ?>
  </form>

  <p class="sub">
    <?php if ($busca !== ''): ?>
      <?= count($cuentas) ?> resultado<?= count($cuentas) === 1 ? '' : 's' ?>
      de <?= $total ?> cuentas.
    <?php else: ?>
      Las últimas <?= count($cuentas) ?> de <?= $total ?> cuentas.
      Para encontrar a alguien puntual, buscalo arriba.
    <?php endif; ?>
  </p>

  <?php if (!$cuentas): ?>
    <p class="nada">No hay ninguna cuenta que mostrar.</p>
  <?php endif; ?>

  <?php foreach ($cuentas as $c): ?>
    <?php
      $d   = cuentas_diagnostico($c, $copia);
      $ap  = cuentas_aplicada($c);
      $doc = trim((string)$c['documento']) !== ''
           ? strtoupper((string)$c['doc_tipo']) . ' ' . $c['documento']
           : 'sin documento';

      /* El caso que hay que mirar: tiene lista puesta a mano y Odoo dice otra.
         Pasa cuando se la asignaron acá y después se la cambiaron en Odoo. */
      $discrepa = ($c['mayorista'] === 'aprobado'
                   && $d['lista'] !== ''
                   && trim((string)$c['lista_odoo']) !== ''
                   && $d['lista'] !== trim((string)$c['lista_odoo']));
    ?>
    <div class="ficha">
      <div class="ficha__top">
        <div>
          <p class="ficha__nombre"><?= cuentas_esc($c['nombre']) ?></p>
          <p class="ficha__datos">
            <?= cuentas_esc($c['email']) ?>
            <?php if (trim((string)$c['telefono']) !== ''): ?>
              · <?= cuentas_esc($c['telefono']) ?>
            <?php endif; ?>
            · <?= cuentas_esc($doc) ?>
            <?php if (trim((string)$c['ciudad']) !== ''): ?>
              · <?= cuentas_esc($c['ciudad']) ?>
            <?php endif; ?>
          </p>
        </div>
        <span class="pill pill--<?= cuentas_esc($ap['tono']) ?>">
          <?= cuentas_esc($ap['lista']) ?>
        </span>
      </div>

      <p class="diag diag--<?= cuentas_esc($d['estado']) ?>"><?= cuentas_esc($d['texto']) ?></p>

      <?php if ($discrepa): ?>
        <p class="diag diag--maildistinto">
          Ojo: acá tiene <?= cuentas_esc($c['lista_odoo']) ?> puesta a mano y en Odoo
          figura <?= cuentas_esc($d['lista']) ?>. Lo manual gana, así que el cambio de
          Odoo no le llegó. Si la de Odoo es la buena, quitale la lista y el sync se
          la aplica sola.
        </p>
      <?php endif; ?>

      <?php if ($listas): ?>
      <div class="acciones">
        <form method="post">
          <input type="hidden" name="token" value="<?= cuentas_esc($token) ?>">
          <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
          <input type="hidden" name="accion" value="asignar">
          <?php /* La primera opcion esta vacia a proposito. Ordenadas alfabeticamente,
                   la primera lista real es "Embajadores", que es la mas barata: con el
                   desplegable arrancando ahi, un clic distraido en "Asignar a mano" le
                   regala el mejor precio a cualquiera. Vacia, el POST la rechaza. */ ?>
          <select name="lista">
            <option value="">— elegí una lista —</option>
            <?php foreach ($listas as $n): ?>
              <option value="<?= cuentas_esc($n) ?>"
                <?= trim((string)$c['lista_odoo']) === $n ? ' selected' : '' ?>>
                <?= cuentas_esc($n) ?>
              </option>
            <?php endforeach; ?>
          </select>
          <button class="btn btn--claro btn--sm" type="submit">Asignar a mano</button>
        </form>

        <?php if ($c['mayorista'] === 'aprobado' || trim((string)$c['lista_odoo']) !== ''): ?>
          <form method="post">
            <input type="hidden" name="token" value="<?= cuentas_esc($token) ?>">
            <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
            <input type="hidden" name="accion" value="quitar">
            <button class="btn btn--claro btn--sm" type="submit">Quitar la lista</button>
          </form>
        <?php endif; ?>
      </div>
      <?php endif; ?>
    </div>
  <?php endforeach; ?>

  <p class="pie">
    Hola, <?= cuentas_esc((string)($yo['usuario'] ?? '')) ?>.
    Una lista puesta a mano gana sobre la de Odoo y no se actualiza sola:
    si en Odoo le cambian la lista, acá hay que quitarla para que el sync la
    vuelva a tomar.
  </p>

</div>
</body>
</html>

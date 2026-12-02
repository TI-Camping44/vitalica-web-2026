<?php
/* ============================================================================
   VITALICA — api/aviso-cobro.php  ·  LOS AVISOS DE COBRO CON TARJETA
   ----------------------------------------------------------------------------
   Arma y manda los dos avisos que recibe quien concilia. No atiende pedidos
   del navegador: incluirlo no imprime nada.

   SON DOS, Y LLEGAN EN MOMENTOS DISTINTOS A PROPOSITO:

     El individual sale cuando el puente termino de facturar en Odoo, mas o
     menos un minuto despues del pago. Esa espera no es pereza: en el instante
     del cobro la factura TODAVIA NO EXISTE --la emite el puente despues-- asi
     que un aviso inmediato no podria traer ni el numero ni el CDC, que es
     justo lo que ata el cobro con la venta.

     El corte sale dos veces al dia con todos los cobros juntos, en una tabla,
     con el total abajo. Sirve para lo que el individual no: ver el conjunto.
     Y es ademas la red de seguridad, porque levanta tambien los cobros cuyo
     aviso individual nunca salio.

   POR QUE ESTO IMPORTA: Bancard liquida despues y neto de comision, asi que
   el deposito nunca coincide con la suma de los cobros. Para cuadrarlo hay que
   cruzar cada cobro por fecha, importe, autorizacion y boleta. Estos correos
   son esa lista, armandose sola.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/correo.php';

function avisoGs($n): string { return 'Gs. ' . number_format((float)$n, 0, ',', '.'); }

/* LA HORA SE GUARDA EN UTC Y SE MUESTRA EN LA DE ACA  ·  30/10/2026
   ---------------------------------------------------------------------------
   La base guarda todo en UTC --db_ahora() usa gmdate-- y el servidor tambien
   corre en UTC, asi que date() devolvia UTC y los correos salian tres horas
   adelantados. El primer corte real decia que un cobro habia entrado a las
   21:52 cuando habia entrado a las 18:52.

   Para conciliar contra la liquidacion de Bancard eso no es un detalle: se
   cruza por fecha y hora, y tres horas pueden mover un cobro de un dia al
   otro. Con un cobro de las 22:30 el corte lo mostraria al dia siguiente.

   Se guarda en UTC y se muestra en hora de Asuncion. Guardar en la hora local
   seria peor: el dia que cambie el huso o el servidor se mude, los datos
   viejos quedarian mintiendo sin que nadie lo note. */
const AVISO_ZONA = 'America/Asuncion';

function avisoHora(?string $utc = null, string $formato = 'd/m/Y H:i'): string
{
    try {
        $t = new DateTimeImmutable($utc ?: 'now', new DateTimeZone('UTC'));
        return $t->setTimezone(new DateTimeZone(AVISO_ZONA))->format($formato);
    } catch (Throwable $e) {
        /* Una fecha ilegible no puede impedir que salga el aviso: vale mas el
           aviso con la fecha cruda que ningun aviso. */
        return (string)$utc;
    }
}

function avisoTipoTarjeta(string $t): string {
    return ['credit' => 'crédito', 'debit' => 'débito',
            'account_debit' => 'débito en cuenta'][$t] ?? ($t ?: '—');
}

/* LA MARCA, Y QUE DICE ODOO CUANDO NO HAY  ·  02/12/2026
   --------------------------------------------------------------------------
   Bancard no siempre informa la marca: el 27/11 llegaron dos cobros sin ella.
   La columna mostraba un guion, y un guion se lee como "falta un dato", no
   como "este cobro no tiene marca y nunca la va a tener".

   Peor: en Odoo esos cobros quedan con la denominacion "Otro" (codigo 99),
   que es lo que exige la DNIT para poder generar el XML. O sea que el correo
   decia una cosa y Odoo otra, y quien concilia no tenia forma de saber si el
   cobro estaba bien cargado.

   Ahora dice lo mismo que Odoo. Ver puenteDatosTarjeta_ en el puente. */
function avisoMarcaTarjeta(array $p): string {
    $m = trim((string)($p['pago_marca'] ?? '') . ' ' . (string)($p['pago_tarjeta'] ?? ''));
    return $m !== '' ? $m : 'Otro (99)';
}

function avisoDiario(string $tipo): string {
    return 'Diario de Tarjetas de ' . ($tipo === 'debit' ? 'Débito' : 'Crédito');
}

/* Rellena una plantilla. Todo lo que entra se escapa: estos datos salen de la
   base y de lo que mando Bancard, y aunque hoy sean inofensivos, un correo que
   inyecta HTML es una puerta que no hay por que dejar abierta. */
function avisoPlantilla(string $archivo, array $datos): string {
    $tpl = @file_get_contents(__DIR__ . '/' . $archivo);
    if ($tpl === false || $tpl === '') return '';

    /* ANTES DE REEMPLAZAR, SE TIRA EL COMENTARIO QUE DOCUMENTA LAS LLAVES.
       Arriba de cada plantilla hay un comentario que lista {{IMPORTE}},
       {{FILAS}} y companhia para que se entienda que hace cada una. Si no se
       saca, el reemplazo las llena TAMBIEN ahi, y el correo sale con una copia
       escondida de todo: en el resumen, la tabla entera duplicada dentro de un
       comentario. Se borran solo los comentarios que contienen llaves, asi los
       que explican el diseno quedan y los condicionales de Outlook
       --<!--[if mso]-->-- no se tocan nunca, porque no llevan llaves. */
    $tpl = (string)preg_replace_callback('/<!--.*?-->/s',
        fn($m) => strpos($m[0], '{{') === false ? $m[0] : '', $tpl);

    /* Estas dos llegan ya armadas en HTML desde PHP; el resto es texto y se
       escapa. La lista es corta y explicita a proposito: el dia que alguien
       agregue una tercera, que tenga que venir hasta aca y pensarlo. */
    $crudas = ['FILAS', 'ALERTA'];

    $rem = [];
    foreach ($datos as $k => $v) {
        $rem['{{' . $k . '}}'] = in_array($k, $crudas, true)
            ? (string)$v
            : htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');
    }
    return strtr($tpl, $rem);
}


/* --- EL AVISO INDIVIDUAL ---------------------------------------------------
   $p es una fila de 'pedidos' con el cliente ya resuelto. */
function avisoCobroIndividual(array $cfg, array $p): bool {
    $para = (array)($cfg['bancard']['emails_tarjeta'] ?? []);
    if (!$para) return false;

    $tipo    = (string)($p['pago_tipo'] ?? '');
    $tarjeta = avisoMarcaTarjeta($p);
    $quien   = trim((string)($p['cliente_nombre'] ?? ''));
    $factura = trim((string)($p['factura'] ?? ''));

    $L = [];
    $L[] = 'Entró un cobro con tarjeta en la web.';
    $L[] = '';
    $L[] = 'Pedido         ' . $p['numero'];
    $L[] = 'Fecha          ' . avisoHora($p['creado'] ?? null);
    $L[] = 'Factura        ' . ($factura !== '' ? $factura : 'todavía no emitida');
    $L[] = 'Importe        ' . avisoGs($p['total']);
    $L[] = '';
    if ($quien !== '')               $L[] = 'Cliente        ' . $quien;
    if (($p['email'] ?? '') !== '')  $L[] = 'Correo         ' . $p['email'];
    if (trim((string)($p['resumen'] ?? '')) !== '') $L[] = 'Compró         ' . $p['resumen'];
    $L[] = '';
    $L[] = 'Tarjeta        ' . $tarjeta . '  (' . avisoTipoTarjeta($tipo) . ')';
    $L[] = 'Autorización   ' . (($p['pago_aut'] ?? '') ?: '—');
    $L[] = 'Boleta         ' . (($p['pago_ticket'] ?? '') ?: '—');
    $L[] = '';
    $L[] = 'En Odoo el cobro queda en el ' . avisoDiario($tipo) . '.';
    $L[] = 'Bancard liquida después y neto de comisión: el depósito no coincide';
    $L[] = 'con la suma de los cobros.';

    $asunto = 'Cobro con tarjeta · ' . $p['numero'] . ' · ' . avisoGs($p['total']);

    $html = avisoPlantilla('plantilla-cobro.html', [
        'NUMERO'    => $p['numero'],
        'FACTURA'   => $factura !== '' ? $factura : '—',
        'CDC'       => ($p['factura_cdc'] ?? '') ?: '—',
        'FECHA'     => avisoHora($p['creado'] ?? null),
        'IMPORTE'   => avisoGs($p['total']),
        'CLIENTE'   => $quien !== '' ? $quien : (($p['email'] ?? '') ?: 'Sin datos'),
        'CORREO'    => $quien !== '' ? (string)($p['email'] ?? '') : '',
        'COMPRA'    => trim((string)($p['resumen'] ?? '')) ?: '—',
        'TARJETA'   => $tarjeta,
        'TIPO'      => avisoTipoTarjeta($tipo),
        'AUTORIZA'  => ($p['pago_aut'] ?? '') ?: '—',
        'BOLETA'    => ($p['pago_ticket'] ?? '') ?: '—',
        'DIARIO'    => avisoDiario($tipo),
    ]);

    $ok = false;
    foreach ($para as $dest) {
        if (enviarMail($cfg, (string)$dest, $asunto, implode("\n", $L), '', $html)) $ok = true;
    }
    return $ok;
}



/* --- EL AVISO DE QUE ALGO QUEDO A MEDIAS -----------------------------------
   30/10/2026

   Los otros dos avisos cuentan lo que salio bien. Este cuenta lo unico que
   no puede quedar callado: la plata entro y el comprobante no salio.

   POR QUE HIZO FALTA. El 29/10 entro el primer cobro con tarjeta de verdad.
   Se cobro, el pedido entro a Odoo, y la factura quedo en borrador porque el
   contacto estaba mal cargado. El error se escribio en la planilla del puente
   --'NO SE FACTURO: ...'-- y ahi se quedo. Nadie lo vio hasta el dia
   siguiente, buscandolo a proposito.

   La causa de aquel caso ya se arreglo. Esto es para el proximo motivo, que
   va a ser otro: un producto sin codigo, Odoo caido, un timbrado vencido. No
   se puede prever cual, si se puede prever que va a pasar.

   $p es una fila de 'pedidos' con el cliente ya resuelto.
   $motivo es lo que contesto Odoo, tal cual.
   $odoo es el nombre de la venta (S01242) o vacio si no llego a crearse. */
function avisoCobroSinFactura(array $cfg, array $p, string $motivo, string $odoo = ''): bool {
    /* Va a los mismos que reciben los cobros. No hay una lista aparte a
       proposito: quien concilia es quien se entera de que falta una factura,
       y una segunda lista es una segunda cosa que queda desactualizada. */
    $para = (array)($cfg['bancard']['emails_tarjeta'] ?? []);
    if (!$para) return false;

    $quien   = trim((string)($p['cliente_nombre'] ?? ''));
    $tarjeta = avisoMarcaTarjeta($p);
    $enOdoo  = trim($odoo);

    /* Los dos casos piden cosas distintas, y decir "hubo un error" sin decir
       que se espera de quien lee no es avisar. */
    $queHacer = $enOdoo !== ''
        ? 'Entrar a Odoo, abrir ' . $enOdoo . ' y terminar la factura a mano. '
          . 'La venta ya está cargada: no hay que crearla de nuevo.'
        : 'El pedido no llegó a entrar en Odoo. La web lo reintenta sola cada '
          . 'cinco minutos; si el motivo de abajo no se arregla solo, hay que '
          . 'cargar la venta a mano.';

    $L = [];
    $L[] = 'SE COBRÓ Y NO SE FACTURÓ.';
    $L[] = '';
    $L[] = $queHacer;
    $L[] = '';
    $L[] = 'Pedido         ' . $p['numero'];
    $L[] = 'Fecha          ' . avisoHora($p['creado'] ?? null);
    $L[] = 'Importe        ' . avisoGs($p['total']);
    $L[] = 'En Odoo        ' . ($enOdoo !== '' ? $enOdoo : 'no llegó a crearse');
    $L[] = '';
    $L[] = 'Motivo         ' . ($motivo !== '' ? $motivo : 'sin detalle');
    $L[] = '';
    if ($quien !== '')               $L[] = 'Cliente        ' . $quien;
    if (($p['email'] ?? '') !== '')  $L[] = 'Correo         ' . $p['email'];
    if (trim((string)($p['resumen'] ?? '')) !== '') $L[] = 'Compró         ' . $p['resumen'];
    $L[] = '';
    $L[] = 'El cobro sí se hizo:';
    $L[] = 'Tarjeta        ' . $tarjeta;
    $L[] = 'Autorización   ' . (($p['pago_aut'] ?? '') ?: '—');
    $L[] = 'Boleta         ' . (($p['pago_ticket'] ?? '') ?: '—');

    /* El asunto se lee en la notificación del teléfono sin abrir nada, asi
       que lleva adelante lo que pasa y cuanto. */
    $asunto = 'SIN FACTURAR · ' . $p['numero'] . ' · ' . avisoGs($p['total']);

    $html = avisoPlantilla('plantilla-sin-factura.html', [
        'NUMERO'   => $p['numero'],
        'FECHA'    => avisoHora($p['creado'] ?? null),
        'IMPORTE'  => avisoGs($p['total']),
        'ODOO'     => $enOdoo !== '' ? $enOdoo : 'no llegó a crearse',
        'MOTIVO'   => $motivo !== '' ? $motivo : 'sin detalle',
        'QUEHACER' => $queHacer,
        'CLIENTE'  => $quien !== '' ? $quien : (($p['email'] ?? '') ?: 'Sin datos'),
        'CORREO'   => $quien !== '' ? (string)($p['email'] ?? '') : '',
        'COMPRA'   => trim((string)($p['resumen'] ?? '')) ?: '—',
        'TARJETA'  => $tarjeta ?: '—',
        'AUTORIZA' => ($p['pago_aut'] ?? '') ?: '—',
        'BOLETA'   => ($p['pago_ticket'] ?? '') ?: '—',
    ]);

    $ok = false;
    foreach ($para as $dest) {
        if (enviarMail($cfg, (string)$dest, $asunto, implode("
", $L), '', $html)) $ok = true;
    }
    return $ok;
}

/* --- EL CORTE --------------------------------------------------------------
   $filas son todos los cobros que todavia no entraron en ningun corte. */
function avisoCobroResumen(array $cfg, array $filas): bool {
    $para = (array)($cfg['bancard']['emails_resumen'] ?? []);
    if (!$para || !$filas) return false;

    $total = 0;
    $tfila = '';
    $tex   = [];
    $sinFactura = 0;

    foreach ($filas as $f) {
        $total += (int)$f['total'];
        if (trim((string)($f['factura'] ?? '')) === '') $sinFactura++;
        $marca  = avisoMarcaTarjeta($f);

        $tex[] = sprintf('%-11s  %-17s  %-18s  %-9s  %12s',
            avisoHora((string)$f['creado'], 'd/m H:i'),
            $f['numero'],
            ($f['factura'] ?: '—'),
            (($f['pago_aut'] ?? '') ?: '—'),
            avisoGs($f['total']));

        $e = function ($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); };
        $tfila .=
            '<tr>' .
              '<td style="padding:9px 10px;border-bottom:1px solid #EFF0F3;font-size:12px;color:#565C66">'
                . $e(avisoHora((string)$f['creado'], 'd/m H:i')) . '</td>' .
              '<td style="padding:9px 10px;border-bottom:1px solid #EFF0F3;font-size:12px;color:#16191D">'
                . $e($f['numero'])
                . ($f['cliente_nombre'] ? '<br><span style="color:#8A9099">' . $e($f['cliente_nombre']) . '</span>' : '')
                . '</td>' .
              '<td style="padding:9px 10px;border-bottom:1px solid #EFF0F3;font-size:12px;color:#16191D">'
                . $e($f['factura'] ?: '—') . '</td>' .
              '<td style="padding:9px 10px;border-bottom:1px solid #EFF0F3;font-size:12px;color:#565C66">'
                . $e($marca)
                . '<br><span style="font-family:Consolas,monospace">aut. ' . $e(($f['pago_aut'] ?? '') ?: '—') . '</span>'
                . '</td>' .
              '<td style="padding:9px 10px;border-bottom:1px solid #EFF0F3;font-size:13px;color:#16191D;text-align:right;font-weight:bold;white-space:nowrap">'
                . $e(avisoGs($f['total'])) . '</td>' .
            '</tr>';
    }

    $cuantos = count($filas);

    /* EL CORTE LEVANTA LA VOZ SI FALTA UNA FACTURA  ·  30/10/2026
       ------------------------------------------------------------------------
       La columna de factura ya mostraba un guion cuando faltaba, pero un guion
       en la fila doce de una tabla no lo ve nadie a las ocho de la manana.

       Esta es la segunda red. La primera es el aviso inmediato, que sale
       cuando el puente no puede facturar; si ese aviso no salio --porque el
       puente ni siquiera llego a correr, porque el correo fallo-- el cobro
       sigue sin factura y aca se dice, dos veces al dia, hasta que deje de
       pasar. Un cobro sin comprobante no se puede quedar esperando a que
       alguien lo note. */
    $falta  = $sinFactura > 0;
    $frase  = $sinFactura === 1
            ? 'Hay 1 cobro sin factura.'
            : 'Hay ' . $sinFactura . ' cobros sin factura.';

    $asunto = ($falta ? 'SIN FACTURAR ' . $sinFactura . ' · ' : '')
            . 'Resumen de cobros con tarjeta · ' . $cuantos . ' · ' . avisoGs($total);

    $L = [];
    if ($falta) {
        $L[] = strtoupper($frase) . ' Están marcados con un guion en la columna FACTURA.';
        $L[] = 'Hay que terminarlos en Odoo: el cliente ya pagó.';
        $L[] = '';
    }
    $L[] = 'Cobros con tarjeta que todavía no estaban en ningún corte.';
    $L[] = '';
    $L[] = sprintf('%-11s  %-17s  %-18s  %-9s  %12s',
                   'FECHA', 'PEDIDO', 'FACTURA', 'AUTORIZ.', 'IMPORTE');
    $L[] = str_repeat('-', 76);
    foreach ($tex as $t) $L[] = $t;
    $L[] = str_repeat('-', 76);
    $L[] = sprintf('%-60s %14s', $cuantos . ' cobro' . ($cuantos === 1 ? '' : 's'), avisoGs($total));
    $L[] = '';
    $L[] = 'Bancard liquida después y neto de comisión: el depósito no va a';
    $L[] = 'coincidir con este total.';

    $alerta = !$falta ? '' :
        '<tr><td style="background:#FDF0F0;border-bottom:1px solid #F3D6D6;padding:14px 32px">'
      . '<div style="color:#A32C2C;font-size:13px;font-weight:bold">'
      . htmlspecialchars($frase, ENT_QUOTES, 'UTF-8') . '</div>'
      . '<div style="color:#8A5050;font-size:12px;line-height:1.5;margin-top:3px">'
      . 'Van con un guion en la columna FACTURA. El cliente ya pag&oacute;: '
      . 'hay que terminarlas en Odoo.</div>'
      . '</td></tr>';

    $html = avisoPlantilla('plantilla-resumen-cobros.html', [
        'CUANTOS' => $cuantos . ' cobro' . ($cuantos === 1 ? '' : 's'),
        'TOTAL'   => avisoGs($total),
        'FECHA'   => avisoHora(),
        'FILAS'   => $tfila,
        'ALERTA'  => $alerta,
    ]);

    $ok = false;
    foreach ($para as $dest) {
        if (enviarMail($cfg, (string)$dest, $asunto, implode("\n", $L), '', $html)) $ok = true;
    }
    return $ok;
}

/* --- LOS INCIDENTES DEL COBRO ----------------------------------------------
   30/10/2026

   La pregunta que destapo esto fue de Facundo: "si Bancard rechaza, a quien
   le avisa?". A nadie. api/bancard-confirmar.php sabia distinguir cinco
   situaciones distintas y las trataba a todas igual: una linea en bancard.log,
   que es un archivo que nadie abre hasta que ya paso algo.

   No son igual de graves, y por eso cada una tiene su texto:

     error_guardar   la confirmacion llego bien, es valida, y fallo al
                     guardarse. Es PLATA COBRADA QUE NO QUEDO EN NINGUN
                     PEDIDO. La peor de las cinco.
     sin_pedido      firma valida para un pedido que no existe.
     monto_distinto  pagaron un importe que no es el del pedido.
     firma_invalida  alguien mando un aviso que no es de Bancard. Suelto es
                     ruido de internet; repetido es alguien golpeando.
     rechazos        varios rechazos seguidos. Uno es normal --saldo, limite--
                     pero una racha quiere decir que algo se rompio.

   VA A LOS MISMOS QUE RECIBEN LOS COBROS, que es donde esto se mira.

   Nunca interrumpe ni lanza: lo llaman desde dentro del try de la
   confirmacion, y un correo que falla no puede impedir que le contestemos
   200 a Bancard. */
function avisoIncidenteCobro(array $cfg, string $tipo, array $d): bool
{
    $para = (array)($cfg['bancard']['emails_tarjeta'] ?? []);
    if (!$para) return false;

    $casos = [
        'error_guardar' => [
            'titulo' => 'COBRO NO REGISTRADO',
            'asunto' => 'URGENTE · se cobró y no se pudo registrar',
            'hacer'  => 'Hay un cobro aprobado que NO quedó guardado en ningún pedido. '
                      . 'Buscalo en bancard.log por el número de operación y cargalo a mano '
                      . 'antes de que el cliente reclame.',
            'nota'   => 'Es la más grave de las alertas: la plata salió de la tarjeta del '
                      . 'cliente y del lado nuestro no quedó registro del pedido.',
        ],
        'sin_pedido' => [
            'titulo' => 'COBRO SIN PEDIDO',
            'asunto' => 'Cobro válido para un pedido que no existe',
            'hacer'  => 'Llegó una confirmación legítima de Bancard para un número de pedido '
                      . 'que no está en la base. Hay que averiguar de dónde salió ese cobro.',
            'nota'   => 'La firma era válida, así que el aviso es de Bancard de verdad. O el '
                      . 'pago entró por otro lado, o la fila del pedido se borró.',
        ],
        'monto_distinto' => [
            'titulo' => 'MONTO DISTINTO',
            'asunto' => 'Un cobro no coincide con el total del pedido',
            'hacer'  => 'El pedido quedó marcado "revisar-pago" y NO se dio por pagado. '
                      . 'Comparen contra el voucher antes de entregar nada.',
            'nota'   => 'Una firma válida prueba que el aviso es de Bancard, no que sea por el '
                      . 'importe correcto. Por eso se compara, y por eso este pedido quedó frenado.',
        ],
        'firma_invalida' => [
            'titulo' => 'AVISOS CON FIRMA INVÁLIDA',
            'asunto' => 'Varios avisos de pago con firma inválida',
            'hacer'  => 'No se tocó ningún pedido: la web los rechazó a todos. Si esto sigue, '
                      . 'avisale a Bancard y revisá que las claves del servidor sean las de producción.',
            'nota'   => 'Alguien está mandando avisos de pago falsos, o las claves no coinciden '
                      . 'con las del portal. Lo primero es ruido conocido; lo segundo frenaría '
                      . 'todos los cobros de verdad.',
        ],
        'rechazos' => [
            'titulo' => 'VARIOS COBROS RECHAZADOS SEGUIDOS',
            'asunto' => 'Varios cobros con tarjeta rechazados seguidos',
            'hacer'  => 'Mirá si los pedidos quedaron en "rechazado" en el panel. Son ventas que '
                      . 'se pueden rescatar con un WhatsApp, y si son muchas seguidas puede haber '
                      . 'algo roto en el cobro.',
            'nota'   => 'Un rechazo suelto es normal: saldo, límite, datos mal cargados. Varios '
                      . 'seguidos en poco rato ya no lo es.',
        ],
    ];

    $c = $casos[$tipo] ?? null;
    if (!$c) return false;

    /* El detalle llega como pares "etiqueta => valor". Se escapa todo: esto
       viene de lo que mando Bancard y de la base. */
    $filas = '';
    $tex   = [];
    foreach ($d as $k => $v) {
        $v = trim((string)$v);
        if ($v === '') continue;
        $tex[] = str_pad((string)$k, 16) . $v;
        $filas .=
            '<tr>' .
              '<td style="padding:10px 14px;color:#565C66;font-size:13px;border-bottom:1px solid #EFF0F3">'
                . htmlspecialchars((string)$k, ENT_QUOTES, 'UTF-8') . '</td>' .
              '<td style="padding:10px 14px;text-align:right;color:#16191D;font-size:13px;font-weight:bold;border-bottom:1px solid #EFF0F3;word-break:break-word">'
                . htmlspecialchars($v, ENT_QUOTES, 'UTF-8') . '</td>' .
            '</tr>';
    }

    $L = [];
    $L[] = $c['titulo'];
    $L[] = '';
    $L[] = $c['hacer'];
    $L[] = '';
    foreach ($tex as $t) $L[] = $t;
    $L[] = '';
    $L[] = $c['nota'];
    $L[] = '';
    $L[] = 'Todo queda escrito además en bancard.log, en la carpeta de datos.';

    $html = avisoPlantilla('plantilla-incidente-cobro.html', [
        'TITULO'   => $c['titulo'],
        'QUEHACER' => $c['hacer'],
        'NOTA'     => $c['nota'],
        'FECHA'    => avisoHora(),
        'FILAS'    => $filas,
    ]);

    $ok = false;
    foreach ($para as $dest) {
        if (enviarMail($cfg, (string)$dest, $c['asunto'], implode("\n", $L), '', $html)) $ok = true;
    }
    return $ok;
}

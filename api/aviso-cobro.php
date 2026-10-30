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

    $rem = [];
    foreach ($datos as $k => $v) {
        $rem['{{' . $k . '}}'] = ($k === 'FILAS')   // las filas ya vienen armadas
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
    $tarjeta = trim(($p['pago_marca'] ?? '') . ' ' . ($p['pago_tarjeta'] ?? ''));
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
    $L[] = 'Tarjeta        ' . ($tarjeta ?: '—') . '  (' . avisoTipoTarjeta($tipo) . ')';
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
        'TARJETA'   => $tarjeta ?: '—',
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


/* --- EL CORTE --------------------------------------------------------------
   $filas son todos los cobros que todavia no entraron en ningun corte. */
function avisoCobroResumen(array $cfg, array $filas): bool {
    $para = (array)($cfg['bancard']['emails_resumen'] ?? []);
    if (!$para || !$filas) return false;

    $total = 0;
    $tfila = '';
    $tex   = [];

    foreach ($filas as $f) {
        $total += (int)$f['total'];
        $marca  = trim(($f['pago_marca'] ?? '') . ' ' . ($f['pago_tarjeta'] ?? ''));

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
                . $e($marca ?: '—')
                . '<br><span style="font-family:Consolas,monospace">aut. ' . $e(($f['pago_aut'] ?? '') ?: '—') . '</span>'
                . '</td>' .
              '<td style="padding:9px 10px;border-bottom:1px solid #EFF0F3;font-size:13px;color:#16191D;text-align:right;font-weight:bold;white-space:nowrap">'
                . $e(avisoGs($f['total'])) . '</td>' .
            '</tr>';
    }

    $cuantos = count($filas);
    $asunto  = 'Resumen de cobros con tarjeta · ' . $cuantos . ' · ' . avisoGs($total);

    $L = [];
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

    $html = avisoPlantilla('plantilla-resumen-cobros.html', [
        'CUANTOS' => $cuantos . ' cobro' . ($cuantos === 1 ? '' : 's'),
        'TOTAL'   => avisoGs($total),
        'FECHA'   => avisoHora(),
        'FILAS'   => $tfila,
    ]);

    $ok = false;
    foreach ($para as $dest) {
        if (enviarMail($cfg, (string)$dest, $asunto, implode("\n", $L), '', $html)) $ok = true;
    }
    return $ok;
}

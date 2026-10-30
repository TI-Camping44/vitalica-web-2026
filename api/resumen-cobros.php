<?php
/* ============================================================================
   VITALICA — api/resumen-cobros.php  ·  LOS DOS CORTES DEL DIA
   ----------------------------------------------------------------------------
   Junta los cobros con tarjeta que todavia no entraron en ningun resumen y
   manda uno solo con todos: el total arriba y una fila por cobro abajo.

   Corre por cron, dos veces al dia. Lo que hay cargado hoy en cPanel ->
   Trabajos de cron, verificado el 30/10/2026:

       0 8  * * *  /usr/local/bin/php /home/vitalica/public_html/api/resumen-cobros.php
       0 12 * * *  /usr/local/bin/php /home/vitalica/public_html/api/resumen-cobros.php

   Las 8 y el mediodia, hora de Asuncion: el reloj del servidor es el de aca
   --cPanel muestra la misma hora que el escritorio-- asi que esos numeros se
   leen tal cual, sin restar las tres horas.

   OJO AL CAMBIARLOS. Lo que se GUARDA en la base sigue siendo UTC (db_ahora
   usa gmdate) y recien se convierte al mostrarlo, en avisoHora. Son dos cosas
   distintas: la hora del cron es la del sistema operativo, la de los datos es
   UTC siempre. Mezclarlas es como el corte del 29/10 termino diciendo que un
   cobro de las 18:52 habia entrado a las 21:52.

   POR QUE UN CORTE Y NO SOLO EL AVISO DE CADA COBRO: el individual sirve para
   enterarse, el corte para cuadrar. Bancard liquida despues y neto de
   comision, asi que conciliar es cruzar una lista contra otra, y una lista no
   se arma juntando correos sueltos de la bandeja.

   Y ES LA RED DE SEGURIDAD. El filtro no es "los de hoy" sino "los que no
   avisamos todavia": si un corte no corrio, si la facturacion se trabo, si un
   correo individual se cayo, el cobro sigue esperando y entra en el proximo.
   Nada se pierde y nada se repite.

   SOLO POR CONSOLA. Es un correo con la lista de los cobros del dia: no tiene
   por que poder dispararlo cualquiera desde el navegador.
   ============================================================================ */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Este script solo se ejecuta por consola.\n");
}

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/aviso-cobro.php';

$cfg = is_file(__DIR__ . '/config.php') ? (require __DIR__ . '/config.php') : [];

/* SIN DESTINATARIOS NO SE TOCA NADA. Mas abajo los cobros se marcan como
   avisados ANTES de mandar el correo, asi que si la lista esta vacia este
   script marcaria todo y no mandaria nada: esos cobros no volverian a aparecer
   en ningun corte nunca mas. Se corta antes y en voz alta. */
if (!($cfg['bancard']['emails_resumen'] ?? [])) {
    exit("Falta 'emails_resumen' en api/config.php: no hay a quien mandarle el resumen.\n");
}

/* Se piden los que tengan numero de autorizacion y no esten en ningun corte.

   LA AUTORIZACION ES LO QUE MARCA UNA TARJETA. La tabla no guarda el medio de
   pago, pero pago_aut lo llena solo api/bancard-confirmar.php y solo cuando
   Bancard aprobo el cobro, asi que tenerlo es haber cobrado con tarjeta. Es un
   filtro mas honesto que un campo "medio de pago", que diria lo que el cliente
   eligio y no lo que de verdad se cobro.

   NO se exige que tengan factura. Un cobro cuya facturacion fallo es
   justamente el que hay que mirar, y dejarlo afuera del resumen seria
   esconderlo. En la tabla sale con un guion en la columna de factura, que es
   una senal, no un hueco. */
$filas = db_filas(
    "SELECT p.numero, p.total, p.creado, p.factura,
            p.pago_aut, p.pago_marca, p.pago_tarjeta,
            c.nombre AS cliente_nombre
       FROM pedidos p
       LEFT JOIN clientes c ON c.id = p.cliente_id
      WHERE p.pago_aut <> '' AND p.aviso_resumen = ''
      ORDER BY p.creado ASC");

if (!$filas) {
    echo "Sin cobros nuevos: no se manda resumen.\n";
    exit(0);
}

/* Se marcan antes de mandar, igual que el individual. Si el correo falla es
   mejor perder un resumen que mandar el mismo dos veces --o peor, mandarlo en
   cada corte para siempre--. Y lo que no se avise queda en el log del cron,
   que es donde se mira cuando algo no llego. */
/* gmdate: la base guarda en UTC, igual que db_ahora(). Lo que se MUESTRA
   se convierte a hora de Asuncion; lo que se guarda, nunca. */
$ahora = gmdate('Y-m-d H:i:s');
foreach ($filas as $f) {
    db_consulta('UPDATE pedidos SET aviso_resumen = ? WHERE numero = ?',
                [$ahora, $f['numero']]);
}

$total = 0;
foreach ($filas as $f) $total += (int)$f['total'];

$ok = avisoCobroResumen($cfg, $filas);

printf("%s · %d cobro%s · %s · %s\n",
    $ahora, count($filas), count($filas) === 1 ? '' : 's',
    avisoGs($total), $ok ? 'resumen enviado' : 'NO SE PUDO ENVIAR');

exit($ok ? 0 : 1);

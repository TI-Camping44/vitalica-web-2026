<?php
/* ============================================================================
   VITALICA — api/cupones.php  ·  LOS CUPONES, DE UN SOLO LADO
   ----------------------------------------------------------------------------
   Toda la lógica de cupones vive acá: validar, calcular el descuento y
   anotar el uso. La pantalla de administración y el endpoint público solo
   llaman a estas funciones.

   Está separado del endpoint a propósito. El cálculo del descuento tiene que
   dar lo mismo cuando lo pide el navegador para mostrarlo y cuando lo recalcula
   el servidor al guardar el pedido. Dos copias de esa cuenta es la forma segura
   de que un día el cliente vea un precio y el pedido quede con otro.

   NO SE CONFÍA EN LO QUE MANDA EL NAVEGADOR
   -----------------------------------------
   El descuento que el checkout muestra es informativo. El que vale es el que
   recalcula api/pedido.php con estas mismas funciones sobre el subtotal que él
   mismo calculó. Si alguien edita el JavaScript y manda "descuento: 500.000",
   el pedido guardado no lo tiene.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

/** El código tal como se guarda y se compara: sin espacios y en mayúsculas. */
function cupones_limpiar(string $c): string
{
    $c = strtoupper(trim($c));
    return preg_replace('/[^A-Z0-9\-_]/', '', $c);
}

/**
 * El documento reducido a lo que identifica a la persona: solo los dígitos, y
 * sin el verificador si vino con guión.
 *
 * Por qué así: en Paraguay el RUC de una persona física es su cédula más un
 * dígito. La misma persona escribe "4696950" en un pedido y "4696950-0" en el
 * siguiente, y son el mismo. Comparando el texto tal cual, el cupón de un solo
 * uso se usaría dos veces sin que nadie hiciera trampa.
 *
 * Para una empresa pasa lo mismo: 80003723-5 y 80003723 quedan iguales.
 */
function cupones_persona(string $documento): string
{
    $d = preg_replace('/[^0-9\-]/', '', trim($documento));
    if ($d === '') return '';
    // Con guión: lo de adelante es el número; el verificador se descarta.
    if (str_contains($d, '-')) $d = explode('-', $d)[0];
    $d = preg_replace('/\D/', '', $d);
    return $d !== '' ? $d : '';
}

/**
 * ¿Esta persona ya usó este cupón?
 *
 * Mira por documento y, si no hay, por correo. Devuelve false ante cualquier
 * duda —sin tabla, sin base, sin datos— porque frenar una venta por un error
 * de infraestructura es peor que dejar pasar un cupón repetido.
 */
function cupones_ya_uso(string $codigo, string $documento, string $email): bool
{
    $codigo = cupones_limpiar($codigo);
    $doc    = cupones_persona($documento);
    $mail   = mb_strtolower(trim($email));
    if ($codigo === '' || ($doc === '' && $mail === '')) return false;

    try {
        if ($doc !== '') {
            $n = (int)db_valor('SELECT COUNT(*) FROM cupones_usos WHERE codigo = ? AND documento = ?',
                               [$codigo, $doc]);
            if ($n > 0) return true;
        }
        if ($mail !== '') {
            $n = (int)db_valor('SELECT COUNT(*) FROM cupones_usos WHERE codigo = ? AND email = ?',
                               [$codigo, $mail]);
            if ($n > 0) return true;
        }
    } catch (Throwable $e) {
        return false;
    }
    return false;
}

/**
 * Busca el cupón y dice si se puede usar para esta compra.
 *
 * Devuelve:
 *   ['ok' => true,  'cupon' => [...], 'descuento' => 12345, 'etiqueta' => '15%']
 *   ['ok' => false, 'error' => 'no_existe'|'vencido'|'agotado'|'minimo', 'mensaje' => '...']
 *
 * El subtotal va en guaraníes enteros, SIN el envío: un cupón descuenta
 * producto, no flete. Si descontara sobre el total, un cupón del 20% estaría
 * regalando parte del envío y eso sale del margen sin que nadie lo decida.
 */
function cupones_evaluar(string $codigo, int $subtotal,
                         string $documento = '', string $email = ''): array
{
    $codigo = cupones_limpiar($codigo);
    if ($codigo === '') {
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Escribí un código.'];
    }

    try {
        $c = db_fila('SELECT * FROM cupones WHERE codigo = ? AND activo = 1', [$codigo]);
    } catch (Throwable $e) {
        /* Sin base, o sin la tabla todavía: el checkout sigue andando sin
           cupones, que es lo único que no puede fallar. */
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Ese código no existe.'];
    }

    /* Mismo mensaje para "no existe" y "está desactivado". Decir cuál es
       permitiría averiguar qué códigos existieron probando de a uno. */
    if (!$c) {
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Ese código no existe o ya no está vigente.'];
    }

    $hoy = date('Y-m-d H:i:s');
    if (!empty($c['desde']) && $hoy < (string)$c['desde']) {
        return ['ok' => false, 'error' => 'vencido', 'mensaje' => 'Ese cupón todavía no empezó.'];
    }
    if (!empty($c['hasta']) && $hoy > (string)$c['hasta']) {
        return ['ok' => false, 'error' => 'vencido', 'mensaje' => 'Ese cupón ya venció.'];
    }

    $max = (int)$c['usos_max'];
    if ($max > 0 && (int)$c['usos'] >= $max) {
        return ['ok' => false, 'error' => 'agotado', 'mensaje' => 'Ese cupón ya se usó todas las veces.'];
    }

    /* Uno por persona. Va antes del mínimo a propósito: a quien ya lo usó hay
       que decirle eso y no "te faltan Gs. 50.000", que lo haría agregar
       productos para después chocarse con esto igual. */
    if ((int)($c['una_vez'] ?? 1) === 1 && cupones_ya_uso($codigo, $documento, $email)) {
        return ['ok' => false, 'error' => 'usado',
                'mensaje' => 'Ese cupón ya lo usaste. Es uno por persona.'];
    }

    $minimo = (int)$c['minimo'];
    if ($minimo > 0 && $subtotal < $minimo) {
        return ['ok' => false, 'error' => 'minimo',
                'mensaje' => 'Ese cupón aplica a partir de Gs. ' . number_format($minimo, 0, ',', '.') . '.'];
    }

    $descuento = cupones_descuento($c, $subtotal);
    if ($descuento <= 0) {
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Ese cupón no aplica a esta compra.'];
    }

    return [
        'ok'        => true,
        'codigo'    => (string)$c['codigo'],
        'descuento' => $descuento,
        'etiqueta'  => cupones_etiqueta($c),
    ];
}

/** Cuánto descuenta, en guaraníes enteros. Nunca más que el propio subtotal. */
function cupones_descuento(array $c, int $subtotal): int
{
    $valor = (int)$c['valor'];
    if ($valor <= 0 || $subtotal <= 0) return 0;

    $d = ((string)$c['tipo'] === 'monto')
        ? $valor
        : (int)floor($subtotal * $valor / 100);

    /* Un cupón de Gs. 100.000 sobre una compra de Gs. 80.000 no puede dejar el
       total en negativo ni regalar el envío. Descuenta hasta donde llega. */
    return max(0, min($d, $subtotal));
}

/** Cómo se nombra en la pantalla y en el mensaje de WhatsApp. */
function cupones_etiqueta(array $c): string
{
    return ((string)$c['tipo'] === 'monto')
        ? 'Gs. ' . number_format((float)$c['valor'], 0, ',', '.')
        : (int)$c['valor'] . '%';
}

/**
 * Anota que se usó. Se llama recién cuando el pedido se guardó de verdad, no
 * cuando el cliente escribe el código: si contara al escribirlo, diez personas
 * mirando un cupón de un solo uso lo agotarían sin comprar nada.
 */
function cupones_marcar_uso(string $codigo, string $documento = '',
                            string $email = '', string $pedido = ''): void
{
    $codigo = cupones_limpiar($codigo);
    if ($codigo === '') return;
    try {
        db_consulta('UPDATE cupones SET usos = usos + 1 WHERE codigo = ?', [$codigo]);

        /* Y quién lo usó, para el "uno por persona". Va en la misma función
           para que no exista forma de contar el uso global y olvidarse de
           anotar la persona: ese olvido no se nota hasta que alguien canjea
           el mismo cupón cinco veces. */
        db_consulta(
            'INSERT INTO cupones_usos (codigo, documento, email, pedido, cuando)
             VALUES (?, ?, ?, ?, ?)',
            [$codigo, cupones_persona($documento), mb_strtolower(trim($email)),
             mb_substr(trim($pedido), 0, 40), db_ahora()]);
    } catch (Throwable $e) { /* que no se anote el uso nunca frena un pedido */ }
}

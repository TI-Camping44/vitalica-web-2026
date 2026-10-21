<?php
/* ============================================================================
   VITALICA — api/correo.php  ·  MANDAR UN CORREO
   ----------------------------------------------------------------------------
   Una sola función, y vive sola a propósito.

   POR QUÉ SE SACÓ DE pedido.php  ·  21/10/2026
   -------------------------------------------
   Estaba adentro de api/pedido.php porque el único que mandaba correo era el
   pedido. Al agregar el restablecimiento de contraseña hacía falta en otro
   lado, y había dos caminos: copiarla, o sacarla acá.

   Copiada serían dos lugares donde arreglar lo mismo. Y lo que esta función
   tiene adentro no es cosmético: el multipart con las dos versiones, el
   '-f' del remitente para que el servidor no ponga el usuario de cPanel como
   sobre, y el modo de guardar a archivo para probar sin mandarle nada a nadie.
   Mantener dos copias de eso termina en que una de las dos se queda vieja y
   nadie se entera hasta que un correo sale mal.

   La función no cambió ni una línea: se movió tal cual. pedido.php la sigue
   usando igual, con un require_once.
   ============================================================================ */

declare(strict_types=1);

function enviarMail(array $cfg, string $para, string $asunto, string $cuerpo, string $responderA = '', string $html = ''): bool {
    $desde = $cfg['email_desde'] ?? '';
    if ($desde === '' || $para === '') return false;
    $nombre = $cfg['nombre_desde'] ?? 'Vitalica';

    /* Modo prueba: en vez de enviar, se guarda el correo como archivo.
       Se usa para probar en una compu sin servidor de correo (Windows), y
       para revisar el diseño sin mandarle nada a nadie. */
    if (!empty($cfg['correos_a_archivo'])) {
        $dir = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');
        if (!is_dir($dir)) @mkdir($dir, 0750, true);
        $nombreArch = $dir . '/correo-' . date('Ymd-His') . '-' .
                      preg_replace('/[^a-z0-9]/i', '_', $para) . '.html';
        $contenido =
            '<!-- Para: ' . $para . ' | Asunto: ' . $asunto . ' -->' . "\n" .
            ($html !== '' ? $html : '<pre>' . htmlspecialchars($cuerpo) . '</pre>');
        return @file_put_contents($nombreArch, $contenido) !== false;
    }

    $cabeceras = [
        'From: ' . mb_encode_mimeheader($nombre) . ' <' . $desde . '>',
        'MIME-Version: 1.0',
        'X-Mailer: Vitalica-Web',
    ];
    if ($responderA !== '') $cabeceras[] = 'Reply-To: ' . $responderA;

    if ($html === '') {
        // Aviso interno al equipo: texto plano, que se lee de un vistazo.
        $cabeceras[] = 'Content-Type: text/plain; charset=UTF-8';
        $mensaje = $cuerpo;
    } else {
        /* Correo al cliente: se manda en los DOS formatos a la vez
           (multipart/alternative). El cliente de correo elige: si soporta
           HTML muestra la versión con marca; si no —o si el cliente bloquea
           HTML— muestra el texto plano, que dice exactamente lo mismo.
           Nunca queda un correo vacío o ilegible. */
        $limite = 'vit_' . bin2hex(random_bytes(12));
        $cabeceras[] = 'Content-Type: multipart/alternative; boundary="' . $limite . '"';
        $mensaje =
            "--$limite\r\n" .
            "Content-Type: text/plain; charset=UTF-8\r\n" .
            "Content-Transfer-Encoding: 8bit\r\n\r\n" .
            $cuerpo . "\r\n\r\n" .
            "--$limite\r\n" .
            "Content-Type: text/html; charset=UTF-8\r\n" .
            "Content-Transfer-Encoding: 8bit\r\n\r\n" .
            $html . "\r\n\r\n" .
            "--$limite--";
    }

    return @mail(
        $para,
        mb_encode_mimeheader($asunto),
        $mensaje,
        implode("\r\n", $cabeceras),
        '-f' . $desde
    );
}

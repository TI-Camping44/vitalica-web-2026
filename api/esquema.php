<?php
/* ============================================================================
   VITALICA — api/esquema.php  ·  LAS TABLAS
   ----------------------------------------------------------------------------
   Crea lo que falte. Se puede correr las veces que haga falta: si una tabla
   ya está, no la toca.

       php api/esquema.php            crea o actualiza
       php api/esquema.php --estado   dice qué hay, sin tocar nada

   POR QUÉ EL SQL ESTÁ ARMADO EN PHP Y NO EN UN .sql SUELTO

   Porque son dos motores. MySQL en el servidor, SQLite acá para poder
   probar. Las diferencias son pocas pero reales —cómo se declara un id que
   se autonumera, cómo se llama un entero— y con dos archivos .sql separados
   uno de los dos queda viejo el día que alguien agregue una columna y se
   olvide del otro. Acá la lista de columnas está escrita UNA vez.

   SOBRE LOS BORRADOS
   Este archivo no borra ni vacía nada, nunca. No hay un "--reiniciar".
   Es a propósito: es la base con los datos de los clientes, y un script que
   sabe borrarla es un script que alguien va a correr sin querer.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/db.php';

/* ---------------------------------------------------------------------------
   Las tablas, en el orden en que se crean.

   El orden importa: 'sesiones' apunta a 'clientes', así que clientes va
   primero o la clave foránea no tiene a qué apuntar.
   --------------------------------------------------------------------------- */
function esquema_tablas(): array
{
    return [

        /* --- La cuenta -----------------------------------------------------
           email es la identidad. Se guarda SIEMPRE en minúsculas (lo hace
           clientes.php antes de escribir), porque si no, "Juan@gmail.com" y
           "juan@gmail.com" se registran como dos personas distintas y ninguna
           de las dos entiende por qué su contraseña no anda.

           hash puede ser NULL: quien entra solo con Google no tiene
           contraseña en este sitio, y guardar una inventada sería peor que
           no guardar nada.

           telefono arranca vacío y no NULL. Es obligatorio para comprar, pero
           Google no lo entrega al iniciar sesión: solo da correo y nombre.
           Así que la cuenta puede existir un rato sin teléfono, y se lo pide
           antes de dejar cerrar un pedido. Un NOT NULL sin valor por omisión
           haría fallar el alta con Google. */
        'clientes' => [
            'id'         => 'ID',
            'email'      => 'TEXTO(190) NOT NULL SINMAYUS',
            'hash'       => 'TEXTO(255) NULL',
            'google_id'  => 'TEXTO(64) NULL',
            'nombre'     => 'TEXTO(120) NOT NULL',
            'telefono'   => "TEXTO(32) NOT NULL DEFAULT ''",

            /* CIUDAD Y DIRECCIÓN, obligatorias al registrarse desde el
               2/10/2026. Antes se pedían recién en el checkout, y había que
               escribirlas en cada compra. Pedirlas una vez y traerlas solas
               es la diferencia entre comprar en un minuto y abandonar.

               Arrancan vacías y no NULL, por lo mismo que teléfono: quien
               entra con Google no las trae, y hasta que las complete la
               cuenta existe igual. El sitio le pide completarlas antes de
               dejarlo comprar, no antes de dejarlo entrar.

               GIMNASIO es opcional y es otra cosa: Vitalica tiene convenios
               con algunos, y pedir que te lo lleven ahí sale sin costo de
               envío. Quien no va a ninguno deja el campo vacío y no cambia
               nada para él. */
            'ciudad'     => "TEXTO(80) NOT NULL DEFAULT ''",
            'direccion'  => "TEXTO(200) NOT NULL DEFAULT ''",
            'gimnasio'   => "TEXTO(120) NOT NULL DEFAULT ''",

            /* CÉDULA O RUC  ·  13/10/2026
               ------------------------------------------------------------
               Hasta ahora la web no lo pedía porque no facturaba: el pedido
               se cerraba por WhatsApp y la factura la armaba alguien en Odoo,
               pidiendo el dato de nuevo. Pedirlo acá una vez es lo que
               permite que el pedido llegue listo para facturar.

               SON DOS COLUMNAS Y NO UNA. 'doc_tipo' guarda si la persona
               eligió cédula o RUC, porque en Odoo no van al mismo lugar: el
               RUC es el 'vat' del contacto y la cédula no. Guardar solo el
               número obligaría a adivinar cuál es cuál, y un unipersonal
               tiene los dos casi iguales (su RUC es su cédula más el dígito
               verificador), así que adivinar saldría mal seguido.

               ARRANCAN VACÍAS. Son opcionales para el consumidor final: quien
               compra sin pedir factura a su nombre no tiene por qué dejar su
               cédula. Para el canal mayorista va a ser obligatorio, pero eso
               se exige en el formulario de ese canal, no en la columna. */
            'doc_tipo'   => "TEXTO(4) NOT NULL DEFAULT ''",
            'documento'  => "TEXTO(24) NOT NULL DEFAULT ''",
            'verificado' => 'ENTERO NOT NULL DEFAULT 0',
            'estado'     => "TEXTO(16) NOT NULL DEFAULT 'activo'",

            /* MAYORISTAS  ·  12/10/2026
               ------------------------------------------------------------
               El comercio PIDE ser mayorista desde su cuenta y Diego aprueba.
               Esta columna guarda en qué punto de ese camino está:

                 'no'        → cliente común. Es el valor de todos.
                 'pendiente' → pidió y está esperando respuesta.
                 'aprobado'  → ve precios mayoristas.
                 'rechazado' → se le dijo que no. No vuelve a pedir solo.

               POR QUÉ UN ESTADO Y NO UNA CASILLA 'es_mayorista'. La casilla
               no sabe contar la diferencia entre "no pidió" y "pidió y no le
               contestamos todavía", y esa diferencia es justamente la que
               hay que mirar todos los días. Con un booleano, las solicitudes
               quedan invisibles hasta que alguien reclama por teléfono.

               Y POR QUÉ NO SE AUTOAPRUEBA. Un precio mayorista regalado a
               alguien que compra una unidad es plata que no vuelve. Lo
               aprueba una persona, mirando de qué comercio se trata.

               Arranca en 'no' para todos, incluidos los ya registrados: una
               columna nueva con DEFAULT no asciende a nadie por accidente. */
            'mayorista'  => "TEXTO(16) NOT NULL DEFAULT 'no'",

            /* Lo que el comercio cuenta al pedirlo, y lo único que se le
               pregunta: con qué nombre trabaja y, si quiere, dos renglones
               sobre su negocio. Con eso y la ciudad y el teléfono que ya
               tiene la cuenta, Diego decide.

               NO SE PIDE EL RUC acá a propósito. En Paraguay el RUC de un
               unipersonal es la cédula con el dígito verificador, y la
               cédula no entra al sitio. Eso se pide por WhatsApp al aprobar,
               que es cuando de verdad hace falta para facturar. */
            'comercio'   => "TEXTO(120) NOT NULL DEFAULT ''",

            /* LO QUE DIEGO NECESITA PARA DECIDIR  ·  13/10/2026
               ------------------------------------------------------------
               El formulario pedía solo el nombre del comercio y una nota
               libre, y con eso no se puede aprobar a nadie: hay que
               escribirle por WhatsApp para preguntarle lo básico, y ahí se
               cae la mitad de las solicitudes.

               Lo que NO está acá es lo que la cuenta ya tiene: nombre,
               celular, correo, ciudad y el RUC, que se guarda en
               doc_tipo/documento como cualquier otro cliente. Pedir dos veces
               el mismo dato es la forma más rápida de que alguien abandone el
               formulario. */
            'may_fantasia'  => "TEXTO(120) NOT NULL DEFAULT ''",
            'may_rubro'     => "TEXTO(40) NOT NULL DEFAULT ''",
            'may_direccion' => "TEXTO(200) NOT NULL DEFAULT ''",
            'may_yacompra'  => "TEXTO(16) NOT NULL DEFAULT ''",
            'may_nota'   => "TEXTO(255) NOT NULL DEFAULT ''",
            'may_pedido' => 'FECHA NULL',
            'may_resuelto' => 'FECHA NULL',

            /* lista_odoo es el id de la lista de precios de Odoo que le
               corresponde. Vacío quiere decir "la lista mayorista general".
               Existe porque Odoo permite una lista distinta por cliente —hay
               mayoristas con condiciones propias— y cuando eso pase no se va
               a poder resolver con una sola tabla de precios. */
            'lista_odoo' => "TEXTO(32) NOT NULL DEFAULT ''",
            'creado'     => 'FECHA NOT NULL',
            'visto'      => 'FECHA NULL',
            '@indices'   => [
                'UNIQUE uq_clientes_email  (email)',
                'UNIQUE uq_clientes_google (google_id)',
            ],
        ],

        /* --- Sesiones ------------------------------------------------------
           Una fila por sesión abierta, en vez de las sesiones nativas de PHP.
           Dos motivos concretos:

             · "Seguir conectado" dura semanas, y las sesiones de PHP las
               limpia el servidor cuando quiere.
             · Se puede cerrar sesión en todos los dispositivos, que es lo
               primero que hace falta si a alguien le roban el teléfono.

           Se guarda el HASH del token, no el token. Si alguien llega a leer
           esta tabla, no puede hacerse pasar por nadie: tendría el hash, y
           con eso no se entra. Es el mismo criterio que con las contraseñas. */
        'sesiones' => [
            'id'         => 'ID',
            'cliente_id' => 'REF NOT NULL',
            'token_hash' => 'TEXTO(64) NOT NULL',
            'creado'     => 'FECHA NOT NULL',
            'expira'     => 'FECHA NOT NULL',
            'ip'         => "TEXTO(45) NOT NULL DEFAULT ''",
            'agente'     => "TEXTO(255) NOT NULL DEFAULT ''",
            '@fk'        => ['cliente_id -> clientes(id) BORRA'],
            '@indices'   => [
                'UNIQUE uq_sesiones_token (token_hash)',
                'INDEX ix_sesiones_cliente (cliente_id)',
                'INDEX ix_sesiones_expira (expira)',
            ],
        ],

        /* --- Intentos de ingreso -------------------------------------------
           Para frenar a quien prueba contraseñas de a miles. Se anota cada
           intento fallido y, pasada la cuenta, se cierra un rato.

           Se guarda por correo Y por IP: solo por correo, alguien puede
           probar una contraseña común contra mil correos distintos sin
           chocar nunca con el freno. */
        'intentos' => [
            'id'       => 'ID',
            'llave'    => 'TEXTO(190) NOT NULL',
            'cuando'   => 'FECHA NOT NULL',
            '@indices' => [
                'INDEX ix_intentos_llave (llave)',
                'INDEX ix_intentos_cuando (cuando)',
            ],
        ],

        /* --- Direcciones guardadas ------------------------------------------
           Para no volver a escribir la dirección en cada compra, que es una
           de las dos razones por las que un cliente quiere tener cuenta. */
        'direcciones' => [
            'id'             => 'ID',
            'cliente_id'     => 'REF NOT NULL',
            'etiqueta'       => "TEXTO(40) NOT NULL DEFAULT ''",
            'ciudad'         => "TEXTO(80) NOT NULL DEFAULT ''",
            'barrio'         => "TEXTO(80) NOT NULL DEFAULT ''",
            'direccion'      => "TEXTO(200) NOT NULL DEFAULT ''",
            'referencia'     => "TEXTO(200) NOT NULL DEFAULT ''",
            'telefono'       => "TEXTO(32) NOT NULL DEFAULT ''",
            'predeterminada' => 'ENTERO NOT NULL DEFAULT 0',
            'creado'         => 'FECHA NOT NULL',
            '@fk'            => ['cliente_id -> clientes(id) BORRA'],
            '@indices'       => ['INDEX ix_direcciones_cliente (cliente_id)'],
        ],

        /* --- Índice de pedidos ----------------------------------------------
           Los pedidos SIGUEN guardándose donde están hoy, en los archivos
           .jsonl de almacen/. Esta tabla no los reemplaza: guarda lo mínimo
           para poder mostrar "mis pedidos" sin abrir y recorrer archivos.

           Se escriben los dos, igual que hace el blog con su JSON y su .js.
           No se cambia el flujo de pedidos ahora: eso ya funciona y anda en
           producción, y mezclar las dos cosas es la forma segura de romper
           lo que anda mientras se agrega lo que falta.

           cliente_id puede ser NULL: se puede seguir comprando sin cuenta, y
           eso no se va a sacar. Obligar a registrarse para comprar es la
           forma más rápida de perder al que compra por primera vez. */
        'pedidos' => [
            'id'         => 'ID',
            'numero'     => 'TEXTO(40) NOT NULL',
            'cliente_id' => 'REF NULL',
            'email'      => "TEXTO(190) NOT NULL DEFAULT '' SINMAYUS",
            'total'      => 'ENTERO NOT NULL DEFAULT 0',
            'estado'     => "TEXTO(24) NOT NULL DEFAULT 'nuevo'",
            /* NULL y no NOT NULL DEFAULT ''. MySQL prohibe poner valor por
               omision en columnas TEXT, y devuelve el error 1101. SQLite lo
               acepta sin chistar, asi que esto paso las pruebas locales y
               reviento en el servidor. Ver esquema_revisar() mas abajo, que
               ahora frena esta combinacion antes de llegar a MySQL. */
            'resumen'    => 'LARGO NULL',

            /* LA COLA HACIA ODOO  ·  15/10/2026
               ----------------------------------------------------------------
               Este servidor no puede salir a Odoo y el puente por Apps Script
               tarda entre 4 y 14 segundos, sin forma de predecir cuál toca. Un
               cliente apretando "comprar" no puede quedar esperando eso.

               Así que el pedido se guarda y listo, y es Apps Script el que
               cada cinco minutos viene a buscar lo pendiente y lo crea en
               Odoo. Estas tres columnas son toda la cola.

               odoo_estado:
                 'pendiente'  entró y todavía no se mandó
                 'hecho'      creado en Odoo, odoo_id dice con qué número
                 'error'      se intentó y falló; odoo_nota dice por qué
                 ''           pedidos viejos, de antes de que existiera esto

               Un pedido en 'error' se reintenta igual: la mayoría de los
               errores son transitorios —Odoo reiniciando, la red— y los que no,
               quedan a la vista en el panel con su motivo.

               EL VALOR POR OMISIÓN ES '' Y NO 'pendiente', A PROPÓSITO.
               Cuando esta columna se agrega a una tabla que ya tiene pedidos,
               TODAS las filas viejas toman el valor por omisión. Con
               'pendiente' ahí, la primera pasada de Apps Script mandaría a
               Odoo todos los pedidos históricos y los duplicaría.
               Vacío significa "de antes de que esto existiera" y la cola lo
               ignora. Es api/pedido.php el que escribe 'pendiente' al entrar
               un pedido nuevo. */
            'odoo_estado' => "TEXTO(12) NOT NULL DEFAULT ''",
            'odoo_id'     => 'ENTERO NOT NULL DEFAULT 0',
            'odoo_nota'   => 'TEXTO(255) NULL',

            /* LA FACTURA  ·  19/10/2026
               ----------------------------------------------------------------
               Cuando Odoo factura el pedido, el número y el CDC vuelven acá.

               El CDC es el código de control de la factura electrónica
               paraguaya: 44 dígitos con los que el cliente consulta y descarga
               su KuDE en el portal de la DNIT. Es lo que hace falta para que
               tenga su comprobante sin que nadie se lo mande a mano.

               El PDF no se puede traer: Odoo bloquea el método que lo genera
               para las llamadas externas ("Private methods cannot be called
               remotely"). Por eso se guardan los datos y no el archivo. */
            'factura'     => "TEXTO(40) NOT NULL DEFAULT ''",
            'factura_cdc' => "TEXTO(60) NOT NULL DEFAULT ''",

            /* EL PAGO CON TARJETA  ·  23/10/2026
               ----------------------------------------------------------------
               Lo que Bancard nos cuenta cuando confirma, y que despues Odoo
               necesita para registrar el cobro.

               'pago_tipo' decide EN QUE DIARIO entra: Bancard devuelve
               'credit', 'debit' o 'account_debit', y Vitalica ya tiene un
               diario para cada tarjeta --el 99 de credito y el 100 de debito--
               que el equipo usa todos los dias para los cobros del mostrador.

               'pago_aut' y 'pago_ticket' arman la referencia del pago con el
               mismo formato que escribe Mario a mano:
                   001-001-0000640/5801345474/661305
                        factura    /  ticket  / autorizacion
               Asi un cobro automatico se lee igual que uno hecho en caja, y
               administracion no tiene que aprender nada nuevo.

               Vacios en todo pedido que no se pago con tarjeta. */
            'pago_tipo'   => "TEXTO(16) NOT NULL DEFAULT ''",
            'pago_aut'    => "TEXTO(16) NOT NULL DEFAULT ''",
            'pago_ticket' => "TEXTO(24) NOT NULL DEFAULT ''",

            /* Y LA MARCA, QUE LA PIDIO ADMINISTRACION  ·  23/10/2026
               ----------------------------------------------------------------
               En Odoo, registrar un pago con tarjeta tiene campos propios para
               la marca --Visa, Mastercard, Cabal...--, la entidad, el codigo
               de autorizacion y el numero de boleta. Hasta ahora los llenaba
               una persona leyendo el voucher.

               Bancard manda esos datos, pero solo si se los pide: van en
               'extra_response_attributes' al abrir el pago. Si no se piden, la
               confirmacion llega sin ellos y despues no hay de donde sacarlos.

               'pago_tarjeta' guarda el numero enmascarado (490786******0016).
               No es el numero de la tarjeta y no sirve para cobrar: son los
               primeros seis y los ultimos cuatro, que es lo que se usa para
               cotejar un cobro con un voucher. */
            'pago_marca'   => "TEXTO(24) NOT NULL DEFAULT ''",
            'pago_tarjeta' => "TEXTO(28) NOT NULL DEFAULT ''",

            /* CUANDO ENTRO EN UN RESUMEN DE COBROS  ·  23/10/2026
               ----------------------------------------------------------------
               Vacio = todavia no se aviso. api/resumen-cobros.php junta los
               cobros con esto vacio, los manda y les escribe la fecha.

               Es una marca y no una ventana de tiempo a proposito: si un corte
               no corre --el servidor estaba caido, el cron fallo-- esos cobros
               entran en el corte siguiente en vez de perderse. Un cobro que no
               se avisa es un cobro que nadie concilia.

               Son dos avisos distintos y por eso dos marcas:

                 aviso_cobro    el individual. Sale cuando el puente termino de
                                facturar en Odoo --un minuto despues del pago--
                                asi lleva el numero de factura y el CDC, que en
                                el momento del cobro todavia no existen.

                 aviso_resumen  el corte. Dos veces al dia, con todos los
                                cobros juntos en una tabla.

               Si el individual nunca sale --porque la facturacion fallo-- el
               corte lo levanta igual. Esa es la red. */
            'aviso_cobro'   => "TEXTO(20) NOT NULL DEFAULT ''",
            'aviso_resumen' => "TEXTO(20) NOT NULL DEFAULT ''",

            'creado'     => 'FECHA NOT NULL',
            '@fk'        => ['cliente_id -> clientes(id) DESLIGA'],
            '@indices'   => [
                'UNIQUE uq_pedidos_numero (numero)',
                'INDEX ix_pedidos_cliente (cliente_id)',
                'INDEX ix_pedidos_email (email)',
                /* Apps Script pregunta por esto cada cinco minutos. Sin el
                   índice, cada pasada recorre la tabla entera. */
                'INDEX ix_pedidos_odoo (odoo_estado)',
            ],
        ],

        /* --- Precios mayoristas --------------------------------------------
           Una fila por producto y por corte de cantidad:

             5901330063985 · desde  1 · 248.000
             5901330063985 · desde  6 · 240.000
             5901330063985 · desde 12 · 232.000

           POR QUÉ EN LA BASE Y NO EN UN .js COMO LOS OTROS PRECIOS. Los
           precios minoristas viven en assets/js/precios.js, que es un archivo
           público: cualquiera lo abre escribiendo la dirección. Eso está bien
           para el precio de góndola y está muy mal para el mayorista, que lo
           verían el cliente minorista y la competencia. Acá solo salen por
           api/precios-mayorista.php y solo si hay sesión de mayorista.

           EL ORIGEN ES ODOO. Odoo ya tiene listas de precios con cortes por
           cantidad, que es exactamente esto; esta tabla es una copia local
           para no pegarle a Odoo en cada visita. La llena el sync. Mientras
           la conexión siga apagada —falta rotar la API key— se puede cargar
           a mano, pero la fuente es Odoo y no el panel: dos lugares donde
           escribir el mismo precio terminan siempre en dos precios distintos.

           'lista' permite tener más de una lista a la vez. 'general' es la
           que recibe cualquier mayorista sin lista propia. */
        'precios_mayorista' => [
            'id'      => 'ID',
            'lista'   => "TEXTO(32) NOT NULL DEFAULT 'general'",
            'codigo'  => 'TEXTO(32) NOT NULL',
            'desde'   => 'ENTERO NOT NULL DEFAULT 1',
            'precio'  => 'ENTERO NOT NULL',
            'actualizado' => 'FECHA NOT NULL',
            '@indices' => [
                /* Un solo precio por lista, producto y corte. Si el sync
                   vuelve a correr, pisa la fila en vez de duplicarla. */
                'UNIQUE uq_precios_may (lista, codigo, desde)',
                'INDEX ix_precios_may_codigo (codigo)',
            ],
        ],

        /* CUPONES DE DESCUENTO  ·  15/10/2026
           -------------------------------------------------------------------
           Pedido de Facundo: dejar el campo listo antes de que haya campañas,
           "porque será mejor tener ya". Tiene razón: agregar el casillero
           después obliga a tocar el checkout, que es la pantalla donde menos
           conviene andar metiendo mano.

           No confundir con el 'cupon' de api/stands/: ese identifica un stand
           físico en un gimnasio y no descuenta nada. Misma palabra, otra cosa.

           Los cupones NO salen de Odoo. Odoo tiene programas de fidelización,
           pero traerlos obligaría a replicar sus reglas —acumulables, por
           producto, por categoría— y a que coincidan exactamente con lo que
           factura. Un cupón mal traducido es una venta con un descuento que
           nadie autorizó. Acá se cargan a mano, son pocos y se controlan.

           usos_max = 0 significa sin límite. Es lo normal para una campaña
           abierta; el límite es para los códigos de un influencer o un canje
           puntual. */
        'cupones' => [
            'id'      => 'ID',
            'codigo'  => 'TEXTO(32) NOT NULL',
            /* 'porcentaje' descuenta un % del subtotal; 'monto' resta
               guaraníes fijos. Dos tipos y no más: cada variante extra es una
               regla que después hay que explicarle a quien atiende. */
            'tipo'    => "TEXTO(12) NOT NULL DEFAULT 'porcentaje'",
            'valor'   => 'ENTERO NOT NULL DEFAULT 0',
            /* Compra mínima para que aplique, en guaraníes. 0 = sin mínimo. */
            'minimo'  => 'ENTERO NOT NULL DEFAULT 0',
            'desde'   => 'FECHA NULL',
            'hasta'   => 'FECHA NULL',
            'usos_max' => 'ENTERO NOT NULL DEFAULT 0',
            'usos'     => 'ENTERO NOT NULL DEFAULT 0',
            'activo'   => 'ENTERO NOT NULL DEFAULT 1',
            /* Para qué es, en una línea. Lo ve quien atiende el pedido, no el
               cliente: "Campaña día del padre", "Canje Instagram". */
            'nota'     => 'TEXTO(190) NULL',
            /* Un cupón por persona, que es lo normal para una campaña. Se puede
               apagar para los códigos que sí se usan muchas veces: el de un
               socio, o un 5% permanente para un canal. */
            'una_vez'  => 'ENTERO NOT NULL DEFAULT 1',
            'creado'   => 'FECHA NOT NULL',
            '@indices' => [
                'UNIQUE uq_cupones_codigo (codigo)',
            ],
        ],

        /* QUIÉN YA USÓ QUÉ CUPÓN  ·  15/10/2026
           -------------------------------------------------------------------
           Una fila por cada vez que un cupón entró en un pedido guardado.

           Se identifica a la persona por el DOCUMENTO, no por el correo ni por
           la IP. El correo se cambia en treinta segundos y la IP del celular
           cambia sola al salir del wifi; la cédula es una sola. Desde el
           15/10/2026 el documento es obligatorio en el checkout, así que
           siempre hay con qué.

           El correo se guarda igual, como segunda llave: alguien que escribe
           su cédula con un punto de más en un pedido y bien en el otro queda
           agarrado por ahí.

           Esto NO reemplaza a cupones.usos, que cuenta el total de la campaña
           para el límite global. Son dos preguntas distintas: "¿cuántas veces
           se usó?" y "¿esta persona ya lo usó?". */
        'cupones_usos' => [
            'id'        => 'ID',
            'codigo'    => 'TEXTO(32) NOT NULL',
            'documento' => "TEXTO(24) NOT NULL DEFAULT ''",
            'email'     => "TEXTO(190) NOT NULL DEFAULT '' SINMAYUS",
            'pedido'    => "TEXTO(40) NOT NULL DEFAULT ''",
            'cuando'    => 'FECHA NOT NULL',
            '@indices' => [
                'INDEX ix_cupusos_doc (codigo, documento)',
                'INDEX ix_cupusos_mail (codigo, email)',
            ],
        ],

        /* RESTABLECER LA CONTRASEÑA  ·  21/10/2026
           ------------------------------------------------------------------
           Faltaba del todo: quien se registraba con correo y clave y la
           olvidaba, quedaba afuera para siempre. Los que entraron con Google
           nunca tuvieron el problema, porque ahí no hay contraseña.

           NO SE GUARDA EL ENLACE, SE GUARDA SU HUELLA.
           El enlace que viaja por correo es un número al azar de 32 bytes.
           Acá se guarda su SHA-256, igual que una contraseña. Si alguien lee
           esta tabla —un respaldo que se filtra, un SELECT de más— no puede
           armar ningún enlace: tendría las huellas, no las llaves.

           'usado' es la otra mitad y hace falta aunque parezca de más: sin
           él, el enlace sirve todas las veces que entre al correo hasta que
           venza. Un correo reenviado, una casilla compartida, un historial de
           navegador prestado, y la cuenta vuelve a estar abierta.

           La fila NO se borra al usarse. Queda con 'usado' puesto, porque
           saber que un enlace ya se usó es distinto de no saber nada de él:
           si alguien reclama que no pudo entrar, la diferencia entre "nunca
           lo pidió" y "lo usó hace dos días" es toda la respuesta.

           'expira' se calcula al crearla, una hora después. Se guarda la
           fecha y no la duración para que cambiar el plazo mañana no corra
           el vencimiento de los enlaces que ya salieron. */
        'claves_reset' => [
            'id'         => 'ID',
            'cliente_id' => 'ENTERO NOT NULL',
            /* La huella del enlace. 64 caracteres: un SHA-256 en hexa. */
            'huella'     => 'TEXTO(64) NOT NULL',
            'creado'     => 'FECHA NOT NULL',
            'expira'     => 'FECHA NOT NULL',
            'usado'      => 'FECHA NULL',
            /* Desde dónde se pidió. No identifica a nadie por sí solo, pero
               si aparecen cien pedidos seguidos dice de dónde salieron. */
            'ip'         => "TEXTO(45) NOT NULL DEFAULT ''",
            '@indices' => [
                /* Por acá se busca: llega una huella y hay que encontrarla. */
                'UNIQUE uq_reset_huella (huella)',
                'INDEX ix_reset_cliente (cliente_id)',
            ],
        ],
    ];
}

/* ---------------------------------------------------------------------------
   Traducción de los tipos a cada motor.
   --------------------------------------------------------------------------- */
function esquema_tipo(string $decl, string $motor): string
{
    if ($decl === 'ID') {
        return $motor === 'sqlite'
            ? 'INTEGER PRIMARY KEY AUTOINCREMENT'
            : 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    }

    /* REF: una columna que apunta al id de otra tabla. Tiene que quedar
       EXACTAMENTE del mismo tipo que ese id —INT UNSIGNED, no INT— o MySQL
       rechaza la clave foránea con un error que no dice cuál es el problema.
       Por eso es un tipo propio y no un ENTERO cualquiera. */
    /* SINMAYUS: el correo no distingue mayusculas.

       En MySQL esto ya pasa, porque las tablas se crean con collation
       utf8mb4_unicode_ci y la _ci del final significa case insensitive.
       En SQLite NO: por omision compara byte a byte, asi que
       "Juan@gmail.com" y "juan@gmail.com" entran como dos cuentas distintas
       y ninguna de las dos entiende por que su contrasena no anda.

       Se probo y pasaba exactamente eso. Sin esto, las pruebas locales
       mienten sobre lo que hace el servidor, que es peor que no probar.

       El correo igual se guarda en minusculas desde PHP. Esto es el
       cinturon ademas de los tirantes: si algun dia alguien escribe un
       INSERT que se saltea esa normalizacion, la base lo frena. */
    $decl = preg_replace('/\s*SINMAYUS/', $motor === 'sqlite' ? ' COLLATE NOCASE' : '', $decl);

    $decl = preg_replace('/REF/', $motor === 'sqlite' ? 'INTEGER' : 'INT UNSIGNED', $decl);

    // TEXTO(n) -> VARCHAR(n). En SQLite el largo no se aplica, pero se deja
    // escrito igual: el día que alguien lea el esquema, la intención está.
    $decl = preg_replace('/\bTEXTO\((\d+)\)/', 'VARCHAR($1)', $decl);
    $decl = str_replace('LARGO', 'TEXT', $decl);
    $decl = str_replace('ENTERO', $motor === 'sqlite' ? 'INTEGER' : 'INT', $decl);
    $decl = str_replace('FECHA', 'DATETIME', $decl);

    return $decl;
}

function esquema_motor(): string
{
    return (string)(db_config()['motor'] ?? 'mysql');
}

function esquema_existe(string $tabla): bool
{
    $motor = esquema_motor();
    if ($motor === 'sqlite') {
        return (bool)db_valor(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?", [$tabla]);
    }
    return (bool)db_valor(
        'SELECT 1 FROM information_schema.tables
          WHERE table_schema = DATABASE() AND table_name = ?', [$tabla]);
}

/**
 * Revisa las declaraciones contra las reglas de MySQL, ANTES de tocar la base.
 *
 * POR QUE EXISTE ESTA FUNCION
 *
 * Se desarrolla contra SQLite y se publica contra MySQL, y SQLite es mucho mas
 * permisivo. Cuatro veces ya paso lo mismo: algo que aca funcionaba perfecto
 * reventaba en el servidor, con el cliente esperando y un mensaje de MySQL que
 * no dice donde esta el problema.
 *
 *   · "INDEX KEY nombre (col)"     no existe en MySQL
 *   · INT contra INT UNSIGNED      rompe las claves foraneas
 *   · mayusculas en el correo      MySQL no distingue, SQLite si
 *   · DEFAULT en una columna TEXT  MySQL lo prohibe, error 1101
 *
 * Probar mas no alcanzaba: la prueba corria contra SQLite y pasaba. Lo que
 * hacia falta era que las reglas de MySQL se revisen SIEMPRE, corra donde
 * corra. Esto falla en esta computadora, antes de que nadie suba nada.
 *
 * Devuelve la lista de problemas. Vacia quiere decir que esta bien.
 */
function esquema_revisar(): array
{
    $problemas = [];

    foreach (esquema_tablas() as $tabla => $cols) {
        unset($cols['@indices'], $cols['@fk']);

        foreach ($cols as $col => $decl) {
            if (!is_string($decl)) continue;

            /* Error 1101 de MySQL: las columnas de texto largo no pueden
               tener valor por omision. */
            if (strpos($decl, 'LARGO') !== false && stripos($decl, 'DEFAULT') !== false) {
                $problemas[] = "$tabla.$col: una columna LARGO (TEXT) no puede llevar DEFAULT. "
                             . "Usa 'LARGO NULL' y resolve el vacio en el codigo.";
            }

            /* NOT NULL sin valor por omision hace fallar cualquier INSERT que
               no nombre la columna. Se permite solo donde el codigo siempre
               la escribe: las fechas y los nombres. */
            $sinDefecto = stripos($decl, 'NOT NULL') !== false
                       && stripos($decl, 'DEFAULT') === false
                       && $decl !== 'ID';
            /* La lista admite nombres sueltos —que valen en cualquier tabla— y
               nombres con tabla adelante, para cuando la columna solo es
               segura ahí. 'precio' suelto seria una barbaridad: en otra tabla
               podria quedar sin escribir y el INSERT reventaria. En
               precios_mayorista el sync escribe la fila entera siempre. */
            $siempreSeEscribe = in_array($col, ['creado', 'expira', 'cuando', 'nombre',
                                                'email', 'numero', 'llave', 'token_hash',
                                                'cliente_id'], true)
                             || in_array("$tabla.$col", ['precios_mayorista.codigo',
                                                         'precios_mayorista.precio',
                                                         'precios_mayorista.actualizado',
                                                         /* El código lo escribe siempre quien
                                                            crea el cupón: un cupón sin código
                                                            no se puede canjear. */
                                                         'cupones.codigo',
                                                         'cupones_usos.codigo',
                                                         /* La huella del enlace la escribe
                                                            siempre quien crea la fila: una fila
                                                            de reset sin huella no sirve para
                                                            nada y no se puede crear de otra
                                                            forma. Ver api/recuperar.php. */
                                                         'claves_reset.huella'], true);
            if ($sinDefecto && !$siempreSeEscribe) {
                $problemas[] = "$tabla.$col: NOT NULL sin DEFAULT. Todo INSERT que no la "
                             . "nombre va a fallar. Agregale DEFAULT o sumala a la lista "
                             . "de columnas que el codigo siempre escribe.";
            }
        }
    }

    return $problemas;
}

/** Los nombres de columna que la tabla tiene HOY en la base. */
function esquema_columnas_de(string $tabla, string $motor): array
{
    $nombres = [];
    if ($motor === 'sqlite') {
        foreach (db_filas("PRAGMA table_info(`$tabla`)") as $f) {
            $nombres[] = (string)$f['name'];
        }
    } else {
        foreach (db_filas("SHOW COLUMNS FROM `$tabla`") as $f) {
            $nombres[] = (string)($f['Field'] ?? reset($f));
        }
    }
    return $nombres;
}

/**
 * Agrega las columnas declaradas que todavía no existen. Devuelve cuáles.
 *
 * Solo agrega: nunca borra ni cambia una columna existente. Borrar una
 * columna es tirar datos, y eso no lo decide un script que corre solo al
 * entrar a una página: lo decide una persona mirando qué hay adentro.
 */
function esquema_columnas_faltantes(string $tabla, array $cols, string $motor): array
{
    unset($cols['@indices'], $cols['@fk']);
    $hay = esquema_columnas_de($tabla, $motor);
    $agregadas = [];

    foreach ($cols as $nombre => $decl) {
        if (in_array($nombre, $hay, true)) continue;

        /* Una columna NOT NULL sin DEFAULT no se puede agregar a una tabla
           que ya tiene filas: la base no sabe qué poner en las que están.
           Mejor avisar que fallar a mitad de camino. */
        $tipo = esquema_tipo($decl, $motor);
        if (stripos($tipo, 'NOT NULL') !== false && stripos($tipo, 'DEFAULT') === false) {
            throw new RuntimeException(
                "No puedo agregar `$tabla`.`$nombre`: es NOT NULL y no tiene DEFAULT, "
              . "y la tabla ya tiene filas. Dale un DEFAULT en esquema.php.");
        }

        db()->exec("ALTER TABLE `$tabla` ADD COLUMN `$nombre` $tipo");
        $agregadas[] = $nombre;
    }
    return $agregadas;
}

/** Crea lo que falte. Devuelve qué hizo, para poder contarlo. */
function esquema_crear(): array
{
    $problemas = esquema_revisar();
    if ($problemas) {
        throw new RuntimeException(
            "El esquema tiene errores que MySQL va a rechazar:
  - "
            . implode("
  - ", $problemas));
    }

    $motor = esquema_motor();
    $hecho = [];

    foreach (esquema_tablas() as $tabla => $cols) {
        if (esquema_existe($tabla)) {
            /* LA TABLA EXISTE PERO PUEDE FALTARLE UNA COLUMNA.
               ----------------------------------------------------------------
               Esto antes decía "ya estaba" y seguía de largo. El efecto:
               agregar una columna acá no la creaba nunca en un servidor donde
               la tabla ya existía —o sea, en producción, siempre—. El código
               nuevo escribía esa columna y la base contestaba "no column
               named ciudad", con el registro de clientes caído.

               Lo encontré agregando ciudad y dirección el 2/10/2026, y lo
               encontré porque las pruebas de clientes.php corrieron contra
               una base vieja y reventaron. Sin esas pruebas, esto se
               descubría en producción y con gente intentando registrarse. */
            $faltan = esquema_columnas_faltantes($tabla, $cols, $motor);
            $hecho[$tabla] = $faltan ? ('columnas agregadas: ' . implode(', ', $faltan))
                                     : 'ya estaba';
            continue;
        }

        $indices = $cols['@indices'] ?? [];
        $foraneas = $cols['@fk'] ?? [];
        unset($cols['@indices'], $cols['@fk']);

        $partes = [];
        foreach ($cols as $nombre => $decl) {
            $partes[] = "  `$nombre` " . esquema_tipo($decl, $motor);
        }

        /* En MySQL los índices van adentro del CREATE TABLE; en SQLite van
           en sentencias aparte. Por eso se separan acá y no antes. */
        if ($motor !== 'sqlite') {
            foreach ($indices as $i) {
                /* MySQL escribe "UNIQUE KEY nombre (col)" y "KEY nombre (col)".
                   "INDEX KEY" no existe: antes se generaba eso y el CREATE
                   TABLE fallaba entero en el servidor. Acá no se notaba
                   porque SQLite crea los índices por separado. */
                $partes[] = '  ' . preg_replace(
                    ['/^UNIQUE\s+/', '/^INDEX\s+/'],
                    ['UNIQUE KEY ', 'KEY '],
                    $i);
            }
        }

        /* Las claves foraneas van dentro del CREATE TABLE, en los dos motores.

           Que la base misma impida dejar una sesion apuntando a un cliente que
           ya no existe no es purismo. Sin eso, el dia que se borre una cuenta
           quedan filas huerfanas que nadie ve, hasta que una consulta devuelve
           un cliente vacio y la pagina explota con el visitante adelante.

           BORRA   (CASCADE):  se va la cuenta, se van sus sesiones y sus
                               direcciones. No significan nada sin ella.
           DESLIGA (SET NULL): el pedido SOBREVIVE y se queda sin dueno. Un
                               pedido es un documento contable: borrarlo
                               porque el cliente se dio de baja seria borrar
                               una venta de los registros. */
        foreach ($foraneas as $f) {
            if (!preg_match('/^(\w+) -> (\w+)\((\w+)\) (BORRA|DESLIGA)$/', $f, $m)) continue;
            $accion = $m[4] === 'BORRA' ? 'CASCADE' : 'SET NULL';
            $partes[] = "  FOREIGN KEY (`{$m[1]}`) REFERENCES `{$m[2]}`(`{$m[3]}`)"
                      . " ON DELETE $accion ON UPDATE CASCADE";
        }

        $sql = "CREATE TABLE `$tabla` (\n" . implode(",\n", $partes) . "\n)";
        if ($motor !== 'sqlite') {
            $sql .= ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
        }

        db()->exec($sql);

        if ($motor === 'sqlite') {
            foreach ($indices as $i) {
                if (!preg_match('/^(UNIQUE|INDEX)\s+(\S+)\s+\((.+)\)$/', $i, $m)) continue;
                $uq = $m[1] === 'UNIQUE' ? 'UNIQUE ' : '';
                db()->exec("CREATE {$uq}INDEX `{$m[2]}` ON `$tabla` ({$m[3]})");
            }
        }

        $hecho[$tabla] = 'creada';
    }

    return $hecho;
}

/* ---------------------------------------------------------------------------
   Desde la consola
   --------------------------------------------------------------------------- */
/* ---------------------------------------------------------------------------
   Desde el navegador
   ---------------------------------------------------------------------------
   En el servidor no hay consola a mano, asi que esto tambien se puede correr
   abriendo la direccion:

       https://vitalica.com.py/api/esquema.php

   DETRAS DE LA SESION DEL AREA INTERNA, y no suelto.

   Crear tablas no borra nada, pero dejar abierto al mundo un archivo que
   escribe en la base es invitar a que alguien lo golpee mil veces por
   minuto. Con la sesion puesta, para llegar aca hay que haber entrado antes
   con usuario y contrasena.

   Se pide ADMINISTRADOR y no cualquier usuario interno: esto toca la
   estructura de la base, no el contenido del sitio.
   --------------------------------------------------------------------------- */
if (PHP_SAPI !== 'cli') {
    require_once __DIR__ . '/sesion.php';
    sesion_exigir_admin();

    header('Content-Type: text/html; charset=utf-8');

    $cfg   = db_config();
    $motor = (string)($cfg['motor'] ?? 'mysql');
    $donde = $motor === 'sqlite'
        ? basename((string)($cfg['archivo'] ?? ''))
        : ($cfg['usuario'] ?? '') . '@' . ($cfg['host'] ?? '') . '/' . ($cfg['base'] ?? '');

    $e = function ($t) { return htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8'); };

    echo '<!doctype html><html lang="es"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width,initial-scale=1">'
       . '<meta name="robots" content="noindex">'
       . '<title>Base de datos &middot; Vitalica</title><style>'
       . 'body{margin:0;padding:40px 20px;background:#F7F8FA;color:#16191D;'
       . 'font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}'
       . '.caja{max-width:620px;margin:0 auto;background:#fff;border:1px solid #E4E7EC;'
       . 'border-radius:14px;padding:28px 30px;box-shadow:0 8px 28px -12px rgba(16,25,45,.16)}'
       . 'h1{font-size:20px;margin:0 0 4px}p.sub{color:#5B6270;font-size:14px;margin:0 0 22px}'
       . 'table{width:100%;border-collapse:collapse;font-size:14px}'
       . 'td{padding:9px 0;border-bottom:1px solid #EEF0F3}'
       . 'td:last-child{text-align:right;font-weight:700}'
       . 'code{font-family:ui-monospace,Consolas,monospace;font-size:13px;color:#5B6270}'
       . '.ok{color:#1F6B4A}.ya{color:#8A919E}.mal{color:#A3342F}'
       . '.err{background:#FBE7E5;color:#A3342F;padding:14px 16px;border-radius:10px;'
       . 'font-size:14px;margin-bottom:18px}'
       . '.pie{margin-top:22px;font-size:13px;color:#8A919E}'
       . 'a{color:#A85410}</style></head><body><div class="caja">';

    echo '<h1>Base de datos</h1><p class="sub"><code>' . $e($motor) . ' &middot; '
       . $e($donde) . '</code></p>';

    try {
        $hecho = esquema_crear();
        echo '<table>';
        foreach ($hecho as $tabla => $que) {
            $clase = $que === 'creada' ? 'ok' : 'ya';
            $n = (int)db_valor("SELECT COUNT(*) FROM `$tabla`");
            echo '<tr><td>' . $e($tabla) . ' <code>' . $n . ' filas</code></td>'
               . '<td class="' . $clase . '">' . $e($que) . '</td></tr>';
        }
        echo '</table>';
        echo '<p class="pie">Listo. Se puede volver a abrir cuando haga falta: '
           . 'crea lo que falte y no toca lo que ya esta.</p>';
    } catch (Throwable $ex) {
        /* El mensaje crudo de PDO puede traer el usuario y el nombre de la
           base. Eso no se muestra: se dice que fallo y que mire el archivo de
           configuracion, que es donde esta el problema el 90% de las veces. */
        $m = $ex->getMessage();

        /* Distinguir NO PODER CONECTAR de conectar y que falle una consulta.
           Son dos problemas de dueños distintos: lo primero lo arregla quien
           administra el hosting, lo segundo lo arregla quien programa.

           La primera version decía "revisá config.php" para todo. Cuando falló
           la creación de una tabla —conexión perfecta, error mío en el SQL—
           mandó a revisar un archivo que estaba bien. */
        $esDeConexion = stripos($m, 'access denied')    !== false
                     || stripos($m, 'unknown database') !== false
                     || stripos($m, 'command denied')   !== false
                     || stripos($m, 'denied to user')   !== false
                     || stripos($m, 'connection refused') !== false
                     || stripos($m, "can't connect")    !== false;

        if (!$esDeConexion) {
            echo '<div class="err"><b>La conexión funcionó, pero falló al crear las '
               . 'tablas.</b><br>Esto es un error del código, no de tu configuración. '
               . 'No toques nada: mandale la línea de abajo a quien programa.</div>';
            echo '<p class="pie"><code>' . $e(substr($m, 0, 300)) . '</code></p>';
            echo '<p class="pie">Las tablas que sí se crearon quedan. Al volver a abrir '
               . 'esta página después del arreglo, se crean solo las que falten.</p>';
            echo '<p class="pie"><a href="acceso.php">&larr; Volver al área interna</a></p>';
            echo '</div></body></html>';
            exit;
        }

        $pista = 'Revisá la sección <code>db</code> de <code>api/config.php</code>.';
        if (stripos($m, 'access denied') !== false) {
            $pista = 'El usuario o la contraseña no coinciden. Acordate de que el '
                   . 'usuario lleva el prefijo de la cuenta: <code>vitalica_sitio</code>, '
                   . 'no <code>sitio</code>.';
        } elseif (stripos($m, 'unknown database') !== false) {
            $pista = 'Ese nombre de base no existe. También lleva prefijo: '
                   . '<code>vitalica_web</code>.';
        } elseif (stripos($m, 'command denied') !== false || stripos($m, 'denied to user') !== false) {
            $pista = 'Al usuario le faltan permisos. En cPanel &rarr; '
                   . '<b>Manage My Databases</b>, abajo, dale <b>ALL PRIVILEGES</b> '
                   . 'sobre la base.';
        }
        echo '<div class="err"><b>No se pudo conectar.</b><br>' . $pista . '</div>';
        echo '<p class="pie">Si no es ninguna de esas, mandale esta línea a quien '
           . 'programa: <code>' . $e(substr($m, 0, 160)) . '</code></p>';
    }

    echo '<p class="pie"><a href="acceso.php">&larr; Volver al área interna</a></p>';
    echo '</div></body></html>';
    exit;
}

if (PHP_SAPI === 'cli' && realpath($argv[0] ?? '') === realpath(__FILE__)) {
    $cfg = db_config();
    $donde = ($cfg['motor'] ?? 'mysql') === 'sqlite'
        ? $cfg['archivo']
        : ($cfg['usuario'] ?? '') . '@' . ($cfg['host'] ?? '') . '/' . ($cfg['base'] ?? '');

    echo "\n  motor: " . ($cfg['motor'] ?? 'mysql') . "\n  donde: $donde\n\n";

    if (in_array('--estado', $argv, true)) {
        foreach (array_keys(esquema_tablas()) as $t) {
            $hay = esquema_existe($t);
            $n = $hay ? (int)db_valor("SELECT COUNT(*) FROM `$t`") : 0;
            printf("  %-14s %s\n", $t, $hay ? "$n filas" : 'NO EXISTE');
        }
        echo "\n";
        exit(0);
    }

    foreach (esquema_crear() as $t => $q) printf("  %-14s %s\n", $t, $q);
    echo "\n  Listo.\n\n";
}

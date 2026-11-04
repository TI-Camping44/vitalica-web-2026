/* ==========================================================================
   VITALICA — data.js  ·  FUENTE ÚNICA DE DATOS
   --------------------------------------------------------------------------
   Este es el archivo más importante para vos. Acá vive TODO el contenido
   editable de la maqueta: configuración del negocio, categorías, las 4 metas,
   los 10 productos (con su contenido de marketing), las tiendas donde se
   vende y las guías de uso.

   👉 Para cargar precios reales, cambiar textos, WhatsApp, tiendas, etc.,
      editás ACÁ y se actualiza en todo el sitio.

   NOTA (para IT): en producción esto vendría de una base de datos / API
   (catálogo, stock, precios). La forma de los objetos sirve de referencia
   del modelo de datos.
   ========================================================================== */


/* --------------------------------------------------------------------------
   1) CONFIGURACIÓN DEL NEGOCIO
   -------------------------------------------------------------------------- */
const VITALICA_CONFIG = {
  whatsapp: {
    numero: '595976383922',
    numeroVisible: '+595 976 383922',
    mensaje: 'Hola Vitalica, vengo de la página web. Me gustaría tener más información sobre los productos.',
    // Enlace de atención a CONSUMIDOR FINAL. Sale del brief de marketing
    // (Drive: DIGITAL > PÁGINA WEB > "AJUSTES PÁGINA WEB.pptx"), que pide
    // expresamente que el botón "Hacé tu pedido" derive acá y no al número
    // general de arriba. Es un enlace corto de WhatsApp, no un número suelto,
    // así que va tal cual y no se le arma el wa.me a mano.
    consumidorFinal: 'https://wa.me/message/ICWKDYJR3BFPF1'
  },

  // Email de atención al cliente (del sitio en producción)
  email: 'atencionalcliente@vitalica.com.py',

  /* DATOS DE LA EMPRESA
     ⚠️ COMPLETAR — son obligatorios para vender online en Paraguay y Bancard
     los pide en el alta comercial.

     Se usan en Términos y Condiciones, Política de Privacidad y el footer.
     Mientras estén vacíos, esas páginas muestran un aviso naranja en el lugar
     exacto que falta, en vez de inventar un dato o dejar un hueco mudo. */
  empresa: {
    // Datos tomados de la ficha de la compañía en Odoo (agosto 2026).
    razonSocial: 'VITALICA EAS',
    ruc: '80142159-4',                              // RUC 80142159, DV 4
    domicilio: 'Avda. Artigas 2061, San Estanislao',
    ciudad: 'Asunción, Paraguay',
    telefono: '+595 21 297240',
    // Responsable de protección de datos (si se deja vacío usa el email general)
    emailPrivacidad: ''
  },

  // Redes sociales (URLs reales de Vitalica)
  redes: {
    instagram: 'https://www.instagram.com/vitalica.py/',
    tiktok: 'https://www.tiktok.com/@vitalica.py',
    facebook: 'https://www.facebook.com/vitalica.py',
    linktree: 'https://linktr.ee/vitalica.py'
  },

  // Catálogo PDF (cada producto enlaza a su página con #page=N)
  /* CATÁLOGO NUEVO  ·  10/10/2026
     El anterior (catalogo-vitalica-ligera.pdf.pdf) quedó obsoleto: no tenía
     los seis productos que entraron en octubre ni el sabor Chocolate Dubai.
     Este trae 29 páginas y es el que mandó marketing.

     Ojo con dos cosas si algún día se cambia de nuevo:
       · Las páginas cambian. Cada ficha tiene su `paginaCatalogo` y el botón
         "Ver catálogo" salta ahí con #page=. Si el PDF cambia y los números
         no, el botón abre la página equivocada, que es peor que no saltar.
       · El PDF tiene que estar en la lista de archivos sueltos del
         empaquetador. Hasta hoy no estaba y por eso el catálogo viejo daba
         404 en el servidor: el enlace existía y el archivo no. */
  catalogo: { archivo: 'catalogo-vitalica.pdf' },

  /* AVISO DE OLIMP EN EL HOME  ·  9/10/2026
     ------------------------------------------------------------------------
     Una banda de ancho completo, arriba de los productos, para las piezas que
     Olimp manda ya terminadas.

     POR QUÉ NO VA EN EL HERO, que era lo primero que probamos. El hero es una
     banda de 3:1 y estas piezas vienen en 16:9. Para que entre entera había
     que estirar el hero de 448 a 680 px, y eso se lo come también a las otras
     tres diapositivas, empujando los productos abajo del pliegue. Y dejarla
     recortada tampoco servía: el corte se lleva la línea legal de abajo
     ("FOOD SUPPLEMENT", "*imagen, producto saborizado y coloreado"), que en un
     suplemento no es decorativa.

     Acá la pieza manda. La banda toma el alto que su 16:9 pide y no hay texto
     nuestro encima: el aviso ya trae el suyo, con su tipografía y su dorado.
     Lo único que le agregamos es el botón, que es lo único que le falta:
     decir dónde se compra.

     'activo' en false apaga la banda sin borrar nada. Se vuelve a prender el
     día que Olimp mande la próxima pieza, cambiando las tres líneas de abajo.

     EL VIDEO NO VIAJA EN LOS PAQUETES, igual que el del hero. Se sube una sola
     vez por cPanel a public_html/assets/video/. La imagen SÍ viaja: es liviana
     y es lo que se ve mientras el video carga, si falla, o si el visitante
     pidió reducir movimiento. */
  avisoHome: {
    /* ENCENDIDA. Estuvo apagada unas horas el 12/10/2026, mientras probamos
       el video en el carrusel. Martín vio la banda andando y dijo que la
       dejáramos así, así que volvió y la diapositiva del hero se fue.

       El modo 'aviso' del hero queda escrito en home.js y en las hojas de
       estilo: funciona y está probado. Si algún día una pieza de Olimp viene
       en formato apaisado —3:1, que es lo que el carrusel necesita— se
       agrega la diapositiva y se apaga esto. */
    activo: true,
    // Whey Protein Complex 100% sabor Chocolate Dubai. El original que pasó
    // Martín pesaba 26,7 MB (export de master a 22 Mbps); convertido a 1,41 MB
    // sin audio, con la imagen intacta.
    video: 'assets/video/whey-dubai.mp4',
    imagen: 'assets/img/hero/portada-whey-dubai.jpg',
    // Para quien no ve la pieza: lectores de pantalla y buscadores.
    alt: 'Whey Protein Complex 100% de Olimp, nuevo sabor Chocolate Dubai',
    /* El &sabor= no es opcional acá: sin él, el botón dice "Chocolate Dubai"
       y la ficha abre en Doble Chocolate, que es el primero de la lista. */
    cta: {
      texto: 'Ver el Whey Chocolate Dubai',
      href: 'producto.html?id=whey-protein-complex&sabor=chocolate-dubai'
    },

    /* LO QUE DECIMOS NOSOTROS, al lado de la pieza. Hace falta porque el
       aviso de Olimp habla en inglés y no dice lo único que importa acá:
       que esto se consigue en Paraguay y dónde tocar para comprarlo.

       Tres datos, no cinco. Son los que deciden la compra de una proteína
       —cuánta proteína trae, para cuántos días alcanza, si lleva azúcar— y
       con tres se leen de un vistazo. El resto está en la ficha, que es
       adonde lleva el botón. */
    /* Sin punto final. Lo heredó de los títulos del hero ("Más potencia."),
       donde cierra una frase. Acá no es una frase, es el nombre del sabor:
       el punto lo achica y lo deja pidiendo permiso. */
    eyebrow: 'Nuevo sabor',
    titulo: 'Chocolate Dubai',
    texto: 'El sabor del momento, en la proteína de suero que ya conocés. ' +
           'Pistacho y chocolate, con la misma fórmula WPC + WPI de siempre.',
    datos: [
      '26 g de proteína',
      '20 porciones',
      'Sin azúcar añadido'
    ]
  },

  // Google Analytics 4 (el mismo ID que ya corre en producción)
  /* metaPixel: el ID que dio Daniela Frutos el 20/10/2026, del Events Manager
     de Meta. El dominio ya está verificado con la meta etiqueta que está en
     el <head> de index.html; sin esa verificación Meta no atribuye eventos.

     El píxel carga SOLO si la persona aceptó las cookies: lo hace
     cargarPixel() en assets/js/analitica.js, que corre desde el cartel y no
     desde acá. Si alguien rechaza, fbq ni siquiera existe y los eventos que
     manda el sitio no hacen nada. */
  analytics: { ga4: 'G-TE97P39PW1', metaPixel: '1162345459659320' },

  /* MOSTRAR RESEÑAS Y RATINGS
     Las estrellas y el "+1.240 opiniones" de la maqueta son inventados.
     Quedan APAGADOS hasta que existan reseñas reales y verificadas.
     Poner en true recién cuando haya un sistema de reseñas de verdad. */
  mostrarRatings: false,

  /* AVISO DE STOCK BAJO
     El stock real lo trae sync-odoo-precios.py desde Odoo (window.VITALICA_STOCK)
     y data.js lo copia a p.stock. Cuando queden estas unidades o menos, el sitio
     muestra "Últimas unidades" en la tarjeta y en la ficha; con 0 muestra
     "Sin stock". Subilo o bajalo según cómo se mueva tu inventario.
     Poner en 0 apaga el aviso por completo. */
  stockBajo: 10,

  /* COSTOS DE ENVÍO (Gs.)
     Se muestran en el checkout y se suman al total del pedido.
     Poné null en cualquiera de los dos si preferís que diga "a confirmar"
     en vez de un monto. 'gratisDesde' es el subtotal a partir del cual el
     envío no se cobra: dejalo en null si no querés envío gratis. */
  envio: {
    /* 30/10/2026: pasó de 25.000 a 30.000 por pedido de Facundo.
       Esto es el valor DE FÁBRICA. Lo que se ve en el sitio normalmente lo
       manda lo publicado desde el panel (ver data-overrides.js); esto es lo
       que queda si alguna vez se limpian las publicaciones. Se cambian los
       dos para que no digan cosas distintas. */
    granAsuncion: 30000,
    interior: 40000,
    gratisDesde: null
  },

  /* PUNTOS DE RETIRO
     --------------------------------------------------------------------
     Lugares donde el cliente puede ir a buscar SU pedido de la web.

     ⚠️ NO CONFUNDIR CON VITALICA_TIENDAS (más abajo). Aquella es la lista
     de aliados comerciales que venden Olimp —Fit Way, Shopping China, etc.—
     y son negocios de terceros. Ahí se puede COMPRAR, pero no se puede
     RETIRAR un pedido hecho en la web: ese local nunca se comprometió a
     guardarlo ni tiene forma de saber que existe.

     Acá van únicamente lugares propios de Vitalica, o aliados con los que
     exista un acuerdo explícito de retiro.

     Si dejás la lista vacía, la opción "Retiro en un local" desaparece del
     checkout y quedan solo los envíos. Es lo correcto si hoy no tenés dónde
     recibir gente. */
  /* GIMNASIOS CON CONVENIO
     --------------------------------------------------------------------------
     Vitalica tiene acuerdos con algunos gimnasios: si el cliente pide que le
     lleven el pedido ahí, el envío no se cobra. Para la persona es una opción
     más al comprar; para Vitalica es un envío agrupado a un solo lugar en vez
     de cinco entregas sueltas, que es por qué conviene regalarlo.

     La lista la carga marketing desde el panel, en "Gimnasios con convenio".
     Vacía quiere decir que la opción no existe: ni se pregunta en el registro
     ni aparece en el checkout. Es mejor que mostrar una lista vacía.

     EL NOMBRE ES LA LLAVE. La cuenta del cliente guarda el nombre elegido, y
     el checkout lo compara con esta lista para decidir si el envío es gratis.
     Por eso en el registro es una lista desplegable y no un texto libre:
     escrito a mano llegan "Bigg", "BIGG fitness" y "big" como tres gimnasios
     distintos, y ninguno cobra bien. Si acá se renombra un gimnasio, quien lo
     tenía guardado pierde el beneficio hasta volver a elegirlo: conviene
     corregir el nombre antes de repartirlo, no después. */
  gimnasios: [],

  retiro: {
    // ⚠️ CONFIRMAR: esta es la dirección fiscal que figura en Odoo.
    // Si no es un lugar preparado para recibir clientes, borrala.
    puntos: [
      {
        nombre: 'Vitalica',
        direccion: 'Avda. Artigas 2061, San Estanislao',
        ciudad: 'Asunción',
        horario: 'Lunes a viernes de 8 a 17 h'   // vacío = no se muestra
      }
    ]
  },

  /* MEDIOS DE PAGO
     El sitio NO cobra: el pedido se cierra por WhatsApp. Acá se elige CÓMO
     va a pagar el cliente, y esa elección viaja en el mensaje para que el
     asesor ya sepa con qué seguir.

     'instrucciones' es lo que se le muestra al cliente cuando elige ese
     medio. Si está vacío, no se muestra nada.

     ⚠️ Los datos bancarios están SIN COMPLETAR a propósito: cargalos vos,
     no los inventes. Mientras estén vacíos, el sitio dice que se envían
     por WhatsApp, que es verdad y no compromete nada.

     Para agregar un medio nuevo (por ejemplo una billetera), copiá un
     bloque y cambiá id, nombre y descripción. Para sacar uno, borralo.

     EL CAMPO 'confirmarPorWhatsapp'  ·  21/10/2026
     Dice si al confirmar el pedido hay que abrir WhatsApp o alcanza con la
     pantalla de "listo, te contactamos". La pregunta que lo decide es una
     sola: ¿hay que arreglar el pago ANTES de entregar?

       Transferencia      -> sí: hay que pasarle la cuenta y recibir el
                             comprobante. Sin esa charla el pedido no avanza.
       Efectivo al retirar -> no: paga en el mostrador.
       Tarjeta al retirar  -> no: igual.

     No lo decide la ENTREGA. Alguien puede elegir retiro y pagar por
     transferencia, y esa transferencia hay que confirmarla igual.

     Si falta el campo, se asume true. Es a propósito: un medio nuevo que
     nadie penso todavia manda a WhatsApp, que es lo que hacia el sitio
     entero hasta hoy. Equivocarse para el lado de hablar de mas es barato;
     para el otro lado es un pedido que nadie atiende.

     EL CAMPO 'entregas'
     Dice en qué tipos de entrega tiene sentido ese medio de pago. Pagar con
     tarjeta en el mostrador no aplica si el pedido se envía, y retirar en el
     local no aplica si pidió envío al interior. Los medios que no
     corresponden aparecen apagados y con el motivo, en vez de desaparecer
     sin explicación.

     Valores posibles: 'gran-asuncion', 'interior', 'retiro'.
     Si omitís el campo, el medio vale para todas. */
  pagos: {
    metodos: [
      {
        id: 'transferencia',
        nombre: 'Transferencia bancaria',
        descripcion: 'Te pasamos los datos y el pedido sale cuando se acredita',
        entregas: ['gran-asuncion', 'interior', 'retiro'],
        instrucciones: '',  // ← acá van banco, titular, cuenta y RUC
        /* Este SÍ abre WhatsApp al confirmar: hay que pasarle los datos de la
           cuenta y recibir el comprobante. Sin esa conversación el pedido no
           avanza, así que mandarlo a la pantalla de "listo, te contactamos"
           sería dejarlo esperando un mensaje que tiene que empezar él. */
        confirmarPorWhatsapp: true
      },

      /* NO HAY PAGO CONTRA ENTREGA  ·  sacado el 18/9/2026
         ------------------------------------------------------------------
         Había una opción "Efectivo al recibir - Pagás al repartidor cuando
         te llega". No se puede hacer: el reparto no cobra.

         Ofrecer una forma de pago que después no existe es peor que no
         ofrecerla. El cliente elige, arma el pedido, y recién cuando el
         asesor le escribe se entera de que tiene que transferir igual. Eso
         es una discusión al principio de la relación y algunos se caen ahí.

         Para los envíos queda la transferencia, que se cobra ANTES de que
         el pedido salga. Para quien retira siguen el efectivo y la tarjeta
         en el mostrador: ahí el pago también pasa antes de entregar la
         mercadería, así que el problema no existe.

         SI USAN BILLETERA (Giros Tigo, Billetera Personal), descomentá este
         bloque y listo. En el interior mucha gente paga así y no tiene
         cuenta bancaria; sin esta opción, esos pedidos se pierden. */
      // {
      //   id: 'billetera',
      //   nombre: 'Giros Tigo / Billetera Personal',
      //   descripcion: 'Te pasamos el número y el pedido sale cuando llega el giro',
      //   entregas: ['gran-asuncion', 'interior', 'retiro'],
      //   instrucciones: ''   // ← acá va el número y a nombre de quién está
      // },

      {
        id: 'efectivo-local',
        nombre: 'Efectivo al retirar',
        descripcion: 'Pagás en efectivo cuando pasás a buscarlo',
        entregas: ['retiro'],
        instrucciones: '',
        /* Este NO abre WhatsApp. Paga en el mostrador cuando pasa a buscarlo:
           no hay nada que arreglar antes. Obligarlo a abrir WhatsApp para
           decir "ya está, paso a buscarlo" es un paso que no agrega nada y
           que en el celular hace que la mitad abandone. */
        confirmarPorWhatsapp: false
      },
      {
        id: 'tarjeta-local',
        nombre: 'Tarjeta al retirar',
        descripcion: 'Pagás con tarjeta en el mostrador',
        entregas: ['retiro'],
        instrucciones: '',
        confirmarPorWhatsapp: false
      },

      /* TARJETA ONLINE — BANCARD vPOS  ·  23/10/2026
         ------------------------------------------------------------------
         El único medio donde la plata entra en el momento. El cliente carga
         la tarjeta en un formulario de Bancard embebido acá mismo: los datos
         de la tarjeta no pasan nunca por nuestro servidor.

         VIENE APAGADO A PROPÓSITO. 'activo: false' hace que no aparezca en el
         checkout aunque el código esté subido y las claves cargadas. Se
         enciende el día que Bancard dé el pase a producción, cambiando esta
         línea a true y poniendo 'entorno' => 'produccion' en api/config.php.
         Encenderlo antes mostraría una forma de pago que todavía cobra contra
         el ambiente de pruebas.

         No lleva a WhatsApp: cuando el pago entra, entró. Es el único medio
         del que podemos decir eso sin que nadie revise nada. */
      {
        id: 'tarjeta',
        nombre: 'Tarjeta de crédito o débito',
        descripcion: 'Pagás ahora, en esta misma página. Procesa Bancard.',
        entregas: ['gran-asuncion', 'interior', 'retiro'],
        instrucciones: '',
        confirmarPorWhatsapp: false,
        /* ENCENDIDO EL 30/10/2026. Bancard certificó el comercio para vPOS 2.0
           y habilitó el ambiente de producción.

           SON DOS INTERRUPTORES Y LOS DOS TIENEN QUE ESTAR EN true:
             este            decide si el medio se VE en el checkout
             config.php      'bancard' => 'activo', del lado del servidor

           Están separados a propósito: el del servidor también gobierna si se
           le puede hablar a Bancard, y uno quiere poder cargar las claves y
           dejar todo probado sin que el medio aparezca todavía. Mientras este
           estuvo en false, se podía ver igual con ?bancard=1 en la dirección. */
        activo: true
      }
    ]
  },

  // Mensajes que rotan en la barra superior de anuncios
  anuncios: [
    'Productos 100% originales de Olimp Sport Nutrition',
    'Envíos a todo el Paraguay',
    'Asesoramiento personalizado por WhatsApp',
    'Compra 100% segura'
  ],

  // Datos para la prueba social del home (demo)
  prueba_social: { puntaje: 4.8, cantidad: 1240 },

  // Marca: logos (editables desde el panel de administrador)
  marca: {
    logoVitalica: 'assets/img/logo-vitalica.png',
    logoOlimp: 'assets/img/logo-olimp.png',        // versión BLANCA (para el pie, que es negro)
    logoOlimpOscuro: 'assets/img/logo-olimp-negro.png'  // versión NEGRA (para el header, que es blanco)
  },

  // Menú de navegación (editable desde el panel de administrador)
  // El brief de marketing pide: OLIMP · PRODUCTOS · PUNTOS DE VENTA ·
  // HACÉ TU PEDIDO. Se respetan esos cuatro, pero NO se borran "Guía de uso"
  // ni "Contacto": el brief es de febrero y desde entonces esas secciones se
  // llenaron de contenido (las 9 guías de uso, el formulario). Sacarlas del
  // menú las dejaría escritas pero inalcanzables.
  //
  // "Hacé tu pedido" no va en esta lista: es un botón aparte del header
  // (ver components.js), porque es la acción de conversión y no una sección.
  nav: [
    { label: 'Olimp',           href: 'sobre.html' },
    { label: 'Productos',       href: 'productos.html', megamenu: true },
    { label: 'Guía de uso',     href: 'guia.html' },
    { label: 'Noticias',        href: 'noticias.html' },
    { label: 'Puntos de venta', href: 'contacto.html#donde-comprar' },
    { label: 'Contacto',        href: 'contacto.html#hablemos' }
  ],

  // Sección "Sumate a la comunidad" del home (estilo vitalica.com.py).
  // En la maqueta los posteos son imágenes simuladas que enlazan al perfil;
  // en producción se conectan al feed real de Instagram (ver HANDOFF-IT.md).
  comunidad: {
    handle: '@vitalica.py',
    // El sitio en producción ya usa Curator.io con el feed real de Instagram.
    // Si 'curatorId' tiene valor, se muestra el feed real; si lo vaciás,
    // vuelve a la grilla de imágenes de 'posts' (modo maqueta).
    curatorId: '9ab0b53d-2d01-447d-a590-c7febbcb91a2',
    posts: [
      'assets/img/products/whey-protein-complex.webp',
      'assets/img/products/redweiler.webp',
      'assets/img/products/creatine-monohydrate.webp',
      'assets/img/products/iso-plus-powder.webp',
      'assets/img/products/knockout-2.webp',
      'assets/img/products/beta-alanina-xplode.webp'
    ]
  },

  /* ALIADOS COMERCIALES — locales donde se consigue la línea Olimp.
     Traído del sitio en producción. La 'altura' está en px porque cada logo
     viene con una proporción distinta y hay que igualarlos a ojo. */
  /* EMBAJADORES DE OLIMP.
     Atletas del roster internacional de Olimp Sport Nutrition. Las fotos son
     del banco oficial que Olimp comparte con los distribuidores (Drive:
     DROPBOX OLIMP > IMÁGENES OLIMP); los nombres salen de los propios
     archivos.

     A propósito NO hay biografías ni palmarés: no tenemos esos datos
     confirmados y no se inventan. Si Olimp manda las fichas de cada atleta,
     se agrega un campo 'detalle' y se muestra debajo del nombre. */
  /* EMBAJADORES
     -----------------------------------------------------------------------
     Son los CINCO DE ACÁ, no el equipo internacional de Olimp. Salen de los
     contratos firmados que están en el Drive (INFLUENCERS).

     Antes esta sección mostraba a los atletas polacos de Olimp. No era
     mentira —son el equipo de la marca— pero acá nadie los conoce, y el
     título dice "los que compiten", en presente y en Paraguay.

     FALTAN LAS FOTOS. Ninguna está en el Drive: busqué por nombre en todo.
     Mientras tanto se dibuja una placa con las iniciales, marcada como
     pendiente. Es a propósito: un hueco visible se llena, uno disimulado no.

     El contrato (cláusula sexta) ya habilita a reusar el contenido que ellos
     publican, con su imagen, en los canales propios de Vitalica por seis
     meses. O sea que alcanza con una foto de sus propios posteos: no hace
     falta una sesión.

     Los Instagram salen de la planilla de embajadores que pasó marketing
     (Drive, 17/9/2026). `disciplina` sigue vacío: la planilla no lo trae.

     LA PLANILLA TIENE NÚMEROS DE CÉDULA. Ese dato no entra al sitio ni a
     ningún archivo del proyecto: acá solo van el nombre y la cuenta pública.

     Hay dos personas más en la planilla —Camila Jara Acha (@camilajaraacha)
     y Dhudux Vargas (@dhudhux)— que NO tienen fecha de contrato cargada. No
     se publican hasta confirmar que firmaron: subir la imagen de alguien sin
     acuerdo vigente es un problema, no un descuido.
     Lo que esté vacío simplemente no se dibuja.

     Los polacos, por si se los quiere recuperar algún día, eran:
       Elton Pinto Mota · Patrycja Słaby · Kasia Dziurska ·
       Kasia Oleśkiewicz · Wojciech Sobierajski
     Las fotos siguen en assets/img/embajadores/. */
  embajadores: {
    eyebrow: 'Equipo Vitalica',
    titulo: 'Quiénes nos eligen',
    texto: 'Atletas y nutricionistas que eligen Olimp Sport.',

    /* LOS DOS GRUPOS
       ----------------------------------------------------------------------
       Marketing pidió la sección en dos columnas: embajadores de un lado,
       nutricionistas del otro. Eso lo decide el campo `rol`, que vale
       'embajador' o 'nutricionista'.

       LAS NUTRICIONISTAS SE CARGARON EL 22/9/2026, de la planilla que mandó
       Martín Benítez ("Fotos y datos de nutricionistas para la web").

       QUÉ SE PUBLICA Y QUÉ NO
       La planilla trae nombre, apellido, registro profesional, CÉDULA,
       TELÉFONO, ciudad, fechas de contrato, vouchers entregados e Instagram.
       Acá entran únicamente NOMBRE e INSTAGRAM. La ciudad entró en su
       momento y se sacó el 24/9 a pedido de marketing.

       La cédula y el teléfono no entran a este archivo ni a ningún otro del
       proyecto, y no es una precaución de más: data.js se descarga entero
       con solo abrir el sitio. Publicar el documento de identidad de diez
       personas que firmaron un contrato con Vitalica sería un problema para
       ellas y para la empresa, y no habría forma de retirarlo una vez que
       Google lo indexe.

       El registro profesional tampoco está, aunque es un dato público que
       los propios nutricionistas muestran. Se dejó afuera porque nadie lo
       pidió; si marketing lo quiere, se agrega y suma credibilidad.

       LA CIUDAD SE SACO EL 24/9/2026
       El campo 'disciplina' -que se llama asi porque nacio para los atletas-
       llevaba la ciudad donde atiende cada nutricionista. Marketing pidio
       quitarla y queda vacia.

       El campo se deja en su lugar, vacio, y no se borra: el codigo que
       dibuja la lista ya sabe no mostrar nada cuando esta vacio, y si un dia
       la ciudad vuelve, vuelve escribiendola y nada mas.

       LAS FOTOS (actualizado el 1/10/2026)
       Paula mando dos carpetas de Drive, una por persona. Quedaron con foto
       los cuatro atletas y ocho de las diez nutricionistas. Siguen sin
       foto Diana Espinola y Jessica Sholan: sus carpetas en Drive
       estan creadas pero vacias. Hasta que lleguen muestran sus iniciales.
       La de Angie Ozorio llego el 2/10 y ya esta puesta.

       UN APELLIDO QUE ESTUVO MAL DOS SEMANAS
       Marcos Reinaldi figuraba como "Marcos Ramirez" desde la primera carga,
       el 17/9. La pista estaba en la misma linea desde el principio: su
       instagram es @marcosreinaldi. Un nombre y un usuario que no coinciden
       es una contradiccion escrita, no un detalle. Lo vio Facundo, no yo.

       En esa carpeta aparecio ademas MAISA GHANEM, que no esta en la lista
       de abajo. No se agrego: la carpeta esta vacia y no hay Instagram ni
       confirmacion de que sea nutricionista del programa. Preguntar antes
       de meterla.

       LAS FOTOS DE ATLETAS SON DE ACCION, NO RETRATOS
       Las cuatro son de competencia o entrenamiento, de cuerpo entero y con
       la cara chica dentro del cuadro. Para el avatar redondo hubo que
       recortar fuerte: en Ricardo y Marcos el recorte se amplia poco mas de
       dos veces, asi que se ven algo blandas de cerca. A 130px, que es el
       tamano real en la pagina, no se nota. Si alguna vez mandan retratos,
       conviene cambiarlas.

       LOS DE LA PLANILLA QUE NO ESTÁN ACÁ
       Diego Kemper, Andrea Labiste, Martín Benítez, Eduardo Kemper y Sergio
       Divano figuran en la misma hoja porque también repartieron vouchers,
       pero son gente de la casa, no nutricionistas. No van en una sección
       que le dice al visitante quién recomienda la marca desde afuera. */
    gente: [
      { nombre: 'Ricardo Martínez',        rol: 'embajador', foto: 'assets/img/embajadores/ricardo-martinez.jpg', disciplina: '', instagram: 'rmcoach15' },
      { nombre: 'Marcos Reinaldi',         rol: 'embajador', foto: 'assets/img/embajadores/marcos-reinaldi.jpg', disciplina: '', instagram: 'marcosreinaldi' },
      { nombre: 'Astrid Cáceres',          rol: 'embajador', foto: 'assets/img/embajadores/astrid-caceres.jpg', disciplina: '', instagram: 'astridcaceres_' },
      { nombre: 'Alexander De los Santos', rol: 'embajador', foto: 'assets/img/embajadores/alexander-de-los-santos.jpg', disciplina: '', instagram: 'entrenador_alexander_dls_track' },

      /* EL RECORTE, QUE ES LO UNICO DELICADO DE ESTA LISTA.
         Las originales son verticales, de cuerpo entero o tres cuartos, y el
         sitio usa avatares cuadrados de 700x700. Se recortaron centrando la
         cara al 42% de altura -un poco arriba del centro, que es como se ve
         bien un retrato dentro de un circulo-, con las coordenadas puestas a
         mano y revisadas mirando el resultado.

         El primer intento dejo las caras cerca del borde de abajo:
         en un avatar redondo se habrian cortado. Se midio donde caia la cara
         dentro de cada recorte, se despejo donde estaba en la foto original y
         se volvio a encuadrar. Vale la pena saberlo si algun dia entran
         fotos nuevas: el recorte al medio no sirve para retratos de cuerpo
         entero. */
      { nombre: 'Gabriela Azcona',  rol: 'nutricionista', foto: 'assets/img/embajadores/gabriela-azcona.jpg', disciplina: '', instagram: 'nutrigabi_azcona' },
      { nombre: 'Mara Román',       rol: 'nutricionista', foto: 'assets/img/embajadores/mara-roman.jpg',      disciplina: '', instagram: 'mknutricion_' },
      { nombre: 'Sol Figueredo',    rol: 'nutricionista', foto: 'assets/img/embajadores/sol-figueredo.jpg',   disciplina: '', instagram: 'sfnutricion_' },
      { nombre: 'Alana Dacak',      rol: 'nutricionista', foto: 'assets/img/embajadores/alana-dacak.jpg',     disciplina: '', instagram: 'alanadacak' },

      { nombre: 'Osvaldo Delvalle', rol: 'nutricionista', foto: 'assets/img/embajadores/osvaldo-delvalle.jpg', disciplina: '', instagram: 'osdelvalle.nutri' },
      { nombre: 'Fernanda Picco',   rol: 'nutricionista', foto: 'assets/img/embajadores/fernanda-picco.jpg', disciplina: '', instagram: 'nutricionpiccopy' },
      { nombre: 'Angie Ozorio',     rol: 'nutricionista', foto: 'assets/img/embajadores/angie-ozorio.jpg', disciplina: '', instagram: 'angieozoriob' },
      { nombre: 'Tamara Britez',    rol: 'nutricionista', foto: 'assets/img/embajadores/tamara-britez.jpg', disciplina: '', instagram: 'nutritaami' },
      { nombre: 'Diana Espínola',   rol: 'nutricionista', foto: '', disciplina: '', instagram: 'nutridires' },
      { nombre: 'Jessica Sholan',   rol: 'nutricionista', foto: '', disciplina: '', instagram: '' }
    ],

    /* Títulos de cada columna. Se editan acá y no en el JS. */
    columnas: {
      embajador:     { titulo: 'Atletas',        texto: 'Atletas y creadores que entrenan con la línea que traemos al país.' },
      nutricionista: {
        titulo: 'Nutricionistas',
        texto: 'Profesionales que acompañan y recomiendan la línea de Olimp.',
        /* Se muestra mientras la columna no tenga a nadie. Es texto y no un
           hueco a propósito: un espacio en blanco se lee como algo roto. */
        vacio: 'Estamos sumando nutricionistas al equipo. Pronto vas a verlos acá.'
      }
    }
  },

  /* CIENCIA REAL — los tres pilares de Olimp.
     Los textos y los tres íconos salen del brief de marketing (Drive: DIGITAL >
     PÁGINA WEB > "AJUSTES PÁGINA WEB.pptx"). Los íconos ya estaban sueltos en
     la raíz del proyecto sin que nadie supiera qué eran: son exactamente estos
     tres pilares. Están en assets/img/pilares/ en versión gris y blanca.

     SHIME® no es un eslogan: es un simulador del sistema digestivo humano.
     Si se edita ese texto, no se le quite el ® ni el dato de cuantos hay en
     el mundo, que es lo que lo hace verificable.

     CORREGIDO EL 17/9/2026: decía "uno de los 9 en el mundo" y "el único en
     Polonia". La presentación oficial de Olimp de 2025 (Business Presentation
     EN OSN Quality) dice textual: "the first artificial digestive system in
     Poland, and one out of thirty in the world". O sea treinta, no nueve, y
     primero, no único. */
  ciencia: {
    /* VIDEO VERTICAL DE LA PLANTA.
       ---------------------------------------------------------------------
       La pieza que mando Olimp es 1080x1920, hecha para Instagram. En el
       hero -una banda ancha- se perderia el 72% del cuadro: se veria una
       nuca y un brazo. Aca se muestra entera, con la forma que le
       corresponde, y al lado de los tres pilares que hablan justamente de
       como fabrican.

       EL ARCHIVO NO VIAJA EN LOS PAQUETES. Se sube una sola vez por cPanel a
       public_html/assets/video/.

       QUE ARCHIVO PONER
         .mp4 con H.264  ·  menos de 5 MB  ·  vertical 9:16  ·  sin sonido

       El de 98 MB que mandaron NO sirve: es un master de edicion. Se achica
       con HandBrake en dos minutos (preset Fast 720p30, calidad RF 28, sin
       pista de audio).

       'videoPoster' es la imagen que se ve mientras carga, si el video falla,
       si el visitante pidio reducir movimiento o si esta con datos
       limitados. Vacio = no se muestra nada hasta que cargue, que se ve peor.

       Vacio el video = la seccion queda como estaba, con los tres pilares
       a lo ancho. */
    video: 'assets/video/osn-35-anos.mp4',
    videoPoster: 'assets/img/olimp-laboratorio-web.jpg',

    eyebrow: 'Respaldo',
    titulo: 'Ciencia real. Estándares farmacéuticos europeos.',
    texto: 'Laboratorios Olimp es una empresa farmacéutica polaca con más de 35 años de experiencia produciendo suplementos dietéticos y nutrición deportiva de alta calidad. Sus productos cumplen los estándares de calidad europeos más estrictos.',
    pilares: [
      {
        icono: 'assets/img/pilares/frasco-gris.png',
        foto: 'assets/img/pilares/investigacion.jpg',
        titulo: 'Innovación y desarrollo',
        texto: 'Olimp dispone de su propio Centro de Investigación y Desarrollo, Olimp Labs, equipado con laboratorios modernos y un sistema digestivo artificial para validar científicamente cada fórmula.'
      },
      {
        icono: 'assets/img/pilares/made-in-europe-gris.png',
        foto: 'assets/img/pilares/produccion.jpg',
        titulo: 'Calidad certificada',
        texto: 'Producción farmacéutica bajo estrictos estándares europeos de pureza, seguridad y eficacia, con trazabilidad total en cada lote.'
      },
      {
        icono: 'assets/img/pilares/shime-gris.png',
        foto: 'assets/img/pilares/shime.jpg',
        titulo: 'Tecnología SHIME®',
        texto: 'Simulador del ecosistema microbiano del intestino humano. Es el primer sistema digestivo artificial de Polonia y uno de los treinta que existen en el mundo. Permite analizar con precisión científica los trastornos de la microbiota intestinal.'
      }
    ]
  },

  aliados: {
    titulo: 'Nuestros aliados comerciales',
    texto: 'Encontrá toda la línea OLIMP de Vitalica en las principales cadenas, farmacias, gimnasios y tiendas de suplementos del país.'
    // La lista está en VITALICA_TIENDAS (más abajo). Antes vivía acá y había
    // otra lista aparte con las mismas tiendas: se unificaron.
  }
};


/* --------------------------------------------------------------------------
   2) CATEGORÍAS DE OLIMP (tipo de producto). Se muestran como etiqueta en
   cada producto y se usan para mapear a las metas. NO son la navegación.
   -------------------------------------------------------------------------- */
const VITALICA_CATEGORIAS = [
  { id: 'construccion-muscular', nombre: 'Construcción Muscular' },
  { id: 'resistencia',           nombre: 'Resistencia' },
  { id: 'fuerza',                nombre: 'Fuerza' },
  { id: 'enfoque',               nombre: 'Enfoque' },
  { id: 'vitalidad',             nombre: 'Vitalidad' }
  /* Hubo una categoría 'sachets' durante unas horas el 8/10/2026, cuando los
     sobres eran productos aparte. Diego decidió que fueran una presentación
     más dentro de su producto, así que la categoría se fue con ellos: una
     categoría vacía en los filtros es peor que no tenerla. */
];


/* --------------------------------------------------------------------------
   3) METAS / OBJETIVOS (la navegación "¿Qué querés lograr?")
   Cada meta agrupa una o más categorías de Olimp.
   -------------------------------------------------------------------------- */
/* Las fotos salen de assets/img, donde habia 88 fotos de Olimp que el sitio
   NO usaba: sesiones de producto, atletas y gimnasio, de 10 a 20 MB cada una.
   Se eligieron con herramientas/hoja-de-contactos-fotos.ps1, que arma una
   hoja con todas las miniaturas numeradas para poder mirarlas de una vez.
   Las cuatro estan reescaladas a 900 px de ancho. */
const VITALICA_METAS = [
  {
    id: 'deporte-resistencia',
    nombre: 'Deporte de resistencia',   // nombre corto (filtros, footer, breadcrumb)
    accion: 'Aumentar la Resistencia',  // etiqueta de acción (tarjetas del home)
    descripcion: 'Energía, hidratación y resistencia para entrenamientos largos.',
    categorias: ['resistencia'],
    foto: 'assets/img/metas/resistencia.jpg'
  },
  {
    id: 'fuerza',
    nombre: 'Fuerza',
    accion: 'Incrementar la Fuerza',
    descripcion: 'Creatina y pre-entrenos para potencia y rendimiento.',
    categorias: ['fuerza', 'enfoque'],
    foto: 'assets/img/metas/fuerza.jpg'
  },
  {
    id: 'recuperacion',
    nombre: 'Recuperación',
    accion: 'Recuperación más rápida',
    descripcion: 'Proteínas e hidratación para recuperarte mejor.',
    categorias: ['construccion-muscular', 'resistencia'],
    foto: 'assets/img/metas/recuperacion.jpg'
  },
  {
    id: 'salud',
    nombre: 'Salud',
    accion: 'Mejorar la Salud',
    descripcion: 'Vitaminas, omega 3 y soporte articular para tu día a día.',
    categorias: ['vitalidad'],
    foto: 'assets/img/metas/salud.jpg'
  }
];


/* --------------------------------------------------------------------------
   4) SLIDES DEL HERO (carrusel del home).
   -------------------------------------------------------------------------- */
const VITALICA_HERO = [
  // "modo" controla cómo se usa la imagen del slide:
  //   'banner'   → la imagen cubre TODO el rectángulo, con velo oscuro para
  //                que se lea el texto. Es el modo bueno para fotos de campaña.
  //   'producto' → el envase recortado flota a la derecha sobre el degradado.
  //                Solo funciona con packshots de colores vivos; con la línea
  //                negra de Olimp queda pobre.
  //
  // Poné acá fotos de campaña (gente entrenando, ambiente de gimnasio).
  // Si por ahora tenés una sola, copiá el mismo archivo con los 3 nombres.
  {
    // Texto tomado literal del brief de marketing (Drive: DIGITAL > PÁGINA WEB
    // > "AJUSTES PÁGINA WEB.pptx"). No improvisar acá: es el mensaje aprobado
    // de la marca.
    modo: 'banner',
    eyebrow: 'Sin Atajos',
    titulo: 'El progreso no se promete.<br>Se construye.',
    texto: 'En un mercado lleno de resultados rápidos, Vitalica llega para acompañar a quienes respetan el proceso. <strong>Representantes exclusivos de OLIMP Sport Nutrition en Paraguay.</strong>',
    imagen: 'assets/img/hero/portada-1.jpg',
    cta1: { texto: 'Conocer productos', href: 'productos.html' },
    cta2: { texto: 'Conocé Olimp', href: 'sobre.html' }
  },
  {
    modo: 'banner',
    eyebrow: 'Performance de alto nivel',
    titulo: 'Más potencia<br>en cada serie.',
    texto: 'Creatina y pre-entrenos para entrenar al máximo. Energía, foco y fuerza cuando más lo necesitás.',
    imagen: 'assets/img/hero/portada-2.jpg',
    /* FOTO CAMBIADA EL 17/9/2026. La anterior era un fisicoculturista y
       marketing pidió sacarlo: los productos no son para esa persona.
       Esta es de gimnasio funcional, con la creatina en cuadro.

       El `foco` existe porque en esta foto la cara está al 63% del ancho y
       el valor general del CSS (78%) dejaba el recorte en el hombro: en
       celular se veía un torso y no una persona entrenando. */
    foco: "50% 40%",
    cta1: { texto: 'Ver productos', href: 'productos.html' },
    cta2: { texto: 'Guía de uso', href: 'guia.html' }
  },
  {
    modo: 'banner',
    eyebrow: 'Calidad europea',
    titulo: '+35 años de<br>ciencia deportiva.',
    texto: 'Olimp fabrica en Polonia con estándares europeos. Productos originales, con respaldo y resultados.',
    imagen: 'assets/img/hero/portada-3.jpg',

    /* VIDEO DE FONDO de esta diapositiva.
       ---------------------------------------------------------------------
       'imagen' sigue siendo obligatoria: es el poster del video. Se ve
       mientras carga, si el video falla, si el visitante pidio reducir
       movimiento o si esta con datos limitados. La portada nunca queda
       vacia esperando megabytes.

       EL ARCHIVO NO VIAJA EN LOS PAQUETES. Se sube una sola vez por cPanel
       a public_html/assets/video/. Meter varios MB de video en cada
       despliegue seria absurdo: no cambia nunca y haria lento cada envio.

       QUE ARCHIVO PONER
         .mp4 con H.264, que es el unico que reproducen todos
         menos de 5 MB   (mas que eso se nota en el celular)
         horizontal 16:9 (el hero es una banda ancha)
         sin sonido      (igual se reproduce en silencio)

       Vacio = no hay video y la diapositiva funciona como siempre. */
    video: '',
    cta1: { texto: 'Conocé Olimp', href: 'sobre.html' },
    cta2: { texto: 'Ver productos', href: 'productos.html' }
  }
];


/* --------------------------------------------------------------------------
   5) PRODUCTOS (10 de Olimp)
   Campos de marketing (para la página de producto, estilo BPN):
     bandaBeneficio → titular corto de beneficio
     beneficios[]   → { icono, titulo, texto }  (3 por producto)
     ingredientes[] → { nombre, texto }
   -------------------------------------------------------------------------- */
const VITALICA_PRODUCTOS = [
  {
    id: 'whey-protein-complex',
    nombre: 'Whey Protein Complex 100%',
    categoria: 'construccion-muscular',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/whey-protein-complex.webp',
    rating: 4.8, reviews: 124, tags: ['Lanzamiento'], destacado: true,
    resumen: 'Proteína de suero premium (WPI + WPC), filtrada en frío (CFM) para absorción rápida y recuperación muscular óptima.',
    descripcion: 'Whey Protein Complex 100% combina aislado y concentrado de suero filtrados en frío mediante tecnología CFM, preservando las fracciones proteicas y reduciendo grasa y lactosa. Su perfil completo de aminoácidos y su rápida absorción la hacen ideal para después de entrenar, cuando el músculo más necesita reconstruirse.',
    modoDeUso: 'Mezclá 1 medida (~30 g) con 250–300 ml de agua o leche. 1 a 2 porciones por día, idealmente una después de entrenar.',
    bandaBeneficio: 'Proteína de suero premium · filtrada en frío (CFM) · recuperación rápida',
    beneficios: [
      { icono: 'pesa',   titulo: 'Recuperación muscular', texto: 'Aporta los aminoácidos que el músculo necesita para repararse después de entrenar.' },
      { icono: 'rayo',   titulo: 'Absorción rápida',      texto: 'El filtrado en frío CFM conserva las fracciones proteicas para una asimilación veloz.' },
      { icono: 'escudo', titulo: 'Más limpia',            texto: 'Más proteína por porción, con menos grasa y lactosa que un concentrado común.' }
    ],
    ingredientes: [
      { nombre: 'WPI + WPC',        texto: 'Mezcla de aislado y concentrado de suero para calidad y rendimiento.' },
      { nombre: 'Tecnología CFM',   texto: 'Filtrado en frío que preserva las proteínas y minimiza su desnaturalización.' }
    ]
  },
  {
    id: 'creatine-monohydrate',
    nombre: 'Creatine Monohydrate',
    categoria: 'fuerza',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/creatine-monohydrate.webp',
    rating: 4.9, reviews: 210, tags: [], destacado: true,
    resumen: 'Creatina monohidrato micronizada 200 Mesh: solubilidad inmediata y máxima absorción, sin molestias estomacales.',
    descripcion: 'El suplemento más estudiado del deporte, en su forma más pura. La micronización 200 Mesh mejora la solubilidad y la tolerancia digestiva. Tomada a diario, ayuda a aumentar la fuerza, la potencia y el rendimiento en entrenamientos de alta intensidad.',
    modoDeUso: '3 a 5 g por día, todos los días, con agua o tu bebida habitual. La clave es la constancia.',
    bandaBeneficio: 'Creatina micronizada 200 Mesh · el suplemento más estudiado del deporte',
    beneficios: [
      { icono: 'rayo',   titulo: 'Más fuerza y potencia', texto: 'Ayuda a producir energía en los esfuerzos cortos e intensos.' },
      { icono: 'pesa',   titulo: 'Mejor rendimiento',     texto: 'Apoya más repeticiones y series de alta intensidad.' },
      { icono: 'escudo', titulo: 'Máxima absorción',      texto: 'La micronización 200 Mesh mejora la solubilidad y la tolerancia digestiva.' }
    ],
    ingredientes: [
      { nombre: 'Creatina monohidrato', texto: 'La forma más pura y respaldada por la ciencia.' }
    ]
  },
  {
    id: 'redweiler',
    nombre: 'Redweiler',
    categoria: 'fuerza',
    categoriasExtra: ['enfoque'],
    precio: null,
    imagen: 'assets/img/products/redweiler.webp',
    rating: 4.7, reviews: 98, tags: ['Nuevo'], destacado: true,
    resumen: 'Pre-entreno de alta intensidad con beta-alanina, creatina y citrulina para potencia y bombeo muscular.',
    descripcion: 'Redweiler es un pre-entreno de fórmula completa pensado para sesiones exigentes: combina beta-alanina, creatina, citrulina y cafeína para más energía, foco y un bombeo muscular notable. Para quienes entrenan en serio y quieren dar un paso más.',
    modoDeUso: '1 medida en 200 ml de agua, 20–30 min antes de entrenar. No superar 1 porción por día y evitar cerca de dormir.',
    bandaBeneficio: 'Pre-entreno de alta intensidad · energía, foco y bombeo',
    beneficios: [
      { icono: 'rayo',  titulo: 'Energía explosiva', texto: 'Cafeína y activos para entrenar a la máxima intensidad.' },
      { icono: 'gota',  titulo: 'Bombeo muscular',   texto: 'Citrulina para más flujo sanguíneo y congestión.' },
      { icono: 'diana', titulo: 'Resistencia',       texto: 'Beta-alanina y creatina para sostener el esfuerzo.' }
    ],
    ingredientes: [
      { nombre: 'Beta-alanina', texto: 'Retrasa la aparición de la fatiga muscular.' },
      { nombre: 'Citrulina',    texto: 'Favorece el bombeo y el flujo sanguíneo.' },
      { nombre: 'Cafeína',      texto: 'Energía y foco para el entrenamiento.' }
    ]
  },
  {
    id: 'knockout-2',
    nombre: 'Knockout 2.0',
    categoria: 'enfoque',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/knockout-2.webp',
    rating: 4.6, reviews: 64, tags: [], destacado: true,
    resumen: 'Pre-entreno con cafeína y pimienta de cayena para foco mental agudo y termogénesis.',
    descripcion: 'Knockout 2.0 está formulado para el foco: cafeína y extracto de pimienta de cayena para energía mental sostenida y un efecto termogénico. Ideal para entrenamientos donde la concentración hace la diferencia.',
    modoDeUso: '1 medida en 200 ml de agua, 15–30 min antes de entrenar. Empezá con media porción para evaluar tolerancia.',
    bandaBeneficio: 'Pre-entreno con foco mental · cafeína + pimienta de cayena',
    beneficios: [
      { icono: 'cerebro', titulo: 'Foco mental',     texto: 'Concentración aguda para tus entrenamientos más exigentes.' },
      { icono: 'rayo',    titulo: 'Energía sostenida', texto: 'Cafeína para empuje sin caídas bruscas.' },
      { icono: 'hoja',    titulo: 'Termogénesis',     texto: 'Pimienta de cayena que suma efecto termogénico.' }
    ],
    ingredientes: [
      { nombre: 'Cafeína',            texto: 'Energía y concentración.' },
      { nombre: 'Pimienta de cayena', texto: 'Aporta efecto termogénico.' }
    ]
  },
  {
    id: 'beta-alanina-xplode',
    nombre: 'Beta Alanina Xplode',
    categoria: 'resistencia',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/beta-alanina-xplode.webp',
    rating: 4.5, reviews: 41, tags: [], destacado: false,
    resumen: 'L-histidina + Vitamina B6: eleva la carnosina muscular y retrasa la aparición de la fatiga.',
    descripcion: 'La beta-alanina aumenta los niveles de carnosina en el músculo, ayudando a amortiguar la acidez del esfuerzo y a retrasar la fatiga. Sumada a L-histidina y Vitamina B6, es una aliada para series largas y entrenamientos de resistencia.',
    modoDeUso: '3 a 4 g por día. Es normal una leve sensación de hormigueo (inofensiva). Funciona por acumulación: tomala todos los días.',
    bandaBeneficio: 'Más carnosina muscular · menos fatiga en series largas',
    beneficios: [
      { icono: 'escudo', titulo: 'Retrasa la fatiga', texto: 'Amortigua la acidez del músculo durante el esfuerzo.' },
      { icono: 'pesa',   titulo: 'Series más largas', texto: 'Ideal para entrenamientos de resistencia y alto volumen.' },
      { icono: 'hoja',   titulo: 'Con Vitamina B6',   texto: 'Suma L-histidina y B6 para potenciar el efecto.' }
    ],
    ingredientes: [
      { nombre: 'Beta-alanina',      texto: 'Eleva la carnosina muscular.' },
      { nombre: 'L-histidina + B6',  texto: 'Apoyan la síntesis de carnosina.' }
    ]
  },
  /* PURE WHEY ISOLATE 95  ·  cargado el 8/10/2026
     ------------------------------------------------------------------------
     Primero de los productos que estaban en Odoo y no en la web. Los datos
     salen del ERP (precio público y códigos de barra de las tres variantes);
     la foto y la tabla nutricional, de la carpeta ISOLATE 95 del Drive de
     marketing.

     Va en 'construccion-muscular' junto al Whey Protein Complex, y no en una
     categoría propia: para quien compra son la misma decisión —qué proteína
     llevo— y separarlas obligaría a buscar en dos lados. La diferencia entre
     las dos la explica el resumen: isolada, 30 g de proteína y casi sin
     carbohidratos ni grasa. */
  {
    id: 'pure-whey-isolate-95',
    nombre: 'Pure Whey Isolate 95',
    categoria: 'construccion-muscular',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/pure-whey-isolate-95.webp',
    rating: 4.9, reviews: 0, tags: ['Nuevo'], destacado: true,
    resumen: 'Aislado de suero al 95%: 30 g de proteína por porción, con menos de 0,5 g de carbohidratos y de grasa.',
    descripcion: 'Pure Whey Isolate 95 es aislado puro de suero, sin concentrado. El proceso de filtrado deja 30 g de proteína por porción de 35 g y reduce los carbohidratos y la grasa a menos de medio gramo, además de bajar la lactosa casi a cero. Es la opción para quien cuida las calorías al detalle o le cae pesada una proteína común.',
    modoDeUso: 'Mezclá 1 medida (35 g) con 115–150 ml de agua. 1 a 2 porciones por día, una de ellas después de entrenar.',
    bandaBeneficio: 'Aislado de suero 95% · 30 g de proteína · casi sin carbohidratos ni grasa',
    beneficios: [
      { icono: 'pesa',   titulo: '30 g de proteína',  texto: 'Por porción de 35 g: casi todo lo que entra al vaso es proteína.' },
      { icono: 'rayo',   titulo: 'Sin peso de más',   texto: 'Menos de 0,5 g de carbohidratos y menos de 0,5 g de grasa por porción.' },
      { icono: 'escudo', titulo: 'Baja en lactosa',   texto: 'El aislado deja la lactosa al mínimo: cae liviana.' }
    ],
    ingredientes: [
      { nombre: 'Aislado de suero (WPI)', texto: 'Proteína de suero filtrada hasta el 95%, sin concentrado.' },
      { nombre: 'Vitaminas A, D y E',     texto: 'La fórmula las suma a la mezcla.' }
    ]
  },
  /* LOS CINCO QUE SIGUEN se cargaron el 8/10/2026, junto con el Pure Whey
     Isolate 95. Todos estaban vendiéndose en Odoo y no estaban en la web.
     Precio público y códigos de barra salen del ERP; fotos y etiquetas, de
     las carpetas por producto del Drive de marketing.

     Reviews en 0 a propósito: no hay ninguna todavía y poner un número
     inventado al lado de cinco estrellas es mentirle al que compra. */
  {
    id: 'amino-eaa-xplode',
    nombre: 'Amino EAA Xplode',
    categoria: 'construccion-muscular',
    categoriasExtra: ['resistencia'],
    precio: null,
    imagen: 'assets/img/products/amino-eaa-xplode.webp',
    rating: 4.7, reviews: 0, tags: ['Nuevo'], destacado: true,
    resumen: 'Los nueve aminoácidos esenciales en polvo: 8.430 mg por porción, con 2.125 mg de leucina.',
    descripcion: 'Amino EAA Xplode aporta los nueve aminoácidos esenciales —los que el cuerpo no sabe fabricar y tiene que recibir sí o sí de afuera—, con la matriz de BCAA adentro. Se toma durante o después de entrenar, se disuelve rápido y suma niacina y vitamina B6, que ayudan a reducir el cansancio.',
    modoDeUso: 'Disolvé 1 porción (12 g, medida y media) en 150 ml de agua fría y tomalo enseguida. Durante o inmediatamente después del entrenamiento.',
    bandaBeneficio: '9 aminoácidos esenciales · 8.430 mg por porción · 43 porciones',
    beneficios: [
      { icono: 'pesa',   titulo: 'Los nueve esenciales', texto: 'El cuerpo no los fabrica: o entran con la comida, o no entran.' },
      { icono: 'rayo',   titulo: 'Durante el entrenamiento', texto: 'Se disuelve rápido y se toma mientras entrenás.' },
      { icono: 'escudo', titulo: 'Menos cansancio',       texto: 'Niacina y vitamina B6 contribuyen a reducir la fatiga.' }
    ],
    ingredientes: [
      { nombre: 'EAA Mtrx (6.360 mg)', texto: 'Matriz de aminoácidos esenciales, con leucina a la cabeza.' },
      { nombre: 'Niacina y vitamina B6', texto: 'Apoyan el metabolismo energético.' }
    ]
  },
  {
    id: 'veggie-protein-complex',
    nombre: 'Veggie Protein Complex',
    categoria: 'construccion-muscular',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/veggie-protein-complex.webp',
    rating: 4.6, reviews: 0, tags: ['Nuevo'], destacado: false,
    resumen: 'Proteína 100% vegetal de arveja, calabaza y arroz: 20 g por porción, sin lácteos.',
    descripcion: 'Veggie Protein Complex combina proteína de arveja, semilla de calabaza y arroz para armar un perfil de aminoácidos completo sin ningún ingrediente de origen animal. Aporta 20 g de proteína por porción y suma xilitol y fibra de achicoria. Es la opción para quien es vegano, vegetariano o simplemente no tolera bien los lácteos.',
    modoDeUso: 'Disolvé 1 porción (28 g) en 200–300 ml de agua, según qué tan intenso lo quieras. 1 a 2 porciones por día.',
    bandaBeneficio: 'Proteína 100% vegetal · arveja, calabaza y arroz · 20 g por porción',
    beneficios: [
      { icono: 'hoja',   titulo: '100% vegetal',     texto: 'Sin lácteos, sin huevo, sin nada de origen animal.' },
      { icono: 'pesa',   titulo: '20 g de proteína', texto: 'Por porción de 28 g, con perfil completo de aminoácidos.' },
      { icono: 'escudo', titulo: 'Tres fuentes',     texto: 'Arveja, calabaza y arroz se complementan entre sí.' }
    ],
    ingredientes: [
      { nombre: 'Arveja, calabaza y arroz', texto: 'Tres proteínas vegetales que juntas cubren todos los aminoácidos.' },
      { nombre: 'Fibra de achicoria',       texto: 'Fructooligosacáridos que suman fibra a la porción.' }
    ]
  },
  {
    id: 'flex-xplode',
    nombre: 'Flex Xplode',
    categoria: 'vitalidad',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/flex-xplode.webp',
    rating: 4.7, reviews: 0, tags: ['Nuevo'], destacado: false,
    /* Reescrito el 8/10/2026 con la ficha técnica de Martín. Lo anterior lo
       había sacado del frente del envase, que destaca el MSM; el producto
       son 10.000 mg de colágeno tipo I por servicio, y el MSM son 750 mg. */
    resumen: '10.000 mg de colágeno tipo I por servicio, con vitamina C, glucosamina, condroitina y boswellia.',
    descripcion: 'Flex Xplode está construido sobre 10.000 mg de hidrolizado de colágeno tipo I por servicio, que es la dosis con la que trabajan los estudios de tejido conectivo. Lo acompañan vitamina C —imprescindible para que el cuerpo fabrique su propio colágeno—, colágeno tipo II, MSM, glucosamina, condroitina, ácido hialurónico, boswellia, calcio, magnesio y vitamina D3. Para quien entrena fuerte y hace años, que es donde la articulación acumula.',
    modoDeUso: '2 medidas (14,4 g) en 200 ml de agua, una vez por día. Si entrenás, tomalo una hora antes: es el momento que usan los estudios, cuando aumenta el riego sanguíneo al tendón y al ligamento.',
    bandaBeneficio: '10.000 mg de colágeno tipo I · con vitamina C · 10 activos en una toma',
    beneficios: [
      { icono: 'escudo',  titulo: 'Colágeno en serio',   texto: '10.000 mg por servicio, no una pizca para poder nombrarlo en la etiqueta.' },
      { icono: 'hoja',    titulo: 'Con vitamina C',      texto: 'Es el cofactor que el cuerpo necesita para armar colágeno propio. Sin ella, rinde menos.' },
      { icono: 'balanza', titulo: 'Una hora antes',      texto: 'Tomado antes de entrenar aprovecha el momento de mayor riego al tendón.' }
    ],
    ingredientes: [
      { nombre: 'Colágeno tipo I hidrolizado', texto: '10.000 mg por servicio, el 69% de la fórmula.' },
      { nombre: 'Vitamina C (PureWay-C)',      texto: '108 mg, microencapsulada, cofactor de la síntesis de colágeno.' }
    ]
  },
  {
    id: 'l-glutamine',
    nombre: 'L-Glutamine Powder',
    categoria: 'construccion-muscular',
    categoriasExtra: ['vitalidad'],
    precio: null,
    imagen: 'assets/img/products/l-glutamine.webp',
    rating: 4.7, reviews: 0, tags: ['Nuevo'], destacado: false,
    resumen: 'L-glutamina micronizada pura: 60 porciones, sin sabor, para sumar a cualquier batido.',
    descripcion: 'La glutamina es el aminoácido más abundante del músculo y el que más cae cuando el entrenamiento es duro o largo. Esta es L-glutamina micronizada pura, sin sabor ni agregados, para mezclar con agua o sumar al batido de proteína sin cambiarle el gusto.',
    /* Corregido el 8/10/2026 contra la etiqueta del envase. Yo había puesto
       "1 porción por día" de memoria; el pote dice 4 g (1½ medidas) en 100 ml
       de agua, 2 a 3 veces por día, y nombra los tres momentos. En dosis, lo
       que manda es la etiqueta, no lo que uno recuerda. */
    modoDeUso: '4 g (1½ medidas) en 100 ml de agua, 2 a 3 veces por día: antes del desayuno, después de entrenar y antes de dormir.',
    bandaBeneficio: 'L-glutamina micronizada · 60 porciones · sin sabor',
    beneficios: [
      { icono: 'escudo', titulo: 'Recuperación',  texto: 'El aminoácido más abundante del músculo, y el que más se consume al entrenar.' },
      { icono: 'rayo',   titulo: 'Micronizada',   texto: 'Se disuelve sin grumos en agua fría.' },
      { icono: 'hoja',   titulo: 'Sin sabor',     texto: 'No le cambia el gusto a nada: se suma a lo que ya tomás.' }
    ],
    ingredientes: [
      { nombre: 'L-glutamina', texto: 'Pura y micronizada, sin saborizantes ni edulcorantes.' }
    ]
  },
  {
    id: 'collagen',
    nombre: 'Collagen',
    categoria: 'vitalidad',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/collagen.webp',
    rating: 4.6, reviews: 0, tags: ['Nuevo'], destacado: false,
    resumen: 'Colágeno marino 5.000 mg con 10 mg de ácido hialurónico y vitamina C, en polvo saborizado.',
    descripcion: 'Collagen de Olimp Labs aporta 5.000 mg de colágeno de pescado por porción, con 10 mg de ácido hialurónico y vitamina C, que el cuerpo necesita para producir su propio colágeno. Viene saborizado y se toma como una bebida, no como una cápsula más.',
    modoDeUso: 'Disolvé 1 porción en 200–250 ml de agua, una vez por día.',
    bandaBeneficio: 'Colágeno marino 5.000 mg · ácido hialurónico · con vitamina C',
    beneficios: [
      { icono: 'hoja',    titulo: 'Colágeno marino',   texto: '5.000 mg por porción, de pescado.' },
      { icono: 'gota',    titulo: 'Ácido hialurónico', texto: '10 mg en la misma porción.' },
      { icono: 'escudo',  titulo: 'Con vitamina C',    texto: 'El cuerpo la necesita para fabricar su propio colágeno.' }
    ],
    ingredientes: [
      { nombre: 'Colágeno de pescado', texto: '5.000 mg por porción.' },
      { nombre: 'Ácido hialurónico',   texto: '10 mg, en la misma toma.' }
    ]
  },
  {
    id: 'iso-plus-powder',
    nombre: 'Iso Plus Powder',
    categoria: 'resistencia',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/iso-plus-powder.webp',
    rating: 4.6, reviews: 58, tags: [], destacado: true,
    resumen: 'Bebida isotónica con electrolitos, vitaminas y L-carnitina para reponer energía e hidratación.',
    descripcion: 'Iso Plus repone líquidos, sales minerales y energía durante y después del esfuerzo. Con electrolitos, vitaminas y L-carnitina, ayuda a mantener la hidratación y el rendimiento en entrenamientos largos o días de calor.',
    modoDeUso: 'Disolvé 1 medida en 500 ml de agua. Tomá durante o después del entrenamiento.',
    bandaBeneficio: 'Isotónico con electrolitos · hidratación y energía',
    beneficios: [
      { icono: 'gota',  titulo: 'Hidratación', texto: 'Repone líquidos y sales minerales perdidos al entrenar.' },
      { icono: 'rayo',  titulo: 'Energía',     texto: 'Carbohidratos para sostener el rendimiento.' },
      { icono: 'hoja',  titulo: 'Con L-carnitina', texto: 'Suma vitaminas y L-carnitina a la fórmula.' }
    ],
    ingredientes: [
      { nombre: 'Electrolitos', texto: 'Sodio, potasio y magnesio para la hidratación.' },
      { nombre: 'L-carnitina',  texto: 'Apoya el metabolismo energético.' }
    ]
  },
  {
    id: 'vitamin-multiple-sport',
    nombre: 'Vita-min Multiple Sport',
    categoria: 'vitalidad',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/vitamin-multiple-sport.webp',
    rating: 4.7, reviews: 89, tags: [], destacado: false,
    resumen: 'Complejo de vitaminas y minerales Albion de alta absorción para un estilo de vida activo.',
    descripcion: 'Un multivitamínico pensado para personas activas: vitaminas y minerales en formas Albion de alta absorción, que ayudan a cubrir los requerimientos extra que impone el entrenamiento. Soporte diario para tu energía y tu sistema inmune.',
    modoDeUso: '1 cápsula por día, con una comida principal.',
    bandaBeneficio: 'Vitaminas y minerales Albion · alta absorción',
    beneficios: [
      { icono: 'escudo',  titulo: 'Cubre tus requerimientos', texto: 'Pensado para los extra que exige el entrenamiento.' },
      { icono: 'corazon', titulo: 'Energía y defensas',       texto: 'Apoya tu energía diaria y tu sistema inmune.' },
      { icono: 'hoja',    titulo: 'Alta absorción',           texto: 'Minerales en formas Albion mejor asimiladas.' }
    ],
    ingredientes: [
      { nombre: 'Minerales Albion',    texto: 'Formas queladas de alta biodisponibilidad.' },
      { nombre: 'Complejo vitamínico', texto: 'Vitaminas esenciales para personas activas.' }
    ]
  },
  {
    id: 'vitamin-multiple-sport-40',
    nombre: 'Vita-min Multiple Sport 40+',
    categoria: 'vitalidad',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/vitamin-multiple-sport-40.webp',
    rating: 4.8, reviews: 52, tags: ['Nuevo'], destacado: false,
    resumen: 'Multivitamínico +40 con Saw Palmetto y Ashwagandha KSM-66 para soporte hormonal y vitalidad.',
    descripcion: 'Formulado para quienes pasan los 40 y siguen entrenando: suma Saw Palmetto y Ashwagandha KSM-66 al complejo de vitaminas y minerales, apoyando el equilibrio hormonal, la energía y la recuperación en esta etapa.',
    modoDeUso: '1 cápsula por día, con una comida principal.',
    bandaBeneficio: 'Multivitamínico +40 · con Saw Palmetto y Ashwagandha KSM-66',
    beneficios: [
      { icono: 'balanza', titulo: 'Soporte +40',        texto: 'Formulado para quienes pasan los 40 y siguen entrenando.' },
      { icono: 'hoja',    titulo: 'Equilibrio hormonal', texto: 'Saw Palmetto y Ashwagandha KSM-66 como apoyo.' },
      { icono: 'rayo',    titulo: 'Energía',             texto: 'Ayuda en la energía y la recuperación de esta etapa.' }
    ],
    ingredientes: [
      { nombre: 'Ashwagandha KSM-66', texto: 'Adaptógeno que apoya el manejo del estrés.' },
      { nombre: 'Saw Palmetto',       texto: 'Soporte para la salud masculina.' }
    ]
  },
  {
    id: 'gold-omega-3-sport',
    nombre: 'Gold Omega 3 Sport',
    categoria: 'vitalidad',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/gold-omega-3-sport.webp',
    rating: 4.8, reviews: 76, tags: [], destacado: true,
    resumen: 'Aceite de pescado concentrado, rico en EPA y DHA para salud cardiovascular y cerebral.',
    descripcion: 'Ácidos grasos omega 3 de alta concentración (EPA y DHA) a partir de aceite de pescado purificado. Apoyan la salud cardiovascular, la función cerebral y el manejo de la inflamación propia del entrenamiento intenso.',
    modoDeUso: '1 a 2 cápsulas por día, con las comidas.',
    bandaBeneficio: 'Omega 3 concentrado · rico en EPA y DHA',
    beneficios: [
      { icono: 'corazon', titulo: 'Salud cardiovascular', texto: 'EPA y DHA que apoyan el corazón.' },
      { icono: 'cerebro', titulo: 'Función cerebral',     texto: 'Ácidos grasos esenciales para el cerebro.' },
      { icono: 'escudo',  titulo: 'Antiinflamatorio',     texto: 'Ayuda con la inflamación del entrenamiento intenso.' }
    ],
    ingredientes: [
      { nombre: 'EPA y DHA',                  texto: 'Omega 3 de alta concentración.' },
      { nombre: 'Aceite de pescado purificado', texto: 'Fuente limpia y concentrada.' }
    ]
  },
  {
    id: 'arthroblock-forte',
    nombre: 'Arthroblock Forte',
    categoria: 'vitalidad',
    categoriasExtra: [],
    precio: null,
    imagen: 'assets/img/products/arthroblock-forte.webp',
    rating: 4.6, reviews: 33, tags: [], destacado: false,
    resumen: 'Fórmula de 7 activos con condroitina y ácido hialurónico para el refuerzo de las articulaciones.',
    descripcion: 'Arthroblock Forte combina 7 ingredientes activos —entre ellos condroitina y ácido hialurónico— para cuidar y reforzar las articulaciones sometidas a carga. Pensado para uso sostenido en quienes entrenan fuerte y quieren proteger sus movimientos.',
    modoDeUso: 'Seguí la dosis indicada en el envase, junto a una comida. Pensado para uso sostenido en el tiempo.',
    bandaBeneficio: '7 activos articulares · con condroitina y ácido hialurónico',
    beneficios: [
      { icono: 'hueso',  titulo: 'Refuerzo articular', texto: 'Cuida las articulaciones sometidas a carga.' },
      { icono: 'escudo', titulo: '7 activos',          texto: 'Fórmula completa para el cuidado de tus movimientos.' },
      { icono: 'diana',  titulo: 'Uso sostenido',      texto: 'Pensado para quienes entrenan fuerte a largo plazo.' }
    ],
    ingredientes: [
      { nombre: 'Condroitina',       texto: 'Componente del cartílago articular.' },
      { nombre: 'Ácido hialurónico', texto: 'Apoya la lubricación de las articulaciones.' }
    ]
  }
];


/* --------------------------------------------------------------------------
   6) GUÍAS DE USO (la sección "Guía de uso de productos", ex "Blog")
   El contenido completo de cada guía vive en su propio archivo .html.
   -------------------------------------------------------------------------- */
const VITALICA_ARTICULOS = [
  {
    id: 'creatina',
    titulo: 'Creatina: cómo tomarla y por qué funciona (sin mitos)',
    tema: 'Fuerza',
    resumen: 'Qué dice la ciencia sobre la creatina, la dosis correcta y los mitos más comunes que conviene dejar atrás.',
    archivo: 'guia-creatina.html',
    fecha: '2026-05-20', leeMin: 5, acento: 'naranja',
    foto: 'assets/img/guias/creatina.jpg'
  },
  {
    id: 'proteina-suero',
    titulo: 'Proteína de suero: cuándo, cuánto y para qué',
    tema: 'Recuperación',
    resumen: 'Timing, cantidad y para quién tiene sentido la proteína en polvo. Lo esencial, sin vueltas.',
    archivo: 'guia-proteina-suero.html',
    fecha: '2026-05-12', leeMin: 6, acento: 'navy',
    foto: 'assets/img/guias/proteina-suero.jpg'
  },
  {
    id: 'pre-entrenos',
    titulo: 'Pre-entrenos: beta-alanina, citrulina y cafeína explicados',
    tema: 'Deporte de resistencia',
    resumen: 'Qué hace cada ingrediente de tu pre-entreno y cómo usarlo bien, sin pasarte de la raya.',
    archivo: 'guia-pre-entrenos.html',
    fecha: '2026-04-30', leeMin: 7, acento: 'mixto',
    foto: 'assets/img/guias/pre-entrenos.jpg'
  }
];


/* --------------------------------------------------------------------------
   7) TIENDAS — dónde se consigue Vitalica / Olimp (página Contacto)
   ⚠️ Direcciones PLACEHOLDER: reemplazá por las reales.
   -------------------------------------------------------------------------- */
/* --------------------------------------------------------------------------
   POP-UPS DE CAMPAÑA
   --------------------------------------------------------------------------
   Avisos que aparecen sobre la página para comunicar promociones, beneficios,
   lanzamientos o campañas puntuales.

   CÓMO USARLO
   -----------
   • Para prender uno: poné activo: true. Para apagarlo: activo: false.
     No hace falta borrarlo — apagado no molesta y queda listo para reusar.
   • Para una campaña nueva: copiá un bloque entero y cambiale el 'id'.

   EL 'id' ES IMPORTANTE
   ---------------------
   Cuando alguien cierra un pop-up, el navegador se acuerda de ese id y no se
   lo vuelve a mostrar por 'repetirDias'. Si editás el texto de una campaña que
   ya salió y querés que la vuelvan a ver, CAMBIÁ EL ID (por ejemplo de
   'promo-junio' a 'promo-junio-b'). Si dejás el mismo id, los que ya lo
   cerraron no lo van a ver de nuevo.

   REGLAS
   ------
   paginas     Lista de archivos donde aparece. Vacío [] = en todas.
               Ejemplo: ['index.html', 'productos.html']
   segundos    Cuánto espera antes de aparecer. 0 = al instante.
               Menos de 3 suele sentirse invasivo.
   repetirDias Días que espera para volver a mostrarlo a quien lo cerró.
               0 = se lo muestra en cada visita (usar con cuidado).
   soloUnaVez  true = una sola vez por persona, para siempre. Sirve para
               lanzamientos; para promos recurrentes dejalo en false.

   Si hay varios activos para la misma página, se muestra SOLO el primero de
   la lista. Es a propósito: dos pop-ups encima del otro espantan al cliente.
   -------------------------------------------------------------------------- */
const VITALICA_POPUPS = [

  /* TU PROTEINA VIENE CON REGALO  ·  cargado el 20/10/2026
     ------------------------------------------------------------------------
     Lo pidio Martin por chat: la placa de la promo de guantes con la compra
     de una whey. Va como pop-up tal cual la mandaron.

     OJO CON LA FECHA. La placa dice "valida hasta el martes 20 de Octubre",
     que es HOY. Queda cargada con 'hasta' en esa fecha, asi que se apaga sola
     a la medianoche. Si marketing la queria para esta semana y la fecha de la
     placa quedo vieja, se cambia 'hasta' desde el panel y listo --pero la
     placa tambien habria que rehacerla, porque la fecha esta impresa en la
     imagen y seria el aviso contradiciendose a si mismo.

     ESTILO 'imagen' Y NO 'placa', por el mismo motivo que el sorteo: esta
     pieza YA ES el mensaje. Tiene titular, bajada, los tres productos y la
     vigencia adentro. Ponerle encima nuestro titulo seria escribir dos veces
     lo mismo, cruzado. Se muestra entera y el boton va abajo.

     DONDE APARECE. Portada y catalogo. En la ficha de producto no: 'paginas'
     compara el nombre del archivo, no el producto, asi que poner
     producto.html lo mostraria tambien sobre la creatina y las vitaminas,
     ofreciendo un regalo que esas compras no dan.

     El boton lleva al catalogo filtrado por Recuperacion, que es donde estan
     las tres proteinas de la placa. Es un campo del panel: si marketing lo
     quiere apuntando a una ficha concreta, se cambia en diez segundos. */
  {
    id: 'promo-guantes-whey-2026-10',
    activo: true,
    etiqueta: 'Promo',
    titulo: 'Tu proteína viene con regalo',
    texto: 'Con la compra de tu Whey Protein favorita te llevás un par de guantes de entrenamiento. Exclusivo para compras online.',
    estilo: 'imagen',
    imagen: 'assets/img/promo-guantes-whey.jpg',
    cta:  { texto: 'Ver las proteínas', href: 'productos.html?meta=recuperacion' },
    cta2: null,
    paginas: ['index.html', 'productos.html'],
    segundos: 6,
    repetirDias: 0,            // 0 = en cada visita
    soloUnaVez: false,
    noRepetirSiToco: true,
    desde: '',
    hasta: '2026-10-20'
  },

  /* SORTEO BIGG UNDER ARMOUR RUNNING FESTIVAL  ·  cargado el 2/10/2026
     ------------------------------------------------------------------------
     Lo pidió marketing: llevar al sitio el sorteo que publicaron en
     Instagram (vitalica.py + olimpsportpy). Se carga acá y no desde el panel
     porque hacía falta hoy; cuando marketing lo edite desde Configuración,
     esta entrada se reemplaza sola por la que publiquen.

     'hasta' es lo importante. El sorteo se define el miércoles 7, y sin esa
     fecha el aviso seguiría invitando a participar de algo ya sorteado hasta
     que alguien se acordara de apagarlo. No se acuerda nadie.

     LA IMAGEN SALE DEL PROPIO POSTEO, pero recortada abajo a propósito.
     Instagram publica de cada posteo una sola versión para compartir, y de
     uno vertical la deja cuadrada: la palabra "SORTEAMOS" queda partida y
     se lee "ORTEAMO". El original sin recortar no lo expone. Así que se usa
     la franja de abajo, que tiene "1 Pase para el BIGG Under Armour Running
     Festival" entera y a los corredores. El titular lo pone el pop-up en
     texto, que además se lee mejor y es seleccionable.

     Si marketing pasa la placa original, se reemplaza desde el panel en el
     campo "Imagen" de esta misma campaña y queda mejor todavía.

     Va solo en la portada. Participar es una acción de Instagram, no de
     compra: ponerlo en el catálogo o en una ficha sería interrumpir a
     alguien que ya está mirando qué llevar. */
  {
    id: 'sorteo-bigg-ua-2026-10',
    activo: true,
    etiqueta: 'Sorteo',
    /* EL TÍTULO SE ACORTÓ PARA ESTE FORMATO, y es un cambio de forma, no de
       mensaje. En la placa el título va gigante: "Sorteamos 1 pase para el
       BIGG Under Armour Running Festival" ocupaba cinco renglones y dejaba de
       ser un titular. El ejemplo de MyFonts hace lo mismo que esto: una línea
       chica arriba, dos palabras enormes al medio, el detalle abajo.

       El evento no se pierde: pasa al texto, primero de todo. Si marketing lo
       quiere al revés, es un campo del panel y se cambia en diez segundos. */
    titulo: 'Ganá 1 pase',
    texto: 'Para el BIGG Under Armour Running Festival: inscripción + kit + remera oficial. Seguinos, dale like al posteo y etiquetá a dos amigos. Sorteamos el miércoles 7.',
    /* IMAGEN, no placa, y la diferencia es de material, no de gusto.
       ----------------------------------------------------------------------
       Marketing pidió el formato de MyFonts: imagen a sangre con el texto
       encima. Lo armé, lo probé con la placa que ellos mismos publicaron
       desde el panel, y salió ilegible: esa placa ya dice "SORTEAMOS", el
       premio, las condiciones y el "Seguí a @vitalica.py". Encima le caía
       nuestro título diciendo lo mismo, cruzados.

       'placa' sirve cuando la imagen es una FOTO y el mensaje lo pone el
       aviso -que es el caso de MyFonts: atrás hay una cara, no un cartel-.
       Cuando la imagen YA ES el mensaje, lo que corresponde es mostrarla
       entera y poner el botón abajo. Eso es 'imagen'.

       Las tres formas siguen disponibles y se eligen desde el panel. */
    estilo: 'imagen',
    imagen: 'assets/img/sorteo-bigg.jpg',
    cta:  { texto: 'Cómo participar', href: 'https://www.instagram.com/p/Dd_hEytNc9v/' },
    cta2: null,
    paginas: ['index.html'],
    segundos: 7,
    repetirDias: 0,            // 0 = en cada visita
    soloUnaVez: false,
    /* Si ya toco "Como participar", no se le muestra mas: ya hizo lo que el
       aviso pedia, y seguir mostrandoselo es la forma de que lo cierre sin
       leer. Combinado con repetirDias: 0 da lo que pidio marketing -que
       aparezca siempre, hasta que la persona participe-. */
    noRepetirSiToco: true,
    desde: '',
    hasta: '2026-10-07'
  },

  {
    id: 'envio-gratis-lanzamiento',
    activo: false,
    etiqueta: 'Beneficio',
    titulo: '¿Primera compra?',
    texto: 'Escribinos por WhatsApp antes de cerrar tu pedido y un asesor te ayuda a elegir según tu objetivo. Sin costo y sin compromiso.',
    imagen: '',
    cta:  { texto: 'Hablar con un asesor', href: 'whatsapp' },
    cta2: { texto: 'Ver productos', href: 'productos.html' },
    paginas: ['index.html'],
    segundos: 8,
    repetirDias: 7,
    soloUnaVez: false
  },
  {
    id: 'ejemplo-lanzamiento',
    activo: false,
    etiqueta: 'Lanzamiento',
    titulo: 'Nuevo en Vitalica',
    texto: 'Cambiá este texto por la campaña que quieras comunicar. Para que aparezca, poné activo: true.',
    imagen: '',
    cta:  { texto: 'Ver el producto', href: 'producto.html?id=redweiler' },
    cta2: null,
    paginas: [],
    segundos: 5,
    repetirDias: 14,
    soloUnaVez: true
  }
];


/* COMERCIOS ALIADOS — la lista única.

   Antes había DOS listas de los mismos negocios: ésta (6, con dirección) y
   otra dentro de VITALICA_CONFIG.aliados (11, con logo). La de direcciones
   quedó a medias —cuatro decían "Dirección a confirmar"— y encima el panel
   admin editaba la que el sitio casi no mostraba.

   Ahora hay una sola, y se muestra igual en la home y en "Dónde comprar":
   el logo del comercio, no su dirección. Estos negocios tienen varias
   sucursales y las cambian; mantener direcciones acá sería prometer un dato
   que no podemos sostener. Quien busca un local pregunta por WhatsApp.

   'logo' es opcional: si un aliado todavía no mandó el suyo, se muestra el
   nombre en texto y no queda un hueco.

   'ancho' y 'altura' NO se inventan ni se copian entre logos: las calcula
   herramientas/recortar-logos.ps1 igualando el ÁREA de cada uno, que es lo que
   el ojo compara. Con la misma altura, un logo muy apaisado queda larguísimo
   al lado de uno compacto; con el mismo ancho, pasa al revés.

   Si se agrega o cambia un logo, correr ese script y copiar lo que imprime.
   Ver assets/img/aliados/LEEME.txt. */
const VITALICA_TIENDAS = [
  { nombre: 'Shopping China',     ciudad: 'Ciudad del Este', logo: 'assets/img/aliados/shopping-china.png',  ancho: 168,  altura: 41 },
  { nombre: 'Farmacias Energy',   ciudad: '',                logo: 'assets/img/aliados/energy.png',          ancho: 111, altura: 61 },
  { nombre: 'Bigg',               ciudad: '',                logo: 'assets/img/aliados/bigg.png',            ancho: 140, altura: 48 },
  { nombre: 'Cellshop',           ciudad: 'Ciudad del Este', logo: 'assets/img/aliados/cellshop.png',        ancho: 146, altura: 47 },
  { nombre: 'GTC',                ciudad: '',                logo: 'assets/img/aliados/gtc.png',             ancho: 148, altura: 46 },
  { nombre: 'Fit Way',            ciudad: 'Asunción',        logo: 'assets/img/aliados/fitway.png',          ancho: 152, altura: 45 },
  // 'alias' son nombres con los que el comercio figuró antes. Sirven para que
  // un cambio guardado en el panel con el nombre viejo siga encontrando su
  // logo. El Negro figuraba como 'Negros Suplementos' en la lista anterior.
  { nombre: 'El Negro',           ciudad: 'Asunción',        logo: 'assets/img/aliados/el-negro.png',        ancho: 162, altura: 42,
    alias: ['Negros Suplementos'] },
  { nombre: 'Toku',               ciudad: '',                logo: 'assets/img/aliados/toku.png',            ancho: 190, altura: 27 },
  { nombre: 'Contimarket',        ciudad: '',                logo: 'assets/img/aliados/contimarket.png',     ancho: 190, altura: 35 },
  { nombre: 'The Vitamin Shoppe', ciudad: 'Gran Asunción y Encarnación', logo: 'assets/img/aliados/vitamin-shoppe.png', ancho: 190, altura: 25 }
,

  /* ALTAS DEL 17/9/2026 (marketing). Logos cargados el mismo día.

     LAS MEDIDAS SALEN DE UNA CUENTA, NO DE OJO
     Los diez logos de arriba están todos en unos 6.800 px² de superficie, que
     es lo que hace que ninguno le gane a los demás. Se midió el recuadro real
     de cada archivo nuevo (sin el aire de alrededor) y se despejó el alto
     para llegar a esa misma superficie, con el tope de 190 px de ancho que ya
     tenían los otros.

     Los nombres de archivo van en MINÚSCULA. Llegaron como TUPI.webp y
     UNICENTRO.webp: en Windows da igual, pero el hosting es Linux y ahí
     TUPI.webp y tupi.webp son dos archivos distintos. Subido tal cual,
     el logo daba 404 solo en producción.

     DOS COSAS PARA MEJORAR CUANDO SE PUEDA
       · Tupi es cuadrado (relación 0,97) y el resto son wordmarks apaisados.
         A igual superficie quedaría muchísimo más alto que la fila, así que
         se le puso tope de alto. Es la decisión correcta para que la fila se
         vea pareja, pero si algun día mandan una versión horizontal, mejor.
       · RM Pro viene con fondo negro y gris, no transparente: en la pared de
         logos se ve como una tarjeta oscura entre logos sueltos. Es su logo
         tal cual lo mandaron; si tienen la versión sin fondo, queda mejor.
       · Unicentro mide 200x35 px en el archivo y se muestra a 190: no hay
         margen para pantallas de alta densidad y se va a ver un poco blando.
         Si aparece uno más grande, reemplazarlo. */
  { nombre: 'Tupi',               ciudad: '',                logo: 'assets/img/aliados/tupi.webp',      ancho: 72,  altura: 74 },
  { nombre: 'Unicentro',          ciudad: '',                logo: 'assets/img/aliados/unicentro.webp', ancho: 190, altura: 33 },
  { nombre: 'RM Pro Performance', ciudad: '',                logo: 'assets/img/aliados/rm-pro.png',     ancho: 135, altura: 51 }

  // NO volver a agregar 'Nutrición Total' sin preguntar antes.
  // Estaba en la lista vieja desde antes, con la dirección "a confirmar" y sin
  // logo, y no aparece en ningún material del Drive: ni en LOGOS ALIADOS, ni en
  // el catálogo, ni en ningún archivo. Se preguntó y hoy NO es aliado.
  // Si vuelve a serlo, se agrega con su logo como el resto.
];


/* --------------------------------------------------------------------------
   8) GUÍAS DE USO POR PRODUCTO (contenido real de las "Guías Esenciales")
   Se muestran INLINE en cada página de producto. Campos (todos opcionales
   salvo comoTomar): comoTomar, pasos[], siSirve[], noSirve[], queEsperar[],
   cuidados[], faqs[].
   -------------------------------------------------------------------------- */
const VITALICA_GUIAS = {
  'whey-protein-complex': {
    comoTomar: '1 medida (1 scoop ≈ 35 g) aporta ~26 g de proteína —más o menos lo que un bife mediano. 1 scoop por día es la base; si tomás 2, repartilas (una post-entreno y otra como merienda). Para tu dosis exacta según tu objetivo, consultá con un nutricionista.',
    pasos: ['150 a 200 ml de agua', 'Primero el líquido, después el polvo', 'Agitá 10 a 15 segundos', 'Nunca con agua hirviendo: el calor le saca propiedades'],
    siSirve: ['Llegar a la proteína que tu cuerpo necesita cuando la comida sola no alcanza', 'Acelerar la recuperación después de entrenar fuerte', 'Cuidar el músculo cuando bajás de peso o entrenás mucho'],
    noSirve: ['No "quema grasa" por sí sola', 'No construye músculo si no entrenás', 'No reemplaza la comida: es un complemento'],
    queEsperar: [
      { etapa: 'Semanas 1-2', texto: 'Te recuperás mejor: menos cansancio entre entrenamientos.' },
      { etapa: 'Semanas 6-12', texto: 'Cambios visibles: más músculo y mejor forma, si entrenás, comés y dormís bien.' }
    ],
    cuidados: ['Contiene lactosa: no apta para intolerantes a la lactosa', 'El horario no es clave: lo que importa es la proteína total del día', 'Consultá a tu médico si estás embarazada, amamantando, tenés problemas renales o sos alérgico a la leche'],
    faqs: [
      { q: '¿Engorda?', a: 'No por sí sola. Lo que engorda es comer de más en general.' },
      { q: '¿La tomo si no entreno?', a: 'Sí, completa la proteína del día igual.' },
      { q: '¿Sirve para mujeres?', a: 'Sí, funciona exactamente igual.' },
      { q: '¿Daña el riñón?', a: 'No, si tu riñón está sano. Con problemas renales, consultá a tu médico.' }
    ]
  },
  'creatine-monohydrate': {
    comoTomar: '0,1 g por cada kilo de tu peso, en una sola toma al día (50 kg ≈ 5 g · 70 kg ≈ 7 g · 90 kg ≈ 9 g). 1 scoop de Olimp = 3 g. No hace falta "fase de carga": con tu dosis diaria llegás al máximo en ~3 semanas.',
    pasos: ['Tomala todos los días, también los que no entrenás', 'Mejor con una comida o algo de carbohidrato', 'Mantené 2 a 3 litros de agua al día', 'Mezclala y tomala en el momento (no la dejes preparada)'],
    queEsperar: [
      { etapa: 'Días 1-15', texto: 'Saturación: tus músculos se llenan de creatina. Quizás no sientas nada todavía.' },
      { etapa: 'Día 20 en adelante', texto: 'Más fuerza y mejor recuperación: esa última repetición empieza a salir.' }
    ],
    cuidados: ['No con líquido hirviendo (el calor la degrada)', 'Si sos sensible, evitá tomarla con el estómago vacío', 'Guardala en lugar fresco y seco, bien cerrada (la humedad la afecta)', 'Sube el valor de "creatinina" en los análisis sin ser daño renal: avisá a tu médico antes de un análisis de sangre'],
    faqs: [
      { q: '¿Me va a hinchar?', a: 'No. Retiene agua DENTRO del músculo, no debajo de la piel: te ves más denso y definido, no hinchado.' },
      { q: '¿Necesito fase de carga?', a: 'No. Con tu dosis diaria llegás al máximo en ~3 semanas.' },
      { q: '¿La tomo los días que no entreno?', a: 'Sí. Funciona por acumulación: la constancia es todo.' }
    ]
  },
  'redweiler': {
    comoTomar: 'La dosis va según tu peso: hasta 75 kg → 6 g (¼ medida, 100 mg de cafeína); 75 a 90 kg → 12 g (½ medida, 200 mg); más de 90 kg → 18 g (¾ medida, 300 mg). Tomalo 30 minutos antes de entrenar. ¿Primera vez o sensible a la cafeína? Empezá por la dosis más baja.',
    pasos: ['Disolvé en 100 a 300 ml de agua según tu dosis', 'Agitá el envase antes de usar', 'Usalo en tus días pesados, no todos los días', 'Acompañá con agua o Iso Plus para reponer las sales'],
    queEsperar: [
      { etapa: 'Durante el entreno', texto: 'Más energía, foco y fuerza en las últimas series, con un bombeo notable (músculos firmes, venas marcadas).' },
      { etapa: 'A los ~10 min', texto: 'Posible hormigueo por la beta-alanina: inofensivo, se va apenas empezás a moverte.' }
    ],
    cuidados: ['No lo tomes de noche (hasta 300 mg de cafeína, como 4-5 cafés)', 'No lo mezcles con café, energizantes, quemadores ni alcohol', 'No te pases de la dosis: puede dar taquicardia o mareos', 'Evitalo si tenés problemas de corazón o presión, embarazo, lactancia o sos menor de edad']
  },
  'knockout-2': {
    comoTomar: 'Dosis normal: 6,1 g = media medida (trae 200 mg de cafeína, ~3 cafés). ¿Primera vez o sensible? Empezá con la mitad (~3 g). Nunca llenes la medida completa. Tomalo 30 minutos antes de entrenar, en ~200 ml de agua.',
    pasos: ['Mejor con el estómago liviano (no después de una comida pesada)', 'Agitá el envase antes de cada uso', 'Usalo en tus días pesados, no todos los días', 'Acompañá con Iso Plus para reponer las sales'],
    queEsperar: [
      { etapa: 'Durante el entreno', texto: 'Energía, foco y bombeo muscular para empujar en el último esfuerzo.' },
      { etapa: 'A los ~10 min', texto: 'Posible hormigueo por la beta-alanina: normal e inofensivo.' }
    ],
    cuidados: ['No lo tomes de noche (200 mg de cafeína)', 'No lo mezcles con más cafeína ni alcohol', 'No te pases de la dosis: puede dar taquicardia o mareos', 'Evitalo si tenés problemas de corazón o presión, embarazo, lactancia o sos menor de edad']
  },
  'beta-alanina-xplode': {
    comoTomar: '3,2 g (1 scoop) por día para la mayoría. 4,8 a 6,4 g si sos atleta, entrenás mucho o pesás más de 85-90 kg (partila en 2 tomas). El horario no importa: no es un pre-entreno, tomala cuando te quede cómodo.',
    pasos: ['Disolvé cada scoop en 150 a 200 ml de agua', 'Ya viene con sabor naranja: no le agregues jugo', 'Tomala todos los días, también los que no entrenás', 'Si el hormigueo molesta, partila en 2 tomas o tomala con comida'],
    queEsperar: [
      { etapa: 'Semana 1', texto: 'Arranca por dentro: vas a sentir el hormigueo, todavía sin diferencia al entrenar.' },
      { etapa: 'Semana 3-4 en adelante', texto: 'Aguantás más: ese ardor que te hacía parar aparece más tarde.' }
    ],
    cuidados: ['El hormigueo es normal e inofensivo y NO indica que funcione mejor', 'Se nota en esfuerzos fuertes y seguidos de 1 a 4 min (series largas, intervalos, funcional)', 'Va muy bien con la creatina: fuerza + aguante se complementan']
  },
  'iso-plus-powder': {
    comoTomar: 'Entreno moderado (~1 h): 1 scoop (17,5 g) en 250 ml. Entreno intenso o mucho calor: hasta 2 scoops en 500 ml por hora. Recuperación o día de calor: 1 medida en 500 ml bien fría.',
    pasos: ['Tomala bien fría (rendís mejor bajo el sol)', 'Sorbos chicos y seguidos, no todo de una vez', 'No le agregues azúcar ni jugo (deja de ser isotónica)', 'Agitá antes de usar si el polvo se compacta'],
    queEsperar: [
      { etapa: 'Durante el esfuerzo', texto: 'Hidratación más rápida que el agua sola y energía sostenida.' },
      { etapa: 'Al final', texto: 'Menos fatiga y menor probabilidad de calambres al reponer líquidos y sales.' }
    ],
    cuidados: ['Con L-carnitina: ayuda a usar la grasa como fuente de energía', 'En Paraguay la humedad endurece el polvo: es normal y no pierde efecto', 'Guardalo en lugar fresco y seco, bien cerrado']
  },
  'vitamin-multiple-sport': {
    comoTomar: '1 cápsula de cada color al día, con comida. Lo ideal: la naranja (vitaminas) en el desayuno o almuerzo, y la azul (minerales) en la cena. ¿Día caótico? Las dos juntas en el almuerzo.',
    pasos: ['Siempre con comida, no en ayunas', 'Lejos del café y el té (bloquean minerales): dejá pasar 30 min', 'Tomalas todos los días, también los que no entrenás'],
    queEsperar: [
      { etapa: 'Día a día', texto: 'Soporte de energía y defensas. Es como el aceite del motor: el efecto es acumulativo, no se siente el primer día.' }
    ],
    cuidados: ['Orina amarilla fuerte: normal e inofensivo (exceso de vitamina B2)', 'Va bien con Gold Omega 3 (las vitaminas A, D, E y K se absorben mejor con el aceite)', 'Con alcohol o medicación diaria, dejá 3-4 h de separación y consultá a tu médico']
  },
  'gold-omega-3-sport': {
    comoTomar: '1 cápsula al día para mantenimiento (ya cubre lo que tu corazón necesita). 2 al día si querés más apoyo para el cerebro o la recuperación. Siempre con la comida (es una grasa: se absorbe mejor).',
    pasos: ['Con el almuerzo o la cena (si tomás 2, una en cada comida)', 'Tomalo todos los días: el efecto es acumulativo', 'Sacá la cápsula del blister recién al tomarla (al aire se oxida)'],
    queEsperar: [
      { etapa: 'Semanas 3-4', texto: 'Los beneficios reales (corazón, cerebro, vista) se notan con uso diario sostenido.' }
    ],
    cuidados: ['No lo dejes al sol ni en el auto (el calor lo oxida)', 'No lo tomes en ayunas', 'Combo con el multivitamínico', 'Consultá a tu médico si tomás anticoagulantes o estás embarazada']
  },
  'arthroblock-forte': {
    comoTomar: 'Mantenimiento: 1 cápsula al día (con el desayuno o el almuerzo). Dolor o lesión: 1 cápsula 2 veces al día (después del almuerzo y de la cena). Siempre con comida.',
    pasos: ['Siempre con comida (la boswellia y el jengibre pueden caer pesados en ayunas)', 'Por ciclos: usalo 2-3 meses seguidos y después descansá 1-2 meses'],
    queEsperar: [
      { etapa: 'Primeras semanas', texto: 'Menos rigidez al despertar.' },
      { etapa: '2-3 meses', texto: 'Menos dolor al moverte. Trabaja lento: no es un analgésico.' }
    ],
    cuidados: ['Contiene derivados de mariscos (crustáceos): no tomar si sos alérgico', 'Guardalo en su blister (la humedad degrada la vitamina C y el ácido hialurónico)', 'Combo con Gold Omega 3 para cuidar mejor las articulaciones', 'Consultá a tu médico si tomás anticoagulantes; no recomendado en embarazo ni lactancia']
  }
};
// Vita-min 40+ usa la misma guía que Vita-min (no tiene PDF propio).
VITALICA_GUIAS['vitamin-multiple-sport-40'] = VITALICA_GUIAS['vitamin-multiple-sport'];


/* --------------------------------------------------------------------------
   9) COMBOS — productos que "van juntos" (relacionados y upsell)
   -------------------------------------------------------------------------- */
const VITALICA_COMBOS = [
  // Grupo A — recuperación / salud
  ['whey-protein-complex', 'creatine-monohydrate', 'vitamin-multiple-sport', 'vitamin-multiple-sport-40', 'gold-omega-3-sport', 'arthroblock-forte'],
  // Grupo B — rendimiento / resistencia
  ['iso-plus-powder', 'knockout-2', 'redweiler', 'beta-alanina-xplode']
];


/* --------------------------------------------------------------------------
   8-bis) FICHAS TÉCNICAS  ·  traídas del sitio en producción
   --------------------------------------------------------------------------
   Es la información que hoy vive en el modal de vitalica.com.py: los valores
   por porción, los sabores disponibles y la página del catálogo PDF.
   Se muestra en la página de producto (producto.html?id=).

   Campos:
     stats[]         → 3 valores destacados que se muestran como badges
     sabores[]       → sabores disponibles (con emoji)
     paginaCatalogo  → página del PDF a la que salta el botón "Ver catálogo"
     porcion         → texto completo de la ficha técnica
   -------------------------------------------------------------------------- */
const VITALICA_FICHAS = {
  'whey-protein-complex': {
    paginaCatalogo: 7,
    porcion: 'Por porción (35 g): 26 g de proteínas, 3,9 g de carbohidratos y 1,5 g de grasas.',
    stats: [
      { label: 'Proteínas', valor: '26 g' },
      { label: 'Carbohidratos', valor: '3,9 g' },
      { label: 'Grasas', valor: '1,5 g' }
    ],
    sabores: [
      { icono: '🍫', nombre: 'Doble Chocolate' },
      { icono: '🍓', nombre: 'Frutilla' },
      { icono: '🍦', nombre: 'Vainilla' },
      { icono: '🍪', nombre: 'Cookies' },
      { icono: '🍨', nombre: 'Vainilla Ice Cream' }
    ]
  },
  'creatine-monohydrate': {
    paginaCatalogo: 17,
    porcion: 'Por porción (3,4 g): 3,4 g de creatina monohidrato, 0 kcal.',
    stats: [
      { label: 'Creatina', valor: '3,4 g' },
      { label: 'Malla', valor: '200 mesh' },
      { label: 'Calorías', valor: '0 kcal' }
    ],
    sabores: [{ icono: '⚪', nombre: 'Sin sabor' }]
  },
  'redweiler': {
    paginaCatalogo: 14,
    porcion: 'Por porción (12 g): beta-alanina 2200 mg, creatina total 1845 mg, cafeína 200 mg.',
    stats: [
      { label: 'Beta alanina', valor: '2200 mg' },
      { label: 'Creatina', valor: '1845 mg' },
      { label: 'Cafeína', valor: '200 mg' }
    ],
    sabores: [
      { icono: '🫐', nombre: 'Blueberry' },
      { icono: '🍊', nombre: 'Naranja' },
      { icono: '🍒', nombre: 'Red Punch' }
    ]
  },
  'knockout-2': {
    paginaCatalogo: 15,
    porcion: 'Por porción (6,1 g): beta-alanina 2100 mg, L-arginina 1100 mg, L-citrulina 600 mg, taurina 600 mg, cafeína 200 mg.',
    stats: [
      { label: 'Beta alanina', valor: '2100 mg' },
      { label: 'L-arginina', valor: '1100 mg' },
      { label: 'Cafeína', valor: '200 mg' }
    ],
    sabores: [{ icono: '🍋', nombre: 'Fresh Citrus' }]
  },
  'beta-alanina-xplode': {
    paginaCatalogo: 19,
    porcion: 'Por porción (9,6 g): beta-alanina 1600 mg, L-histidina 80 mg, bicarbonato de sodio 400 mg, vitamina B6 0,98 mg.',
    stats: [
      { label: 'Beta alanina', valor: '1600 mg' },
      { label: 'L-histidina', valor: '80 mg' },
      { label: 'Vitamina B6', valor: '0,98 mg' }
    ],
    sabores: [{ icono: '🍊', nombre: 'Naranja' }]
  },
  'iso-plus-powder': {
    paginaCatalogo: 12,
    // 15 g, no 18. El badge decía 18 g mientras la tabla nutricional de más
    // abajo en la MISMA página decía 15 g. El catálogo oficial (p08) confirma
    // 15 g, de los cuales 12 g de azúcares. Corregido el 16/9/2026.
    porcion: 'Por porción (17,5 g): 60 kcal, 15 g de carbohidratos, 0,29 g de sal.',
    stats: [
      { label: 'Energía', valor: '60 kcal' },
      { label: 'Carbohidratos', valor: '15 g' },
      { label: 'Sal', valor: '0,29 g' }
    ],
    sabores: [
      { icono: '🍋', nombre: 'Limón' },
      { icono: '🍊', nombre: 'Naranja' },
      { icono: '🫐', nombre: 'Tropic Blue' }
    ]
  },
  'vitamin-multiple-sport': {
    paginaCatalogo: 23,
    porcion: 'Por porción (1 cápsula): Vit. A 800 µg, Vit. D 10 µg, Vit. E 24 mg, Vit. C 290 mg, Vit. B1 19,4 mg, Vit. B2 19,6 mg, niacina 31 mg, Vit. B6 18,8 mg, Vit. B12 23 µg.',
    stats: [
      { label: 'Vitamina C', valor: '290 mg' },
      { label: 'Vitamina B6', valor: '18,8 mg' },
      { label: 'Vitamina B12', valor: '23 µg' }
    ],
    sabores: [{ icono: '💊', nombre: 'Cápsulas (sin sabor)' }]
  },
  'vitamin-multiple-sport-40': {
    paginaCatalogo: 24,
    porcion: 'Por porción (2 cápsulas): Vit. C 290 mg, Vit. B1 19,4 mg, Vit. B6 18,8 mg, Vit. B12 23 µg, saw palmetto 100 mg, ashwagandha KSM-66 50 mg.',
    stats: [
      { label: 'Saw palmetto', valor: '100 mg' },
      { label: 'Ashwagandha', valor: '50 mg' },
      { label: 'Vitamina C', valor: '290 mg' }
    ],
    sabores: [{ icono: '💊', nombre: 'Cápsulas (sin sabor)' }]
  },
  'gold-omega-3-sport': {
    paginaCatalogo: 25,
    porcion: 'Por porción (1 cápsula): aceite de pescado 1000 mg, EPA 330 mg, DHA 220 mg, vitamina E 12 mg.',
    stats: [
      { label: 'EPA', valor: '330 mg' },
      { label: 'DHA', valor: '220 mg' },
      { label: 'Vitamina E', valor: '12 mg' }
    ],
    sabores: [{ icono: '💊', nombre: 'Cápsulas (sin sabor)' }]
  },
  'arthroblock-forte': {
    paginaCatalogo: 26,
    porcion: 'Por porción: glucosamina 1000 mg, condroitina 200 mg, ácido hialurónico 50 mg, boswellia 100 mg, jengibre 100 mg.',
    stats: [
      { label: 'Glucosamina', valor: '1000 mg' },
      { label: 'Condroitina', valor: '200 mg' },
      { label: 'Ác. hialurónico', valor: '50 mg' }
    ],
    sabores: [{ icono: '💊', nombre: 'Cápsulas (sin sabor)' }]
  },

  /* LOS SEIS QUE ENTRARON EN OCTUBRE  ·  10/10/2026
     ------------------------------------------------------------------------
     Se cargaron el 8/10 pero quedaron sin paginaCatalogo porque el catálogo
     de entonces era el viejo y no los tenía. El nuevo sí, así que ahora el
     botón "Ver catálogo" de estas seis fichas abre el PDF en su página y no
     en la portada.

     Los valores de stats y porción salen de esas mismas páginas del catálogo
     nuevo, que es la fuente oficial. */
  'pure-whey-isolate-95': {
    paginaCatalogo: 9,
    porcion: 'Por porción (35 g): 30 g de proteínas, menos de 0,5 g de carbohidratos y menos de 0,5 g de grasas. 516 kJ / 123 kcal.',
    stats: [
      { label: 'Proteínas', valor: '30 g' },
      { label: 'Carbohidratos', valor: '< 0,5 g' },
      { label: 'Grasas', valor: '< 0,5 g' }
    ],
    sabores: [
      { icono: '🍫', nombre: 'Chocolate' },
      { icono: '🍓', nombre: 'Frutilla' },
      { icono: '🍦', nombre: 'Vainilla' }
    ]
  },
  'veggie-protein-complex': {
    paginaCatalogo: 10,
    porcion: 'Por porción (35 g): 20 g de proteínas, 3,1 g de carbohidratos y 1,7 g de grasas. 454 kJ / 109 kcal.',
    stats: [
      { label: 'Proteínas', valor: '20 g' },
      { label: 'Carbohidratos', valor: '3,1 g' },
      { label: 'Grasas', valor: '1,7 g' }
    ],
    /* "Natural", no "Vainilla". El catálogo (p10) lo llama Natural y es el
       sabor sin saborizar; poner Vainilla sería vender otra cosa. */
    sabores: [
      { icono: '🍫', nombre: 'Chocolate' },
      { icono: '🌱', nombre: 'Natural' }
    ]
  },
  'amino-eaa-xplode': {
    paginaCatalogo: 20,
    porcion: 'Por porción (12 g): 8.430 mg de aminoácidos totales, de los cuales 4.663 mg de BCAA. L-leucina 2.125 mg, L-lisina 1.325 mg.',
    stats: [
      { label: 'Aminoácidos', valor: '8.430 mg' },
      { label: 'BCAA', valor: '4.663 mg' },
      { label: 'L-leucina', valor: '2.125 mg' }
    ],
    sabores: [
      { icono: '🍍', nombre: 'Piña' },
      { icono: '🍊', nombre: 'Naranja' },
      { icono: '🍹', nombre: 'Fruit Punch' }
    ]
  },
  'l-glutamine': {
    paginaCatalogo: 21,
    porcion: 'Por porción (4 g): 4 g de L-glutamina pura. 62 tomas por envase.',
    stats: [
      { label: 'L-glutamina', valor: '4 g' },
      { label: 'Tomas', valor: '62' },
      { label: 'Sabor', valor: 'Neutro' }
    ],
    sabores: [{ icono: '⚪', nombre: 'Sin sabor' }]
  },
  'flex-xplode': {
    paginaCatalogo: 27,
    porcion: 'Por porción (14,4 g): colágeno tipo I 10.000 mg, colágeno tipo II 250 mg, MSM 750 mg, sulfato de glucosamina 500 mg, boswellia 100 mg, ácido hialurónico 20 mg.',
    stats: [
      { label: 'Colágeno tipo I', valor: '10.000 mg' },
      { label: 'MSM', valor: '750 mg' },
      { label: 'Vitamina C', valor: '108 mg' }
    ],
    sabores: [
      { icono: '🍊', nombre: 'Naranja' },
      { icono: '🍈', nombre: 'Pomelo' }
    ]
  },
  'collagen': {
    paginaCatalogo: 28,
    porcion: 'Por porción (8 g): colágeno de pescado 5.000 mg, ácido hialurónico 10 mg, vitamina C 160 mg, biotina 250 µg.',
    stats: [
      { label: 'Colágeno', valor: '5.000 mg' },
      { label: 'Ác. hialurónico', valor: '10 mg' },
      { label: 'Vitamina C', valor: '160 mg' }
    ],
    sabores: [
      { icono: '🍍', nombre: 'Piña' },
      { icono: '🍉', nombre: 'Sandía' }
    ]
  }
};


/* --------------------------------------------------------------------------
   8-ter) VARIANTES  ·  qué se puede comprar realmente
   --------------------------------------------------------------------------
   Cada combinación de SABOR + PRESENTACIÓN que existe en Odoo, con su código
   de barras. El código es la identidad del producto: es lo que permite que un
   pedido de la web se convierta en una línea exacta en Odoo, sin que nadie
   tenga que adivinar cuál de los nueve Whey quería el cliente.

   ⚠️ TIENE QUE COINCIDIR CON EL MAPEO DE sync-odoo-precios.py.
   Si agregás un sabor o una presentación, agregalo en los DOS lugares. Si un
   código no existe en Odoo, ese producto queda sin precio en el sitio.

   NO ES UNA COMBINACIÓN AUTOMÁTICA. El Whey tiene 5 sabores en 700 g pero
   solo 4 en 2270 g (Cookies no viene en el envase grande). Por eso las
   combinaciones se escriben una por una: la web ofrece exactamente lo que
   existe, y no deja pedir algo que no se puede entregar.

   Si un producto no está en esta lista, se vende sin elegir nada (es lo
   correcto para las cápsulas, que vienen en una sola presentación).
   -------------------------------------------------------------------------- */
/* IMÁGENES DE RESPALDO POR TAMAÑO.

   Olimp no manda un packshot de cada sabor, pero sí uno "universal" por
   presentación. Sirven para las variantes que no tienen foto de sabor propia.

   Sin esto, una variante sin 'imagen' caía directo a la foto genérica del
   producto —que es la bolsa de 2270 g— y un sabor de 700 g terminaba
   mostrando el envase del tamaño equivocado.

   El orden de preferencia lo resuelve Datos.imagenVariante():
       foto del sabor  →  foto del tamaño  →  foto genérica del producto

   Las claves de tamaño tienen que escribirse EXACTO igual que en el campo
   'tamano' de las variantes de abajo (con el espacio: '700 g', no '700g').
   Los archivos los genera herramientas/generar-variantes-tamano.ps1 */
/* FOTOS JUBILADAS  ·  10/10/2026
   --------------------------------------------------------------------------
   Archivos que existen en el repo pero que el sitio NO debe volver a mostrar.
   Son packshots de la presentación anterior: Olimp pasó del envase amarillo y
   negro (Black Series) al dorado, y mostrar el viejo al lado del nuevo hace
   pensar que llegó otro producto.

   No se borran del disco a propósito. Sirven para comparar cuando alguien
   pregunta "¿pero no era amarillo?", y borrarlos rompería cualquier
   publicación vieja del panel que todavía los nombre.

   Lo que hace esta lista es que aplicarOverrides() los ignore aunque una
   publicación del panel los traiga. Sin ella, sacar una foto del archivo no
   alcanza: lo publicado pisa a data.js y la foto vieja vuelve sola. */
/* SABORES CON TARJETA PROPIA  ·  pedido de Martín, 12/10/2026
   --------------------------------------------------------------------------
   Un sabor que se muestra como una tarjeta más de la grilla, aparte de la del
   producto al que pertenece. Martín lo pidió para el Chocolate Dubai: dentro
   de la ficha del Whey es el sexto botón de una fila de sabores, y así no se
   entera nadie de que entró algo nuevo.

   NO ES UN PRODUCTO NUEVO y no se carga como tal. Si se agregara a
   VITALICA_PRODUCTOS habría que inventarle ficha, precio propio, stock y
   código, y el sync de Odoo —que trabaja por producto— empezaría a ver un
   producto que no existe. La tarjeta se arma en el momento, leyendo la
   variante de verdad: el precio sale de su código de barras y el stock
   también, así que si se agota, se agota en los dos lados a la vez.

   Hereda las categorías del producto padre, así que los filtros del catálogo
   la siguen encontrando y el contador no miente.

   Para sacarla, se borra la entrada de esta lista y no queda rastro. */
const VITALICA_SABORES_APARTE = [
  {
    producto: 'whey-protein-complex',
    sabor:    'Chocolate Dubai',
    codigo:   '5901330100277',          // 700 g, de donde sale el precio
    // Cómo se llama en la tarjeta. Sin esto diría "Whey Protein Complex 100%"
    // igual que la otra tarjeta, y serían dos iguales con distinta foto.
    nombre:   'Whey Chocolate Dubai',
    resumen:  'El sabor del momento, en la proteína de siempre.',
    imagen:   'assets/img/products/variantes/5901330100277.webp',
    tags:     ['Nuevo']
  }
];


const VITALICA_FOTOS_RETIRADAS = [
  // Whey Protein Complex 2270 g Doble Chocolate, envase Black Series.
  'assets/img/products/variantes/5901330064029.png',
  // El genérico por tamaño de 2270 g, mismo envase viejo.
  'assets/img/products/variantes/whey-protein-complex-2270g.png'
];


const VITALICA_IMAGEN_POR_TAMANO = {
  'whey-protein-complex': {
    '700 g':  'assets/img/products/variantes/whey-protein-complex-700g.png'
    /* Los 2270 g se sacaron el 10/10/2026: el archivo que había era la bolsa
       amarilla y negra de la Black Series, la presentación anterior. Olimp
       pasó al envase dorado y del grande todavía no hay foto del nuevo en
       ninguna carpeta del Drive.
       Sin esta entrada, un sabor en 2270 g cae en la foto dorada de 700 g de
       su mismo sabor y el sitio avisa abajo de qué presentación es. Mostrar
       el tamaño correcto con el diseño equivocado era peor: el envase viejo
       ya no existe en góndola. */
  },
  'redweiler': {
    '480 g': 'assets/img/products/variantes/redweiler-480g.png'
  },
  /* El sobre del Isolate estaba en el repo desde siempre y no lo usaba nadie:
     elegir "Sobre 35 g" mostraba la bolsa de 600 g. Acá el sobre no depende
     del sabor —el render es el mismo para vainilla y frutilla— así que va por
     tamaño y no por variante.
     Y sí, el sobre sigue siendo el amarillo de la Black Series aunque la
     bolsa haya pasado al dorado: lo confirmé contra el render que marketing
     subió al Drive el 7/10/2026. No es una foto vieja. */
  'pure-whey-isolate-95': {
    'Sobre 35 g': 'assets/img/products/pure-whey-isolate-95-sachet.webp'
  }
  // Iso Plus 700 g queda afuera a propósito: el único archivo que hay de ese
  // tamaño es el de limón, y usarlo como genérico mostraría un envase amarillo
  // para el sabor naranja. Mejor la foto del producto que una foto equivocada.
};


const VITALICA_VARIANTES = {

  'whey-protein-complex': [
    { codigo: '5901330063985', sabor: 'Doble Chocolate',    icono: '🍫', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330063985.png' },
    { codigo: '5901330037986', sabor: 'Vainilla',           icono: '🍦', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330037986.png' },
    { codigo: '5901330038006', sabor: 'Frutilla',           icono: '🍓', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330038006.png' },
    { codigo: '5901330088261', sabor: 'Cookies',            icono: '🍪', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330088261.png' },
    // De la carpeta PROTEINA OTROS SABORES / 700 g / Vainilla Ice Cream del
    // Drive de marketing. Bajada el 16/9/2026.
    { codigo: '5901330081705', sabor: 'Vainilla Ice Cream', icono: '🍨', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330081705.jpg' },
    /* Sabor nuevo, agregado el 8/10/2026: estaba en Odoo con 291 unidades y
       la web no lo ofrecía. El render sale de PROTEÍNAS / CHOCOLATE DUBAI del
       Drive. Mismo precio que los demás de 700 g, así que no mueve el "Desde"
       de la ficha. */
    { codigo: '5901330100277', sabor: 'Chocolate Dubai',    icono: '🍫', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330100277.webp' },
    /* SIN FOTO A PROPÓSITO  ·  10/10/2026
       La que había era la bolsa amarilla y negra de la Black Series, o sea
       la presentación anterior. Olimp cambió el envase al dorado y de los
       2270 g todavía no tenemos foto del nuevo en ninguna carpeta del
       Drive. Entre mostrar el envase viejo y mostrar el del producto en
       otro tamaño, va el segundo: el diseño es el correcto y abajo de la
       foto el sitio avisa de qué presentación es. El archivo viejo queda en
       el repo para cuando se quiera comparar. */
    { codigo: '5901330064029', sabor: 'Doble Chocolate',    icono: '🍫', tamano: '2270 g' },
    { codigo: '5901330044496', sabor: 'Frutilla',           icono: '🍓', tamano: '2270 g' },
    { codigo: '5901330044373', sabor: 'Vainilla',           icono: '🍦', tamano: '2270 g' },
    { codigo: '5901330087189', sabor: 'Vainilla Ice Cream', icono: '🍨', tamano: '2270 g' },

    /* LOS SOBRES, COMO UNA PRESENTACIÓN MÁS  ·  decisión de Diego, 8/10/2026
       --------------------------------------------------------------------
       Primero los había cargado como productos aparte, con su propia
       categoría. Diego los quiere acá adentro, como otro tamaño: para quien
       compra, el sobre es el Whey Protein Complex en chico, no otra cosa.

       Y EL PRECIO DE LA FICHA NO BAJA A 20.000. Eso es lo que obligó a tocar
       el sincronizador: "Desde Gs." sale del más barato entre las variantes,
       y con el sobre adentro la tarjeta iba a decir 20.000. Ahora los sobres
       quedan afuera de ESE cálculo -se reconocen porque en Odoo se llaman
       "Sachet"- pero conservan su precio propio, que es el que aparece al
       elegirlos en el selector. La tarjeta habla de las presentaciones
       normales; el sobre es la muestra. */
    { codigo: '5901330073830', sabor: 'Vainilla',        icono: '🍦', tamano: 'Sobre 35 g', imagen: 'assets/img/products/variantes/5901330073830.webp' },
    { codigo: '5901330073854', sabor: 'Frutilla',        icono: '🍓', tamano: 'Sobre 35 g', imagen: 'assets/img/products/variantes/5901330073854.webp' },
    { codigo: '5901330073878', sabor: 'Cookies',         icono: '🍪', tamano: 'Sobre 35 g', imagen: 'assets/img/products/variantes/5901330073878.webp' },
    { codigo: '5901330090035', sabor: 'Doble Chocolate', icono: '🍫', tamano: 'Sobre 37 g', imagen: 'assets/img/products/variantes/5901330090035.webp' },
    { codigo: '5901330100338', sabor: 'Chocolate Dubai', icono: '🍫', tamano: 'Sobre 35 g' }
  ],

  'creatine-monohydrate': [
    { codigo: '5901330026447', sabor: 'Sin sabor', icono: '⚪', tamano: '250 g', imagen: 'assets/img/products/variantes/5901330026447.png' },
    { codigo: '5901330026461', sabor: 'Sin sabor', icono: '⚪', tamano: '550 g', imagen: 'assets/img/products/variantes/5901330026461.png' }
  ],

  /* Los tres sabores comparten foto, y no es un parche.
     -----------------------------------------------------------------------
     En la carpeta de marketing hay tres fotos del Redweiler de 480 g, pero
     son el frente, el dorso y el costado del MISMO envase. Mirando el frente
     en grande se ve por qué: no dice el sabor en ninguna parte. Olimp lo
     imprime solo en la etiqueta de atrás.

     O sea que el envase de Blueberry, el de Naranja y el de Red Punch se ven
     exactamente iguales de frente. Mostrar la misma foto en los tres no es
     conformarse: es lo que hay en la góndola. El sabor lo dice el nombre
     abajo del círculo. */
  'redweiler': [
    { codigo: '5901330044861', sabor: 'Blueberry', icono: '🫐', tamano: '480 g', imagen: 'assets/img/products/variantes/redweiler-480g.png' },
    { codigo: '5901330046094', sabor: 'Naranja',   icono: '🍊', tamano: '480 g', imagen: 'assets/img/products/variantes/redweiler-480g.png' },
    { codigo: '5901330046599', sabor: 'Red Punch', icono: '🍒', tamano: '480 g', imagen: 'assets/img/products/variantes/redweiler-480g.png' }
  ],

  'knockout-2': [
    { codigo: '5901330056291', sabor: 'Fresh Citrus', icono: '🍋', tamano: '305 g', imagen: 'assets/img/products/variantes/5901330056291.png' }
  ],

  'beta-alanina-xplode': [
    { codigo: '5901330077739', sabor: 'Naranja', icono: '🍊', tamano: '250 g', imagen: 'assets/img/products/variantes/5901330077739.png' }
  ],

  /* Los tres códigos salen de Odoo (empresa 2, 8/10/2026) y los tres tienen
     stock. Van sin foto propia a propósito: en el Drive hay un solo render
     del envase de 600 g y es el mismo dibujo para los tres sabores, así que
     una foto repetida tres veces haría creer que el selector no funciona.
     Cuando marketing pase los renders por sabor, se agregan acá. */
  'pure-whey-isolate-95': [
    { codigo: '5901330038426', sabor: 'Vainilla',  icono: '🍦', tamano: '600 g' },
    { codigo: '5901330038501', sabor: 'Frutilla',  icono: '🍓', tamano: '600 g' },
    { codigo: '5901330038525', sabor: 'Chocolate', icono: '🍫', tamano: '600 g' },
    // Los sobres van sin foto propia: el Drive trae un frente igual para los
    // dos sabores y dos dorsos, que son la tabla y no sirven para el selector.
    { codigo: '5901330092411', sabor: 'Frutilla',  icono: '🍓', tamano: 'Sobre 35 g' },
    { codigo: '5901330092459', sabor: 'Vainilla',  icono: '🍦', tamano: 'Sobre 35 g' }
  ],

  /* Los cuatro de abajo, cargados el 8/10/2026. Van sin foto por variante
     por el mismo motivo que el Isolate: el Drive trae un render por producto,
     no por sabor, y repetir la misma imagen haría creer que el selector no
     responde. */
  'amino-eaa-xplode': [
    { codigo: '5901330062889', sabor: 'Fruit Punch', icono: '🍹', tamano: '520 g' },
    { codigo: '5901330070785', sabor: 'Naranja',     icono: '🍊', tamano: '520 g' },
    { codigo: '5901330062872', sabor: 'Piña',        icono: '🍍', tamano: '520 g' }
  ],

  'veggie-protein-complex': [
    { codigo: '5901330063787', sabor: 'Chocolate', icono: '🍫', tamano: '500 g' },
    { codigo: '5901330063770', sabor: 'Natural',   icono: '🌿', tamano: '500 g' },
    { codigo: '5901330086700', sabor: 'Chocolate', icono: '🍫', tamano: 'Sobre 28 g', imagen: 'assets/img/products/variantes/5901330086700.webp' }
  ],

  'flex-xplode': [
    { codigo: '5901330078804', sabor: 'Pomelo',  icono: '🍊', tamano: '360 g' },
    { codigo: '5901330078798', sabor: 'Naranja', icono: '🍊', tamano: '360 g' }
  ],

  /* Los dos sabores sí tienen render propio: el de Piña estaba en el Drive
     con nombre de folleto ("olimp-collagen-booklet-...") y por eso no lo
     había encontrado buscando packshots. */
  'collagen': [
    { codigo: '5901330097256', sabor: 'Sandía', icono: '🍉', tamano: '240 g', imagen: 'assets/img/products/variantes/5901330097256.webp' },
    { codigo: '5901330093593', sabor: 'Piña',   icono: '🍍', tamano: '240 g', imagen: 'assets/img/products/variantes/5901330093593.webp' }
  ],

  /* Un solo formato y un solo sabor (no tiene): igual lleva su entrada para
     que el pedido viaje con el código de barras y Odoo cargue la línea
     correcta sin que nadie la busque a mano. */
  'l-glutamine': [
    { codigo: '5901330026430', sabor: 'Sin sabor', icono: '💧', tamano: '250 g' }
  ],


  'iso-plus-powder': [
    // Estas dos estaban en el Drive y no en el proyecto: las bajó
    // herramientas/instalar-packshot.ps1 el 16/9/2026. Van en .webp porque es
    // el formato en que Olimp las publica y no hace falta reconvertirlas.
    { codigo: '5901330024214', sabor: 'Naranja',     icono: '🍊', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330024214.webp' },
    { codigo: '5901330024207', sabor: 'Tropic Blue', icono: '🫐', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330024207.webp' },
    { codigo: '5901330024221', sabor: 'Limón',       icono: '🍋', tamano: '700 g', imagen: 'assets/img/products/variantes/5901330024221.png' },
    { codigo: '5901330037726', sabor: 'Naranja',     icono: '🍊', tamano: '1505 g', imagen: 'assets/img/products/variantes/5901330037726.jpg' },
    { codigo: '5901330037924', sabor: 'Tropic Blue', icono: '🫐', tamano: '1505 g', imagen: 'assets/img/products/variantes/5901330037924.jpg' },
    { codigo: '5901330072857', sabor: 'Naranja',     icono: '🍊', tamano: 'Sobre 35 g', imagen: 'assets/img/products/variantes/5901330072857.webp' },
    { codigo: '5901330072871', sabor: 'Tropic Blue', icono: '🫐', tamano: 'Sobre 35 g', imagen: 'assets/img/products/variantes/5901330072871.webp' }
  ],

  'vitamin-multiple-sport':    [{ codigo: '5901330043628', sabor: '', icono: '💊', tamano: '60 cápsulas', imagen: 'assets/img/products/variantes/5901330043628.png' }],
  'vitamin-multiple-sport-40': [{ codigo: '5901330054853', sabor: '', icono: '💊', tamano: '60 cápsulas', imagen: 'assets/img/products/variantes/5901330054853.png' }],
  'gold-omega-3-sport':        [{ codigo: '5901330030581', sabor: '', icono: '💊', tamano: '120 cápsulas', imagen: 'assets/img/products/variantes/5901330030581.png' }],
  'arthroblock-forte':         [{ codigo: '5901330055270', sabor: '', icono: '💊', tamano: '60 cápsulas', imagen: 'assets/img/products/variantes/5901330055270.png' }]
};


/* --------------------------------------------------------------------------
   8-quinquies) GALERÍA DE FOTOS POR VARIANTE
   --------------------------------------------------------------------------
   La ficha mostraba UNA foto por producto. Diego viene pidiendo "más
   imágenes, más visual" y acá había material sin usar: la carpeta de fotos
   de producto de marketing (Drive, 17/9/2026) trae entre 2 y 7 tomas de cada
   envase — frente, dorso con la tabla nutricional, perfil, 3/4.

   LA CLAVE ES EL CÓDIGO DE BARRAS, NO EL PRODUCTO
   ----------------------------------------------
   Porque las fotos son de un envase concreto: la bolsa de Frutilla de 700 g
   no es la de Doble Chocolate de 2270 g. Si la galería colgara del producto,
   al elegir "Frutilla" se verían fotos de chocolate. Colgando del código, la
   galería cambia junto con el selector de sabor, que es lo correcto.

   CÓMO SE ARMARON
   ---------------
   herramientas/armar-galeria-productos.ps1. Recorta cada foto al envase y lo
   recentra, para que todas se vean del mismo tamaño aunque las tomas vengan
   distintas; y descarta las de canto (el envase más de 4 veces más largo que
   ancho), que se leen como un palito. De 63 fotos entraron 57.

   Para agregar más: dejar los originales en una carpeta con el nombre
   <codigo>__<n>.jpg y volver a correr el script.

   Lo que NO está acá no se dibuja: un código sin entrada muestra la ficha
   como siempre, con el packshot solo.
   -------------------------------------------------------------------------- */
const VITALICA_GALERIA = {
  /* AMINO EAA XPLODE  ·  8/10/2026
     ------------------------------------------------------------------------
     El dorso del envase, con la tabla nutricional completa. Facu mandó las
     dos fotos y preguntó por qué se veía una sola: la había puesto en la
     galería de la FICHA (data-fichas.js), que es otra lista. La tira de
     miniaturas debajo de la foto grande sale de acá, por código de barras.

     Va repetida en los tres sabores a propósito: el dorso es el mismo envase
     para los tres, y si estuviera en uno solo la segunda miniatura
     aparecería y desaparecería al cambiar de sabor, que se lee como un error
     de carga. */
  '5901330062889': ['assets/img/products/nutricional/amino-eaa-xplode.webp'],
  '5901330070785': ['assets/img/products/nutricional/amino-eaa-xplode.webp'],
  '5901330062872': ['assets/img/products/nutricional/amino-eaa-xplode.webp'],

  '5901330024221': [                    'assets/img/products/galeria/5901330024221-1.jpg',
                    'assets/img/products/galeria/5901330024221-2.jpg'
  ],
  '5901330026447': [                    'assets/img/products/galeria/5901330026447-1.jpg',
                    'assets/img/products/galeria/5901330026447-2.jpg',
                    'assets/img/products/galeria/5901330026447-3.jpg'
  ],
  '5901330026461': [                    'assets/img/products/galeria/5901330026461-1.jpg',
                    'assets/img/products/galeria/5901330026461-2.jpg',
                    'assets/img/products/galeria/5901330026461-3.jpg'
  ],
  '5901330030581': [                    'assets/img/products/galeria/5901330030581-1.jpg',
                    'assets/img/products/galeria/5901330030581-2.jpg',
                    'assets/img/products/galeria/5901330030581-3.jpg',
                    'assets/img/products/galeria/5901330030581-4.jpg'
  ],
  '5901330037726': [                    'assets/img/products/galeria/5901330037726-1.jpg',
                    'assets/img/products/galeria/5901330037726-2.jpg'
  ],
  '5901330037986': [                    'assets/img/products/galeria/5901330037986-1.jpg',
                    'assets/img/products/galeria/5901330037986-2.jpg',
                    'assets/img/products/galeria/5901330037986-3.jpg'
  ],
  '5901330038006': [                    'assets/img/products/galeria/5901330038006-1.jpg',
                    'assets/img/products/galeria/5901330038006-2.jpg'
  ],
  '5901330043628': [                    'assets/img/products/galeria/5901330043628-1.jpg',
                    'assets/img/products/galeria/5901330043628-2.jpg',
                    'assets/img/products/galeria/5901330043628-3.jpg',
                    'assets/img/products/galeria/5901330043628-4.jpg'
  ],
  '5901330044496': [                    'assets/img/products/galeria/5901330044496-1.jpg',
                    'assets/img/products/galeria/5901330044496-2.jpg',
                    'assets/img/products/galeria/5901330044496-3.jpg',
                    'assets/img/products/galeria/5901330044496-4.jpg',
                    'assets/img/products/galeria/5901330044496-5.jpg'
  ],
  '5901330044861': [                    'assets/img/products/galeria/5901330044861-1.jpg',
                    'assets/img/products/galeria/5901330044861-2.jpg',
                    'assets/img/products/galeria/5901330044861-3.jpg'
  ],
  '5901330054853': [                    'assets/img/products/galeria/5901330054853-1.jpg',
                    'assets/img/products/galeria/5901330054853-2.jpg',
                    'assets/img/products/galeria/5901330054853-3.jpg',
                    'assets/img/products/galeria/5901330054853-4.jpg'
  ],
  '5901330055270': [                    'assets/img/products/galeria/5901330055270-1.jpg',
                    'assets/img/products/galeria/5901330055270-2.jpg',
                    'assets/img/products/galeria/5901330055270-3.jpg',
                    'assets/img/products/galeria/5901330055270-4.jpg',
                    'assets/img/products/galeria/5901330055270-5.jpg',
                    'assets/img/products/galeria/5901330055270-6.jpg',
                    'assets/img/products/galeria/5901330055270-7.jpg'
  ],
  '5901330056291': [                    'assets/img/products/galeria/5901330056291-1.jpg',
                    'assets/img/products/galeria/5901330056291-2.jpg',
                    'assets/img/products/galeria/5901330056291-3.jpg'
  ],
  '5901330063985': ['assets/img/products/galeria/5901330063985-1.jpg'],
  '5901330064029': [                    'assets/img/products/galeria/5901330064029-1.jpg',
                    'assets/img/products/galeria/5901330064029-2.jpg',
                    'assets/img/products/galeria/5901330064029-3.jpg',
                    'assets/img/products/galeria/5901330064029-4.jpg'
  ],
  '5901330077739': [                    'assets/img/products/galeria/5901330077739-1.jpg',
                    'assets/img/products/galeria/5901330077739-2.jpg',
                    'assets/img/products/galeria/5901330077739-3.jpg'
  ],
  '5901330081705': [                    'assets/img/products/galeria/5901330081705-1.jpg',
                    'assets/img/products/galeria/5901330081705-2.jpg',
                    'assets/img/products/galeria/5901330081705-3.jpg'
  ],
  '5901330088261': [                    'assets/img/products/galeria/5901330088261-1.jpg',
                    'assets/img/products/galeria/5901330088261-2.jpg'
  ]
};


/* LAS TOMAS DE GRUPO VALEN PARA TODAS LAS VARIANTES QUE SALEN EN LA FOTO
   --------------------------------------------------------------------------
   Olimp no fotografió cada sabor por separado: hay tomas donde salen los
   tres envases juntos, y el archivo se llama con los tres códigos. Esas
   fotos muestran de verdad a cada una de esas variantes, así que se apuntan
   desde todas. Las líneas de abajo no duplican archivos: reutilizan el mismo.

   El caso de Redweiler además ya estaba comprobado: los tres sabores tienen
   el frente del envase idéntico, no hay nada que los distinga de frente.
   -------------------------------------------------------------------------- */
VITALICA_GALERIA['5901330024214'] = VITALICA_GALERIA['5901330024221'];  // Iso Plus 700 g
VITALICA_GALERIA['5901330024207'] = VITALICA_GALERIA['5901330024221'];
VITALICA_GALERIA['5901330037924'] = VITALICA_GALERIA['5901330037726'];  // Iso Plus 1505 g
VITALICA_GALERIA['5901330044373'] = VITALICA_GALERIA['5901330044496'];  // Whey 2270 g
VITALICA_GALERIA['5901330087189'] = VITALICA_GALERIA['5901330044496'];
VITALICA_GALERIA['5901330046094'] = VITALICA_GALERIA['5901330044861'];  // Redweiler
VITALICA_GALERIA['5901330046599'] = VITALICA_GALERIA['5901330044861'];


/* --------------------------------------------------------------------------
   8-quater) CAMPAÑAS  ·  etiquetas y promociones por producto
   --------------------------------------------------------------------------
   Se edita desde el panel (admin.html → "Etiquetas y promociones") o acá.

   POR QUÉ ESTO NO VIENE DE ODOO
   -----------------------------
   El precio y el stock SÍ vienen de Odoo, porque son hechos del inventario y
   tienen un único dueño. "Nuevo", "Lanzamiento" o "Promo" son decisiones de
   marketing: cambian por campaña, no por movimiento de stock.

   Odoo no sabe si algo es un lanzamiento en la web. Sabe cuándo se creó el
   producto — y un producto cargado hace ocho meses puede lanzarse hoy, o una
   reposición del mismo código no es una novedad para el cliente. Por eso lo
   decide una persona, no el ERP.

   LO IMPORTANTE: LAS FECHAS
   -------------------------
   Todo tiene vencimiento. Una etiqueta "Nuevo" puesta en marzo sigue diciendo
   "Nuevo" en diciembre si nadie la saca, y eso le quita credibilidad a todas
   las demás. Acá se apagan solas: pasada la fecha, desaparecen sin que nadie
   tenga que acordarse.

   Formato de fecha: AAAA-MM-DD (ej. 2026-09-30). Vacío = sin vencimiento.

   LA PROMO ES UN PORCENTAJE, NO UN PRECIO FIJO
   --------------------------------------------
   Porque cada sabor y tamaño tiene su propio precio: un 15% se aplica bien a
   los nueve Whey, un precio fijo de Gs. 300.000 sería un regalo en el envase
   de 2270 g. El descuento se calcula sobre el precio que manda Odoo.
   -------------------------------------------------------------------------- */
const VITALICA_CAMPANAS = {

  'whey-protein-complex': {
    etiqueta: 'Lanzamiento',
    etiquetaHasta: '',              // ej. '2026-09-30'
    promo: { activa: false, descuento: 0, texto: '', desde: '', hasta: '' }
  },

  'redweiler': {
    etiqueta: 'Nuevo',
    etiquetaHasta: '',
    promo: { activa: false, descuento: 0, texto: '', desde: '', hasta: '' }
  },

  'vitamin-multiple-sport-40': {
    etiqueta: 'Nuevo',
    etiquetaHasta: '',
    promo: { activa: false, descuento: 0, texto: '', desde: '', hasta: '' }
  }

  /* Los productos que no están acá simplemente no tienen etiqueta ni promo.
     Para agregar uno, copiá un bloque y cambiá el id. O usá el panel, que
     los lista todos sin que haya que escribir nada. */
};


/* --------------------------------------------------------------------------
   Helpers de acceso a los datos
   -------------------------------------------------------------------------- */
/* --------------------------------------------------------------------------
   8-sexies) DICCIONARIO DEL BUSCADOR
   --------------------------------------------------------------------------
   POR QUÉ EXISTE

   El buscador compara lo que se escribe contra el texto del producto. Eso
   falla justo en las búsquedas más obvias, porque el cliente no busca por el
   nombre del producto — busca por lo que quiere resolver.

   Nadie escribe "Knockout 2.0": escribe "pre entreno". Nadie escribe "Iso
   Plus": escribe "isotónica" o "hidratación". Y ninguna de esas palabras
   estaba en la ficha, así que el buscador devolvía "sin resultados" teniendo
   el producto en la tienda.

   Acá cada palabra que puede escribir una persona se traduce a las palabras
   que SÍ están en los datos. Es una tabla y se edita a mano a propósito: son
   diez productos, no hace falta nada más complicado, y así queda a la vista
   qué se busca con qué.

   REGLAS PARA EDITARLA
     · Las claves van sin tildes y en minúscula: el buscador normaliza antes
       de comparar, así que "proteina" ya cubre "proteína" y "PROTEINA".
     · También compara sin espacios ni guiones, así que "preentreno" cubre
       "pre entreno" y "pre-entreno" sin cargar las tres.
     · Si se agrega un producto nuevo, agregar acá cómo lo va a buscar la
       gente. Es la parte que más se olvida.
   -------------------------------------------------------------------------- */
const VITALICA_SINONIMOS = {
  /* Por momento del entrenamiento */
  'preentreno':      ['knockout', 'redweiler', 'beta alanine', 'enfoque', 'fuerza'],
  'preworkout':      ['knockout', 'redweiler', 'beta alanine', 'enfoque', 'fuerza'],
  'postentreno':     ['whey', 'protein', 'iso plus', 'construccion muscular'],
  'intraentreno':    ['iso plus', 'resistencia'],

  /* Por lo que la persona quiere lograr */
  'masa':            ['whey', 'protein', 'construccion muscular'],
  'musculo':         ['whey', 'protein', 'construccion muscular', 'creatine'],
  'volumen':         ['whey', 'protein', 'construccion muscular'],
  'recuperacion':    ['whey', 'protein', 'iso plus'],
  'energia':         ['knockout', 'redweiler', 'iso plus', 'resistencia'],
  'cansancio':       ['vita min', 'multiple sport', 'iso plus', 'vitalidad'],
  'fuerza':          ['creatine', 'knockout', 'redweiler'],
  'potencia':        ['creatine', 'knockout', 'redweiler'],
  'resistencia':     ['iso plus', 'beta alanine'],
  'concentracion':   ['knockout', 'enfoque'],
  'foco':            ['knockout', 'enfoque'],
  'defensas':        ['vita min', 'multiple sport', 'gold omega', 'vitalidad'],
  'inmunidad':       ['vita min', 'multiple sport', 'vitalidad'],

  /* Por el tipo de producto */
  'proteina':        ['whey', 'protein'],
  'protein':         ['whey'],
  'suero':           ['whey', 'protein'],
  'creatina':        ['creatine', 'monohydrate'],
  'isotonica':       ['iso plus', 'resistencia'],
  'isotonico':       ['iso plus', 'resistencia'],
  'hidratacion':     ['iso plus'],
  'electrolitos':    ['iso plus'],
  'sales':           ['iso plus'],
  'vitaminas':       ['vita min', 'multiple sport', 'vitalidad'],
  'multivitaminico': ['vita min', 'multiple sport'],
  'omega':           ['gold omega', 'omega 3'],
  'aceite':          ['gold omega', 'omega 3'],
  'pescado':         ['gold omega', 'omega 3'],
  'colageno':        ['arthroblock'],
  'articulaciones':  ['arthroblock'],
  'articular':       ['arthroblock'],
  'rodilla':         ['arthroblock'],
  'rodillas':        ['arthroblock'],
  'cafeina':         ['knockout', 'redweiler'],
  'oxido':           ['redweiler'],
  'bombeo':          ['redweiler'],
  'pump':            ['redweiler'],
  'betaalanina':     ['beta alanine', 'xplode'],
  'aminoacidos':     ['whey', 'protein', 'beta alanine'],

  /* Por formato */
  'capsulas':        ['capsulas'],
  'pastillas':       ['capsulas'],
  'comprimidos':     ['capsulas'],
  'polvo':           ['powder', 'g'],
  'bolsa':           ['whey', 'protein'],

  /* Por la persona */
  'mayores':         ['40'],
  'adultos':         ['40'],
  'cuarenta':        ['40'],
  'mujer':           ['vita min', 'multiple sport', 'whey'],
  'hombre':          ['vita min', 'multiple sport', 'whey'],

  /* Marca: mucha gente busca por la marca, no por el producto */
  'olimp':           ['whey', 'creatine', 'iso plus', 'knockout', 'redweiler',
                      'gold omega', 'vita min', 'arthroblock', 'beta alanine']
};


const Datos = {
  producto: function (id) {
    return VITALICA_PRODUCTOS.find(function (p) { return p.id === id; });
  },
  categoria: function (id) {
    return VITALICA_CATEGORIAS.find(function (c) { return c.id === id; });
  },
  porCategoria: function (idCategoria) {
    return VITALICA_PRODUCTOS.filter(function (p) {
      return p.categoria === idCategoria || (p.categoriasExtra || []).indexOf(idCategoria) !== -1;
    });
  },
  destacados: function () {
    return VITALICA_PRODUCTOS.filter(function (p) { return p.destacado; });
  },
  meta: function (id) {
    return VITALICA_METAS.find(function (m) { return m.id === id; });
  },
  // Productos de una meta (unión de sus categorías, sin repetir)
  porMeta: function (idMeta) {
    var m = this.meta(idMeta);
    if (!m) return [];
    var vistos = {}, res = [];
    VITALICA_PRODUCTOS.forEach(function (p) {
      var cats = [p.categoria].concat(p.categoriasExtra || []);
      var coincide = cats.some(function (c) { return m.categorias.indexOf(c) !== -1; });
      if (coincide && !vistos[p.id]) { vistos[p.id] = 1; res.push(p); }
    });
    return res;
  },
  // Guía de uso de un producto (objeto de VITALICA_GUIAS)
  guia: function (id) {
    return (typeof VITALICA_GUIAS !== 'undefined') ? VITALICA_GUIAS[id] : null;
  },
  // Ficha técnica de un producto (stats, sabores, página del catálogo PDF)
  ficha: function (id) {
    return (typeof VITALICA_FICHAS !== 'undefined') ? VITALICA_FICHAS[id] : null;
  },

  /* ---- VARIANTES (sabor + presentación) --------------------------------- */

  // Todas las variantes de un producto. [] si no tiene (se vende una sola).
  variantes: function (id) {
    return (typeof VITALICA_VARIANTES !== 'undefined' && VITALICA_VARIANTES[id]) || [];
  },

  // Una variante por su código de barras.
  variante: function (id, codigo) {
    return this.variantes(id).find(function (v) { return v.codigo === codigo; }) || null;
  },

  // ¿Hay algo que elegir? Con una sola variante no tiene sentido preguntar.
  tieneOpciones: function (id) {
    return this.variantes(id).length > 1;
  },

  /* Fotos extra de una variante, por código de barras. Vacío si no hay: la
     ficha lo trata como "esta variante todavía no tiene galería". */
  galeria: function (codigo) {
    return (typeof VITALICA_GALERIA !== 'undefined' && VITALICA_GALERIA[codigo]) || [];
  },


  /* ------------------------------------------------------------------------
     BUSCADOR
     ------------------------------------------------------------------------
     Antes era un indexOf() contra el texto del producto. Fallaba en lo más
     común por tres motivos, y los tres se arreglan acá:

       1. "preentreno" no encontraba "pre-entreno", porque el guión cuenta
          como carácter. Ahora se compara también la versión sin espacios ni
          signos, así que las tres formas de escribirlo caen en el mismo lado.
       2. "isotónica" no encontraba nada, porque esa palabra no está en la
          ficha del Iso Plus. Para eso está VITALICA_SINONIMOS.
       3. "proteina chocolate" no encontraba nada, porque buscaba la frase
          entera. Ahora cada palabra se busca por separado y tienen que estar
          todas — pero cada una puede estar por sí misma o por un sinónimo.

     Además ordena: lo que coincide en el nombre va antes que lo que coincide
     en un párrafo del medio de la descripción. Sin eso, buscar "chocolate"
     podía devolver primero un producto que menciona el chocolate de pasada.
     ------------------------------------------------------------------------ */

  /* Deja el texto comparable: minúscula, sin tildes y sin signos. */
  clave: function (t) {
    return String(t || '').toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  /* Todo el texto por el que se puede encontrar un producto, separado en
     tres canastas según cuánto significa una coincidencia ahí. */
  textoDeBusqueda: function (p) {
    var cat = this.categoria(p.categoria);
    var variantes = this.variantes(p.id);
    var metas = VITALICA_METAS.filter(function (m) {
      return m.categorias.indexOf(p.categoria) !== -1;
    }).map(function (m) { return m.nombre + ' ' + m.accion; }).join(' ');

    return {
      // El nombre del producto. Coincidir acá es lo que más vale.
      nombre: this.clave(p.nombre + ' olimp'),
      // Sabor, tamaño, categoría, meta y etiquetas: lo que la gente filtra.
      atributos: this.clave(
        (cat ? cat.nombre : '') + ' ' + metas + ' ' + (p.tags || []).join(' ') + ' ' +
        variantes.map(function (v) { return v.sabor + ' ' + v.tamano; }).join(' ')),
      // El texto largo. Vale, pero menos.
      cuerpo: this.clave(
        (p.resumen || '') + ' ' + (p.descripcion || '') + ' ' +
        (p.bandaBeneficio || '') + ' ' +
        (p.beneficios || []).map(function (b) { return b.titulo + ' ' + b.texto; }).join(' ') + ' ' +
        (p.ingredientes || []).map(function (i) { return i.nombre + ' ' + i.texto; }).join(' '))
    };
  },

  /* ¿Aparece `aguja` en `pajar`? Por palabra, aceptando el principio de una
     palabra ("creat" encuentra "creatine") y también la versión pegada, que
     es lo que hace que "preentreno" encuentre "pre entreno". */
  hayCoincidencia: function (pajar, aguja) {
    if (!aguja) return false;
    if ((' ' + pajar).indexOf(' ' + aguja) !== -1) return true;
    return pajar.replace(/ /g, '').indexOf(aguja.replace(/ /g, '')) !== -1;
  },

  /* Una palabra escrita por la persona y todo lo que puede querer decir.

     EL DICCIONARIO TAMBIÉN PERDONA DEDAZOS, y esto importa más de lo que
     parece. "creatna" no se parece a nada de la ficha del producto, que dice
     "Creatine Monohydrate" en inglés — está a dos letras. Pero sí se parece
     a la clave 'creatina' del diccionario, que está a UNA. Buscando primero
     la clave y expandiendo desde ahí, "creatna" llega al producto igual.

     Lo mismo con "isotonika" → 'isotonica' → Iso Plus, o "protena" →
     'proteina' → Whey. Sin este paso, las tres daban cero resultados.

     El orden es a propósito: primero la palabra tal cual, después sus
     sinónimos, y recién al final los del término corregido. Lo escrito bien
     siempre gana. */
  expansiones: function (palabra) {
    var lista = [palabra];
    var yo = this;

    function sumar(clave) {
      var sin = VITALICA_SINONIMOS[clave] || [];
      sin.forEach(function (t) { lista.push(yo.clave(t)); });
    }

    if (typeof VITALICA_SINONIMOS === 'undefined') return lista;

    if (VITALICA_SINONIMOS[palabra]) {
      sumar(palabra);
      return lista;   // escrita bien: no hace falta buscar parecidos
    }

    // Mal escrita: se busca la clave más cercana y se expande por ahí.
    var tolerancia = this.erroresPermitidos(palabra);
    if (!tolerancia) return lista;

    var mejorClave = null;
    var mejorDist = tolerancia + 1;
    Object.keys(VITALICA_SINONIMOS).forEach(function (k) {
      if (Math.abs(k.length - palabra.length) > tolerancia) return;
      var d = yo.distancia(k, palabra);
      if (d < mejorDist) { mejorDist = d; mejorClave = k; }
    });
    if (mejorClave) { lista.push(mejorClave); sumar(mejorClave); }
    return lista;
  },


  /* ------------------------------------------------------------------------
     TOLERANCIA A ERRORES DE TIPEO
     ------------------------------------------------------------------------
     "creatna", "protena", "artroblock". La gente escribe rápido, y sobre todo
     desde el teléfono. Sin esto, cada dedazo devuelve "sin resultados" con el
     producto ahí, en una tienda de diez.

     Se mide la distancia de edición: cuántas letras hay que cambiar, agregar
     o sacar para pasar de una palabra a la otra. Es el algoritmo clásico de
     Levenshtein, implementado con una sola fila en vez de la matriz entera
     porque para comparar palabras sueltas no hace falta más.

     CUÁNTO SE PERDONA, Y POR QUÉ NO MÁS
       hasta 4 letras  → nada. "iso" y "oso" están a una letra y no son lo
                         mismo; perdonar acá llenaría todo de ruido.
       5 a 7 letras    → 1 error.
       8 o más         → 2 errores.

     El corte no es caprichoso: cuanto más larga la palabra, menos probable es
     que dos distintas se parezcan tanto por casualidad.
     ------------------------------------------------------------------------ */
  distancia: function (a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    // Atajo barato: si difieren mucho de largo, ya se pasaron del límite.
    if (Math.abs(a.length - b.length) > 2) return 99;

    var fila = [];
    for (var j = 0; j <= b.length; j++) fila[j] = j;

    for (var i = 1; i <= a.length; i++) {
      var anterior = fila[0];
      fila[0] = i;
      for (var k = 1; k <= b.length; k++) {
        var guardado = fila[k];
        fila[k] = (a.charAt(i - 1) === b.charAt(k - 1))
          ? anterior
          : Math.min(anterior + 1, fila[k] + 1, fila[k - 1] + 1);
        anterior = guardado;
      }
    }
    return fila[b.length];
  },

  erroresPermitidos: function (palabra) {
    if (palabra.length <= 4) return 0;
    if (palabra.length <= 7) return 1;
    return 2;
  },

  /* ¿Alguna palabra del pajar se parece a la aguja, aunque esté mal escrita? */
  seParece: function (pajar, aguja) {
    var tolerancia = this.erroresPermitidos(aguja);
    if (!tolerancia) return false;
    var palabras = pajar.split(' ');
    for (var i = 0; i < palabras.length; i++) {
      var w = palabras[i];
      // Solo contra palabras de largo parecido: comparar "creatna" contra
      // "de" no aporta nada y cuesta.
      if (Math.abs(w.length - aguja.length) > tolerancia) continue;
      if (this.distancia(w, aguja) <= tolerancia) return true;
    }
    return false;
  },

  /* ------------------------------------------------------------------------
     LAS GUÍAS TAMBIÉN SE BUSCAN
     ------------------------------------------------------------------------
     Media tienda de suplementos se busca con preguntas, no con nombres:
     "cómo tomar creatina", "para qué sirve la proteína". Esas respuestas
     están escritas en las guías de uso, pero el buscador solo miraba los
     productos y devolvía el envase, que no contesta la pregunta.

     Van después de los productos y marcadas como guía, para que nadie
     confunda un artículo con algo que se compra.
     ------------------------------------------------------------------------ */
  buscarGuias: function (consulta, limite) {
    if (typeof VITALICA_ARTICULOS === 'undefined') return [];
    var q = this.clave(consulta);
    if (!q) return [];
    var palabras = q.split(' ');
    var yo = this;

    var puntuados = VITALICA_ARTICULOS.map(function (a) {
      var titulo = yo.clave(a.titulo + ' ' + (a.tema || ''));
      var cuerpo = yo.clave(a.resumen || '');
      var puntos = 0;

      var todas = palabras.every(function (palabra) {
        var mejor = 0;
        yo.expansiones(palabra).forEach(function (alt, i) {
          var descuento = i === 0 ? 1 : 0.6;
          if (yo.hayCoincidencia(titulo, alt)) mejor = Math.max(mejor, 6 * descuento);
          if (yo.hayCoincidencia(cuerpo, alt)) mejor = Math.max(mejor, 2 * descuento);
        });
        if (!mejor && yo.seParece(titulo + ' ' + cuerpo, palabra)) mejor = 1;
        puntos += mejor;
        return mejor > 0;
      });

      return todas ? { articulo: a, puntos: puntos } : null;
    }).filter(Boolean);

    puntuados.sort(function (a, b) { return b.puntos - a.puntos; });
    return puntuados.slice(0, limite || 2).map(function (r) { return r.articulo; });
  },

  /* Lo que se ofrece cuando el campo está vacío. No es decoración: en una
     tienda de diez productos, la mayoría no sabe qué escribir, y una lista
     de atajos convierte mejor que un campo en blanco. Son las búsquedas que
     tienen sentido para este catálogo, no un top inventado. */
  busquedasSugeridas: function () {
    return ['Pre-entreno', 'Proteína', 'Creatina', 'Isotónica', 'Vitaminas', 'Omega 3'];
  },

  buscar: function (consulta, limite) {
    var q = this.clave(consulta);
    if (!q) return [];
    var yo = this;

    /* "pre entreo" son dos palabras, y ninguna de las dos por separado llega
       a nada. Pegadas son "preentreo", que está a una letra de la clave
       'preentreno'. Por eso la consulta entera se prueba también como un
       solo término: si el diccionario la reconoce, se busca por eso y se
       dejan de lado las palabras sueltas. */
    var pegada = q.replace(/ /g, '');
    var palabras = q.split(' ');
    if (palabras.length > 1) {
      var comoUna = this.expansiones(pegada);
      if (comoUna.length > 1) palabras = [pegada];
    }

    var puntuados = VITALICA_PRODUCTOS.map(function (p) {
      var t = yo.textoDeBusqueda(p);
      var puntos = 0;

      // TODAS las palabras tienen que encontrarse en algún lado. Si una sola
      // no aparece, el producto no es lo que se está buscando.
      var todas = palabras.every(function (palabra) {
        var mejor = 0;
        yo.expansiones(palabra).forEach(function (alt, i) {
          // Un sinónimo vale menos que la palabra tal cual se escribió.
          var descuento = i === 0 ? 1 : 0.6;
          if (yo.hayCoincidencia(t.nombre, alt))    mejor = Math.max(mejor, 10 * descuento);
          if (yo.hayCoincidencia(t.atributos, alt)) mejor = Math.max(mejor, 5 * descuento);
          if (yo.hayCoincidencia(t.cuerpo, alt))    mejor = Math.max(mejor, 1 * descuento);
        });

        /* Último recurso: la palabra escrita con un dedazo. Vale poco (2)
           para que un producto que coincide de verdad siempre gane a uno que
           coincide por parecido. Se prueba solo si no coincidió nada antes,
           porque es la comparación más cara de las tres. */
        if (!mejor && yo.seParece(t.nombre + ' ' + t.atributos, palabra)) mejor = 2;

        puntos += mejor;
        return mejor > 0;
      });

      // Un empujón a los destacados, para desempatar entre dos que valen igual.
      if (p.destacado) puntos += 0.5;
      return todas ? { producto: p, puntos: puntos } : null;
    }).filter(Boolean);

    puntuados.sort(function (a, b) { return b.puntos - a.puntos; });
    return puntuados.slice(0, limite || 6).map(function (r) { return r.producto; });
  },

  // Sabores distintos, en el orden en que están cargados y sin repetir.
  sabores: function (id) {
    var vistos = {}, res = [];
    this.variantes(id).forEach(function (v) {
      if (!v.sabor) return;

      // La foto del envase EN ESE SABOR, que es como lo muestra BPN: en vez
      // de una pastilla que dice "Doble Chocolate", el frasco de chocolate.
      // Se toma la del primer tamaño que tenga foto — el envase de 700 g y el
      // de 2.270 g del mismo sabor son la misma etiqueta.
      if (!vistos[v.sabor]) {
        vistos[v.sabor] = res.length + 1;
        res.push({ nombre: v.sabor, icono: v.icono, imagen: v.imagen || '' });
      } else if (v.imagen && !res[vistos[v.sabor] - 1].imagen) {
        res[vistos[v.sabor] - 1].imagen = v.imagen;
      }
    });
    return res;
  },

  // Presentaciones distintas.
  tamanos: function (id) {
    var vistos = {}, res = [];
    this.variantes(id).forEach(function (v) {
      if (v.tamano && !vistos[v.tamano]) { vistos[v.tamano] = 1; res.push(v.tamano); }
    });
    return res;
  },

  /* Presentaciones en las que EXISTE un sabor dado.
     Sirve para no ofrecer combinaciones imposibles: el Whey sabor Cookies
     no viene en 2270 g, así que al elegirlo esa presentación se apaga. */
  tamanosDe: function (id, sabor) {
    return this.variantes(id)
      .filter(function (v) { return !sabor || v.sabor === sabor; })
      .map(function (v) { return v.tamano; });
  },

  /* Precio de una variante puntual.
     Lo publica sync-odoo-precios.py en window.VITALICA_PRECIOS_VARIANTE.
     Si todavía no está (el sync viejo no lo generaba), devolvemos null y el
     sitio sigue mostrando el precio "desde" del producto — nunca un precio
     inventado. */
  precioVariante: function (codigo) {
    /* El mayorista manda. Si hay una lista cargada para este cliente y este
       código está en ella, ese es su precio y no el de góndola. Se devuelve
       el primer corte (el de una unidad); los descuentos por cantidad los
       resuelve precioPorCantidad(), que es la que usa el carrito. */
    var may = this.precioMayorista(codigo, 1);
    if (may != null) return may;

    return this.precioGondola(codigo);
  },

  /* El precio de góndola, sin mirar si hay lista mayorista.
     Existe desde el 19/10/2026 para poder mostrar los dos números juntos:
     el de góndola tachado y abajo el que le toca a esa persona. Antes
     precioVariante() era el único camino y devolvía uno u otro, así que el
     cliente veía el precio bajo sin enterarse de que era un precio especial
     —y un descuento que no se ve es un descuento que no agradece nadie. */
  precioGondola: function (codigo) {
    var tabla = (typeof window !== 'undefined' && window.VITALICA_PRECIOS_VARIANTE) || null;
    if (!tabla || codigo == null) return null;
    var v = tabla[codigo];
    return (v == null || v === '') ? null : Number(v);
  },

  /**
   * Los dos precios de una variante, para pintarlos juntos.
   *
   * Devuelve { gondola, especial } donde especial es null cuando no hay
   * precio acordado, o cuando el acordado NO es más barato: mostrar "antes
   * 100.000, tu precio 100.000" es ruido, y "tu precio 120.000" sería una
   * mala noticia disfrazada de beneficio.
   */
  preciosDe: function (codigo, cantidad) {
    var gondola  = this.precioGondola(codigo);
    var especial = this.precioMayorista(codigo, cantidad || 1);

    if (especial == null || gondola == null || especial >= gondola) {
      return { gondola: gondola, especial: null };
    }
    return { gondola: gondola, especial: especial };
  },

  /**
   * Lo mismo pero para un PRODUCTO entero, que es lo que muestra la tarjeta
   * del catálogo: el precio más barato entre sus variantes.
   *
   * Existe desde el 19/10/2026 porque sin esto la grilla seguía mostrando el
   * precio de góndola mientras la ficha mostraba el especial. El mismo
   * producto con dos números distintos en dos pantallas del mismo sitio es
   * la clase de cosa que hace que alguien no termine de comprar.
   *
   * Devuelve { gondola, especial } con especial = null cuando no hay precio
   * acordado para ninguna variante.
   */
  preciosDeProducto: function (idProducto, precioGondolaProducto) {
    var gondola = (precioGondolaProducto == null) ? null : Number(precioGondolaProducto);
    if (!this.esMayorista()) return { gondola: gondola, especial: null };

    /* LOS DOS NÚMEROS SALEN DE LA MISMA VARIANTE  ·  19/10/2026
       ------------------------------------------------------------------
       La primera versión tomaba el precio mayorista MÁS BARATO entre todas
       las variantes. Salió a producción y la grilla mostró esto:

           Whey Protein Complex    Gs. 330.000 tachado → Gs. 14.000

       Catorce mil guaraníes. Varios productos tienen un sobre de 35 g, y
       ese sobre mayorista cuesta más o menos eso: el mínimo lo ganaba
       siempre el sobre, mientras el precio tachado seguía siendo el de la
       bolsa de 700 g. Dos presentaciones distintas, una al lado de la otra,
       como si fueran la misma.

       Ahora se elige UNA variante —la más barata de góndola, que es la que
       el precio del producto ya representa— y de ESA salen los dos números.
       Si esa variante no tiene precio mayorista cargado, no se muestra nada
       especial: antes un número incomparable, mejor ninguno. */
    if (gondola === null) return { gondola: null, especial: null };

    /* Se busca entre las variantes que valen EXACTAMENTE lo que muestra la
       tarjeta. En el Whey hay seis que valen 330.000 —las de 700 g en
       distintos sabores— y nueve que no, incluidos los sobres de 35 g a
       20.000. El precio del producto representa a las primeras.

       Tomar el mínimo entre todas era lo que ponía "Gs. 14.000" debajo de un
       "Gs. 330.000" tachado: el mínimo lo ganaba el sobre. Igualando el
       precio de góndola, los dos números hablan de la misma presentación. */
    var vs = this.variantes(idProducto);
    var especial = null;

    for (var i = 0; i < vs.length; i++) {
      if (this.precioGondola(vs[i].codigo) !== gondola) continue;
      var e = this.precioMayorista(vs[i].codigo, 1);
      if (e != null && (especial === null || e < especial)) especial = e;
    }

    /* Si ninguna variante de ese precio tiene mayorista cargado, no se
       inventa nada: mejor sin precio especial que con uno incomparable. */
    if (especial === null || especial >= gondola) {
      return { gondola: gondola, especial: null };
    }
    return { gondola: gondola, especial: especial };
  },

  /* ---- PRECIOS MAYORISTAS  ·  12/10/2026 --------------------------------
     La lista la trae main.js de api/precios-mayorista.php y la deja en
     window.VITALICA_MAYORISTA. Nunca viene en un archivo del sitio: si
     viajara en precios.js la vería el cliente minorista y la competencia.

     La forma es, por código de barras, los cortes ordenados de menor a mayor:

        { '5901330063985': [ {desde:1,  precio:248000},
                             {desde:6,  precio:240000},
                             {desde:12, precio:232000} ] }

     Sin sesión de mayorista el objeto no existe y todo esto devuelve null,
     así que el sitio se comporta exactamente como antes. Es importante que
     sea así y no al revés: un error acá tiene que terminar en precio de
     góndola, nunca en precio mayorista para cualquiera. */
  _cortesMayorista: function (codigo) {
    var m = (typeof window !== 'undefined' && window.VITALICA_MAYORISTA) || null;
    if (!m || !m.precios || codigo == null) return null;
    var cortes = m.precios[codigo];
    return (Array.isArray(cortes) && cortes.length) ? cortes : null;
  },

  /** ¿Este navegador está viendo precios mayoristas? */
  esMayorista: function () {
    var m = (typeof window !== 'undefined' && window.VITALICA_MAYORISTA) || null;
    return !!(m && m.mayorista);
  },

  /** El precio mayorista de un código para una cantidad dada, o null.
   *
   *  Se elige el corte más alto que la cantidad alcanza: con 8 unidades y
   *  cortes en 1, 6 y 12, manda el de 6. Se recorre de atrás para adelante
   *  porque los cortes vienen ordenados de menor a mayor y el primero que
   *  cumple desde arriba es el que corresponde. */
  precioMayorista: function (codigo, cantidad) {
    var cortes = this._cortesMayorista(codigo);
    if (!cortes) return null;
    var n = Math.max(1, parseInt(cantidad, 10) || 1);
    for (var i = cortes.length - 1; i >= 0; i--) {
      if (n >= Number(cortes[i].desde)) return Number(cortes[i].precio);
    }
    return Number(cortes[0].precio);
  },

  /** Los cortes para mostrarlos en la ficha ("6+ un. Gs. 240.000").
   *  Devuelve [] si no hay lista o si el producto tiene un precio único:
   *  una tabla de un solo renglón no informa nada y ocupa lugar. */
  cortesMayorista: function (codigo) {
    var cortes = this._cortesMayorista(codigo);
    return (cortes && cortes.length > 1) ? cortes.slice() : [];
  },

  /** El precio que hay que cobrar por unidad, mirando la cantidad.
   *  Es la puerta única: la usan el carrito y la ficha, así que no puede
   *  haber dos criterios distintos sobre cuánto sale una unidad. */
  precioPorCantidad: function (codigo, cantidad, precioBase) {
    var may = this.precioMayorista(codigo, cantidad);
    return (may != null) ? may : precioBase;
  },

  /* ---- TARJETAS DE SABOR  ·  12/10/2026 ---------------------------------
     Devuelve la lista de productos CON las tarjetas de sabor intercaladas,
     listas para pintar. Ver VITALICA_SABORES_APARTE más arriba.

     Son objetos armados en el momento a partir del producto padre y de la
     variante real: no se guardan en VITALICA_PRODUCTOS. Eso es lo que evita
     que el sync de Odoo, el carrito o el buscador empiecen a ver un producto
     que no existe.

     Si el sabor o su variante desaparecen —porque se discontinuó— la entrada
     se saltea sola y la grilla queda como si nunca hubiera estado. */
  conSaboresAparte: function (lista) {
    if (typeof VITALICA_SABORES_APARTE === 'undefined' ||
        !Array.isArray(VITALICA_SABORES_APARTE) || !VITALICA_SABORES_APARTE.length) {
      return lista;
    }

    var extra = [];
    var self = this;

    VITALICA_SABORES_APARTE.forEach(function (s) {
      var padre = self.producto(s.producto);
      if (!padre) return;

      var v = self.variantes(s.producto).filter(function (x) {
        return x.codigo === s.codigo;
      })[0];
      if (!v) return;

      /* El precio sale del código de barras, igual que en la ficha. Si Odoo
         todavía no lo publicó, se usa el del producto antes que no mostrar
         ninguno: una tarjeta sin precio se lee como un error.

         GÓNDOLA Y NO precioVariante()  ·  19/10/2026
         precioVariante() ya devuelve el precio mayorista cuando el cliente
         tiene lista. Esta tarjeta nacía entonces con el precio especial
         adentro, sin el de góndola al lado, mientras el resto de la grilla
         mostraba góndola: Diego veía una tarjeta con un número y las demás
         con otro, sin explicación.

         Acá va SIEMPRE el de góndola. Quien pone el precio especial —y el
         tachado arriba— es la tarjeta, en components.js, para todas igual. */
      var precio = self.precioGondola(s.codigo);
      if (precio == null) precio = padre.precio;

      extra.push(Object.assign({}, padre, {
        nombre:        s.nombre || (padre.nombre + ' ' + s.sabor),
        resumen:       s.resumen || padre.resumen,
        imagen:        s.imagen || v.imagen || padre.imagen,
        precio:        precio,
        precioDesde:   false,          // es UN sabor y UN tamaño: no hay "desde"
        tags:          s.tags || ['Nuevo'],
        /* Su propia etiqueta, por encima de la del producto padre. Sin esto
           el Chocolate Dubai salía con el "Lanzamiento" del Whey, que es la
           etiqueta del padre, y se ordenaba entre los viejos. */
        etiquetaForzada: (s.tags && s.tags[0]) || 'Nuevo',
        destacado:     true,
        sinVariantes:  true,           // no mostrar "6 sabores · 4 presentaciones"
        stock:         self.stockVariante(s.codigo),
        enlace:        'producto.html?id=' + s.producto +
                       '&sabor=' + encodeURIComponent(
                         String(s.sabor).toLowerCase().replace(/\s+/g, '-')),
        /* Marca para quien quiera distinguirlas. No se usa para pintar: la
           tarjeta tiene que verse igual que las demás, porque se compra
           igual que las demás. */
        esSabor:       true
      }));
    });

    if (!extra.length) return lista;

    /* Van adelante. Es el motivo por el que existen: que se vean. */
    return extra.concat(lista);
  },

  // Stock de una variante puntual (misma lógica que el precio).
  stockVariante: function (codigo) {
    var tabla = (typeof window !== 'undefined' && window.VITALICA_STOCK_VARIANTE) || null;
    if (!tabla || codigo == null) return null;
    var v = tabla[codigo];
    return (v == null || v === '') ? null : Number(v);
  },

  /* Qué foto mostrar para una variante, en orden de preferencia:
       1) la del sabor      (v.imagen)
       2) la del tamaño     (VITALICA_IMAGEN_POR_TAMANO)
       3) la del producto   (p.imagen)
     El paso 2 existe porque sin él un sabor sin foto propia mostraba el
     envase de otro tamaño. Ver el comentario de la tabla más arriba. */
  imagenVariante: function (idProducto, v, imagenProducto) {
    if (v && v.imagen) return v.imagen;

    /* 2º) El MISMO SABOR en otro tamaño.
       -------------------------------------------------------------------
       Iso Plus tiene foto de Tropic Blue en 1.505 g pero no en 700 g. Sin
       este paso, elegir Tropic Blue en 700 g caía en la foto por tamaño, que
       es la del envase naranja: la persona tocaba "Tropic Blue" y le aparecía
       un envase naranja. Se lee como que el sitio está roto.

       Entre el sabor correcto en otro tamaño y el tamaño correcto en otro
       sabor, gana el sabor: es lo que la persona acaba de elegir y es lo que
       cambia el color del envase.

       PERO el envase lleva el peso impreso en la etiqueta. La foto de Tropic
       Blue dice "1505 g" bien grande, y arriba el selector dice 700 g: sin
       avisar nada, alguien puede creer que compra el grande. Por eso este
       caso viene acompañado de notaFotoVariante(), que lo dice en palabras
       abajo de la foto. */
    var otroTamano = this._fotoDeOtroTamano(idProducto, v);
    if (otroTamano) return otroTamano.imagen;

    /* 3º) La foto que corresponde al tamaño, aunque sea de otro sabor. */
    if (v && v.tamano && typeof VITALICA_IMAGEN_POR_TAMANO !== 'undefined') {
      var porProducto = VITALICA_IMAGEN_POR_TAMANO[idProducto];
      if (porProducto && porProducto[v.tamano]) return porProducto[v.tamano];
    }

    /* 4º) La foto general del producto. Nunca queda un hueco. */
    return imagenProducto;
  },

  /* La foto de ESE sabor en OTRO tamaño, si existe. Devuelve la variante
     entera (no solo la ruta) para poder decir de qué presentación es. */
  _fotoDeOtroTamano: function (idProducto, v) {
    if (!v || !v.sabor) return null;

    /* UN SOBRE NUNCA REEMPLAZA A UNA BOLSA  ·  10/10/2026
       -------------------------------------------------------------------
       Este paso existe para que el SABOR mande sobre el tamaño: entre la
       foto correcta del sabor en otro tamaño y la del tamaño en otro sabor,
       gana el sabor, porque es lo que cambia el color del envase.

       Con los sobres el razonamiento se cae. El Veggie Chocolate de 500 g
       no tiene foto propia y caía en la del sobre de 28 g: la ficha decía
       "500 g" arriba y abajo se veía un sobrecito. No es un envase del
       mismo producto en otra medida, es otra cosa, y al lado del precio de
       la bolsa se lee como un error.

       El bloqueo va en UN SOLO SENTIDO, y esto costó una vuelta: primero lo
       puse simétrico y salió peor. Elegir Chocolate Dubai en sobre se
       quedaba sin candidato y caía en la foto genérica, que es la bolsa
       Doble Chocolate: se perdía el sabor, que es justo lo que este paso
       vino a salvar.

       La asimetría tiene sentido. Un sobre no puede hacer de bolsa porque
       al lado del precio de la bolsa se lee como un error de carga. Una
       bolsa sí puede hacer de sobre: muestra el sabor correcto, que es lo
       que la persona acaba de tocar, y abajo el sitio aclara de qué
       presentación es la foto. */
    function esSobre(x) { return /sobre|sachet/i.test(String(x.tamano || '')); }
    var vEsSobre = esSobre(v);

    var otras = this.variantes(idProducto).filter(function (x) {
      if (x.sabor !== v.sabor || !x.imagen || x.tamano === v.tamano) return false;
      if (esSobre(x) && !vEsSobre) return false;   // un sobre no hace de bolsa
      return true;
    });
    return otras.length ? otras[0] : null;
  },

  /* Aviso para poner abajo de la foto cuando lo que se ve NO es el envase
     que se está por comprar.

     Solo pasa en el caso 2º de imagenVariante(): sabor correcto, presentación
     distinta. Es preferible decirlo a que alguien vea "1505 g" impreso en la
     bolsa y crea que eso es lo que lleva.

     Devuelve '' cuando la foto sí corresponde a la variante elegida, que es
     lo normal y no necesita ninguna aclaración. */
  notaFotoVariante: function (idProducto, v) {
    if (!v || v.imagen) return '';
    var otra = this._fotoDeOtroTamano(idProducto, v);
    if (!otra) return '';
    return 'Foto de la presentación de ' + otra.tamano +
           '. Estás eligiendo ' + v.tamano + '.';
  },

  /* Texto corto de una variante, para mostrar debajo del nombre en el
     carrito y en el pedido. Ej: "Doble Chocolate · 700 g" */
  etiquetaVariante: function (v) {
    if (!v) return '';
    return [v.sabor, v.tamano].filter(Boolean).join(' · ');
  },

  /* ---- CAMPAÑAS: etiquetas y promociones -------------------------------- */

  // Fecha de hoy como 'AAAA-MM-DD', para comparar con las de las campañas.
  // Se usa la fecha LOCAL (no UTC): una promo que vence el 30 tiene que durar
  // todo el día 30 en Paraguay, no cortarse a las 21 h del 29.
  hoyISO: function () {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  },

  /* Campaña vigente de un producto, con las fechas ya aplicadas.
     Devuelve siempre un objeto: { etiqueta: '', promo: null } si no hay nada.

     Las fechas vacías significan "sin límite", que es lo cómodo para cargar
     algo rápido. Pero una etiqueta sin vencimiento es la que después queda
     mintiendo seis meses, así que el panel avisa cuando falta. */
  campana: function (id) {
    var vacio = { etiqueta: '', promo: null };
    if (typeof VITALICA_CAMPANAS === 'undefined') return vacio;
    var c = VITALICA_CAMPANAS[id];
    if (!c) return vacio;

    var hoy = this.hoyISO();
    var res = { etiqueta: '', promo: null };

    // Etiqueta: se apaga sola pasada la fecha.
    if (c.etiqueta && (!c.etiquetaHasta || c.etiquetaHasta >= hoy)) {
      res.etiqueta = c.etiqueta;
    }

    // Promo: tiene que estar activa, con descuento real y dentro de fecha.
    var pr = c.promo;
    if (pr && pr.activa && pr.descuento > 0) {
      var arrancó = !pr.desde || pr.desde <= hoy;
      var sigue   = !pr.hasta || pr.hasta >= hoy;
      if (arrancó && sigue) res.promo = pr;
    }
    return res;
  },

  /* Aplica la promo vigente a un precio.
     Devuelve { precio, precioAntes, descuento, texto }.
     Si no hay promo, precioAntes queda en null y el sitio muestra un solo
     precio, sin tachados innecesarios.

     El descuento es un PORCENTAJE a propósito: cada sabor y tamaño tiene su
     precio, y un 15% se aplica bien a los nueve Whey. Un precio fijo sería un
     regalo en el envase de 2270 g. */
  conPromo: function (precio, id) {
    var sinPromo = { precio: precio, precioAntes: null, descuento: 0, texto: '' };
    if (precio == null) return sinPromo;

    /* LAS PROMOS NO SE SUMAN AL PRECIO MAYORISTA  ·  12/10/2026
       -------------------------------------------------------------------
       Las campañas —"-20% en proteínas"— se arman contra el precio de
       góndola y ese descuento ya está adentro del precio mayorista. Si se
       aplicaran encima, un comercio compraría con el descuento mayorista
       MÁS el minorista, y eso sale de la ganancia sin que nadie lo haya
       decidido. Una promo para mayoristas es otra lista, no un porcentaje
       sobre esta. */
    if (this.esMayorista()) return sinPromo;

    var c = this.campana(id);
    if (!c.promo) return sinPromo;

    var d = Number(c.promo.descuento) || 0;
    if (d <= 0 || d >= 100) return sinPromo;

    // Redondeamos a la centena: en guaraníes un precio con unidades sueltas
    // se ve a medio hacer.
    var nuevo = Math.round((precio * (100 - d) / 100) / 100) * 100;
    if (nuevo >= precio) return sinPromo;

    return { precio: nuevo, precioAntes: precio, descuento: d, texto: c.promo.texto || '' };
  },
  // Link al catálogo PDF, saltando a la página del producto si la conocemos
  linkCatalogo: function (id) {
    var cat = (VITALICA_CONFIG.catalogo && VITALICA_CONFIG.catalogo.archivo) || '';
    var f = this.ficha(id);
    return (f && f.paginaCatalogo) ? cat + '#page=' + f.paginaCatalogo : cat;
  },
  // Productos que "van juntos" (mismo combo de VITALICA_COMBOS), sin el actual
  relacionados: function (id) {
    var combo = VITALICA_COMBOS.find(function (g) { return g.indexOf(id) !== -1; });
    if (!combo) return [];
    return combo.filter(function (x) { return x !== id; })
                .map(function (x) { return Datos.producto(x); })
                .filter(Boolean);
  }
};


/* --------------------------------------------------------------------------
   PRECIOS DESDE ODOO
   --------------------------------------------------------------------------
   El script sync-odoo-precios.py genera assets/js/precios.js, que define
   window.VITALICA_PRECIOS = { 'whey-protein-complex': 375000, ... }.
   Ese archivo se carga ANTES que data.js, así que acá ya está disponible.

   Es sincrónico a propósito: sin fetch y sin CORS, y funciona incluso
   abriendo el sitio con doble clic (file://). Si precios.js no existe, no
   pasa nada: los precios quedan en null y el sitio muestra "A confirmar".

   Va ANTES de los overrides del panel admin, para que un precio cargado a
   mano en el panel pueda pisar al de Odoo (útil para una promo puntual).
   -------------------------------------------------------------------------- */
(function aplicarPreciosOdoo() {
  if (typeof window === 'undefined' || !window.VITALICA_PRECIOS) return;
  var desde = window.VITALICA_PRECIO_DESDE || {};
  var stock = window.VITALICA_STOCK || {};
  var porVariante = window.VITALICA_PRECIOS_VARIANTE || {};
  VITALICA_PRODUCTOS.forEach(function (p) {
    var precio = window.VITALICA_PRECIOS[p.id];
    if (precio == null || precio === '') return;
    var dig = String(precio).replace(/[^\d]/g, '');
    if (dig === '') return;
    p.precio = Number(dig);
    // En Odoo hay una variante por sabor y tamaño. Si tienen precios
    // distintos, mostramos "Desde Gs. X" en vez de un precio único que
    // sería mentira para las presentaciones más grandes.
    p.precioDesde = !!desde[p.id];
    if (stock[p.id] != null) p.stock = Number(stock[p.id]);

    /* EL SOBRE NO PONE EL PRECIO DEL TITULAR  ·  20/10/2026
       ----------------------------------------------------------------
       El sync manda el precio MÁS BARATO de todas las variantes, y desde
       que los sobres entraron como una presentación más, el más barato es
       siempre el sobre. En el catálogo quedaba "Pure Whey Isolate 95 —
       Desde Gs. 30.000" al lado de la foto del pote de 600 g, y
       "Veggie Protein Complex — Desde Gs. 20.000" al lado del de 500 g.

       El dato no era falso: el sobre existe y cuesta eso. Pero leído como
       titular, al lado de esa foto y ese nombre, dice otra cosa. Es la
       tercera vez que este mismo número muerde: antes fueron los Gs.
       14.000 en góndola y los Gs. 20.000 que le llegaban a Meta.

       Entonces el titular se calcula con las presentaciones de góndola y
       se saltean los sobres. El sobre sigue a la venta, con su precio, en
       el selector de la ficha: lo único que cambia es que no habla por
       todo el producto.

       Va acá, ANTES de los overrides, para que un precio puesto a mano
       desde el panel siga ganando. */
    var vs = (typeof VITALICA_VARIANTES !== 'undefined' && VITALICA_VARIANTES[p.id]) || [];
    if (vs.length > 1) {
      var deGondola = [];
      for (var v = 0; v < vs.length; v++) {
        /* "Sobre 35 g", "Sobre 28 g". Si mañana alguien escribe "Sachet",
           también entra. Lo que no se toca es el resto: "700 g", "250 g". */
        if (/^\s*(sobre|sachet)/i.test(String(vs[v].tamano || ''))) continue;
        var pv = Number(porVariante[vs[v].codigo]);
        if (pv > 1) deGondola.push(pv);
      }
      if (deGondola.length) {
        var mn = Math.min.apply(null, deGondola);
        var mx = Math.max.apply(null, deGondola);
        p.precio = mn;
        p.precioDesde = (mx !== mn);
      }
    }
  });
})();


/* --------------------------------------------------------------------------
   10) CAPA DE CAMBIOS DEL PANEL DE ADMINISTRADOR (overrides)
   Aplica lo guardado por el panel (localStorage) SOBRE los valores por defecto
   de arriba. Así TODAS las páginas reflejan los cambios sin tocar el resto.
   Objeto en localStorage['vitalica_overrides']:
     { config:{whatsapp,redes,marca,nav,anuncios,envio},
       hero:[ {eyebrow,titulo,texto,imagen,cta1:{texto,href},cta2:{texto,href}} ],
       productos:{ <id>:{nombre,precio,imagen,resumen} },
       tiendas:[ {nombre,ciudad,direccion} ] }
   -------------------------------------------------------------------------- */
function aplicarOverrides(ov) {
  if (!ov || typeof ov !== 'object') return;


  // Config
  if (ov.config) {
    ['whatsapp', 'redes', 'marca', 'envio'].forEach(function (k) {
      if (ov.config[k]) {
        VITALICA_CONFIG[k] = VITALICA_CONFIG[k] || {};
        Object.assign(VITALICA_CONFIG[k], ov.config[k]);
      }
    });
    if (Array.isArray(ov.config.anuncios)) VITALICA_CONFIG.anuncios = ov.config.anuncios;
    // Gimnasios con convenio: la lista entera, porque se agregan y se quitan.
    if (Array.isArray(ov.config.gimnasios)) VITALICA_CONFIG.gimnasios = ov.config.gimnasios;
    if (Array.isArray(ov.config.nav))      VITALICA_CONFIG.nav = ov.config.nav;
    // Normaliza los costos de envío a entero (acepta "25.000" o "25000").
    if (VITALICA_CONFIG.envio) {
      ['granAsuncion', 'interior'].forEach(function (k) {
        if (VITALICA_CONFIG.envio[k] != null) {
          var de = String(VITALICA_CONFIG.envio[k]).replace(/[^\d]/g, '');
          if (de !== '') VITALICA_CONFIG.envio[k] = Number(de);
        }
      });
    }
    // Comunidad / Instagram: handle + posts (solo pisa los slots con imagen nueva).
    if (ov.config.comunidad) {
      VITALICA_CONFIG.comunidad = VITALICA_CONFIG.comunidad || { handle: '@vitalica.py', posts: [] };
      if (ov.config.comunidad.handle) VITALICA_CONFIG.comunidad.handle = ov.config.comunidad.handle;
      if (Array.isArray(ov.config.comunidad.posts)) {
        ov.config.comunidad.posts.forEach(function (img, i) {
          if (img) VITALICA_CONFIG.comunidad.posts[i] = img;
        });
      }
    }
  }

  // Hero (por índice)
  /* HERO: la lista guardada MANDA, incluida su longitud.

     Antes esto recorría el override y lo fusionaba sobre los slides de
     fábrica por índice, así que la cantidad nunca cambiaba: siempre tres.
     Desde que el panel deja agregar y quitar slides, lo guardado es la
     lista entera y acá se reemplaza entera. */
  if (Array.isArray(ov.hero) && ov.hero.length) {
    var fabrica = VITALICA_HERO.slice();
    var armados = ov.hero.map(function (o, i) {
      var base = fabrica[i];
      var s = base ? Object.assign({}, base) : { modo: 'banner' };

      /* La imagen de fábrica se guarda ANTES de pisarla. Si el override
         apunta a un archivo que ya no existe —pasó: quedó un .webp de una
         versión anterior de las portadas— el hero se rompía en silencio.
         home.js usa esto para volver a la de fábrica cuando la guardada no
         carga. Un slide agregado desde el panel no tiene a qué volver, y
         ahí queda vacío, que es lo correcto. */
      s.imagenPorDefecto = base ? base.imagen : '';

      /* Los textos se asignan tal cual vienen, también vacíos: si alguien
         borra el eyebrow en el panel es porque quiere que no esté. La
         imagen es la excepción —vacía deja el slide sin fondo— así que ahí
         se conserva la de fábrica. */
      ['eyebrow', 'titulo', 'texto', 'modo'].forEach(function (k) {
        if (o[k] != null) s[k] = o[k];
      });
      if (o.imagen) s.imagen = o.imagen;

      ['cta1', 'cta2'].forEach(function (c) {
        if (!o[c]) return;
        var t = (o[c].texto || '').trim(), h = (o[c].href || '').trim();
        // Botón sin texto = botón que no va. Dejarlo daba una pastilla
        // vacía flotando sobre la portada.
        s[c] = t ? { texto: t, href: h } : null;
      });
      return s;
    });
    VITALICA_HERO.length = 0;
    armados.forEach(function (s) { VITALICA_HERO.push(s); });
  }

  /* QUIÉNES NOS ELIGEN. La lista de gente se reemplaza entera, por lo mismo
     que el hero: desde el panel se agrega y se quita. */
  if (ov.embajadores) {
    VITALICA_CONFIG.embajadores = VITALICA_CONFIG.embajadores || {};
    var E = VITALICA_CONFIG.embajadores;
    ['titulo', 'texto', 'eyebrow'].forEach(function (k) {
      if (ov.embajadores[k] != null) E[k] = ov.embajadores[k];
    });
    if (ov.embajadores.columnas) {
      E.columnas = E.columnas || {};
      ['embajador', 'nutricionista'].forEach(function (r) {
        var c = ov.embajadores.columnas[r];
        if (!c) return;
        E.columnas[r] = Object.assign({}, E.columnas[r] || {}, c);
      });
    }
    if (Array.isArray(ov.embajadores.gente) && ov.embajadores.gente.length) {
      E.gente = ov.embajadores.gente;
    }
  }

  /* CATÁLOGO DE PRODUCTOS.
     ------------------------------------------------------------------------
     'productos' (más abajo) edita los que ya existen, uno por uno. 'catalogo'
     es la lista ENTERA y manda: con ella el panel puede agregar y quitar.

     Lo que NO se pisa de un producto que ya existía: todo lo que el panel no
     muestra —beneficios, ingredientes, bandaBeneficio, rating, tags—. Esos
     textos son largos y están escritos con cuidado; si se reemplazara el
     objeto entero se perderían sin que nadie lo note hasta entrar a la ficha.
     Por eso se parte del producto de fábrica y encima se pone lo editado.

     Un producto nuevo arranca con lo mínimo para que la ficha no se rompa.
     Va a verse más pobre que los diez originales, y está bien: lo que falta
     es contenido que alguien tiene que escribir, no código. */
  if (Array.isArray(ov.catalogo) && ov.catalogo.length) {
    var porId = {};
    VITALICA_PRODUCTOS.forEach(function (p) { porId[p.id] = p; });

    var nuevos = ov.catalogo.map(function (o) {
      var base = porId[o.id] || {
        categoriasExtra: [], rating: null, reviews: 0, tags: [],
        beneficios: [], ingredientes: [], bandaBeneficio: ''
      };
      var p = Object.assign({}, base);
      ['nombre', 'categoria', 'resumen', 'descripcion', 'modoDeUso'].forEach(function (k) {
        if (o[k] != null) p[k] = o[k];
      });
      p.id = o.id;
      p.destacado = !!o.destacado;
      // Imagen vacía = se queda la de fábrica. Un producto sin foto en el
      // catálogo se lee como un error de carga.
      if (o.imagen) p.imagen = o.imagen;
      // Precio vacío = el que mandó Odoo, que ya se aplicó más arriba.
      if (o.precio != null && o.precio !== '') p.precio = Number(o.precio);
      return p;
    });

    /* UN PRODUCTO FANTASMA NO SE MUESTRA.
       ----------------------------------------------------------------------
       Pasó el 8/10/2026 y conviene que no vuelva a pasar. Los sobres
       estuvieron unas horas como productos sueltos; alguien publicó desde el
       panel en ese rato, y la publicación quedó con esos cuatro ids. Cuando
       los sobres volvieron a ser una presentación del producto grande, esos
       ids dejaron de existir en el archivo y de tener precio en Odoo, pero la
       publicación los seguía creando. En el catálogo aparecían cuatro
       tarjetas que decían "Gs. ——" y no se podían comprar.

       La regla: una publicación puede CREAR un producto, pero solo si se
       puede vender. Si no está en el archivo y tampoco tiene precio -ni
       escrito a mano en el panel ni traído de Odoo- no se muestra. Es un
       resto de una versión anterior, y el que lo mira no tiene forma de
       saberlo: ve un producto roto.

       No se pierde nada: en cuanto alguien vuelva a publicar desde el panel,
       la publicación se rehace con lo que hay y el resto desaparece solo. */
    nuevos = nuevos.filter(function (p) {
      if (porId[p.id]) return true;                       // existe en el archivo
      if (p.precio != null && p.precio !== '') return true; // precio propio
      return !!(typeof VITALICA_PRECIOS !== 'undefined' && VITALICA_PRECIOS[p.id]);
    });

    /* LO PUBLICADO MANDA SOBRE LO QUE CONOCE, PERO NO BORRA LO QUE NO VIO.
       ----------------------------------------------------------------------
       Arreglado el 8/10/2026. Antes acá se vaciaba la lista y se ponía la
       publicada, y eso tenía una consecuencia que no se veía venir: los seis
       productos nuevos y los cuatro sobres se subieron a producción, el
       archivo llegó bien, la versión era la correcta... y en el sitio seguían
       apareciendo diez. La publicación que marketing había hecho desde el
       panel tenía los diez de ese momento, y al reemplazar la lista entera
       borraba todo lo que vino después.

       Es la misma trampa que tenían los pop-ups y que ya se arregló allá: lo
       publicado pisa campo por campo lo que conoce, y lo que no conoce queda.

       EL PRECIO DE ESTO, dicho de frente: si alguien quita un producto desde
       el panel, vuelve a aparecer en el próximo deploy. Es a propósito. Dar
       de baja un producto es una decisión que dura, y el lugar donde dura es
       este archivo, no una publicación que se rehace cada vez que alguien
       toca otra cosa. Para discontinuar algo, se saca de VITALICA_PRODUCTOS.

       El orden lo decide la publicación —marketing puede haber reordenado—,
       y los que no estaban se agregan al final. */
    var publicados = {};
    nuevos.forEach(function (p) { publicados[p.id] = true; });
    var sinPublicar = VITALICA_PRODUCTOS.filter(function (p) { return !publicados[p.id]; });

    VITALICA_PRODUCTOS.length = 0;
    nuevos.forEach(function (p) { VITALICA_PRODUCTOS.push(p); });
    sinPublicar.forEach(function (p) { VITALICA_PRODUCTOS.push(p); });
  }

  /* VARIANTES (sabores y tamaños), por producto.

     LO PUBLICADO MANDA SOBRE LO QUE CONOCE, PERO NO BORRA LO QUE NO VIO.
     ------------------------------------------------------------------------
     Tercera vez que aparece la misma trampa, y la tercera que la arreglo en
     un lugar distinto: primero los pop-ups, después el catálogo, ahora las
     variantes. Facu subió la versión con el sabor Chocolate Dubai y los
     sobres, el archivo llegó bien, el producto estaba... y en la ficha
     seguían apareciendo cinco sabores y dos presentaciones. La publicación
     que marketing hizo desde el panel traía las variantes de ese momento y
     reemplazaba la lista entera.

     Era el mismo error en los tres lados, así que acá va la regla de una vez:
     cuando una lista se puede editar desde el panel Y crecer desde el
     archivo, lo publicado pisa lo que conoce -por código de barras- y lo que
     no conoce se agrega al final.

     EL PRECIO, dicho de frente: si alguien saca un sabor desde el panel,
     vuelve en el próximo deploy. Discontinuar una variante es una decisión
     que dura y el lugar donde dura es este archivo, no una publicación que se
     rehace cada vez que alguien toca otra cosa. */
  if (ov.variantes && typeof ov.variantes === 'object') {
    Object.keys(ov.variantes).forEach(function (id) {
      var lista = ov.variantes[id];
      if (!Array.isArray(lista)) return;

      /* La imagen de cada variante no se edita en el panel: son archivos en
         assets/img/products/variantes/ nombrados por código de barras. Se
         recupera de la lista de fábrica buscando por código, para no
         perderlas al guardar.

         Y antes de eso se tiran las jubiladas. Pasó el 10/10/2026: saqué del
         archivo la foto del Whey Doble Chocolate de 2270 g —era el envase
         amarillo viejo— y en producción seguía apareciendo, porque la
         publicación del panel la traía adentro y lo publicado pisa al
         archivo. Borrar la línea de data.js no alcanzaba.

         VITALICA_FOTOS_RETIRADAS es la forma de decirlo una sola vez: si
         una publicación vieja todavía apunta a un archivo de esa lista, se
         ignora y la variante cae en el respaldo normal. Sin esto habría que
         pedirle a marketing que vuelva a publicar cada vez que se jubila
         una foto, y marketing no tiene por qué enterarse de eso. */
      var viejas = VITALICA_VARIANTES[id] || [];
      var retiradas = (typeof VITALICA_FOTOS_RETIRADAS !== 'undefined')
        ? VITALICA_FOTOS_RETIRADAS : [];
      function vigente(ruta) { return !!ruta && retiradas.indexOf(ruta) === -1; }

      var publicadas = lista.map(function (v) {
        var limpia = vigente(v.imagen) ? v : Object.assign({}, v, { imagen: undefined });
        if (limpia.imagen) return limpia;
        var vieja = viejas.filter(function (x) { return x.codigo && x.codigo === v.codigo; })[0];
        return (vieja && vigente(vieja.imagen))
          ? Object.assign({}, limpia, { imagen: vieja.imagen })
          : limpia;
      });

      var conocidos = {};
      publicadas.forEach(function (v) { if (v.codigo) conocidos[v.codigo] = true; });
      var sinPublicar = viejas.filter(function (v) { return v.codigo && !conocidos[v.codigo]; });

      VITALICA_VARIANTES[id] = publicadas.concat(sinPublicar);
    });
  }

  /* POP-UPS DE CAMPAÑA. Lista entera, igual que el hero: desde el panel se
     agregan y se quitan. popups.js se encarga del resto.

     LO PUBLICADO MANDA, PERO SOLO SOBRE LO QUE CONOCE.
     ------------------------------------------------------------------------
     Esto se arregló el 5/10/2026 y conviene entender por qué, porque la
     trampa se repite con cada campo nuevo.

     Facu subió la versión con el formato placa y en el sitio seguía saliendo
     como antes. No era caché ni un error al subir: lo que marketing había
     publicado desde el panel reemplazaba la lista entera, y esa publicación
     se hizo cuando el campo "Cómo se ve" todavía no existía. Entonces el
     pop-up llegaba sin ese dato y se iba al formato viejo. Lo mismo iba a
     pasar con cualquier campo que agregue de acá en adelante: nace muerto
     para toda campaña ya publicada.

     Ahora se mezcla en vez de reemplazar: se arranca de la campaña de
     fábrica con el mismo id y se pisan SOLO los campos que la publicación
     trae. Un campo vacío a propósito —una imagen borrada, un botón sacado—
     viaja igual y gana, porque viaja como '' o null, no ausente. Lo único
     que cae de pie es lo que el panel de ese momento no sabía preguntar. */
  if (Array.isArray(ov.popups)) {
    var fabricaPop = VITALICA_POPUPS.slice();
    VITALICA_POPUPS.length = 0;
    ov.popups.forEach(function (p) {
      if (!p || !p.id || !p.titulo) return;
      var base = fabricaPop.filter(function (f) { return f.id === p.id; })[0];
      if (!base) { VITALICA_POPUPS.push(p); return; }
      var mezcla = Object.assign({}, base);
      Object.keys(p).forEach(function (k) {
        if (p[k] !== undefined) mezcla[k] = p[k];
      });
      VITALICA_POPUPS.push(mezcla);
    });
  }

  /* CIENCIA REAL. El video no se toca desde el panel —es un archivo que se
     sube por cPanel— así que acá solo entran textos y pilares. */
  if (ov.ciencia) {
    VITALICA_CONFIG.ciencia = VITALICA_CONFIG.ciencia || {};
    var CI = VITALICA_CONFIG.ciencia;
    ['eyebrow', 'titulo', 'texto'].forEach(function (k) {
      if (ov.ciencia[k] != null) CI[k] = ov.ciencia[k];
    });
    if (Array.isArray(ov.ciencia.pilares) && ov.ciencia.pilares.length) {
      CI.pilares = ov.ciencia.pilares.map(function (p, i) {
        var base = (CI.pilares || [])[i] || {};
        // El ícono no se edita en el panel: viaja oculto para no perderlo.
        return Object.assign({}, base, p, { icono: p.icono || base.icono || '' });
      });
    }
  }

  // Productos (por id)
  if (ov.productos) {
    VITALICA_PRODUCTOS.forEach(function (p) {
      var o = ov.productos[p.id];
      if (!o) return;
      ['nombre', 'imagen', 'resumen'].forEach(function (k) {
        if (o[k] != null && o[k] !== '') p[k] = o[k];
      });
      if (o.precio != null && o.precio !== '') {
        // Aceptamos número o texto ("375.000", "Gs. 375.000"): solo los dígitos.
        var dig = String(o.precio).replace(/[^\d]/g, '');
        if (dig !== '') p.precio = Number(dig);
      }
    });
  }

  /* ETIQUETAS Y PROMOCIONES

     Faltaba. Y faltaba en los tres lugares a la vez, que es lo que lo hacía
     invisible: el panel editaba 'campanas', api/guardar-sitio.php la tiraba
     por no estar en su lista blanca, y acá tampoco se aplicaba. Marketing
     cambiaba una etiqueta, leía "✓ Publicado" y en el sitio no pasaba nada.
     Corregido el 2/10/2026.

     Se fusiona por producto en vez de reemplazar el objeto entero: así, tocar
     la etiqueta de un producto no borra la promo que alguien cargó en otro.
     Un producto que no estaba en la lista de fábrica se agrega. */
  if (ov.campanas && typeof ov.campanas === 'object') {
    Object.keys(ov.campanas).forEach(function (id) {
      var o = ov.campanas[id];
      if (!o || typeof o !== 'object') return;
      var base = VITALICA_CAMPANAS[id] || { etiqueta: '', etiquetaHasta: '', promo: null };

      if (o.etiqueta != null)      base.etiqueta = o.etiqueta;
      if (o.etiquetaHasta != null) base.etiquetaHasta = o.etiquetaHasta;

      if (o.promo && typeof o.promo === 'object') {
        base.promo = Object.assign(
          { activa: false, descuento: 0, texto: '', desde: '', hasta: '' },
          base.promo || {}, o.promo);
        // El descuento llega como texto del formulario: "15", "15%", " 15 ".
        var d = String(base.promo.descuento == null ? '' : base.promo.descuento)
                  .replace(/[^\d]/g, '');
        base.promo.descuento = d === '' ? 0 : Number(d);
        base.promo.activa = base.promo.activa === true ||
                            base.promo.activa === 'si' || base.promo.activa === 'Sí';
      }
      VITALICA_CAMPANAS[id] = base;
    });
  }

  /* Comercios aliados.

     El panel admin guarda solo nombre y ciudad: el logo es un archivo, no un
     texto que se tipee. Antes esta parte reemplazaba la lista ENTERA por lo
     guardado, así que todos los comercios perdían su logo y la fila quedaba
     como una hilera de nombres sueltos. Pasó de verdad.

     Ahora se hace una fusión: se respeta el orden y los nombres que dejó el
     panel, pero si una entrada no trae logo se recupera el de la lista de
     fábrica buscando por nombre. */
  /* Antes de aplicar nada: ¿este cambio guardado es del modelo VIEJO?

     Las tiendas se guardaban con 'direccion', un campo que ya no existe: el
     sitio muestra el logo del comercio, no dónde queda. Si aparece, el
     override se grabó antes de ese cambio y describe una lista que quedó
     obsoleta —tenía 6 comercios y la actual tiene 12—.

     En ese caso se descarta y se usa la lista de fábrica. Si no, alguien que
     guardó una vez en el panel hace meses se queda para siempre con la lista
     vieja, sin ningún aviso de por qué le faltan comercios. Pasó de verdad,
     tres veces.

     No se descartan los demás cambios guardados: solo el de tiendas. */
  /* GUIAS, FOTOS EXTRA Y COMBOS  ·  04/11/2026
     Las tres se publican enteras desde el panel, no campo por campo: son
     listas donde se agrega y se quita, y mezclar lo publicado con lo de
     fabrica dejaria items borrados vivos para siempre.

     La guardia es la misma en las tres: si llega vacio, se deja lo de
     fabrica. Un objeto vacio casi siempre significa que algo fallo en el
     camino, y quedarse sin las guias de los diez productos por eso seria
     mucho peor que ignorar la publicacion. */
  if (ov.guias && typeof ov.guias === 'object' && Object.keys(ov.guias).length) {
    Object.keys(ov.guias).forEach(function (id) {
      var g = ov.guias[id];
      if (!g || typeof g !== 'object') return;
      VITALICA_GUIAS[id] = {
        comoTomar:  String(g.comoTomar || ''),
        pasos:      Array.isArray(g.pasos)      ? g.pasos.slice()      : [],
        siSirve:    Array.isArray(g.siSirve)    ? g.siSirve.slice()    : [],
        noSirve:    Array.isArray(g.noSirve)    ? g.noSirve.slice()    : [],
        queEsperar: Array.isArray(g.queEsperar) ? g.queEsperar.slice() : [],
        cuidados:   Array.isArray(g.cuidados)   ? g.cuidados.slice()   : [],
        faqs:       Array.isArray(g.faqs)       ? g.faqs.slice()       : []
      };
    });
  }

  if (ov.galeria && typeof ov.galeria === 'object' && Object.keys(ov.galeria).length) {
    Object.keys(VITALICA_GALERIA).forEach(function (k) { delete VITALICA_GALERIA[k]; });
    Object.keys(ov.galeria).forEach(function (c) {
      var fotos = ov.galeria[c];
      if (Array.isArray(fotos) && fotos.length) VITALICA_GALERIA[c] = fotos.slice();
    });
  }

  if (Array.isArray(ov.combos) && ov.combos.length) {
    var gruposLimpios = ov.combos.filter(function (g) {
      return Array.isArray(g) && g.length >= 2;
    }).map(function (g) { return g.slice(); });
    if (gruposLimpios.length) {
      VITALICA_COMBOS.length = 0;
      gruposLimpios.forEach(function (g) { VITALICA_COMBOS.push(g); });
    }
  }

  /* METAS  ·  04/11/2026
     Las cuatro tarjetas de "¿Qué querés lograr?". La lista entera, porque se
     agregan y se quitan, igual que los gimnasios.

     Se filtra lo que no tenga nombre: una fila en blanco en el panel no
     tiene por qué convertirse en una tarjeta vacía en el home. Y se cae de
     vuelta a las de fábrica si llega una lista vacía, para que un error del
     panel no deje la home sin la navegación por objetivo. */
  if (Array.isArray(ov.metas)) {
    var metasLimpias = ov.metas.filter(function (m) {
      return m && String(m.nombre || '').trim() !== '';
    }).map(function (m) {
      return {
        id:          String(m.id || '').trim(),
        nombre:      String(m.nombre || '').trim(),
        accion:      String(m.accion || '').trim() || String(m.nombre || '').trim(),
        descripcion: String(m.descripcion || '').trim(),
        categorias:  Array.isArray(m.categorias) ? m.categorias.slice() : [],
        foto:        String(m.foto || '').trim()
      };
    }).filter(function (m) { return m.id !== ''; });

    if (metasLimpias.length) {
      VITALICA_METAS.length = 0;
      metasLimpias.forEach(function (m) { VITALICA_METAS.push(m); });
    }
  }

  if (Array.isArray(ov.tiendas) &&
      ov.tiendas.some(function (t) { return t && typeof t.direccion !== 'undefined'; })) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('Tiendas: el cambio guardado en admin.html es de una versión ' +
                   'anterior (guardaba direcciones). Se ignora y se usan los ' +
                   'comercios actuales. Para limpiarlo: admin.php → Restablecer.');
    }
    ov.tiendas = null;
  }

  if (Array.isArray(ov.tiendas)) {
    // 'the vitamin shoppe' y 'Vitamin Shop' son el mismo negocio escrito
    // distinto. Se compara sin mayúsculas, sin tildes y sin espacios.
    var normalizar = function (n) {
      return String(n || '')
        .toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]/g, '');
    };
    var deFabrica = VITALICA_TIENDAS.slice();
    var buscarOriginal = function (nombre) {
      var n = normalizar(nombre);
      if (!n) return null;
      var exacta = deFabrica.filter(function (x) {
        if (normalizar(x.nombre) === n) return true;
        // Nombres con los que el comercio figuró antes (campo 'alias')
        return (x.alias || []).some(function (a) { return normalizar(a) === n; });
      })[0];
      if (exacta) return exacta;
      // Si no hay coincidencia exacta, alcanza con que uno contenga al otro
      return deFabrica.filter(function (x) {
        var o = normalizar(x.nombre);
        return o && (o.indexOf(n) >= 0 || n.indexOf(o) >= 0);
      })[0] || null;
    };

    VITALICA_TIENDAS.length = 0;
    ov.tiendas.forEach(function (t) {
      var orig = t.logo ? null : buscarOriginal(t.nombre);
      VITALICA_TIENDAS.push({
        nombre: t.nombre,
        ciudad: t.ciudad || (orig ? orig.ciudad : ''),
        logo:   t.logo   || (orig ? orig.logo   : ''),
        ancho:  t.ancho  || (orig ? orig.ancho  : undefined),
        altura: t.altura || (orig ? orig.altura : undefined)
      });
    });
  }

  /* Campañas: etiquetas y promociones cargadas desde el panel.
     A diferencia del resto, acá SÍ pisamos con valores vacíos: sacar una
     etiqueta o apagar una promo es una acción tan legítima como ponerla, y
     si el vacío se ignorara no habría forma de quitarla desde el panel. */
  if (ov.campanas && typeof ov.campanas === 'object') {
    if (typeof VITALICA_CAMPANAS === 'undefined') { window.VITALICA_CAMPANAS = {}; }
    Object.keys(ov.campanas).forEach(function (id) {
      var o = ov.campanas[id];
      if (!o) return;
      var c = VITALICA_CAMPANAS[id] || (VITALICA_CAMPANAS[id] = {
        etiqueta: '', etiquetaHasta: '',
        promo: { activa: false, descuento: 0, texto: '', desde: '', hasta: '' }
      });
      if (o.etiqueta != null)      c.etiqueta = o.etiqueta;
      if (o.etiquetaHasta != null) c.etiquetaHasta = o.etiquetaHasta;

      if (o.promo) {
        c.promo = c.promo || {};
        // El select manda '1' o ''; el resto de las fuentes puede mandar booleano.
        if (o.promo.activa != null) c.promo.activa = (o.promo.activa === '1' || o.promo.activa === true);
        if (o.promo.descuento != null) {
          var d = String(o.promo.descuento).replace(/[^\d.]/g, '');
          c.promo.descuento = d === '' ? 0 : Number(d);
        }
        if (o.promo.texto != null) c.promo.texto = o.promo.texto;
        if (o.promo.desde != null) c.promo.desde = o.promo.desde;
        if (o.promo.hasta != null) c.promo.hasta = o.promo.hasta;
      }
    });
  }
}

/* LAS DOS CAPAS, EN ESTE ORDEN
   ---------------------------------------------------------------------------
   1. LO PUBLICADO. Lo escribe api/guardar-sitio.php en data-overrides.js cuando
      alguien toca Publicar en el panel. Lo ve todo el mundo.

   2. EL BORRADOR. Lo guarda el panel en el navegador de quien esta
      configurando. Lo ve solo esa persona, en esa computadora.

   El orden no es casual: el borrador va ENCIMA de lo publicado, asi quien
   esta probando ve sus cambios sobre el estado real del sitio. Al reves, lo
   publicado le pisaria lo que acaba de escribir y pareceria que el panel no
   guarda.

   "Restablecer" en el panel borra solo la capa 2. Nunca despublica: para eso
   hay que publicar de nuevo. */
(function aplicarLasDosCapas() {
  try { aplicarOverrides(window.VITALICA_OVERRIDES); } catch (e) {}

  var borrador = null;
  try { borrador = JSON.parse(localStorage.getItem('vitalica_overrides')); }
  catch (e) { borrador = null; }
  try { aplicarOverrides(borrador); } catch (e) {}
})();

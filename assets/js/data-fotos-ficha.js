/* ==========================================================================
   VITALICA · Fotos de la parte de abajo de cada ficha de producto
   --------------------------------------------------------------------------
   La usa assets/js/producto-bpn.js. Por producto (mismo id que data.js):
     titulo       opcional: título del bloque "Cómo se toma"
     beneficios   3 fotos CUADRADAS 800×800, en el mismo orden que los
                  beneficios del producto
     bloque       1 foto APAISADA 1400×1000 para el bloque "Cómo se toma"
     banda        opcional: foto de fondo 1600×500 para la franja con la frase
                  (si no hay, queda la foto general de hoy)
     bandaModo    'izquierda' si la foto tiene el producto a la izquierda y el resto
                  negro: se ve entera y la frase va a la derecha
   Si falta alguna, se muestra el envase sobre fondo suave.
   Cuando el panel tenga estas fotos, este archivo lo puede generar el panel.
   ========================================================================== */
/* ==========================================================================
   PRODUCTOS CON LA FICHA NUEVA ACTIVA
   Se van sumando a medida que marketing aprueba el boceto de cada uno.
   Los que no están en esta lista siguen viéndose exactamente como hoy.
   ========================================================================== */
var VITALICA_FICHA_NUEVA = [
  'whey-protein-complex',
  /* Activado el 12/11/2026. Tiene las cuatro fotos: los tres beneficios y la
     del bloque. No tiene foto de invitación --se usa la del bloque-- ni íconos
     propios, asi que la franja muestra la frase de siempre partida. Resistencia
     todavía tiene 1 de 3 fotos de entrenamiento, por eso esa franja no aparece. */
  'iso-plus-powder'
];

/* null = todavía sin foto (se muestra el envase) */
var VITALICA_FOTOS_FICHA = {
  'whey-protein-complex': {
    titulo: '1 scoop, 26 <span class="pbn-bloque__titulo-chico">g</span> de proteína',
    beneficios: [
      'assets/img/ficha/whey-protein-complex/beneficio-1.jpg',
      'assets/img/ficha/whey-protein-complex/beneficio-2.jpg',
      'assets/img/ficha/whey-protein-complex/beneficio-3.jpg'
    ],
    bloque: 'assets/img/ficha/whey-protein-complex/como-se-toma.jpg',
    banda: 'assets/img/ficha/whey-protein-complex/banda.jpg',
    bandaModo: 'izquierda',
    invitacion: 'assets/img/ficha/whey-protein-complex/invitacion.jpg',
    invitacionPos: 'center 30%',   // dónde queda el centro de la foto   // imagen debajo de la galería que invita a bajar
    bandaTitulo: 'Es proteína de grado farmacéutico europeo',   // texto de marketing (Martín, 06/11/2026)
    /* Íconos del catálogo para los 4 diferenciales (mismo orden que data-fichas.js) */
    iconos: [
      'assets/img/iconos/whey-protein-complex/icono-1.png',
      'assets/img/iconos/whey-protein-complex/icono-2.png',
      'assets/img/iconos/whey-protein-complex/icono-3.png',
      'assets/img/iconos/whey-protein-complex/icono-4.png'
    ],
    /* 4ª tarjeta de "¿Qué hace por vos?". Texto aprobado por marketing (Martín, 06/11/2026). */
    extra: [
      { src: 'assets/img/ficha/whey-protein-complex/beneficio-4.jpg', titulo: '26 g de proteína', texto: 'En cada medida de 35 g. Una bolsa de 700 g rinde 20 porciones.', aprobado: true }
    ],

  },
  'redweiler': {
    beneficios: [
      'assets/img/ficha/redweiler/beneficio-1.jpg',
      'assets/img/ficha/redweiler/beneficio-2.jpg',
      null
    ],
    bloque: 'assets/img/ficha/redweiler/como-se-toma.jpg'
  },
  'knockout-2': {
    beneficios: [
      'assets/img/ficha/knockout-2/beneficio-1.jpg',
      null,
      null
    ]
  },
  'beta-alanina-xplode': {
    beneficios: [
      'assets/img/ficha/beta-alanina-xplode/beneficio-1.jpg',
      null,
      null
    ]
  },
  'iso-plus-powder': {
    beneficios: [
      'assets/img/ficha/iso-plus-powder/beneficio-1.jpg',
      'assets/img/ficha/iso-plus-powder/beneficio-2.jpg',
      'assets/img/ficha/iso-plus-powder/beneficio-3.jpg'
    ],
    bloque: 'assets/img/ficha/iso-plus-powder/como-se-toma.jpg'
  },
  'pure-whey-isolate-95': {
    beneficios: [
      'assets/img/ficha/pure-whey-isolate-95/beneficio-1.jpg',
      null,
      null
    ]
  },
  'amino-eaa-xplode': {
    beneficios: [
      'assets/img/ficha/amino-eaa-xplode/beneficio-1.jpg',
      'assets/img/ficha/amino-eaa-xplode/beneficio-2.jpg',
      null
    ]
  },
  'l-glutamine': {
    beneficios: [
      'assets/img/ficha/l-glutamine/beneficio-1.jpg',
      null,
      null
    ]
  },
  'gold-omega-3-sport': {
    beneficios: [
      'assets/img/ficha/gold-omega-3-sport/beneficio-1.jpg',
      null,
      null
    ]
  },
  'arthroblock-forte': {
    beneficios: [
      'assets/img/ficha/arthroblock-forte/beneficio-1.jpg',
      null,
      null
    ]
  }
};

/* ==========================================================================
   Franja "Para tu entrenamiento": 3 fotos VERTICALES 800×1200 de gente
   entrenando, por categoría (mismo id que VITALICA_CATEGORIAS en data.js).
   Todos los productos de la categoría comparten las mismas 3.
   La franja aparece recién cuando la categoría tiene las 3 fotos.
   ========================================================================== */
var VITALICA_FOTOS_ENTRENO = {
  'construccion-muscular': [
    { src: 'assets/img/entreno/construccion-muscular/entreno-1.jpg', alt: 'Hombre haciendo curl de bíceps con mancuerna' },
    { src: 'assets/img/entreno/construccion-muscular/entreno-2.jpg', alt: 'Mujer haciendo sentadilla con barra en el gimnasio' },
    { src: 'assets/img/entreno/construccion-muscular/entreno-3.jpg', alt: 'Hombre preparando un peso muerto con barra' }
  ],
  'fuerza': [
    { src: 'assets/img/entreno/fuerza/entreno-1.jpg', alt: 'Atleta haciendo sentadilla con barra en el gimnasio' }
  ],
  'resistencia': [
    { src: 'assets/img/entreno/resistencia/entreno-1.jpg', alt: 'Atleta compitiendo en HYROX con una bolsa de arena' }
  ],
  'enfoque': [],
  'vitalidad': []
};

/**
 * Banco de contenido curado en español para Dexter Arena.
 * Regla estricta: CERO preguntas de matemáticas.
 * Preguntas casuales y divertidas, divididas por edad:
 *   - 'nino' (<= 12 años): preguntas fáciles y familiares
 *   - 'adulto' (> 12 años): cultura general casual (no demasiado difícil)
 */

const TRIVIA_NINO = [
  { q: '¿Qué animal es conocido como el "rey de la selva"?', options: ['León', 'Elefante', 'Jirafa', 'Tigre'], answerIndex: 0 },
  { q: '¿De qué color es el personaje Pikachu?', options: ['Azul', 'Amarillo', 'Rojo', 'Verde'], answerIndex: 1 },
  { q: '¿Qué comen principalmente los osos panda?', options: ['Pescado', 'Bambú', 'Manzanas', 'Miel'], answerIndex: 1 },
  { q: '¿Cuál de estos animales puede volar?', options: ['Pingüino', 'Avestruz', 'Águila', 'Delfín'], answerIndex: 2 },
  { q: '¿Qué planeta es conocido como el planeta rojo?', options: ['Júpiter', 'Marte', 'Saturno', 'Venus'], answerIndex: 1 },
  { q: '¿Qué insecto produce la miel?', options: ['Hormiga', 'Mariposa', 'Abeja', 'Grillo'], answerIndex: 2 },
  { q: '¿Cómo se llama el vaquero protagonista de Toy Story?', options: ['Buzz', 'Woody', 'Rex', 'Slinky'], answerIndex: 1 },
  { q: '¿Qué animal tiene el cuello más largo del mundo?', options: ['Camello', 'Cebra', 'Jirafa', 'Avestruz'], answerIndex: 2 },
  { q: '¿De qué color se obtiene al mezclar azul y amarillo?', options: ['Morado', 'Naranja', 'Verde', 'Rosa'], answerIndex: 2 },
  { q: '¿En qué estación del año suele hacer más frío y nevar?', options: ['Verano', 'Primavera', 'Otoño', 'Invierno'], answerIndex: 3 },
  { q: '¿Qué animal vive en el mar y tiene tentáculos?', options: ['Pulpo', 'Cocodrilo', 'Rana', 'Tortuga'], answerIndex: 0 },
  { q: '¿Cuál es el animal terrestre más rápido del mundo?', options: ['Caballo', 'Guepardo', 'Lobo', 'Conejo'], answerIndex: 1 },
  { q: '¿Qué fruta es amarilla y les encanta a los monos?', options: ['Fresa', 'Banana', 'Uva', 'Sandía'], answerIndex: 1 },
  { q: '¿Cómo se llama la princesa de Frozen que tiene poderes de hielo?', options: ['Anna', 'Elsa', 'Moana', 'Rapunzel'], answerIndex: 1 },
  { q: '¿Qué animal dice "miau"?', options: ['Perro', 'Vaca', 'Gato', 'Pato'], answerIndex: 2 },
  { q: '¿Qué necesitamos respirar para vivir?', options: ['Aire / Oxígeno', 'Arena', 'Humo', 'Aceite'], answerIndex: 0 },
  { q: '¿Qué animal lleva su casa en la espalda?', options: ['Conejo', 'Caracol', 'Ardilla', 'Zorro'], answerIndex: 1 },
  { q: '¿Qué personaje de videojuegos usa gorra roja con una "M"?', options: ['Sonic', 'Mario', 'Link', 'Kirby'], answerIndex: 1 },
  { q: '¿De dónde sale la leche que tomamos normalmente?', options: ['Gallina', 'Vaca', 'Cerdo', 'Pato'], answerIndex: 1 },
  { q: '¿Qué ave no puede volar pero nada muy bien en el hielo?', options: ['Loro', 'Pingüino', 'Paloma', 'Tucán'], answerIndex: 1 },
  { q: '¿Qué parte de la planta crece debajo de la tierra?', options: ['Flor', 'Hoja', 'Raíz', 'Fruto'], answerIndex: 2 },
  { q: '¿Cuál es el mamífero más grande del océano?', options: ['Tiburón', 'Ballena azul', 'Delfín', 'Foca'], answerIndex: 1 },
  { q: '¿Qué superhéroe lanza telarañas?', options: ['Batman', 'Superman', 'Spider-Man', 'Flash'], answerIndex: 2 },
  { q: '¿Qué objeto usamos para ver las estrellas de lejos?', options: ['Microscopio', 'Telescopio', 'Brújula', 'Termómetro'], answerIndex: 1 },
  { q: '¿Qué animal se convierte en mariposa?', options: ['Hormiga', 'Oruga', 'Araña', 'Grillo'], answerIndex: 1 },
  { q: '¿En qué deporte se patea una pelota para meter goles?', options: ['Baloncesto', 'Tenis', 'Fútbol', 'Natación'], answerIndex: 2 },
  { q: '¿Qué astro nos da luz y calor durante el día?', options: ['La Luna', 'El Sol', 'Marte', 'Cometa'], answerIndex: 1 },
  { q: '¿Qué animal duerme colgado boca abajo?', options: ['Murciélago', 'Oso', 'Búho', 'Mono'], answerIndex: 0 },
  { q: '¿De qué color es la nariz de Rodolfo el reno?', options: ['Verde', 'Azul', 'Roja', 'Negra'], answerIndex: 2 },
  { q: '¿Qué instrumento musical tiene teclas blancas y negras?', options: ['Guitarra', 'Tambor', 'Piano', 'Flauta'], answerIndex: 2 },
  { q: '¿Cómo se llama el pez payaso que buscan en la película de Pixar?', options: ['Dory', 'Nemo', 'Sebastián', 'Flounder'], answerIndex: 1 },
  { q: '¿Qué animal cambia de color para camuflarse?', options: ['Camaleón', 'Perro', 'León', 'Hipopótamo'], answerIndex: 0 },
  { q: '¿Qué vehículo vuela por el cielo llevando pasajeros?', options: ['Submarino', 'Tren', 'Avión', 'Barco'], answerIndex: 2 },
  { q: '¿Qué comida italiana lleva masa, salsa de tomate y queso derretido?', options: ['Sushi', 'Pizza', 'Taco', 'Empanada'], answerIndex: 1 },
  { q: '¿Qué animal tiene una bolsa en la barriga para llevar a su cría?', options: ['Canguro', 'Elefante', 'Cebra', 'Lobo'], answerIndex: 0 }
];

const TRIVIA_ADULTO = [
  { q: '¿Cuál es la capital de Italia?', options: ['Milán', 'Roma', 'Venecia', 'Nápoles'], answerIndex: 1 },
  { q: '¿En qué país nació el tango?', options: ['España', 'Argentina', 'Brasil', 'México'], answerIndex: 1 },
  { q: '¿Qué ingrediente principal se usa para hacer el guacamole?', options: ['Pepino', 'Aguacate / Palta', 'Calabacín', 'Apio'], answerIndex: 1 },
  { q: '¿Cuál es el océano más grande del planeta?', options: ['Atlántico', 'Índico', 'Pacífico', 'Ártico'], answerIndex: 2 },
  { q: '¿Quién pintó la famosa obra "La Mona Lisa"?', options: ['Picasso', 'Van Gogh', 'Leonardo da Vinci', 'Dalí'], answerIndex: 2 },
  { q: '¿Qué país es famoso por la Torre Eiffel?', options: ['Alemania', 'Francia', 'Suiza', 'Bélgica'], answerIndex: 1 },
  { q: '¿Cuál es el idioma oficial de Brasil?', options: ['Español', 'Portugués', 'Italiano', 'Francés'], answerIndex: 1 },
  { q: '¿Qué planeta del sistema solar es famoso por sus grandes anillos?', options: ['Venus', 'Marte', 'Saturno', 'Mercurio'], answerIndex: 2 },
  { q: '¿En qué continente está Egipto?', options: ['Asia', 'Europa', 'África', 'América'], answerIndex: 2 },
  { q: '¿Qué banda británica cantaba "Hey Jude" y "Let It Be"?', options: ['Queen', 'The Beatles', 'Rolling Stones', 'Pink Floyd'], answerIndex: 1 },
  { q: '¿De qué país es originario el sushi?', options: ['China', 'Corea', 'Japón', 'Tailandia'], answerIndex: 2 },
  { q: '¿Qué película ganó fama mundial por la frase "Yo soy tu padre"?', options: ['Matrix', 'Star Wars', 'Avatar', 'El Señor de los Anillos'], answerIndex: 1 },
  { q: '¿Cuál es el metal más usado para hacer latas de refresco?', options: ['Hierro', 'Cobre', 'Aluminio', 'Plomo'], answerIndex: 2 },
  { q: '¿Qué órgano del cuerpo humano bombea la sangre?', options: ['Pulmón', 'Hígado', 'Corazón', 'Riñón'], answerIndex: 2 },
  { q: '¿En qué ciudad se encuentra la Estatua de la Libertad?', options: ['Miami', 'Chicago', 'Nueva York', 'Los Ángeles'], answerIndex: 2 },
  { q: '¿Qué deporte se juega en el torneo de Wimbledon?', options: ['Golf', 'Tenis', 'Fútbol', 'Críquet'], answerIndex: 1 },
  { q: '¿Cuál es la capital de Japón?', options: ['Kioto', 'Osaka', 'Tokio', 'Seúl'], answerIndex: 2 },
  { q: '¿Qué bebida se prepara fermentando uvas?', options: ['Cerveza', 'Vino', 'Sidra', 'Tequila'], answerIndex: 1 },
  { q: '¿Quién fue el vocalista principal de la banda Queen?', options: ['Freddie Mercury', 'Elton John', 'David Bowie', 'Mick Jagger'], answerIndex: 0 },
  { q: '¿Qué país tiene la forma aproximada de una bota en el mapa?', options: ['Grecia', 'Portugal', 'Italia', 'Chile'], answerIndex: 2 },
  { q: '¿Cómo se llama el desierto más grande y cálido del mundo?', options: ['Atacama', 'Gobi', 'Sahara', 'Sonora'], answerIndex: 2 },
  { q: '¿Qué red social tenía originalmente un pájaro azul como logo?', options: ['Instagram', 'Twitter', 'Snapchat', 'TikTok'], answerIndex: 1 },
  { q: '¿De qué fruto se obtiene el chocolate?', options: ['Café', 'Cacao', 'Almendra', 'Avellana'], answerIndex: 1 },
  { q: '¿Cuál es el río más caudaloso del mundo?', options: ['Nilo', 'Amazonas', 'Misisipi', 'Danubio'], answerIndex: 1 },
  { q: '¿En qué país se encuentran las ruinas de Machu Picchu?', options: ['Bolivia', 'Ecuador', 'Perú', 'Colombia'], answerIndex: 2 },
  { q: '¿Qué personaje vive en una piña debajo del mar?', options: ['Patricio', 'Bob Esponja', 'Calamardo', 'Nemo'], answerIndex: 1 },
  { q: '¿Qué vitamina es famosa por encontrarse en las naranjas y limones?', options: ['Vitamina A', 'Vitamina B12', 'Vitamina C', 'Vitamina K'], answerIndex: 2 },
  { q: '¿Cuál es el animal nacional más famoso de Australia?', options: ['Oso polar', 'Canguro', 'Tigre', 'Llama'], answerIndex: 1 },
  { q: '¿Qué película trata sobre un barco gigante que choca contra un iceberg?', options: ['Poseidón', 'Titanic', 'Piratas del Caribe', 'Náufrago'], answerIndex: 1 },
  { q: '¿Qué gas hace que los globos floten hacia el techo?', options: ['Oxígeno', 'Helio', 'Nitrógeno', 'Dióxido de carbono'], answerIndex: 1 },
  { q: '¿Cuál es la capital de España?', options: ['Barcelona', 'Sevilla', 'Madrid', 'Valencia'], answerIndex: 2 },
  { q: '¿Qué instrumento toca normalmente un baterista?', options: ['Cuerdas', 'Percusión', 'Viento', 'Teclado'], answerIndex: 1 },
  { q: '¿Qué empresa creó el iPhone?', options: ['Samsung', 'Google', 'Apple', 'Sony'], answerIndex: 2 },
  { q: '¿En qué país se inventaron los Juegos Olímpicos antiguos?', options: ['Roma', 'Grecia', 'Egipto', 'Turquía'], answerIndex: 1 },
  { q: '¿Qué especia amarilla se usa mucho en el curry y la paella?', options: ['Canela', 'Orégano', 'Azafrán / Cúrcuma', 'Pimienta negra'], answerIndex: 2 },
  { q: '¿Cuál es el sentido que usamos principalmente con los oídos?', options: ['Olfato', 'Gusto', 'Oído / Audición', 'Tacto'], answerIndex: 2 },
  { q: '¿Qué personaje de ficción vive en Gotham City?', options: ['Iron Man', 'Batman', 'Thor', 'Hulk'], answerIndex: 1 },
  { q: '¿Qué país es famoso por los mariachis y los tacos?', options: ['Colombia', 'México', 'Chile', 'Perú'], answerIndex: 1 },
  { q: '¿Cuál es la montaña más alta del mundo?', options: ['Aconcagua', 'Kilimanjaro', 'Everest', 'Mont Blanc'], answerIndex: 2 },
  { q: '¿Qué flor suele girar siguiendo la dirección del sol?', options: ['Rosa', 'Tulipán', 'Girasol', 'Margarita'], answerIndex: 2 }
];

const RIDDLES_NINO = [
  { q: 'Blanca por dentro, verde por fuera. Si quieres que te lo diga, espera.', answers: ['pera', 'la pera'] },
  { q: 'Oro parece, plata no es. Quien no lo adivine, bien tonto es.', answers: ['platano', 'banana', 'el platano', 'la banana'] },
  { q: 'Tiene dientes y no come, tiene cabeza y no es hombre.', answers: ['ajo', 'el ajo'] },
  { q: 'Salgo de noche, me escondo de día, y cambio de forma con mucha alegría.', answers: ['luna', 'la luna'] },
  { q: 'Llevo mi casa al hombro, camino sin tener patas y voy dejando mi huella con un hilito de plata.', answers: ['caracol', 'el caracol'] },
  { q: 'Agua pasa por mi casa, cate de mi corazón.', answers: ['aguacate', 'el aguacate', 'palta'] },
  { q: 'Vuelo sin alas, lloro sin ojos y donde paso el cielo se tapa.', answers: ['nube', 'la nube'] },
  { q: 'Tiene agujas pero no cose, tiene números pero no lee.', answers: ['reloj', 'el reloj'] },
  { q: 'Canto en la orilla, vivo en el agua, no soy pescado ni soy cigarra.', answers: ['rana', 'sapo', 'la rana'] },
  { q: 'Soy redondo como el mundo, al morir me despedazan, me reducen a pellejo y todo el jugo me sacan.', answers: ['naranja', 'la naranja', 'limon'] }
];

const RIDDLES_ADULTO = [
  { q: 'Cuanto más seca, más se moja. ¿Qué es?', answers: ['toalla', 'la toalla'] },
  { q: 'Tiene ciudades pero no casas, montañas pero no árboles, y agua pero no peces. ¿Qué es?', answers: ['mapa', 'un mapa', 'el mapa'] },
  { q: 'Sube y baja pero siempre se queda en el mismo lugar. ¿Qué es?', answers: ['escalera', 'la escalera', 'temperatura'] },
  { q: 'Tiene llaves pero no abre puertas, tiene espacio pero no habitaciones. ¿Qué es?', answers: ['teclado', 'el teclado', 'piano'] },
  { q: 'Te pertenece solo a ti, pero los demás lo usan mucho más que tú. ¿Qué es?', answers: ['nombre', 'tu nombre', 'mi nombre'] },
  { q: 'Siempre está delante de ti, pero nunca puedes verlo. ¿Qué es?', answers: ['futuro', 'el futuro'] },
  { q: 'Si me nombras, me rompo al instante. ¿Qué soy?', answers: ['silencio', 'el silencio'] },
  { q: 'Mientras más quitas de mí, más grande me hago. ¿Qué soy?', answers: ['agujero', 'hoyo', 'pozo', 'un agujero', 'un hoyo'] },
  { q: 'Tiene cuello pero no cabeza, y dos brazos pero no manos. ¿Qué es?', answers: ['camisa', 'remera', 'camiseta', 'sueter', 'buzo'] },
  { q: 'Corre sin tener piernas y murmura sin tener boca. ¿Qué es?', answers: ['rio', 'el rio', 'agua', 'viento'] },
  { q: 'Pasa a través del vidrio sin romperlo. ¿Qué es?', answers: ['luz', 'la luz', 'sol'] },
  { q: 'Cuanto más hay de mí, menos puedes ver. ¿Qué soy?', answers: ['oscuridad', 'la oscuridad', 'niebla'] }
];

const IMPOSTOR_WORDS = [
  'Pizza', 'Playa', 'Guitarra', 'Helado', 'Cine', 'Fútbol', 'Perro', 'Montaña',
  'Café', 'Bicicleta', 'Avión', 'Hospital', 'Escuela', 'Cumpleaños', 'Chocolate',
  'Piscina', 'Supermercado', 'Astronauta', 'Pirata', 'Dinosaurio', 'Hamburguesa',
  'Lluvia', 'Celular', 'Zapatilla', 'Reloj', 'Parque', 'Circo', 'Estadio',
  'Zoológico', 'Biblioteca', 'Cocina', 'Desierto', 'Isla', 'Volcán', 'Nieve',
  'Tren', 'Barco', 'Moto', 'Cámara', 'Micrófono', 'Televisor', 'Almohada',
  'Paraguas', 'Mochila', 'Sandía', 'Frutilla', 'Tigre', 'Pingüino', 'Tiburón', 'Robot'
];

const VOCAB_BANKS = {
  animales: [
    'abeja', 'aguila', 'ajolote', 'alce', 'alpaca', 'anaconda', 'anguila', 'antilope', 'arana',
    'ardilla', 'armadillo', 'asno', 'avestruz', 'ballena', 'bufalo', 'buey', 'buho', 'burro',
    'caballo', 'cabra', 'caiman', 'calamar', 'camaleon', 'camello', 'canario', 'cangrejo',
    'canguro', 'capibara', 'caracol', 'carnero', 'castor', 'cebra', 'cerdo', 'chacal',
    'chimpance', 'chinchilla', 'chivo', 'ciervo', 'ciguena', 'cisne', 'coati', 'cobaya',
    'cocodrilo', 'colibri', 'comadreja', 'condor', 'conejo', 'cordero', 'coyote', 'cuervo',
    'delfin', 'dromedario', 'elefante', 'erizo', 'escorpion', 'faisan', 'flamenco', 'foca',
    'gacela', 'gallina', 'gallo', 'ganso', 'garza', 'gato', 'gaviota', 'gorila', 'grillo',
    'guanaco', 'guacamayo', 'guepardo', 'halcon', 'hamster', 'hiena', 'hipopotamo', 'hormiga',
    'huron', 'iguana', 'jabali', 'jaguar', 'jirafa', 'koala', 'lagarto', 'langosta', 'leon',
    'leopardo', 'liebre', 'llama', 'lobo', 'lombriz', 'loro', 'luciernaga', 'manati',
    'mapache', 'mariposa', 'marmota', 'medusa', 'mono', 'morsa', 'mosca', 'mosquito', 'mula',
    'murcielago', 'nutria', 'nandu', 'ocelote', 'orangutan', 'orca', 'ornitorrinco', 'oruga',
    'oso', 'oveja', 'paloma', 'panda', 'pantera', 'pato', 'pavo', 'pelicano', 'perezoso',
    'perico', 'perro', 'pez', 'pinguino', 'piton', 'pollo', 'pony', 'pulpo', 'puma', 'rana',
    'rata', 'raton', 'reno', 'rinoceronte', 'salmon', 'sapo', 'serpiente', 'suricata',
    'tiburon', 'tigre', 'topo', 'toro', 'tortuga', 'tucan', 'vaca', 'venado', 'vibora',
    'vicuna', 'yacare', 'zorrillo', 'zorro'
  ],
  frutas: [
    'aceituna', 'aguacate', 'albaricoque', 'almendra', 'anana', 'arandano', 'avellana',
    'banana', 'banano', 'breva', 'cacao', 'caqui', 'carambola', 'castana', 'cereza',
    'chirimoya', 'ciruela', 'coco', 'datil', 'durazno', 'frambuesa', 'fresa', 'frutilla',
    'granada', 'grosella', 'guanabana', 'guayaba', 'guinda', 'higo', 'kiwi', 'lima',
    'limon', 'litchi', 'mamey', 'mandarina', 'mango', 'manzana', 'maracuya', 'melocoton',
    'melon', 'membrillo', 'mora', 'naranja', 'nectarina', 'nispero', 'nuez', 'palta',
    'papaya', 'parchita', 'patilla', 'pelon', 'pera', 'pina', 'pistacho', 'pitahaya',
    'platano', 'pomelo', 'sandia', 'tamarindo', 'toronja', 'tuna', 'uva', 'zapote', 'zarzamora'
  ],
  objetos: [
    'abanico', 'aguja', 'alicate', 'almohada', 'anillo', 'anteojos', 'antena', 'armario',
    'aspiradora', 'audifonos', 'balde', 'balon', 'banco', 'bandeja', 'banera', 'barco',
    'basurero', 'bateria', 'baul', 'bicicleta', 'billetera', 'birome', 'boligrafo', 'bolsa',
    'bomba', 'bombilla', 'borrador', 'bota', 'botella', 'boton', 'brocha', 'brujula',
    'bufanda', 'cable', 'cadena', 'cafetera', 'caja', 'calcetin', 'calculadora', 'calendario',
    'cama', 'camara', 'camion', 'camisa', 'campana', 'canasta', 'candado', 'carpeta',
    'cartera', 'casco', 'cazuela', 'celular', 'cepillo', 'cerradura', 'cesta', 'chaleco',
    'chaqueta', 'cinta', 'cinturon', 'clavo', 'coche', 'colador', 'colchon', 'collar',
    'cometa', 'computadora', 'control', 'copa', 'corbata', 'cortina', 'cuaderno', 'cuadro',
    'cuchara', 'cuchillo', 'cuerda', 'dado', 'delantal', 'despertador', 'destornillador',
    'diario', 'diccionario', 'disco', 'ducha', 'embudo', 'enchufe', 'escalera', 'escoba',
    'escritorio', 'espejo', 'esponja', 'estante', 'estufa', 'farol', 'foco', 'fosforo',
    'gafas', 'gancho', 'garrafa', 'globo', 'gorra', 'gorro', 'grifo', 'guante', 'guitarra',
    'hacha', 'hamaca', 'heladera', 'herramienta', 'hilo', 'horno', 'iman', 'impresora',
    'inodoro', 'jabon', 'jarra', 'jarron', 'jaula', 'juguete', 'lampara', 'lapicera',
    'lapiz', 'lata', 'lavadora', 'lente', 'libreta', 'libro', 'licuadora', 'lima', 'linterna',
    'llave', 'llavero', 'lupa', 'maceta', 'maleta', 'manta', 'mantel', 'mapa', 'maquina',
    'marcador', 'martillo', 'mascara', 'mate', 'media', 'mesa', 'microfono', 'microondas',
    'mochila', 'moneda', 'monitor', 'moto', 'mouse', 'mueble', 'muneca', 'navaja', 'nevera',
    'olla', 'ordenador', 'pala', 'palanca', 'pantalla', 'pantalon', 'panuelo', 'papel',
    'papelera', 'paraguas', 'parlante', 'peine', 'pelota', 'percha', 'periodico', 'piano',
    'piedra', 'pila', 'pincel', 'pinza', 'pizarra', 'plancha', 'plato', 'pluma', 'polera',
    'puerta', 'pulsera', 'radio', 'raqueta', 'rastrillo', 'raton', 'regadera', 'regla',
    'reloj', 'remera', 'remo', 'revista', 'rueda', 'sabana', 'sacapuntas', 'saco', 'sarten',
    'secador', 'serrucho', 'servilleta', 'silla', 'sillon', 'sobre', 'sofa', 'sombrero',
    'sombrilla', 'tabla', 'tablet', 'tacho', 'tambor', 'tapa', 'tapete', 'taza', 'tazon',
    'teclado', 'telefono', 'telescopio', 'televisor', 'tenedor', 'termo', 'termometro',
    'tijera', 'timbre', 'tiza', 'toalla', 'tornillo', 'tostadora', 'trapo', 'tren',
    'trompeta', 'tuerca', 'vaso', 'vela', 'velador', 'ventilador', 'ventana', 'vestido',
    'vidrio', 'violin', 'volante', 'zapato', 'zapatilla'
  ]
};

const VOCAB_LETTERS = ['M', 'P', 'C', 'A', 'L', 'S', 'T', 'B', 'G'];

const FACE_EXPRESSIONS = [
  { id: 'smile', label: '¡SONRISA GIGANTE!', emoji: '😁', hint: 'Sonríe bien grande mostrando los dientes' },
  { id: 'surprise', label: '¡CARA DE SORPRESA!', emoji: '😮', hint: 'Abre bien grande la boca' },
  { id: 'brows', label: '¡CEJAS ARRIBA!', emoji: '🤨', hint: 'Levanta las cejas lo más alto posible' },
  { id: 'wink', label: '¡GUIÑO DE OJO!', emoji: '😉', hint: 'Cierra solo UN ojo y deja el otro abierto' }
];

const VOWELS = ['A', 'E', 'O', 'U'];

// Rompecabezas temáticos (colores y motivos para renderizar un SVG 3x3 nítido en cada celular)
const PUZZLE_THEMES = [
  { id: 'rocket', title: 'Cohete Espacial', bg1: '#0f172a', bg2: '#312e81', accent: '#38bdf8', emoji: '🚀' },
  { id: 'robot', title: 'Dexter Bot', bg1: '#064e3b', bg2: '#0f766e', accent: '#34d399', emoji: '🤖' },
  { id: 'pizza', title: 'Noche de Pizza', bg1: '#7c2d12', bg2: '#b45309', accent: '#fbbf24', emoji: '🍕' },
  { id: 'trophy', title: 'Copa Campeón', bg1: '#4c1d95', bg2: '#7e22ce', accent: '#f472b6', emoji: '🏆' }
];

function pickRandom(list, usedSet) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const available = usedSet ? list.filter((_, idx) => !usedSet.has(idx)) : list;
  const pool = available.length > 0 ? available : list;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  if (usedSet) {
    const originalIdx = list.indexOf(chosen);
    if (originalIdx >= 0) usedSet.add(originalIdx);
  }
  return chosen;
}

module.exports = {
  TRIVIA_NINO,
  TRIVIA_ADULTO,
  RIDDLES_NINO,
  RIDDLES_ADULTO,
  IMPOSTOR_WORDS,
  VOCAB_BANKS,
  VOCAB_LETTERS,
  FACE_EXPRESSIONS,
  VOWELS,
  PUZZLE_THEMES,
  pickRandom
};

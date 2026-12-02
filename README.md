# Agapornis

Dos ventanas de texto y una de resultados compartidos. En la ventana 1 escribes una pregunta; la ventana 2 busca en la web abierta (DuckDuckGo, leyendo las primeras páginas) y en Wikipedia, responde citando fuentes y la ventana 1 la valora y repregunta hasta quedar satisfecha (iteraciones sin límite; se detiene con Parar o si la IA gratuita se agota). La ventana compartida muestra el resultado depurado con sus fuentes.

[Abrir Agapornis](https://xesco-tejedor.github.io/agapornis/)

- IA gratuita: rota entre modelos gratuitos de OpenRouter (openrouter/free, Gemma 4 31B, Nemotron Nano) y Gemini sin facturación, a través del proxy compartido de Cloudflare, y como último recurso Pollinations.ai (gratuito, sin cuenta). Si todos dan 429, espera con retroceso (8 a 60 s) y reintenta sin rendirse hasta que se pulse Parar. Cada llamada lleva todo el contexto, así que cambiar de modelo no pierde nada. Sin pagos; si el cupo se agota, se detiene y lo dice.
- Búsqueda web gratuita sin claves ni cuentas: DuckDuckGo (HTML) y lector r.jina.ai, con tope de ~20 peticiones/minuto; si falla, usa solo Wikipedia y lo avisa. Sin acceso a páginas con registro o de pago.
- Estado de verificación: interfaz probada en escritorio y móvil con una IA simulada. La prueba con la IA real depende del cupo gratuito y se anota abajo cuando se haga.


Puedes adjuntar un archivo .txt, .md o .pdf (PDF de hasta 60 MB) a la pregunta inicial. Se lee en tu navegador (no se sube a ningún sitio propio; para PDF se carga la librería pdf.js desde jsDelivr) y, como parte de la pregunta, llega a la IA gratuita; se leen enteros: los documentos largos se dividen en partes y cada parte se resume fielmente antes de responder (cada parte es una llamada a la IA). Los PDF escaneados (solo imágenes) no tienen texto y se avisa.

Sonido: al aparecer un mensaje en la Ventana 1 o en la Ventana 2 suena un breve canto de agapornis distinto para cada una. Está sintetizado en el navegador con Web Audio (sin archivos ni licencias). Se activa al pulsar Empezar y se silencia con el botón 🔊.

Informe: «Descargar .md» (y «Copiar») entregan el informe completo cuando el diálogo termina o lo detienes: pregunta inicial, resumen, respuesta depurada, límites, rondas, repreguntas y fuentes.

IA local opcional: si tienes Ollama en tu ordenador (http://localhost:11434) con OLLAMA_ORIGINS=https://xesco-tejedor.github.io, Agapornis lo detecta, lo usa primero (sin cuota ni esperas) y te deja elegir el modelo. Si no está, usa la IA gratuita en la nube como siempre.

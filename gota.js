// La gota: nace en la "k" de Marek (donde termina la entrada) y baja por un recorrido de
// canaletas, como una bolita: gotea sobre una canaleta inclinada que está en el hueco libre
// debajo de la letra, rueda hasta el margen, baja por un caño, sale sobre otra canaleta
// inclinada al revés (en el hueco de arriba del proyecto) y desde su punta cae sobre el título,
// que se llena de color desde ahí. De la última letra del título nace la gota siguiente, hasta
// la Vitrina. Las canaletas sólo van en huecos libres y en el margen: nunca sobre textos ni
// capturas. Todo se dibuja en un SVG del tamaño de la página (coordenadas del documento).
// Con "reducir movimiento" o en pantallas angostas no se carga y los títulos quedan como siempre.

const raiz = document.documentElement;
const SVG = "http://www.w3.org/2000/svg";

const titulos = [...document.querySelectorAll("article.caso .caso-titulo")];
const marek = document.querySelector(".hero-name em");

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// Rectángulo de un elemento en la página según el diseño, sin contar las animaciones (GSAP
// mueve capturas y textos mientras entran: medir con ellos corridos dejaba todo desfasado).
function rectDoc(el) {
  let x = 0;
  let y = 0;
  for (let n = el; n; n = n.offsetParent) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { l: x, t: y, r: x + el.offsetWidth, b: y + el.offsetHeight };
}

// Pie de la última letra de un elemento (en coordenadas del documento): la base de la letra,
// un poco antes de su borde derecho. Sirve para la "k" de Marek y para cada título.
const lienzoMedir = document.createElement("canvas").getContext("2d");
export function pieDeLetra(el) {
  const caminante = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let texto = null;
  while (caminante.nextNode()) if (caminante.currentNode.textContent.trim()) texto = caminante.currentNode;
  if (!texto) return null;
  const fin = texto.textContent.trimEnd().length;
  const rango = document.createRange();
  rango.setStart(texto, fin - 1);
  rango.setEnd(texto, fin);
  const caja = rango.getBoundingClientRect();
  // Si el texto se está animando (GSAP lo mueve), se descuenta ese corrimiento.
  let dx = 0;
  let dy = 0;
  for (let n = texto.parentElement; n && n !== el.parentElement; n = n.parentElement) {
    const t = getComputedStyle(n).transform;
    if (t && t !== "none") {
      const m = new DOMMatrixReadOnly(t);
      dx += m.m41;
      dy += m.m42;
    }
  }
  const estilo = getComputedStyle(texto.parentElement);
  lienzoMedir.font = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  const m = lienzoMedir.measureText(texto.textContent[fin - 1]);
  const ascenso = m.fontBoundingBoxAscent ?? parseFloat(estilo.fontSize) * 0.8;
  return {
    x: caja.left - dx + caja.width * 0.62 + scrollX,
    y: caja.top - dy + ascenso + scrollY,
    tam: parseFloat(estilo.fontSize),
  };
}

// Radio de la gota según el tamaño de la "k".
export function radioGota() {
  const tam = marek ? parseFloat(getComputedStyle(marek).fontSize) : 120;
  return limitar(tam * 0.05, 6, 10);
}

// Forma de gota: panza redonda de radio r centrada en (0, 0) y punta hacia arriba, a "largo"
// del centro. Se rota para que la punta quede detrás del movimiento.
function formaGota(r, largo) {
  const t = Math.max(r * 1.25, largo);
  return `M0 ${-t} C ${r * 0.18} ${-t * 0.62} ${r} ${-r * 0.62} ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 C ${-r} ${-r * 0.62} ${-r * 0.18} ${-t * 0.62} 0 ${-t} Z`;
}

// Camino con esquinas redondeadas a partir de una lista de puntos.
function caminoSuave(puntos, radio = 18) {
  let d = `M${puntos[0].x} ${puntos[0].y}`;
  for (let i = 1; i < puntos.length - 1; i++) {
    const a = puntos[i - 1];
    const p = puntos[i];
    const b = puntos[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y) || 1;
    const lb = Math.hypot(b.x - p.x, b.y - p.y) || 1;
    const rr = Math.min(radio, la / 2, lb / 2);
    const p1 = { x: p.x - ((p.x - a.x) / la) * rr, y: p.y - ((p.y - a.y) / la) * rr };
    const p2 = { x: p.x + ((b.x - p.x) / lb) * rr, y: p.y + ((b.y - p.y) / lb) * rr };
    d += ` L${p1.x} ${p1.y} Q${p.x} ${p.y} ${p2.x} ${p2.y}`;
  }
  const u = puntos[puntos.length - 1];
  return `${d} L${u.x} ${u.y}`;
}

// Canaleta: un canal en U visto de frente, inclinado de (x0, y0) a (x1, y1), con el fondo
// redondeado, la punta abierta (por donde cae la gota) y el otro extremo cerrado.
function canaleta(x0, y0, x1, y1, alto) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const largo = Math.hypot(dx, dy) || 1;
  const ux = dx / largo;
  const uy = dy / largo;
  // Normal hacia abajo de la canaleta.
  const nx = -uy * Math.sign(ux || 1);
  const ny = Math.abs(ux);
  const h = alto / 2;
  const p = (x, y, k) => `${x + nx * h * k} ${y + ny * h * k}`;
  return {
    // Cuerpo: borde de arriba, punta redondeada, fondo y extremo cerrado.
    cuerpo: `M${p(x0, y0, -1)} L${p(x1, y1, -1)} A ${h} ${h} 0 0 ${ux > 0 ? 1 : 0} ${p(x1, y1, 1)} L${p(x0, y0, 1)} Z`,
    // Borde superior (el labio), un poco más marcado.
    labio: `M${p(x0, y0, -1)} L${p(x1, y1, -1)}`,
  };
}

function iniciar() {
  if (!marek || !titulos.length) return;
  raiz.classList.add("gota-activa");

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "gota-capa");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <g class="gota-obras"></g>
    <g class="gota-rastros"></g>
    <circle class="gota-resto" r="0" />
    <g class="gota-frentes"></g>
    <g class="gota-salpicadura"></g>`;
  document.body.append(svg);
  const obras = svg.querySelector(".gota-obras");
  const frentes = svg.querySelector(".gota-frentes");
  const rastros = svg.querySelector(".gota-rastros");
  // La gota va en su propia capa chiquita, que se mueve con transform (sin redibujar la capa
  // grande de la página en cada cuadro: así se ve fluida aunque bajes despacio).
  const LADO_GOTA = 120;
  const capaGota = document.createElementNS(SVG, "svg");
  capaGota.setAttribute("class", "gota-sola");
  capaGota.setAttribute("aria-hidden", "true");
  capaGota.setAttribute("width", LADO_GOTA);
  capaGota.setAttribute("height", LADO_GOTA);
  capaGota.setAttribute("viewBox", `${-LADO_GOTA / 2} ${-LADO_GOTA / 2} ${LADO_GOTA} ${LADO_GOTA}`);
  capaGota.innerHTML = '<path class="gota-cuerpo" d="" />';
  document.body.append(capaGota);
  const cuerpo = capaGota.querySelector(".gota-cuerpo");
  const moverGota = (x, y, giro, forma, color) => {
    capaGota.style.transform = `translate3d(${x - LADO_GOTA / 2}px, ${y - LADO_GOTA / 2}px, 0)`;
    capaGota.style.visibility = "visible";
    if (cuerpo.dataset.forma !== forma) {
      cuerpo.setAttribute("d", forma);
      cuerpo.dataset.forma = forma;
    }
    cuerpo.setAttribute("transform", `rotate(${giro.toFixed(1)})`);
    cuerpo.setAttribute("fill", color);
  };
  const resto = svg.querySelector(".gota-resto");
  const salpicadura = svg.querySelector(".gota-salpicadura");

  // Colores: el acento (la "k") y el de cada proyecto; cambian con el tema.
  const muestra = document.createElement("span");
  muestra.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  document.body.append(muestra);
  const leerRGB = (valor) => {
    muestra.style.color = valor;
    return getComputedStyle(muestra).color.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  };
  let colores = [];
  const leerColores = () => {
    colores = [leerRGB("var(--hi)"), ...titulos.map((t) => leerRGB(getComputedStyle(t.closest(".caso")).getPropertyValue("--acento") || "var(--hi)"))];
  };
  const mezcla = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(",")})`;

  // Lo que las canaletas no pueden pisar.
  const OBSTACULOS = ".hero-name, .hero-lead, .indice, .eyebrow, .caso-meta, .caso-titulo, .caso-bajada, article.caso figure, .caso-cuerpo > *, .filtros, .muestras, .vitrina-nota, .cruce";

  const agregar = (padre, etiqueta, atributos) => {
    const el = document.createElementNS(SVG, etiqueta);
    for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
    padre.append(el);
    return el;
  };

  let tramos = [];
  let r = 8;

  function medir() {
    r = radioGota();
    leerColores();
    const alto = Math.max(16, r * 2 + 6); // alto del canal: la gota entra justo
    const ancho = r * 2 + 6; // ancho del caño
    const obstaculos = [...document.querySelectorAll(OBSTACULOS)].map(rectDoc).filter((o) => o.b > o.t);
    // El borde de arriba de cada proyecto también es una línea que no se cruza.
    document.querySelectorAll("article.caso").forEach((c) => {
      const b = rectDoc(c);
      obstaculos.push({ l: b.l, r: b.r, t: b.t - 2, b: b.t + 2 });
    });
    const solapa = (o, x0, x1) => o.r > Math.min(x0, x1) - 6 && o.l < Math.max(x0, x1) + 6;
    // Hueco libre entre "y" y lo próximo que hay abajo en esa franja horizontal.
    const huecoAbajo = (y, x0, x1) => obstaculos.filter((o) => o.t >= y - 1 && solapa(o, x0, x1)).reduce((m, o) => Math.min(m, o.t), Infinity);
    const huecoArriba = (y, x0, x1) => obstaculos.filter((o) => o.b <= y + 1 && o.t < y && solapa(o, x0, x1)).reduce((m, o) => Math.max(m, o.b), -Infinity);

    // El caño baja por el margen del lado contrario al riel (que está en el otro margen).
    const contenido = rectDoc(document.querySelector(".hero-name"));
    const izq = contenido.l;
    const der = document.documentElement.clientWidth - izq;
    const riel = document.querySelector(".recorrido")?.getBoundingClientRect();
    const rielIzquierda = riel && riel.left < innerWidth / 2;
    const lado = rielIzquierda ? 1 : -1; // 1: margen derecho, -1: margen izquierdo
    const margen = lado > 0 ? document.documentElement.clientWidth - der : izq;
    const carril = lado > 0 ? der + Math.max(ancho / 2 + 2, margen / 2) : Math.max(ancho / 2 + 1, izq / 2);

    const fuentes = [marek, ...titulos];
    tramos = titulos.map((titulo, i) => {
      const desde = pieDeLetra(fuentes[i]);
      // Hasta dónde llega la letra de salida, contando lo que baja de la línea (la caja del
      // título es más baja que sus letras).
      const fuente = rectDoc(fuentes[i]);
      fuente.b = Math.max(fuente.b, desde.y + desde.tam * 0.3);
      const caja = rectDoc(titulo);
      const tam = parseFloat(getComputedStyle(titulo).fontSize);
      const meta = titulo.closest(".caso")?.querySelector(".caso-meta");
      // Dónde cae sobre el título. Si entre la línea de arriba ("01 Producto…") y el título hay
      // lugar para la canaleta, va por ahí y la gota cae sobre la primera letra. Si no, la
      // canaleta va más arriba y la gota cae pasando el final de esa línea, para no atravesarla.
      const xLetra = caja.l + tam * 0.32;
      // Borde de arriba de las letras (la caja del título es más baja que ellas).
      const cajaLetras = (() => {
        const rg = document.createRange();
        rg.selectNodeContents(titulo);
        const c = rg.getClientRects()[0];
        return c ? Math.min(caja.t, c.top + scrollY) : caja.t;
      })();
      const sobreTitulo = huecoArriba(caja.t - 1, xLetra, carril);
      const porDebajo = Number.isFinite(sobreTitulo) && cajaLetras - sobreTitulo >= alto + 8;
      const finMeta = meta ? [...meta.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().right + scrollX), caja.l) : caja.l;
      // Ancho real de la primera línea del título (no el de su columna).
      const rango = document.createRange();
      rango.selectNodeContents(titulo);
      const linea1 = rango.getClientRects()[0];
      const finLinea = linea1 ? caja.l + linea1.width : caja.r;
      // Si va por arriba, cae por el espacio libre más ancho de esa línea que quede sobre el
      // título (entre dos palabras o pasando el final), para no atravesar texto.
      let xCae = xLetra;
      if (!porDebajo && meta) {
        const ocupado = [...meta.children].map((c) => c.getBoundingClientRect()).map((c) => [c.left + scrollX, c.right + scrollX]).sort((a, b) => a[0] - b[0]);
        const desdeX = caja.l + tam * 0.15;
        const hastaX = finLinea - tam * 0.15;
        let mejor = null;
        let cursor = desdeX;
        for (const [l, rr] of [...ocupado, [Infinity, Infinity]]) {
          const fin = Math.min(l, hastaX);
          if (fin - cursor > (mejor ? mejor[1] - mejor[0] : 0)) mejor = [cursor, fin];
          cursor = Math.max(cursor, rr);
          if (cursor >= hastaX) break;
        }
        if (mejor && mejor[1] - mejor[0] >= r * 2 + 2) xCae = (mejor[0] + mejor[1]) / 2;
        else xCae = limitar(finMeta + tam * 0.25, xLetra, finLinea - tam * 0.3);
      }
      const hasta = { x: xCae, y: caja.t + tam * 0.16 };

      // Canaleta 1: en el hueco debajo de la letra de salida, de la letra hacia el margen.
      const ab = huecoAbajo(fuente.b, desde.x, carril);
      const g1 = Number.isFinite(ab) ? ab - fuente.b : 140;
      const y1a = fuente.b + Math.max(alto / 2 + 2, g1 * 0.32);
      const y1b = fuente.b + Math.max(alto / 2 + 6, Math.min(g1 - alto / 2 - 2, g1 * 0.68));
      const x1a = desde.x - lado * (r * 2.4);
      // Canaleta 2: del margen hacia donde cae, en el hueco elegido arriba.
      const tope = porDebajo ? cajaLetras : meta ? rectDoc(meta).t : cajaLetras;
      const arr = porDebajo ? sobreTitulo : huecoArriba(tope - 1, xCae, carril);
      const g2t = Number.isFinite(arr) ? arr : tope - 120;
      const g2 = tope - g2t;
      const y2a = g2t + Math.max(alto / 2 + 2, g2 * 0.3);
      const y2b = g2t + Math.max(alto / 2 + 6, Math.min(g2 - alto / 2 - 2, g2 * 0.66));

      // Camino de la gota (siempre bajando): gotea, rueda, baja por el caño, rueda y cae.
      const y1en = lerp(y1a, y1b, (desde.x - x1a) / (carril - x1a)); // altura del canal bajo la letra
      const puntos = [
        desde,
        { x: desde.x, y: y1en },
        { x: carril, y: y1b },
        { x: carril, y: y2a },
        { x: xCae, y: y2b },
        { x: xCae, y: hasta.y },
      ];
      return {
        i,
        desde,
        hasta,
        titulo,
        puntos,
        obra: { x1a, y1a, y1b, y2a, y2b, xCae, carril, alto, ancho, lado },
        colgada: Math.max(r * 1.5, y1en - desde.y - r * 1.2),
      };
    });

    // Dibujar las canaletas, los caños y los rastros; muestrear cada camino.
    obras.replaceChildren();
    frentes.replaceChildren();
    rastros.replaceChildren();
    tramos.forEach((tr) => {
      const o = tr.obra;
      const c1 = canaleta(o.x1a, o.y1a, o.carril + o.lado * (o.ancho / 2 + 4), o.y1b, o.alto);
      const c2 = canaleta(o.carril + o.lado * (o.ancho / 2 + 4), o.y2a, o.xCae - o.lado * (o.alto * 0.15), o.y2b, o.alto);
      for (const c of [c1, c2]) {
        agregar(obras, "path", { class: "gota-canal", d: c.cuerpo });
        agregar(frentes, "path", { class: "gota-canal-labio", d: c.labio });
      }
      // Caño de bajada: embudo debajo de la punta de la canaleta 1 y tubo hasta la canaleta 2.
      const w = o.ancho / 2;
      const yEmb = o.y1b + o.alto * 0.35;
      const yTubo = yEmb + w * 1.4;
      const yFin = o.y2a - o.alto * 0.9;
      if (yFin > yTubo + 10) {
        agregar(obras, "path", {
          class: "gota-cano",
          d: `M${o.carril - w * 1.8} ${yEmb} L${o.carril - w} ${yTubo} L${o.carril - w} ${yFin} M${o.carril + w * 1.8} ${yEmb} L${o.carril + w} ${yTubo} L${o.carril + w} ${yFin}`,
        });
        agregar(obras, "path", { class: "gota-cano-boca", d: `M${o.carril - w - 2} ${yFin} L${o.carril + w + 2} ${yFin}` });
      }
      // Camino de la gota (sólo para calcular por dónde va; no se dibuja entero).
      const camino = document.createElementNS(SVG, "path");
      camino.setAttribute("d", caminoSuave(tr.puntos));
      tr.largo = camino.getTotalLength();
      tr.muestras = [];
      for (let s = 0; s <= tr.largo; s += 5) {
        const p = camino.getPointAtLength(s);
        tr.muestras.push({ s, x: p.x, y: p.y });
      }
      const ult = camino.getPointAtLength(tr.largo);
      tr.muestras.push({ s: tr.largo, x: ult.x, y: ult.y });
      // El rastro mojado va en partes (goteo, canaleta, caño, canaleta, caída): al avanzar se
      // repinta sólo la parte por la que va la gota, no medio recorrido.
      tr.trozos = tr.puntos.slice(0, -1).map((a, k) => {
        const b = tr.puntos[k + 1];
        const largo = Math.hypot(b.x - a.x, b.y - a.y);
        const trazo = agregar(rastros, "path", { class: "gota-rastro", d: `M${a.x} ${a.y} L${b.x} ${b.y}` });
        trazo.style.strokeDasharray = `0 ${largo + 10}`;
        return { a, b, largo, trazo, hecho: 0 };
      });
    });
    tramoPintado = -1;
    pedir();
  }

  // Punto del camino a una distancia "s" del comienzo, con su dirección.
  function punto(tr, s) {
    const m = tr.muestras;
    const k = limitar(Math.round(s / 5), 0, m.length - 1);
    const a = m[Math.max(0, k - 2)];
    const b = m[Math.min(m.length - 1, k + 2)];
    return { ...m[k], dx: b.x - a.x, dy: b.y - a.y };
  }
  // Hasta dónde debería haber llegado la gota según la altura (el camino siempre baja): en las
  // canaletas casi no cambia la altura, así que ahí la gota rueda sola a su ritmo.
  function hastaDonde(tr, y) {
    const m = tr.muestras;
    let lo = 0;
    let hi = m.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (m[mid].y < y) lo = mid + 1;
      else hi = mid;
    }
    return m[lo].s;
  }

  // Llenar un título de color desde el punto donde cae la gota.
  const llenos = new Set();
  function llenar(tr, animado) {
    const t = tr.titulo;
    if (llenos.has(t)) return;
    llenos.add(t);
    const caja = t.getBoundingClientRect();
    const gx = tr.hasta.x - scrollX - caja.left;
    const gy = tr.hasta.y - scrollY - caja.top;
    t.style.setProperty("--gx", `${gx}px`);
    t.style.setProperty("--gy", `${gy}px`);
    const total = Math.hypot(Math.max(gx, caja.width - gx), Math.max(gy, caja.height - gy)) + 20;
    if (!animado) {
      t.style.setProperty("--gr", `${total}px`);
      t.classList.add("gota-llena");
      return;
    }
    const inicio = performance.now();
    const paso = (ahora) => {
      const p = limitar((ahora - inicio) / 1100);
      t.style.setProperty("--gr", `${total * (1 - (1 - p) ** 3)}px`);
      if (p < 1) requestAnimationFrame(paso);
      else t.classList.add("gota-llena");
    };
    requestAnimationFrame(paso);
    salpicar(tr.hasta.x, tr.hasta.y, colores[tr.i + 1]);
  }

  // Gotitas que saltan al caer sobre el título.
  function salpicar(x, y, rgb) {
    const gotas = Array.from({ length: 7 }, (_, k) => {
      const c = agregar(salpicadura, "circle", { fill: `rgb(${rgb.join(",")})` });
      const ang = -Math.PI * (0.12 + (0.76 * k) / 6) + (Math.random() - 0.5) * 0.3;
      return { c, ang, vel: 2.2 + Math.random() * 2.4, tam: r * (0.22 + Math.random() * 0.25) };
    });
    const inicio = performance.now();
    const paso = (ahora) => {
      const t = (ahora - inicio) / 600;
      gotas.forEach((g) => {
        const d = g.vel * t * 22;
        g.c.setAttribute("cx", x + Math.cos(g.ang) * d);
        g.c.setAttribute("cy", y + Math.sin(g.ang) * d + 30 * t * t);
        g.c.setAttribute("r", Math.max(0, g.tam * (1 - t)));
      });
      if (t < 1) requestAnimationFrame(paso);
      else gotas.forEach((g) => g.c.remove());
    };
    requestAnimationFrame(paso);
  }

  // Dónde está la gota: en qué tramo y cuánto recorrió. Va hacia donde manda el scroll pero a
  // su ritmo (rueda por las canaletas, baja por los caños), así nunca salta ni se deforma.
  const gota = { i: 0, s: 0 };
  let vel = 0;
  let pedido = false;
  let primeraVez = true;
  let tramoPintado = -1;
  const VEL_MAX = 15; // px por cuadro

  function objetivo() {
    const alto = innerHeight;
    const linea = alto * 0.42;
    const t0 = tramos[0];
    // Del nombre al primer proyecto la altura baja proporcional al scroll (arriba de todo cuelga
    // de la "k"); después, a la altura del 42 % de la pantalla.
    const s1 = Math.max(1, t0.hasta.y - linea);
    const y = scrollY < s1 ? lerp(t0.desde.y, t0.hasta.y, scrollY / s1) : scrollY + linea;
    let i = tramos.findIndex((t) => y < t.hasta.y);
    if (i < 0) return { i: tramos.length - 1, s: tramos.at(-1).largo, fin: true };
    const tr = tramos[i];
    return { i, s: y <= tr.desde.y ? 0 : hastaDonde(tr, y) };
  }

  function cuadro() {
    pedido = false;
    if (!tramos.length) return;
    const meta = objetivo();

    // Si saltaste lejos (un link, la bola del riel), la gota aparece en su lugar.
    if (primeraVez || Math.abs(meta.i - gota.i) > 1) {
      tramos.forEach((tr, k) => {
        if (k < meta.i || (meta.fin && k === meta.i)) llenar(tr, false);
      });
      Object.assign(gota, { i: meta.i, s: meta.s });
      primeraVez = false;
    }

    // Avanzar (o retroceder) hacia el objetivo, con velocidad tope.
    const antes = gota.s;
    if (meta.i > gota.i) {
      gota.s = Math.min(tramos[gota.i].largo, gota.s + VEL_MAX);
      if (gota.s >= tramos[gota.i].largo) {
        llenar(tramos[gota.i], true);
        gota.i += 1;
        gota.s = 0;
      }
    } else if (meta.i < gota.i) {
      gota.s = Math.max(0, gota.s - VEL_MAX);
      if (gota.s <= 0) {
        gota.i -= 1;
        gota.s = tramos[gota.i].largo;
      }
    } else {
      gota.s += limitar((meta.s - gota.s) * 0.2, -VEL_MAX, VEL_MAX);
      if (Math.abs(meta.s - gota.s) < 0.3) gota.s = meta.s;
      if (meta.fin && gota.s >= tramos[gota.i].largo - 0.5) llenar(tramos[gota.i], true);
    }
    vel = lerp(vel, gota.s - antes, 0.3);

    // Rastro mojado: cada parte del tramo, llena hasta donde pasó la gota. Sólo se toca la
    // parte que cambió.
    const pintarRastro = (tr, k) => {
      const todo = k < gota.i || (meta.fin && llenos.has(tr.titulo));
      const nada = k > gota.i;
      const pt = !todo && !nada ? punto(tr, gota.s) : null;
      // Parte en la que está la gota: la más cercana a su posición.
      let actual = -1;
      if (pt) {
        let mejor = Infinity;
        tr.trozos.forEach((t, j) => {
          const vx = t.b.x - t.a.x;
          const vy = t.b.y - t.a.y;
          const u = limitar(((pt.x - t.a.x) * vx + (pt.y - t.a.y) * vy) / (t.largo * t.largo || 1));
          const d = Math.hypot(t.a.x + vx * u - pt.x, t.a.y + vy * u - pt.y);
          if (d < mejor - 0.5) {
            mejor = d;
            actual = j;
            t.u = u;
          }
        });
      }
      const color = mezcla(colores[k], colores[k + 1], todo ? 1 : suave(limitar(gota.s / tr.largo)));
      tr.trozos.forEach((t, j) => {
        const hecho = todo || j < actual ? t.largo : j === actual ? t.largo * t.u : 0;
        if (Math.abs(hecho - t.hecho) < 4 && hecho !== t.largo && hecho !== 0) return;
        t.hecho = hecho;
        t.trazo.style.strokeDasharray = `${hecho} ${t.largo + 10}`;
        t.trazo.setAttribute("stroke", color);
      });
    };
    if (gota.i !== tramoPintado || meta.fin) {
      tramos.forEach(pintarRastro);
      tramoPintado = gota.i;
    } else pintarRastro(tramos[gota.i], gota.i);

    const tr = tramos[gota.i];
    if (llenos.has(tr.titulo)) esconder();
    else dibujar(tr, gota.s);
    if (Math.abs(vel) > 0.05 || gota.s !== meta.s || gota.i !== meta.i) pedir();
  }

  function esconder() {
    capaGota.style.visibility = "hidden";
    resto.setAttribute("r", 0);
  }

  // Dibuja la gota: colgando de la letra, soltándose, rodando o cayendo.
  function dibujar(tr, s) {
    const { desde, i, colgada } = tr;
    const color = mezcla(colores[i], colores[i + 1], suave(limitar(s / tr.largo)));
    resto.setAttribute("fill", color);
    const estiron = Math.min(0.8, Math.abs(vel) / 22);

    if (s < colgada) {
      // Colgando: la punta pegada a la base de la letra; la gota crece y se estira hacia abajo.
      const k = s / colgada;
      const rr = r * (0.7 + 0.3 * k);
      const cy = desde.y + r * 0.9 + s;
      moverGota(desde.x, cy, 0, formaGota(Math.round(rr * 4) / 4, Math.round((cy - desde.y) * 2) / 2), color);
      resto.setAttribute("r", 0);
      return;
    }
    // En camino: la punta queda detrás del movimiento y se alarga con la velocidad. En las
    // canaletas la gota va apoyada en el fondo del canal.
    const pt = punto(tr, s);
    const ang = (Math.atan2(pt.dy, pt.dx) * 180) / Math.PI - 90;
    const rr = r / Math.sqrt(1 + estiron * 0.5);
    moverGota(pt.x, pt.y, ang, formaGota(Math.round(rr * 4) / 4, Math.round(r * (1.6 + estiron * 2) * 2) / 2), color);
    const suelta = limitar((s - colgada) / (r * 4));
    resto.setAttribute("cx", desde.x);
    resto.setAttribute("cy", desde.y + r * 0.25);
    resto.setAttribute("r", r * 0.38 * (1 - suelta));
  }

  function pedir() {
    if (!pedido) {
      pedido = true;
      requestAnimationFrame(cuadro);
    }
  }

  // Volver a medir cuando cambia el alto de la página (capturas que cargan, filtros, tamaño).
  let espera;
  const remedir = () => {
    clearTimeout(espera);
    espera = setTimeout(medir, 150);
  };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", remedir);
  addEventListener("load", remedir);
  document.fonts?.ready.then(remedir);
  new ResizeObserver(remedir).observe(document.body);
  const alCambiarTema = () => {
    leerColores();
    pedir();
  };
  new MutationObserver(alCambiarTema).observe(raiz, { attributes: true, attributeFilter: ["data-tema"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", alCambiarTema);
  medir();
}

// Arranca cuando termina la entrada (la esfera ya llegó a la "k") o enseguida si no hay entrada.
// En pantallas angostas no hay huecos para las canaletas sin tapar texto: ahí no se usa.
if (!matchMedia("(prefers-reduced-motion: reduce), (max-width: 719px)").matches) {
  const listo = () => !raiz.classList.contains("con-intro");
  if (listo()) iniciar();
  else {
    const obs = new MutationObserver(() => {
      if (listo()) {
        obs.disconnect();
        iniciar();
      }
    });
    obs.observe(raiz, { attributes: true, attributeFilter: ["class"] });
  }
}

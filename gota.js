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
    <defs>
      <linearGradient id="canal-interior-g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="g-int-1" /><stop offset="1" class="g-int-2" />
      </linearGradient>
    </defs>
    <g class="gota-obras"></g>
    <circle class="gota-resto" r="0" />
    <g class="gota-salpicadura"></g>`;
  document.body.append(svg);
  const obras = svg.querySelector(".gota-obras");
  // La cara de adelante de las canaletas va en otra capa, por delante de la gota.
  const svgFrente = document.createElementNS(SVG, "svg");
  svgFrente.setAttribute("class", "gota-capa gota-capa-frente");
  svgFrente.setAttribute("aria-hidden", "true");
  svgFrente.innerHTML =
    '<defs><linearGradient id="canal-frente-g" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" class="g-fr-1" /><stop offset="0.55" class="g-fr-2" /><stop offset="1" class="g-fr-3" /></linearGradient></defs>' +
    '<g class="gota-frentes"></g>';
  document.body.append(svgFrente);
  const frentes = svgFrente.querySelector(".gota-frentes");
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

  // Dibuja una canaleta de media caña vista un poco desde arriba, inclinada de A (extremo alto,
  // cerrado) a B (extremo bajo, abierto, por donde cae la gota). Lo de atrás (interior y borde
  // de atrás) va detrás de la gota; la cara de adelante, delante: la gota rueda adentro.
  function dibujarCanaleta(A, B, H, W) {
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    const ang = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI;
    // Si va hacia la izquierda, se espeja para que el frente quede siempre abajo.
    const espejo = B.x < A.x;
    const giro = espejo ? ang + 180 : ang;
    const ubicar = espejo ? `translate(${A.x} ${A.y}) rotate(${giro}) scale(-1 1)` : `translate(${A.x} ${A.y}) rotate(${giro})`;
    const caida = H * 0.62; // cuánto baja la panza de adelante
    const rx = H * 0.42; // cuánto sobresalen las tapas en media caña
    const ry = (W + caida) / 2;
    const atras = agregar(obras, "g", { transform: ubicar });
    // Interior: la pared del fondo de la media caña (con luz arriba, sombra abajo).
    agregar(atras, "path", { class: "canal-interior", d: `M0 ${-W} L${L} ${-W} L${L} 0 L0 0 Z` });
    agregar(atras, "path", { class: "canal-borde-atras", d: `M0 ${-W} L${L} ${-W}` });
    // Ganchos que la sostienen, sobre el borde de atrás.
    const n = Math.max(1, Math.floor(L / 190));
    for (let k = 1; k <= n; k++) {
      const x = (L / (n + 1)) * k;
      agregar(atras, "path", { class: "canal-gancho", d: `M${x - 5} ${-W - 7} L${x} ${-W - 7} L${x} ${-W + 2}` });
    }
    const frente = agregar(frentes, "g", { transform: ubicar });
    // Cara de adelante: la panza curva de la media caña (clara arriba, oscura abajo).
    agregar(frente, "path", { class: "canal-frente", d: `M0 0 L${L} 0 L${L} ${caida * 0.7} Q${L} ${caida} ${L - 4} ${caida} L4 ${caida} Q0 ${caida} 0 ${caida * 0.7} Z` });
    // Labio enrollado: un reflejo claro arriba y la línea de abajo.
    agregar(frente, "path", { class: "canal-labio", d: `M0 0 L${L} 0` });
    agregar(frente, "path", { class: "canal-labio-luz", d: `M2 ${-1.2} L${L - 2} ${-1.2}` });
    // Tapa del extremo alto: la sección en "D", cerrada.
    agregar(frente, "path", { class: "canal-tapa", d: `M0 ${-W} A ${rx} ${ry} 0 0 0 0 ${caida} Z` });
    // Boca del extremo bajo: la media caña abierta, con el interior oscuro.
    agregar(frente, "path", { class: "canal-boca-adentro", d: `M${L} ${-W} A ${rx} ${ry} 0 0 1 ${L} ${caida} Z` });
    agregar(frente, "path", { class: "canal-boca", d: `M${L} ${-W} A ${rx} ${ry} 0 0 1 ${L} ${caida} M${L} ${-W} L${L} ${caida}` });
    // Línea por donde rueda la gota (en coordenadas de la página).
    const ux = (B.x - A.x) / L;
    const uy = (B.y - A.y) / L;
    // Hacia dónde queda "abajo" en la canaleta (el eje y local, ya girado) y a qué altura va
    // la gota: dentro del canal, entre el borde de atrás y el labio.
    const g = (giro * Math.PI) / 180;
    const nx = -Math.sin(g);
    const ny = Math.cos(g);
    const off = -W * 0.42;
    const sobre = (t) => ({ x: A.x + ux * L * t + nx * off, y: A.y + uy * L * t + ny * off });
    return { L, sobre, A, B };
  }

  function medir() {
    r = radioGota();
    leerColores();
    const H = r * 2.4 + 12; // alto de la canaleta
    const W = H * 0.55; // lo que se ve del interior desde arriba
    const obstaculos = [...document.querySelectorAll(OBSTACULOS)].map(rectDoc).filter((o) => o.b > o.t);
    const solapa = (o, x0, x1) => o.r > Math.min(x0, x1) - 6 && o.l < Math.max(x0, x1) + 6;
    // Lo próximo que hay abajo (o arriba) de "y" en esa franja horizontal.
    const huecoAbajo = (y, x0, x1) => obstaculos.filter((o) => o.t >= y - 1 && solapa(o, x0, x1)).reduce((m, o) => Math.min(m, o.t), Infinity);
    const huecoArriba = (y, x0, x1) => obstaculos.filter((o) => o.b <= y + 1 && o.t < y && solapa(o, x0, x1)).reduce((m, o) => Math.max(m, o.b), -Infinity);

    // Carriles para caer: el margen izquierdo y el derecho (entre el riel y el texto si el riel
    // está de ese lado). Cada tramo usa el más cercano a la letra de salida.
    const ancho = document.documentElement.clientWidth;
    const izq = rectDoc(document.querySelector(".hero-name")).l;
    const der = ancho - izq;
    const riel = document.querySelector(".recorrido")?.getBoundingClientRect();
    const rielX = riel ? riel.left + scrollX : null;
    const carrilIzq = rielX !== null && rielX < izq ? (rielX + izq) / 2 + 4 : Math.max(r + 3, izq / 2);
    const carrilDer = rielX !== null && rielX > der ? (der + rielX) / 2 - 4 : Math.min(ancho - r - 3, der + (ancho - der) / 2);
    const PEND_MAX = Math.tan((16 * Math.PI) / 180); // inclinación máxima

    // Dónde cae sobre el título: por el espacio libre más ancho de la línea de arriba
    // ("01 Producto…") que quede sobre la primera línea del título.
    function dondeCae(titulo, caja, tam, meta) {
      const rango = document.createRange();
      rango.selectNodeContents(titulo);
      const linea1 = rango.getClientRects()[0];
      const finLinea = linea1 ? caja.l + linea1.width : caja.r;
      const xLetra = caja.l + tam * 0.32;
      if (!meta) return xLetra;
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
      return mejor && mejor[1] - mejor[0] >= r * 2 + 4 ? (mejor[0] + mejor[1]) / 2 : xLetra;
    }

    obras.replaceChildren();
    frentes.replaceChildren();
    const fuentes = [marek, ...titulos];
    tramos = titulos.map((titulo, i) => {
      const desde = pieDeLetra(fuentes[i]);
      const fuente = rectDoc(fuentes[i]);
      fuente.b = Math.max(fuente.b, desde.y + desde.tam * 0.3);
      const caja = rectDoc(titulo);
      const tam = parseFloat(getComputedStyle(titulo).fontSize);
      const meta = titulo.closest(".caso")?.querySelector(".caso-meta");
      const letras = (() => {
        const rg = document.createRange();
        rg.selectNodeContents(titulo);
        const c = rg.getClientRects()[0];
        return c ? Math.min(caja.t, c.top + scrollY) : caja.t;
      })();
      const xCae = dondeCae(titulo, caja, tam, meta);
      const hasta = { x: xCae, y: letras + tam * 0.22 };

      // Canaleta 1: debajo de la letra, hacia el margen más cercano. Baja lo más que deja el
      // hueco libre, así se nota la pendiente.
      const carril = Math.abs(desde.x - carrilIzq) <= Math.abs(carrilDer - desde.x) ? carrilIzq : carrilDer;
      const dir1 = Math.sign(carril - desde.x) || -1;
      const A1x = desde.x - dir1 * r * 2.8;
      const B1x = carril - dir1 * r * 0.4;
      const tope1 = huecoAbajo(fuente.b, A1x, B1x);
      const piso1 = Number.isFinite(tope1) ? tope1 - H * 0.75 - 6 : fuente.b + 160;
      const A1y = fuente.b + W + 6;
      const L1x = Math.abs(B1x - A1x);
      const B1y = Math.max(A1y + 6, Math.min(piso1, A1y + L1x * PEND_MAX));
      const c1 = dibujarCanaleta({ x: A1x, y: A1y }, { x: B1x, y: B1y }, H, W);

      // Arriba del proyecto hay un hueco grande: ahí van dos canaletas en zigzag (una cruza
      // hacia el otro lado y la otra vuelve hacia el título), como una bajada de bolitas. Si el
      // hueco no alcanza, una sola canaleta del margen hacia donde cae.
      const tope = meta ? rectDoc(meta).t : letras;
      const piso = tope - H * 0.75 - 8;
      const techo = huecoArriba(tope - 1, Math.min(carril, xCae, izq), Math.max(carril, xCae, der));
      const arriba = Math.max(Number.isFinite(techo) ? techo : tope - 240, B1y + H) + W + 10;
      const lejos = carril < ancho / 2 ? der - r * 4 : izq + r * 4;
      const dosTramos = piso - arriba > H * 3 + 40 && Math.abs(lejos - xCae) > 200;
      const canales = [];
      const rodar = (Ax, Ay, Bx, By) => {
        const Lx = Math.abs(Bx - Ax);
        const yB = Math.max(Ay + 6, Math.min(By, Ay + Lx * PEND_MAX));
        canales.push({ c: dibujarCanaleta({ x: Ax, y: Ay }, { x: Bx, y: yB }, H, W), Ax, Lx });
      };
      if (dosTramos) {
        const medio = (arriba + piso) / 2;
        const dirA = Math.sign(lejos - carril) || 1;
        rodar(carril - dirA * r * 2.8, arriba, lejos, medio - H * 0.6);
        const finA = canales[0].c.sobre(1);
        rodar(finA.x + dirA * r * 2.8, medio + H * 0.6, xCae - dirA * r * 0.4, piso);
      } else {
        const dir2 = Math.sign(xCae - carril) || 1;
        rodar(carril - dir2 * r * 2.8, Math.max(arriba, piso - Math.abs(xCae - carril) * PEND_MAX), xCae + dir2 * r * 0.4, piso);
      }

      // Camino de la gota (siempre bajando): gotea en la canaleta 1, rueda, cae por el margen,
      // rueda por las canaletas de abajo y cae sobre el título.
      const en1 = c1.sobre(limitar(Math.abs(desde.x - A1x) / L1x));
      const fin1 = c1.sobre(1);
      const puntos = [desde, { x: desde.x, y: en1.y }, fin1];
      let x = fin1.x;
      for (const { c, Ax, Lx } of canales) {
        const en = c.sobre(limitar(Math.abs(x - Ax) / Lx));
        const fin = c.sobre(1);
        puntos.push({ x, y: en.y }, fin);
        x = fin.x;
      }
      puntos.push({ x, y: hasta.y });
      hasta.x = x;
      return { i, desde, hasta, titulo, puntos, colgada: Math.max(r * 1.5, en1.y - desde.y - r * 1.2) };
    });

    tramos.forEach((tr) => {
      // Camino de la gota (sólo para calcular por dónde va; no se dibuja).
      const camino = document.createElementNS(SVG, "path");
      camino.setAttribute("d", caminoSuave(tr.puntos, 10));
      tr.largo = camino.getTotalLength();
      tr.muestras = [];
      for (let s = 0; s <= tr.largo; s += 5) {
        const p = camino.getPointAtLength(s);
        tr.muestras.push({ s, x: p.x, y: p.y });
      }
      const ult = camino.getPointAtLength(tr.largo);
      tr.muestras.push({ s: tr.largo, x: ult.x, y: ult.y });
    });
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

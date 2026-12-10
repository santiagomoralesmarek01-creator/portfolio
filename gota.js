// La gota: nace en la "k" de Marek (donde termina la entrada) y baja por una canaleta que
// recorre la página en diagonal por los espacios libres, sin pasar por encima de títulos,
// textos ni capturas. En cada proyecto entra a la primera letra del título y lo llena de
// color desde ahí; de la última letra cuelga la gota siguiente, hasta la Vitrina.
// Todo se dibuja en un SVG del tamaño de la página (coordenadas del documento): la canaleta,
// el rastro mojado que deja la gota y la gota con su forma (punta atrás, panza adelante).
// Con "reducir movimiento" no se carga y los títulos quedan como siempre.

const raiz = document.documentElement;
const SVG = "http://www.w3.org/2000/svg";

const titulos = [...document.querySelectorAll("article.caso .caso-titulo")];
const marek = document.querySelector(".hero-name em");

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// Rectángulo de un elemento en coordenadas del documento.
const rectDoc = (el) => {
  const r = el.getBoundingClientRect();
  return { l: r.left + scrollX, t: r.top + scrollY, r: r.right + scrollX, b: r.bottom + scrollY };
};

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
  // Si el texto se está animando (GSAP lo mueve), se descuenta ese corrimiento: interesa
  // dónde queda la letra al final.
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
  return limitar(tam * 0.06, 6, 12);
}

// Forma de gota: panza redonda de radio r centrada en (0, 0) y punta hacia arriba, a "largo"
// del centro. Se rota para que la punta quede detrás del movimiento.
function formaGota(r, largo) {
  const t = Math.max(r * 1.25, largo);
  return `M0 ${-t} C ${r * 0.18} ${-t * 0.62} ${r} ${-r * 0.62} ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 C ${-r} ${-r * 0.62} ${-r * 0.18} ${-t * 0.62} 0 ${-t} Z`;
}

// Camino con esquinas redondeadas a partir de una lista de puntos.
function caminoSuave(puntos, radio = 26) {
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

function iniciar() {
  if (!marek || !titulos.length) return;
  raiz.classList.add("gota-activa");

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "gota-capa");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <g class="gota-canaletas"></g>
    <g class="gota-rastros"></g>
    <circle class="gota-resto" r="0" />
    <path class="gota-cuerpo" d="" />
    <g class="gota-salpicadura"></g>`;
  document.body.append(svg);
  const canaletas = svg.querySelector(".gota-canaletas");
  const rastros = svg.querySelector(".gota-rastros");
  const cuerpo = svg.querySelector(".gota-cuerpo");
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

  // Lo que la canaleta no puede pisar.
  const OBSTACULOS = ".hero-name, .hero-lead, .indice, .eyebrow, .caso-meta, .caso-titulo, .caso-bajada, article.caso figure, .caso-cuerpo > *, .filtros, .muestras, .vitrina-nota, .cruce";

  let tramos = [];
  let r = 8;

  function medir() {
    r = radioGota();
    leerColores();
    const obstaculos = [...document.querySelectorAll(OBSTACULOS)].map(rectDoc).filter((o) => o.b > o.t);
    const solapa = (o, x0, x1) => o.r > Math.min(x0, x1) - 4 && o.l < Math.max(x0, x1) + 4;
    // El carril: una franja libre a la izquierda del contenido (entre el riel y el texto en
    // pantallas anchas, en el margen en las angostas).
    const izq = rectDoc(document.querySelector(".hero-name")).l;
    const riel = document.querySelector(".recorrido")?.getBoundingClientRect();
    const rielIzq = riel && riel.left < izq ? riel.left + scrollX : null;
    const carril = rielIzq !== null ? (rielIzq + izq) / 2 + 6 : Math.max(7, izq / 2);

    const fuentes = [marek, ...titulos];
    tramos = titulos.map((titulo, i) => {
      const desde = pieDeLetra(fuentes[i]);
      const fuente = rectDoc(fuentes[i]);
      const caja = rectDoc(titulo);
      const tam = parseFloat(getComputedStyle(titulo).fontSize);
      const hasta = { x: caja.l + tam * 0.3, y: caja.t + tam * 0.2 };

      // Salida: gotea derecho hasta el hueco que hay debajo de la letra y cruza en diagonal
      // hacia el carril, siempre dentro de ese hueco.
      const abajo = obstaculos.filter((o) => o.t >= fuente.b - 1 && solapa(o, carril, desde.x)).reduce((m, o) => Math.min(m, o.t), Infinity);
      const hueco = Number.isFinite(abajo) ? abajo - fuente.b : 120;
      const g0 = fuente.b + Math.max(4, hueco * 0.3);
      const g1 = fuente.b + Math.max(8, hueco * 0.75);
      // Entrada: baja por el carril y en el hueco de arriba del título cruza a su primera letra.
      const arriba = obstaculos.filter((o) => o.b <= caja.t + 1 && o.t < caja.t && solapa(o, carril, hasta.x)).reduce((m, o) => Math.max(m, o.b), -Infinity);
      const a0 = Number.isFinite(arriba) && arriba > g1 ? arriba + (caja.t - arriba) * 0.45 : Math.max(g1 + 10, caja.t - 24);

      const puntos = [desde, { x: desde.x, y: g0 }, { x: carril, y: g1 }, { x: carril, y: a0 }, hasta];
      return { i, desde, hasta, titulo, puntos, colgada: Math.max(r * 2, Math.min(g0 - desde.y, r * 5)) };
    });

    // Dibujar canaletas y preparar los rastros; muestrear cada camino para ubicar la gota.
    canaletas.replaceChildren();
    rastros.replaceChildren();
    tramos.forEach((tr) => {
      const d = caminoSuave(tr.puntos);
      for (const clase of ["gota-canaleta", "gota-canaleta-luz"]) {
        const p = document.createElementNS(SVG, "path");
        p.setAttribute("class", clase);
        p.setAttribute("d", d);
        canaletas.append(p);
      }
      const rastro = document.createElementNS(SVG, "path");
      rastro.setAttribute("class", "gota-rastro");
      rastro.setAttribute("d", d);
      rastros.append(rastro);
      tr.rastro = rastro;
      tr.largo = rastro.getTotalLength();
      rastro.style.strokeDasharray = `0 ${tr.largo + 10}`;
      tr.muestras = [];
      for (let s = 0; s <= tr.largo; s += 6) {
        const p = rastro.getPointAtLength(s);
        tr.muestras.push({ s, x: p.x, y: p.y });
      }
    });
    pedir();
  }

  // Punto del camino a una altura dada (el camino siempre baja), con su dirección.
  function enCamino(tr, y) {
    const m = tr.muestras;
    let lo = 0;
    let hi = m.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (m[mid].y < y) lo = mid + 1;
      else hi = mid;
    }
    const a = m[Math.max(0, lo - 2)];
    const b = m[Math.min(m.length - 1, lo + 2)];
    return { ...m[lo], dx: b.x - a.x, dy: b.y - a.y };
  }

  // Llenar un título de color desde el punto donde entra la gota.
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
      const p = limitar((ahora - inicio) / 950);
      t.style.setProperty("--gr", `${total * (1 - (1 - p) ** 3)}px`);
      if (p < 1) requestAnimationFrame(paso);
      else t.classList.add("gota-llena");
    };
    requestAnimationFrame(paso);
    salpicar(tr.hasta.x, tr.hasta.y, colores[tr.i + 1]);
  }

  // Gotitas que saltan al entrar en el título.
  function salpicar(x, y, rgb) {
    const gotas = Array.from({ length: 7 }, (_, k) => {
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("fill", `rgb(${rgb.join(",")})`);
      salpicadura.append(c);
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

  let vel = 0;
  let pedido = false;
  let primeraVez = true;
  let docYGota = null; // dónde está la gota de verdad: sigue al scroll con algo de retraso

  function cuadro() {
    pedido = false;
    const alto = innerHeight;
    if (!tramos.length) return;

    // Altura de la gota en la página. Del nombre al primer proyecto baja proporcional al scroll
    // (arriba de todo cuelga de la "k"); después va a la altura del 42 % de la pantalla, así
    // baja al ritmo en que bajás y llega a cada título cuando está a esa altura.
    const linea = alto * 0.42;
    const t0 = tramos[0];
    const s1 = Math.max(1, t0.hasta.y - linea);
    const destino = scrollY < s1 ? lerp(t0.desde.y, t0.hasta.y, scrollY / s1) : scrollY + linea;
    // La gota tiene peso: se acerca a su destino de a poco, así aunque bajes muy rápido no salta
    // ni se deforma, y los títulos se llenan recién cuando llega. La velocidad (para estirarla)
    // es la de la gota, con un tope.
    if (docYGota === null || primeraVez) docYGota = destino;
    // Si saltaste lejos (un link, la bola del riel), la gota aparece cerca y termina el camino.
    if (Math.abs(destino - docYGota) > alto * 1.5) docYGota = destino - Math.sign(destino - docYGota) * alto * 0.4;
    const antes = docYGota;
    docYGota += limitar((destino - docYGota) * 0.14, -38, 38);
    if (Math.abs(destino - docYGota) < 0.4) docYGota = destino;
    vel = lerp(vel, docYGota - antes, 0.3);
    const docY = docYGota;

    // Títulos que la gota ya pasó: llenos (sin animar los que ya no se ven).
    for (const tr of tramos) {
      if (docY >= tr.hasta.y && !llenos.has(tr.titulo)) {
        const enPantalla = tr.hasta.y > scrollY && tr.hasta.y < scrollY + alto;
        llenar(tr, enPantalla && !primeraVez);
      }
    }
    primeraVez = false;

    // El rastro mojado: lo recorrido de cada canaleta.
    for (const tr of tramos) {
      const hecho = docY >= tr.hasta.y ? tr.largo : docY <= tr.desde.y ? 0 : enCamino(tr, docY).s;
      tr.rastro.style.strokeDasharray = `${hecho} ${tr.largo + 10}`;
      tr.rastro.setAttribute("stroke", mezcla(colores[tr.i], colores[tr.i + 1], suave(limitar(hecho / tr.largo))));
    }

    // Tramo actual: el primero cuyo título todavía no se alcanzó. Antes de que nazca (o después
    // del último título) no hay gota, salvo la que cuelga de la "k" arriba de todo.
    const tr = tramos.find((t) => docY < t.hasta.y);
    if (!tr || (docY < tr.desde.y && tr.i !== 0)) {
      esconder();
      return seguir();
    }
    dibujar(tr, Math.max(0, docY - tr.desde.y));
    seguir();
  }

  function esconder() {
    cuerpo.setAttribute("d", "");
    resto.setAttribute("r", 0);
  }

  // Dibuja la gota del tramo: colgando de la letra, soltándose o bajando por la canaleta.
  function dibujar(tr, d) {
    const { desde, hasta, i, colgada } = tr;
    const p = limitar(d / Math.max(1, hasta.y - desde.y));
    const color = mezcla(colores[i], colores[i + 1], suave(p));
    cuerpo.setAttribute("fill", color);
    resto.setAttribute("fill", color);
    const estiron = Math.min(0.9, Math.abs(vel) / 26);

    if (d < colgada) {
      // Colgando: la punta pegada a la base de la letra; la gota crece y se estira hacia abajo.
      const k = d / colgada;
      const rr = r * (0.7 + 0.3 * k);
      const cy = desde.y + r * 0.9 + d;
      cuerpo.setAttribute("d", formaGota(rr, cy - desde.y));
      cuerpo.setAttribute("transform", `translate(${desde.x} ${cy})`);
      resto.setAttribute("r", 0);
      return;
    }
    // Bajando por la canaleta: la punta queda detrás del movimiento y se alarga con la velocidad.
    const pt = enCamino(tr, desde.y + d + r * 0.9);
    const ang = (Math.atan2(pt.dy, pt.dx) * 180) / Math.PI - 90;
    const rr = r / Math.sqrt(1 + estiron * 0.5);
    cuerpo.setAttribute("d", formaGota(rr, r * (1.7 + estiron * 2.2)));
    cuerpo.setAttribute("transform", `translate(${pt.x} ${pt.y}) rotate(${ang})`);
    // Un resto que queda en la letra y se achica al soltarse.
    const suelta = limitar((d - colgada) / (r * 5));
    resto.setAttribute("cx", desde.x);
    resto.setAttribute("cy", desde.y + r * 0.25);
    resto.setAttribute("r", r * 0.38 * (1 - suelta));
  }

  function seguir() {
    if (Math.abs(vel) > 0.05 || docYGota !== ultimoDestino()) pedir();
  }
  function ultimoDestino() {
    const t0 = tramos[0];
    if (!t0) return docYGota;
    const linea = innerHeight * 0.42;
    const s1 = Math.max(1, t0.hasta.y - linea);
    return scrollY < s1 ? lerp(t0.desde.y, t0.hasta.y, scrollY / s1) : scrollY + linea;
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
    espera = setTimeout(medir, 120);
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
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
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

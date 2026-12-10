// Animaciones de entrada con GSAP ScrollTrigger: el nombre y "Sobre mí" aparecen palabra por palabra
// detrás de una máscara, vistas de proyectos y tarjetas de la Vitrina en cascada, y un
// parallax leve del celular. Con "reducir movimiento" no se carga nada y todo queda quieto.
// Los clips al pasar el mouse (main.js) no se tocan.
import { gsap, ScrollTrigger } from "./vendor/animacion.min.js";

const raiz = document.documentElement;
const SALE = "expo.out";

// Parte un título en palabras, cada una dentro de una máscara (.palabra > .palabra-in).
// Respeta los <em> de acento: la palabra queda adentro de su <em>.
function partir(el) {
  if (!el || el.dataset.partido) return [];
  el.dataset.partido = "1";
  const recorrer = (nodo) => {
    for (const hijo of [...nodo.childNodes]) {
      if (hijo.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        hijo.textContent.split(/(\s+)/).forEach((trozo) => {
          if (!trozo) return;
          if (/^\s+$/.test(trozo)) return frag.append(" ");
          const palabra = document.createElement("span");
          palabra.className = "palabra";
          const dentro = document.createElement("span");
          dentro.className = "palabra-in";
          dentro.textContent = trozo;
          palabra.append(dentro);
          frag.append(palabra);
        });
        hijo.replaceWith(frag);
      } else if (hijo.nodeType === Node.ELEMENT_NODE) {
        recorrer(hijo);
      }
    }
  };
  recorrer(el);
  return [...el.querySelectorAll(".palabra-in")];
}

// Portada: arranca cuando se abre la entrada (o enseguida si no hay entrada).
function portada() {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  // Con entrada, el nombre ya está quieto cuando la esfera llega a la "k" (gota.js): no se anima.
  const conEntrada = raiz.classList.contains("con-intro");
  const palabras = conEntrada ? [] : partir(hero.querySelector(".hero-name"));
  const tl = gsap.timeline({ paused: true, defaults: { ease: SALE } });
  tl.from(".hero .eyebrow span", { y: 14, opacity: 0, duration: 0.8, stagger: 0.06 })
    .from(palabras, { yPercent: 110, duration: 1.2, stagger: 0.08 }, 0.05)
    .from(".indice li", { y: 18, opacity: 0, duration: 0.8, stagger: 0.06 }, 0.45);
  // Hasta acá la portada estaba oculta por CSS (.anim); ahora la maneja GSAP.
  raiz.classList.add("hero-listo");

  const arrancar = () => tl.play();
  if (!raiz.classList.contains("con-intro")) return arrancar();
  const obs = new MutationObserver(() => {
    if (raiz.classList.contains("intro-fin") || !raiz.classList.contains("con-intro")) {
      obs.disconnect();
      arrancar();
    }
  });
  obs.observe(raiz, { attributes: true, attributeFilter: ["class"] });
}

// Una animación que corre una sola vez cuando el elemento entra en pantalla.
function alEntrar(trigger, construir, start = "top 82%") {
  const tl = gsap.timeline({ paused: true, defaults: { ease: SALE } });
  construir(tl);
  ScrollTrigger.create({ trigger, start, once: true, onEnter: () => tl.play() });
}

function proyectos() {
  document.querySelectorAll(".caso").forEach((caso) => {
    const head = caso.querySelector(".caso-head");
    if (head) {
      // El título no se anima acá: lo llena de color la gota al caer (gota.js).
      alEntrar(head, (tl) =>
        tl
          .from(head.querySelectorAll(".caso-meta span"), { y: 12, opacity: 0, duration: 0.7, stagger: 0.05 })
          .from(head.querySelector(".caso-bajada"), { y: 20, opacity: 0, duration: 0.9 }, 0.3)
      );
    }

    caso.querySelectorAll("figure.vitrina").forEach((fig) => {
      // Las capturas no se animan al entrar: son imágenes y videos grandes con un halo
      // difuminado, y animarlas obligaba a repintarlas en cada cuadro (el scroll se trababa).
      // El celular se desliza un poco más lento que el navegador.
      const tel = fig.querySelector(".telefono");
      if (tel) {
        gsap.fromTo(tel, { y: 40 }, {
          y: -40,
          ease: "none",
          scrollTrigger: { trigger: fig, start: "top bottom", end: "bottom top", scrub: true },
        });
      }
    });

    const cuerpo = caso.querySelector(".caso-cuerpo");
    if (cuerpo) {
      alEntrar(cuerpo, (tl) => tl.from(cuerpo.children, { y: 30, opacity: 0, duration: 1, stagger: 0.1 }));
    }
  });
}

// Tarjetas de la Vitrina: entran en tandas a medida que se ven.
function vitrina() {
  const filtros = document.querySelector(".filtros");
  if (filtros) alEntrar(filtros, (tl) => tl.from(filtros.children, { y: 14, opacity: 0, duration: 0.6, stagger: 0.05 }), "top 90%");

  gsap.set(".muestra", { opacity: 0, y: 40 });
  ScrollTrigger.batch(".muestra", {
    start: "top 90%",
    once: true,
    onEnter: (tanda) => gsap.to(tanda, { opacity: 1, y: 0, duration: 0.9, ease: SALE, stagger: 0.08, overwrite: true }),
  });
  // Al filtrar aparecen tarjetas que estaban ocultas: se muestran enseguida.
  filtros?.addEventListener("filtrado", () => {
    gsap.set(".muestra:not([hidden])", { opacity: 1, y: 0 });
    ScrollTrigger.refresh();
  });
}

function cierre() {
  const sobre = document.querySelector(".sobre");
  if (sobre) {
    const palabras = partir(sobre.querySelector(".sobre-titulo"));
    alEntrar(sobre, (tl) =>
      tl
        .from(palabras, { yPercent: 110, duration: 1.1, stagger: 0.07 })
        .from(sobre.querySelectorAll(".sobre-cuerpo > *"), { y: 24, opacity: 0, duration: 0.9, stagger: 0.08 }, 0.2)
    );
  }
  const pie = document.querySelector(".footer");
  if (pie) alEntrar(pie, (tl) => tl.from(pie.children, { y: 26, opacity: 0, duration: 1, stagger: 0.08 }), "top 90%");
}

portada();
proyectos();
vitrina();
cierre();

// Las capturas cargan tarde y cambian el alto: recalcular los disparadores.
let espera;
new ResizeObserver(() => {
  clearTimeout(espera);
  espera = setTimeout(() => ScrollTrigger.refresh(), 200);
}).observe(document.body);

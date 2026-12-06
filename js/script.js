(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ----------------------------------------------------------
     Header: pick up a subtle background once scrolled
     ---------------------------------------------------------- */
  var header = document.getElementById("site-header");
  var lastScrolled = null;

  function updateHeader() {
    var scrolled = window.scrollY > 8;
    if (scrolled !== lastScrolled) {
      header.classList.toggle("is-scrolled", scrolled);
      lastScrolled = scrolled;
    }
  }

  if (header) {
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
  }

  /* ----------------------------------------------------------
     Hamburger overlay menu (used on every viewport)
     ---------------------------------------------------------- */
  var toggle = document.getElementById("menu-toggle");
  var overlay = document.getElementById("nav-overlay");

  if (toggle && overlay) {
    var lastFocus = null;

    var openMenu = function () {
      lastFocus = document.activeElement;
      document.body.classList.add("nav-open");
      overlay.classList.add("is-open");
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", "Close menu");
      var firstLink = overlay.querySelector("a");
      if (firstLink) firstLink.focus();
    };

    var closeMenu = function (returnFocus) {
      document.body.classList.remove("nav-open");
      overlay.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
      if (returnFocus !== false && lastFocus) lastFocus.focus();
    };

    toggle.addEventListener("click", function () {
      if (overlay.classList.contains("is-open")) {
        closeMenu();
      } else {
        openMenu();
      }
    });

    overlay.addEventListener("click", function (e) {
      if (e.target.closest("a")) closeMenu(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && overlay.classList.contains("is-open")) closeMenu();
    });
  }

  /* ----------------------------------------------------------
     Scroll-triggered reveal animations (GSAP ScrollTrigger)

     Elements marked .reveal fade and rise into view as they enter
     the viewport. ScrollTrigger.batch groups elements that appear
     together and staggers them, replacing the old per-element
     nth-child transition delays.

     Fallback: if GSAP fails to load (e.g. CDN blocked) or the
     visitor prefers reduced motion, every .reveal is shown at once
     via the .is-visible class.
     ---------------------------------------------------------- */
  var revealEls = document.querySelectorAll(".reveal");
  var gsapReady = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";

  if (reduceMotion || !gsapReady) {
    revealEls.forEach(function (el) {
      el.classList.add("is-visible");
    });
  } else {
    gsap.registerPlugin(ScrollTrigger);
    gsap.set(revealEls, { opacity: 0, y: 12 });

    ScrollTrigger.batch(".reveal", {
      start: "top 88%",
      once: true,
      onEnter: function (batch) {
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          duration: 0.5,
          ease: "power2.out",
          stagger: 0.06,
          overwrite: true
        });
      }
    });

    // Recalculate trigger positions once late-loading images settle.
    window.addEventListener("load", function () {
      ScrollTrigger.refresh();
    });
  }

  /* ----------------------------------------------------------
     Testimonials slider (only runs when the section is enabled)
     ---------------------------------------------------------- */
  var testiSection = document.getElementById("testimonials");

  if (testiSection) {
    var slides = Array.prototype.slice.call(testiSection.querySelectorAll(".testi"));
    var currentEl = testiSection.querySelector("[data-testi-current]");
    var totalEl = testiSection.querySelector("[data-testi-total]");
    var barEl = testiSection.querySelector("[data-testi-bar]");
    var index = 0;

    if (slides.length) {
      var pad = function (n) {
        return (n < 10 ? "0" : "") + n;
      };

      var render = function () {
        slides.forEach(function (slide, i) {
          slide.hidden = i !== index;
        });
        if (currentEl) currentEl.textContent = pad(index + 1);
        if (totalEl) totalEl.textContent = pad(slides.length);
        if (barEl) barEl.parentNode.style.setProperty("--p", (index + 1) / slides.length);
      };

      testiSection.querySelectorAll("[data-testi-dir]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var dir = btn.getAttribute("data-testi-dir") === "next" ? 1 : -1;
          index = (index + dir + slides.length) % slides.length;
          render();
        });
      });

      render();
    }
  }

  /* ----------------------------------------------------------
     Contact form submission
     ---------------------------------------------------------- */
  var contactForm = document.getElementById("contact-form");

  if (contactForm) {
    var CONTACT_ENDPOINT = "/api/contact";
    var submitBtn = contactForm.querySelector(".contact-form__submit");
    var errorEl = document.getElementById("contact-form-error");
    var successEl = document.getElementById("contact-success");

    var resetTurnstile = function () {
      if (window.turnstile && typeof window.turnstile.reset === "function") {
        window.turnstile.reset();
      }
    };

    // Turnstile calls these by name (data-error-callback / data-expired-callback),
    // so they must be reachable on window, not just inside this closure.
    window.onTurnstileError = function (errorCode) {
      errorEl.textContent = "The verification check couldn't load (error " + errorCode + "). Please refresh the page and try again, or email us directly.";
      errorEl.hidden = false;
    };

    window.onTurnstileExpired = function () {
      errorEl.textContent = "Verification expired. Please tick the box again before sending.";
      errorEl.hidden = false;
      resetTurnstile();
    };

    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();

      var formData = new FormData(contactForm);

      // Honeypot: hidden from real users, only a bot fills every field.
      if (String(formData.get("company") || "").trim() !== "") {
        contactForm.hidden = true;
        successEl.hidden = false;
        return;
      }

      var turnstileToken = String(formData.get("cf-turnstile-response") || "");
      if (!turnstileToken) {
        errorEl.textContent = "Please complete the verification check before sending.";
        errorEl.hidden = false;
        return;
      }

      errorEl.hidden = true;
      submitBtn.disabled = true;
      submitBtn.classList.add("is-loading");

      var payload = {
        name: String(formData.get("name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        message: String(formData.get("message") || "").trim(),
        turnstileToken: turnstileToken
      };

      fetch(CONTACT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (!res.ok) {
            throw new Error("Request failed with status " + res.status);
          }
          contactForm.hidden = true;
          successEl.hidden = false;
        })
        .catch(function () {
          errorEl.textContent = "Something went wrong sending your message. Please try again, or email us directly.";
          errorEl.hidden = false;
          resetTurnstile();
        })
        .finally(function () {
          submitBtn.disabled = false;
          submitBtn.classList.remove("is-loading");
        });
    });
  }

  /* ----------------------------------------------------------
     Cursor-tracked glow on cards ([data-glow])
     ---------------------------------------------------------- */
  if (!reduceMotion && window.matchMedia("(hover: hover)").matches) {
    document.querySelectorAll("[data-glow]").forEach(function (el) {
      el.addEventListener("mousemove", function (e) {
        var rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", ((e.clientX - rect.left) / rect.width) * 100 + "%");
        el.style.setProperty("--my", ((e.clientY - rect.top) / rect.height) * 100 + "%");
      });
    });
  }

  /* ----------------------------------------------------------
     Hero title entrance — masked line reveal (GSAP SplitText)

     Plays once on load rather than on scroll-into-view, since the
     hero is always in view at load. Falls back to the title's
     default (fully visible, unsplit) markup if GSAP/SplitText
     didn't load or the visitor prefers reduced motion.
     ---------------------------------------------------------- */
  var heroTitle = document.querySelector("[data-split-mask]");
  var SplitTextPlugin = window.SplitText;

  if (heroTitle && gsapReady && SplitTextPlugin && !reduceMotion) {
    gsap.registerPlugin(SplitTextPlugin);
    var heroSplit = new SplitTextPlugin(heroTitle, { type: "lines", mask: "lines" });
    gsap.set(heroSplit.lines, { yPercent: 110 });
    gsap.to(heroSplit.lines, {
      yPercent: 0,
      duration: 0.8,
      ease: "power3.out",
      stagger: 0.06,
      delay: 0.1
    });
  }

  /* ----------------------------------------------------------
     Avora System hero: pin the hero while its scroll choreography
     plays, dispatching progress for the React island mounted in
     #avora-hero-root (see src/hero). Matches exactly the criteria
     HeroExperience uses itself to choose scroll-pin vs. autoplay
     (see useIsDesktopViewport there) — width AND a height check.

     The height check matters: ScrollTrigger pins via
     `position: fixed`, which clips to the viewport regardless of
     the pinned element's own height. On short/laptop viewports the
     hero's natural content (headline, CTA, stats) can be taller
     than the viewport, which would silently make the CTA
     unreachable for the whole pin duration. Skipping the pin there
     leaves the hero to scroll normally instead — HeroExperience
     falls back to its autoplay sequence in that case.
     ---------------------------------------------------------- */
  var heroSection = document.getElementById("top");
  var avoraHeroRoot = document.getElementById("avora-hero-root");
  var isDesktopViewport = window.matchMedia("(min-width: 921px)").matches;
  var heroFitsViewport = heroSection && heroSection.offsetHeight <= window.innerHeight;

  if (heroSection && avoraHeroRoot && gsapReady && !reduceMotion && isDesktopViewport && heroFitsViewport) {
    ScrollTrigger.create({
      trigger: heroSection,
      start: "top top",
      end: "+=100%",
      pin: true,
      pinSpacing: true,
      scrub: 0.4,
      onUpdate: function (self) {
        window.dispatchEvent(new CustomEvent("avora:hero-progress", { detail: self.progress }));
      }
    });
  }

  /* ----------------------------------------------------------
     How it works: one small system diagram, pinned and
     transformed by scroll rather than three unrelated icons —
     scattered inputs (01) -> connected (02) -> flowing (03).
     ---------------------------------------------------------- */
  var howSection = document.getElementById("how-it-works");
  var diagram = howSection && howSection.querySelector("[data-diagram]");
  var howFitsViewport = howSection && howSection.offsetHeight <= window.innerHeight;

  if (howSection && diagram && gsapReady && !reduceMotion && isDesktopViewport && howFitsViewport && window.DrawSVGPlugin) {
    gsap.registerPlugin(window.DrawSVGPlugin, window.MotionPathPlugin);

    var diagramLines = diagram.querySelectorAll("[data-diagram-line]");
    var diagramScatter = diagram.querySelectorAll("[data-diagram-scatter]");
    var diagramHubs = diagram.querySelectorAll("[data-diagram-hub]");
    var diagramFlow = diagram.querySelectorAll("[data-diagram-flow]");
    // Hub colours come from the palette tokens in css/styles.css, so the
    // tween never drifts from the stylesheet.
    var rootStyle = getComputedStyle(document.documentElement);
    var hubColors = {
      off: rootStyle.getPropertyValue("--ghost").trim(),
      on: rootStyle.getPropertyValue("--accent").trim(),
      surface: rootStyle.getPropertyValue("--surface").trim()
    };
    var stepEls = howSection.querySelectorAll(".step");
    var mapAndClamp = function (inMin, inMax, outMin, outMax, value) {
      var mapped = gsap.utils.mapRange(inMin, inMax, outMin, outMax, value);
      return gsap.utils.clamp(Math.min(outMin, outMax), Math.max(outMin, outMax), mapped);
    };

    gsap.set(diagramLines, { drawSVG: "0%" });
    gsap.set(diagramHubs, { opacity: 0.3 });
    gsap.set(diagramFlow, { opacity: 0 });

    var flowTl = gsap.timeline({ repeat: -1, paused: true });
    diagramFlow.forEach(function (dot, i) {
      flowTl.fromTo(
        dot,
        { motionPath: { path: diagramLines[i], align: diagramLines[i], alignOrigin: [0.5, 0.5], start: 0, end: 0 } },
        { motionPath: { path: diagramLines[i], align: diagramLines[i], alignOrigin: [0.5, 0.5], start: 0, end: 1 }, duration: 1.4, ease: "power1.inOut" },
        i * 0.35
      );
    });

    ScrollTrigger.create({
      trigger: howSection,
      start: "top top",
      end: "+=90%",
      pin: true,
      scrub: 0.5,
      onUpdate: function (self) {
        var p = self.progress;
        var activeStep = p < 0.34 ? 0 : p < 0.67 ? 1 : 2;

        stepEls.forEach(function (el, i) {
          el.classList.toggle("is-active", i === activeStep);
        });

        var lit = mapAndClamp(0.15, 0.55, 0, 1, p);
        gsap.set(diagramScatter, { opacity: 1 - mapAndClamp(0, 0.3, 0, 1, p) });
        gsap.set(diagramLines, { drawSVG: mapAndClamp(0.22, 0.62, 0, 100, p) + "%" });
        gsap.set(diagramHubs, {
          borderColor: gsap.utils.interpolate(hubColors.off, hubColors.on, lit),
          backgroundColor: gsap.utils.interpolate(hubColors.surface, hubColors.on, lit)
        });

        var flowOpacity = mapAndClamp(0.62, 0.78, 0, 1, p);
        gsap.set(diagramFlow, { opacity: flowOpacity });
        if (flowOpacity > 0 && flowTl.paused()) flowTl.play();
        if (flowOpacity === 0 && !flowTl.paused()) flowTl.pause(0);
      }
    });
  }

  /* ----------------------------------------------------------
     Automation examples: one system, switched between rather
     than five unrelated cards. Progressive enhancement — the
     tabs are hidden and every example shown in full (the
     original design) until this runs.
     ---------------------------------------------------------- */
  var buildSwitcher = document.querySelector("[data-build-switcher]");

  if (buildSwitcher) {
    var buildTabs = Array.prototype.slice.call(buildSwitcher.querySelectorAll("[data-build-tab]"));
    var buildItems = Array.prototype.slice.call(buildSwitcher.querySelectorAll("[data-build-item]"));

    if (buildTabs.length && buildItems.length) {
      buildSwitcher.classList.add("is-enhanced");
      var buildTablist = buildSwitcher.querySelector(".build-switcher__tabs");
      if (buildTablist) buildTablist.setAttribute("role", "tablist");

      buildTabs.forEach(function (tab, i) {
        var panel = buildItems[i];
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-selected", tab.classList.contains("is-active") ? "true" : "false");
        if (panel) tab.setAttribute("aria-controls", panel.id);
        if (panel) panel.setAttribute("role", "tabpanel");

        tab.addEventListener("click", function (e) {
          e.preventDefault();
          buildTabs.forEach(function (t) {
            t.classList.remove("is-active");
            t.setAttribute("aria-selected", "false");
          });
          buildItems.forEach(function (item) {
            item.classList.remove("is-active");
          });
          tab.classList.add("is-active");
          tab.setAttribute("aria-selected", "true");
          if (panel) panel.classList.add("is-active");
        });
      });
    }
  }

  /* ----------------------------------------------------------
     Selected work (#work): Morgan Stratton screenshots in one
     browser frame. Same progressive-enhancement shape as the build
     switcher above: without JS every screenshot is a stacked figure.
     Long screenshots scroll on hover/focus via a CSS transform; the
     distance and duration are measured here from the rendered image
     so the scroll ends exactly at the bottom of the capture.
     ---------------------------------------------------------- */
  var workCase = document.querySelector("[data-work]");

  if (workCase) {
    var workTabs = Array.prototype.slice.call(workCase.querySelectorAll("[data-work-tab]"));
    var workItems = Array.prototype.slice.call(workCase.querySelectorAll("[data-work-item]"));
    var workUrlEl = workCase.querySelector("[data-work-url]");
    var workScrollers = Array.prototype.slice.call(workCase.querySelectorAll("[data-work-scroll]"));

    if (workTabs.length && workItems.length) {
      workCase.classList.add("is-enhanced");
      var workTablist = workCase.querySelector(".work-case__tabs");
      if (workTablist) workTablist.setAttribute("role", "tablist");

      var selectWork = function (tab) {
        var panel = workItems[workTabs.indexOf(tab)];
        workTabs.forEach(function (t) {
          var on = t === tab;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-selected", on ? "true" : "false");
          t.setAttribute("tabindex", on ? "0" : "-1");
        });
        workItems.forEach(function (item) {
          var on = item === panel;
          item.classList.toggle("is-active", on);
          item.setAttribute("aria-hidden", on ? "false" : "true");
        });
        if (workUrlEl && panel) workUrlEl.textContent = panel.getAttribute("data-url") || "";
      };

      workTabs.forEach(function (tab, i) {
        var panel = workItems[i];
        tab.setAttribute("role", "tab");
        if (panel) {
          tab.setAttribute("aria-controls", panel.id);
          panel.setAttribute("role", "tabpanel");
          panel.setAttribute("aria-label", tab.textContent);
        }
        tab.addEventListener("click", function (e) {
          e.preventDefault();
          selectWork(tab);
        });
        tab.addEventListener("keydown", function (e) {
          var dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!dir) return;
          e.preventDefault();
          var next = workTabs[(i + dir + workTabs.length) % workTabs.length];
          selectWork(next);
          next.focus();
        });
      });

      selectWork(workCase.querySelector("[data-work-tab].is-active") || workTabs[0]);
    }

    var measureWorkScroll = function () {
      workScrollers.forEach(function (viewport) {
        var img = viewport.querySelector("img");
        if (!img) return;
        var distance = Math.max(0, img.offsetHeight - viewport.clientHeight);
        viewport.style.setProperty("--work-scroll", -distance + "px");
        // Roughly 260px a second, so long pages read as a slow pan.
        viewport.style.setProperty("--work-scroll-time", Math.max(3, distance / 260).toFixed(1) + "s");
      });
    };

    measureWorkScroll();
    window.addEventListener("resize", measureWorkScroll);
    window.addEventListener("load", measureWorkScroll);
  }
})();

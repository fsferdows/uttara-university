//menu nave 

document.addEventListener("DOMContentLoaded", function () {
    const toggle = document.getElementById("sectionMenuToggle");
    const menu = document.getElementById("sectionMenu");
    const close = document.getElementById("sectionMenuClose");
    const overlay = document.getElementById("sectionMenuOverlay");

    // Avoid errors on pages that do not contain this menu.
    if (!toggle || !menu || !close || !overlay) return;

    function openMenu() {
        menu.classList.add("open");
        overlay.classList.add("open");
        document.body.classList.add("section-menu-open");
        toggle.setAttribute("aria-expanded", "true");
    }

    function closeMenu() {
        menu.classList.remove("open");
        overlay.classList.remove("open");
        document.body.classList.remove("section-menu-open");
        toggle.setAttribute("aria-expanded", "false");
    }

    // Open and close the navigation menu.
    toggle.addEventListener("click", function () {
        menu.classList.contains("open") ? closeMenu() : openMenu();
    });

    close.addEventListener("click", closeMenu);
    overlay.addEventListener("click", closeMenu);

    // Close menu using Escape key.
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeMenu();
        }
    });

    // Expand and collapse each menu group.
    menu.querySelectorAll(".section-menu-dropdown-toggle").forEach(function (button) {
        button.addEventListener("click", function () {
            const expanded = button.getAttribute("aria-expanded") === "true";
            const submenuId = button.getAttribute("aria-controls");
            const submenu = document.getElementById(submenuId);

            button.setAttribute("aria-expanded", String(!expanded));

            if (submenu) {
                submenu.classList.toggle("expanded", !expanded);
            }
        });
    });

    // Navigate to sections and activate the correct Bootstrap tab.
    menu.querySelectorAll("a[data-target-tab]").forEach(function (link) {
        link.addEventListener("click", function (event) {
            const href = link.getAttribute("href");
            const targetTab = link.getAttribute("data-target-tab");

            // Allow normal navigation for external pages.
            if (!href || !href.startsWith("#")) {
                closeMenu();
                return;
            }

            event.preventDefault();

            const tabLink = document.querySelector(
                '.department-tabs a[href="' + targetTab + '"]'
            );

            function scrollToSection() {
                const target = document.querySelector(href);

                if (target) {
                    target.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                }
            }

            closeMenu();

            // If the target tab is already active, scroll directly.
            if (!tabLink || tabLink.classList.contains("active")) {
                scrollToSection();
                return;
            }

            // Wait until Bootstrap finishes displaying the new tab.
            if (window.jQuery && window.jQuery.fn.tab) {
                window.jQuery(tabLink).one("shown.bs.tab", function () {
                    scrollToSection();
                });

                window.jQuery(tabLink).tab("show");
            } else {
                tabLink.click();

                window.setTimeout(scrollToSection, 300);
            }
        });
    });
});

document.addEventListener('DOMContentLoaded', function () {
    if (typeof Swiper === 'undefined') {
        console.error('Swiper library is not loaded.');
        return;
    }

    document.querySelectorAll('.custom-slider .swiper-container').forEach(function (container) {
        // Prevent duplicate initialization
        if (container.swiper) {
            container.swiper.destroy(true, true);
        }

        new Swiper(container, {
            slidesPerView: 1,
            slidesPerGroup: 1,
            spaceBetween: 10,
            watchOverflow: true,

            autoplay: {
                delay: 5000,
                disableOnInteraction: false
            },

            pagination: {
                el: container.querySelector('.swiper-pagination'),
                clickable: true,
                dynamicBullets: true,
                dynamicMainBullets: 3
            },

            breakpoints: {
                640: {
                    slidesPerView: 2,
                    slidesPerGroup: 1
                },
                768: {
                    slidesPerView: 3,
                    slidesPerGroup: 1
                },
                1024: {
                    slidesPerView: 3,
                    slidesPerGroup: 1
                }
            }
        });
    });
});

document.addEventListener('DOMContentLoaded', function () {

    document.querySelectorAll('.custom-multicarousel').forEach(function (wrapper) {

        if (wrapper.dataset.initialized === 'true') return;

        const carousel = wrapper.querySelector('.multi-carousel-container');
        const inner = wrapper.querySelector('.multi-carousel-inner');
        const indicators = wrapper.querySelector('.multi-carousel-indicators');

        if (!carousel || !inner || !indicators) {
            console.warn('Multi-carousel: HTML elements not found.', wrapper);
            return;
        }

        const originalItems = Array.from(inner.children).filter(function (item) {
            return !item.classList.contains('clone');
        });

        if (originalItems.length < 2) return;

        wrapper.dataset.initialized = 'true';

        let itemsPerSlide = window.innerWidth <= 720 ? 1 : 3;
        let position = itemsPerSlide;

        let timer = null;
        let moveFallback = null;
        let resizeTimer = null;

        let isMoving = false;
        let isDragging = false;
        let dragMoved = false;

        const transitionDuration = 500;
        const autoplayDelay = 5000;

        // Responsive slide count.
        function getItemsPerSlide() {
            return window.innerWidth <= 720 ? 1 : 3;
        }

        // Render carousel position.
        function render() {
            const slideWidth = carousel.clientWidth / itemsPerSlide;

            inner.style.transform =
                'translate3d(' + (-position * slideWidth) + 'px, 0, 0)';
        }

        // Update active dots.
        function updateDots() {
            const activeIndex = (
                (position - itemsPerSlide) % originalItems.length +
                originalItems.length
            ) % originalItems.length;

            indicators.querySelectorAll('.multi-carousel-dot').forEach(function (dot, index) {
                dot.classList.toggle('active', index === activeIndex);

                dot.setAttribute(
                    'aria-current',
                    index === activeIndex ? 'true' : 'false'
                );
            });
        }

        // Create navigation dots.
        function buildDots() {
            indicators.innerHTML = '';

            originalItems.forEach(function (_, index) {
                const dot = document.createElement('button');

                dot.type = 'button';
                dot.className = 'multi-carousel-dot';

                dot.setAttribute(
                    'aria-label',
                    'Go to slide ' + (index + 1)
                );

                dot.addEventListener('click', function () {
                    goTo(index);
                    restartAutoplay();
                });

                indicators.appendChild(dot);
            });

            updateDots();
        }

        // Setup original items and infinite-loop clones.
        function setup() {
            if (!carousel.clientWidth) return;

            const oldItemsPerSlide = itemsPerSlide;

            itemsPerSlide = getItemsPerSlide();

            // Remove previously created clones.
            inner.querySelectorAll('.clone').forEach(function (clone) {
                clone.remove();
            });

            // Add clones at the beginning.
            originalItems.slice(-itemsPerSlide).forEach(function (item) {
                const clone = item.cloneNode(true);

                clone.classList.add('clone');
                inner.insertBefore(clone, inner.firstChild);
            });

            // Add clones at the end.
            originalItems.slice(0, itemsPerSlide).forEach(function (item) {
                const clone = item.cloneNode(true);

                clone.classList.add('clone');
                inner.appendChild(clone);
            });

            // Reset position if responsive slide count changes.
            if (oldItemsPerSlide !== itemsPerSlide) {
                position = itemsPerSlide;
            } else {
                position = Math.max(
                    itemsPerSlide,
                    Math.min(
                        position,
                        originalItems.length + itemsPerSlide - 1
                    )
                );
            }

            inner.style.transition = 'none';

            render();
            updateDots();

            requestAnimationFrame(function () {
                inner.style.transition =
                    'transform ' + transitionDuration + 'ms ease';
            });
        }

        // Finish slide movement and handle infinite looping.
        function finishMove() {
            if (!isMoving) return;

            clearTimeout(moveFallback);

            const total = originalItems.length;

            if (position >= total + itemsPerSlide) {
                position = itemsPerSlide;
            } else if (position < itemsPerSlide) {
                position = total + itemsPerSlide - 1;
            }

            inner.style.transition = 'none';

            render();
            updateDots();

            requestAnimationFrame(function () {
                requestAnimationFrame(function () {
                    inner.style.transition =
                        'transform ' + transitionDuration + 'ms ease';

                    isMoving = false;
                });
            });
        }

        // Move one slide forward or backward.
        function move(direction) {
            if (isMoving || !carousel.clientWidth) return;

            isMoving = true;

            position += direction;

            render();
            updateDots();

            clearTimeout(moveFallback);

            // Fallback if transitionend does not fire.
            moveFallback = setTimeout(
                finishMove,
                transitionDuration + 200
            );
        }

        // Navigate directly using dots.
        function goTo(index) {
            if (isMoving || !carousel.clientWidth) return;

            const targetPosition = itemsPerSlide + index;

            if (targetPosition === position) return;

            isMoving = true;
            position = targetPosition;

            render();
            updateDots();

            clearTimeout(moveFallback);

            moveFallback = setTimeout(
                finishMove,
                transitionDuration + 200
            );
        }

        // Detect completed CSS transitions.
        inner.addEventListener('transitionend', function (event) {
            if (event.target !== inner) return;
            if (event.propertyName !== 'transform') return;

            finishMove();
        });

        // Autoplay functions.
        function startAutoplay() {
            stopAutoplay();

            if (wrapper.matches(':hover')) return;

            timer = setInterval(function () {
                move(1);
            }, autoplayDelay);
        }

        function stopAutoplay() {
            clearInterval(timer);
            timer = null;
        }

        function restartAutoplay() {
            stopAutoplay();
            startAutoplay();
        }

        wrapper.addEventListener('mouseenter', stopAutoplay);
        wrapper.addEventListener('mouseleave', startAutoplay);

        // Mouse dragging and touch swiping.
        carousel.style.cursor = 'grab';
        carousel.style.touchAction = 'pan-y';

        let pointerStartX = 0;
        let pointerStartY = 0;
        let dragStartTransform = 0;

        function getCurrentTranslateX() {
            const transform = window.getComputedStyle(inner).transform;

            if (!transform || transform === 'none') return 0;

            return new DOMMatrixReadOnly(transform).m41;
        }

        carousel.addEventListener('pointerdown', function (event) {

            if (isMoving || isDragging) return;

            if (event.pointerType === 'mouse' && event.button !== 0) {
                return;
            }

            if (event.target.closest('button')) return;

            pointerStartX = event.clientX;
            pointerStartY = event.clientY;

            dragStartTransform = getCurrentTranslateX();

            dragMoved = false;
            isDragging = true;

            stopAutoplay();

            inner.style.transition = 'none';
            carousel.style.cursor = 'grabbing';

            carousel.setPointerCapture(event.pointerId);
        });

        carousel.addEventListener('pointermove', function (event) {

            if (!isDragging) return;

            const deltaX = event.clientX - pointerStartX;
            const deltaY = event.clientY - pointerStartY;

            if (Math.abs(deltaX) > 5) {
                dragMoved = true;
            }

            // Preserve normal vertical touch scrolling.
            if (
                event.pointerType !== 'mouse' &&
                Math.abs(deltaY) > Math.abs(deltaX)
            ) {
                return;
            }

            inner.style.transform =
                'translate3d(' +
                (dragStartTransform + deltaX) +
                'px, 0, 0)';
        });

        function finishPointerDrag() {

            if (!isDragging) return;

            isDragging = false;

            carousel.style.cursor = 'grab';

            const slideWidth = carousel.clientWidth / itemsPerSlide;

            const deltaX =
                getCurrentTranslateX() - dragStartTransform;

            inner.style.transition =
                'transform ' + transitionDuration + 'ms ease';

            if (Math.abs(deltaX) > Math.min(50, slideWidth * 0.15)) {

                move(deltaX < 0 ? 1 : -1);

            } else {

                render();
            }

            // Prevent accidental clicks after dragging.
            if (dragMoved) {
                carousel.dataset.dragged = 'true';

                setTimeout(function () {
                    delete carousel.dataset.dragged;
                }, 0);
            }

            restartAutoplay();
        }

        carousel.addEventListener('pointerup', finishPointerDrag);
        carousel.addEventListener('pointercancel', finishPointerDrag);
        carousel.addEventListener('lostpointercapture', finishPointerDrag);

        carousel.addEventListener('click', function (event) {

            if (carousel.dataset.dragged === 'true') {
                event.preventDefault();
                event.stopPropagation();
            }

        }, true);

        // Prevent native image dragging.
        carousel.querySelectorAll('img').forEach(function (img) {
            img.draggable = false;
        });

        // Responsive resizing and Bootstrap hidden-tab support.
        let lastWidth = carousel.clientWidth;
        let lastItemsPerSlide = itemsPerSlide;

        function handleResize() {
            clearTimeout(resizeTimer);

            resizeTimer = setTimeout(function () {

                const currentWidth = carousel.clientWidth;
                const currentItemsPerSlide = getItemsPerSlide();

                if (!currentWidth) return;

                if (
                    currentWidth === lastWidth &&
                    currentItemsPerSlide === lastItemsPerSlide
                ) {
                    return;
                }

                lastWidth = currentWidth;
                lastItemsPerSlide = currentItemsPerSlide;

                stopAutoplay();
                setup();
                startAutoplay();

            }, 150);
        }

        // Observe carousel size changes.
        if ('ResizeObserver' in window) {

            const resizeObserver = new ResizeObserver(function () {
                handleResize();
            });

            resizeObserver.observe(carousel);
        }

        // Also detect viewport breakpoint changes.
        window.addEventListener('resize', handleResize);

        // Initialize carousel.
        buildDots();
        setup();
        startAutoplay();

    });

});
document.addEventListener("DOMContentLoaded", function () {
    const counters = document.querySelectorAll(
        ".uu-impact-counter .counter-number"
    );

    const observer = new IntersectionObserver(function (entries, observer) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;

            const counter = entry.target;
            const target = Number(counter.dataset.target);
            const suffix = counter.dataset.suffix || "";
            const duration = 1800;
            const startTime = performance.now();

            function updateCounter(currentTime) {
                const progress = Math.min(
                    (currentTime - startTime) / duration,
                    1
                );

                // Smooth ease-out animation
                const easedProgress = 1 - Math.pow(1 - progress, 4);
                const currentValue = Math.floor(target * easedProgress);

                counter.textContent =
                    currentValue.toLocaleString("en-US") + suffix;

                if (progress < 1) {
                    requestAnimationFrame(updateCounter);
                } else {
                    counter.textContent =
                        target.toLocaleString("en-US") + suffix;
                }
            }

            requestAnimationFrame(updateCounter);
            observer.unobserve(counter);
        });
    }, { threshold: 0.4 });

    counters.forEach(function (counter) {
        observer.observe(counter);
    });
});
//faq

document.addEventListener('click', function (event) {
    const button = event.target.closest('.uu-faq-question');

    if (!button) return;

    const section = button.closest('.uu-faq-section');
    if (!section) return;

    const item = button.closest('.uu-faq-item');
    const answerId = button.getAttribute('aria-controls');
    const answer = document.getElementById(answerId);

    if (!item || !answer) return;

    const isExpanded = button.getAttribute('aria-expanded') === 'true';

    // Close all FAQ items in this section
    section.querySelectorAll('.uu-faq-item').forEach(function (faqItem) {
        faqItem.classList.remove('active');

        const faqButton = faqItem.querySelector('.uu-faq-question');
        const faqAnswer = faqItem.querySelector('.uu-faq-answer');

        if (faqButton) {
            faqButton.setAttribute('aria-expanded', 'false');
        }

        if (faqAnswer) {
            faqAnswer.hidden = true;
        }
    });

    // Open the clicked FAQ unless it was already open
    if (!isExpanded) {
        item.classList.add('active');
        button.setAttribute('aria-expanded', 'true');
        answer.hidden = false;
    }
});


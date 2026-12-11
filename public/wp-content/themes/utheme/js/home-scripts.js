//homepage slider
var homepageSwiper = new Swiper(".homepageSwiper", {
    slidesPerView: 1,
    spaceBetween: 0,

    loop: true,
    speed: 600,
    autoHeight: false,

    autoplay: {
        delay: 5000,
        disableOnInteraction: false,
        pauseOnMouseEnter: true
    },

    pagination: {
        el: ".homepageSwiper .swiper-pagination",
        clickable: true
    }
});

(function () {
    const container = document.querySelector('.marquee-container');

    const marquees = [
        document.getElementById('marquee1'),
        document.getElementById('marquee2'),
        document.getElementById('marquee3')
    ];

    let current = 0;
    let timer;
    let isScrolling = false;

    function showMarquee(index) {
        clearTimeout(timer);

        marquees.forEach(item => {
            item.style.animation = 'none';
            item.classList.add('marquee-hidden');
        });

        current = (index + marquees.length) % marquees.length;

        const active = marquees[current];
        active.classList.remove('marquee-hidden');

        active.style.left = '100%';
        void active.offsetWidth;
        active.style.animation = 'marquee 24s linear forwards';

        timer = setTimeout(() => {
            showMarquee(current + 1);
        }, 24000);
    }
    container.addEventListener('wheel', function (event) {
        event.preventDefault();

        if (isScrolling) return;

        isScrolling = true;

        if (event.deltaY > 0) {
            showMarquee(current + 1); 
        } else if (event.deltaY < 0) {
            showMarquee(current - 1); 
        }

        setTimeout(() => {
            isScrolling = false;
        }, 500);
    }, { passive: false });
    container.addEventListener('mouseenter', () => {
        const active = marquees[current];
        active.style.animationPlayState = 'paused';
        clearTimeout(timer);
    });

    container.addEventListener('mouseleave', () => {
        marquees[current].style.animationPlayState = 'running';

        timer = setTimeout(() => {
            showMarquee(current + 1);
        }, 24000);
    });

    showMarquee(0);
})();
  jQuery(function ($) {
      function updateSliderAccessibility() {
          $('.slick-slide').each(function () {
              if ($(this).attr('aria-hidden') === 'true') {
                  $(this).attr({
                      'tabindex': '-1',
                      'inert': ''
                  });
              } else {
                  $(this)
                      .removeAttr('tabindex')
                      .removeAttr('inert');
              }
          });
      }
      updateSliderAccessibility();

      $('.slider').on('init afterChange', updateSliderAccessibility);

  });
(function () {
	function activateHash(hash) {
		if (!hash) return;

		var target = document.querySelector(hash);
		if (!target) return;
		var pane = target.classList.contains('tab-pane') ? target : target.closest('.tab-pane');
		if (!pane) return;
		document.querySelectorAll('.tab-pane').forEach(function (p) {
			p.classList.remove('show', 'active');
		});
		document.querySelectorAll('.nav-link').forEach(function (l) {
			l.classList.remove('active');
		});
		pane.classList.add('show', 'active');
		var paneHash = '#' + pane.id;
		var navSelector = 'a.nav-link[href$="' + paneHash + '"], a.nav-link[href="' + paneHash + '"]';
		var activeNavLink = document.querySelector(navSelector) || document.querySelector('a.nav-link[href="' + hash + '"]');

		if (activeNavLink) {
				activeNavLink.classList.add('active');
				if (activeNavLink.classList.contains('api-button') && activeNavLink.getAttribute('data-loaded') === 'false') {
					var code = activeNavLink.getAttribute('data-code');
					var containerSelector = activeNavLink.getAttribute('data-target');
					var type = activeNavLink.getAttribute('data-type');
					if (type === 'school') {
						if (typeof loadSchoolStaffDirectory === 'function') {
							loadSchoolStaffDirectory(code, containerSelector, window.jQuery ? window.jQuery(activeNavLink) : null);
						}
					} else {
						if (typeof loadDepartmentStaffDirectory === 'function') {
							loadDepartmentStaffDirectory(code, containerSelector, window.jQuery ? window.jQuery(activeNavLink) : null);
						}
					}
					activeNavLink.setAttribute('data-loaded', 'true');
				}
			}
	}

	document.addEventListener('DOMContentLoaded', function () {
		activateHash(window.location.hash);
	});

	window.addEventListener('hashchange', function () {
		activateHash(window.location.hash);
	});
})();

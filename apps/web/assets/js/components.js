/**
 * CosMos Global Components
 * Handles dynamic injection of Navbar and Footer across all pages.
 */

const COMPONENTS = {
    navbar: `
    <nav class="top-nav" id="top-nav">
        <a href="main.html" class="nav-logo">CosMos <span class="nav-edition">Almanac</span></a>
        <ul class="nav-links">
            <li><a href="main.html">Overview</a></li>
            <li><a href="deepspace.html">Deep Space</a></li>
            <li><a href="missions.html">Missions</a></li>
            <li><a href="hindu.html">Vedic Cosmology</a></li>
            <li><a href="dashboard.html">Telemetry</a></li>
            <li><a href="scale.html">Scale</a></li>
        </ul>
        <div class="nav-actions">
            <a href="../system/solar.html" class="nav-cta">3D Orrery</a>
            <button class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Toggle Menu">Menu</button>
        </div>
    </nav>
    `,
    footer: `
    <footer class="mega-footer">
        <div class="footer-content">
            <div class="footer-brand">
                <h2>CosMos</h2>
                <p>An interactive astronomical reference covering the solar system, deep space physics, orbital telemetry, and historical cosmology.</p>
            </div>
            <div class="footer-links">
                <h3>Catalog</h3>
                <ul>
                    <li><a href="main.html">Overview</a></li>
                    <li><a href="deepspace.html">Deep Space</a></li>
                    <li><a href="missions.html">Space Missions</a></li>
                    <li><a href="hindu.html">Vedic Cosmology</a></li>
                    <li><a href="scale.html">Cosmic Scale</a></li>
                </ul>
            </div>
            <div class="footer-links">
                <h3>Observatory</h3>
                <ul>
                    <li><a href="dashboard.html">Live Telemetry</a></li>
                    <li><a href="exoplanets.html">Exoplanets</a></li>
                    <li><a href="future.html">Orbital Concepts</a></li>
                    <li><a href="quiz.html">Knowledge Check</a></li>
                    <li><a href="../system/solar.html">3D Orrery</a></li>
                </ul>
            </div>
        </div>
        <div class="footer-bottom">
            <span>Yatha Pinde Tatha Brahmande</span>
            <span>CosMos Astronomical Almanac</span>
        </div>
    </footer>
    <button id="scroll-top" aria-label="Scroll to top"><i class="fa-solid fa-arrow-up"></i></button>
    `
};

function injectComponents() {
    const navContainer = document.getElementById('nav-placeholder');
    const footerContainer = document.getElementById('footer-placeholder');

    if (navContainer) {
        navContainer.innerHTML = COMPONENTS.navbar;
    } else {
        const nav = document.createElement('div');
        nav.id = 'nav-placeholder';
        nav.innerHTML = COMPONENTS.navbar;
        document.body.prepend(nav);
    }

    if (footerContainer) {
        footerContainer.innerHTML = COMPONENTS.footer;
    } else {
        const footer = document.createElement('div');
        footer.id = 'footer-placeholder';
        footer.innerHTML = COMPONENTS.footer;
        document.body.appendChild(footer);
    }

    // Reinitalize Nav Logic
    initNavLogic();
    initScrollTop();
}

function initScrollTop() {
    const scrollTop = document.getElementById('scroll-top');
    if (!scrollTop) return;

    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            scrollTop.classList.add('visible');
        } else {
            scrollTop.classList.remove('visible');
        }
    });

    scrollTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
}

function initNavLogic() {
    const topNav = document.getElementById('top-nav');
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');

    if (!topNav) return;

    // Scroll Effect
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            topNav.classList.add('scrolled');
        } else {
            topNav.classList.remove('scrolled');
        }
    });

    // Mobile Menu Toggle
    if (mobileMenuBtn && navLinks) {
        mobileMenuBtn.addEventListener('click', () => {
            navLinks.classList.toggle('active');
            mobileMenuBtn.innerText = navLinks.classList.contains('active') ? 'Close' : 'Menu';
        });

        // Close menu when clicking a link
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('active');
                mobileMenuBtn.innerText = 'Menu';
            });
        });
    }

    // Highlight current page (supports both .html and Netlify clean URLs)
    const rawPage = window.location.pathname.split('/').pop() || 'main.html';
    const currentBase = rawPage.replace(/\.html$/, '');
    document.querySelectorAll('.nav-links a').forEach(link => {
        const href = link.getAttribute('href') || '';
        if (href.replace(/\.html$/, '') === currentBase) {
            link.classList.add('active-link');
        }
    });
}

// Initialize on load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectComponents);
} else {
    injectComponents();
}

/**
 * CosMos Global SEO & Metadata Manager
 * Dynamically updates page titles and meta tags for production readiness.
 */

const PAGE_METADATA = {
    'main.html': {
        title: 'CosMos | Astronomical Almanac',
        description: 'Interactive 3D solar system models, orbital telemetry, and planetary reference data.'
    },
    'dashboard.html': {
        title: 'Live Telemetry | CosMos',
        description: 'Real-time International Space Station telemetry and NASA Astronomy Picture of the Day.'
    },
    'exoplanets.html': {
        title: 'Confirmed Exoplanets | CosMos',
        description: 'Catalog of ~6,500 confirmed extrasolar worlds and JWST atmospheric findings.'
    },
    'hindu.html': {
        title: 'Vedic Cosmology | CosMos',
        description: 'Ancient Indian cosmic timescales, the four Yugas, and the structure of Brahmanda.'
    },
    'scale.html': {
        title: 'Scale of the Universe | Interactive Comparison',
        description: 'How small are we really? Journey from Earth to the boundaries of the observable universe.'
    },
    'future.html': {
        title: 'Future of Humanity | The Final Frontier',
        description: 'Mars colonies, Dyson Spheres, and the coming millennia of human space exploration.'
    },
    'missions.html': {
        title: 'Space Missions Timeline | CosMos',
        description: 'Spaceflight chronology from Apollo 11 and Voyager 1 to Chang\'e 6, Artemis II, and Rubin Observatory.'
    },
    'quiz.html': {
        title: 'Knowledge Check | CosMos',
        description: 'Eight-question astronomy check covering planetary science, 2026 missions, and deep space.'
    },
    'deepspace.html': {
        title: 'Deep Space Phenomena | CosMos',
        description: 'Explore black holes, supernovas, and the extreme physics of the deep universe.'
    }
};

function initSEO() {
    const rawPage = window.location.pathname.split('/').pop() || 'main.html';
    const currentPage = rawPage.endsWith('.html') ? rawPage : `${rawPage}.html`;
    const metadata = PAGE_METADATA[currentPage] || {
        title: 'CosMos | Astronomical Almanac',
        description: 'Interactive 3D solar system models, orbital telemetry, and planetary reference data.'
    };

    // Update Title
    document.title = metadata.title;

    // Update or Create Meta Description
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        document.head.appendChild(metaDesc);
    }
    metaDesc.content = metadata.description;

    // Add Open Graph Tags if they don't exist
    injectOGTags(metadata);
}

function injectOGTags(metadata) {
    const ogData = {
        'og:title': metadata.title,
        'og:description': metadata.description,
        'og:type': 'website',
        'og:image': '/homepage/image/right.jpg',
        'twitter:card': 'summary_large_image',
        'twitter:title': metadata.title,
        'twitter:description': metadata.description
    };

    for (const [property, content] of Object.entries(ogData)) {
        let tag = property.startsWith('twitter:') 
            ? document.querySelector(`meta[name="${property}"]`)
            : document.querySelector(`meta[property="${property}"]`);
        
        if (!tag) {
            tag = document.createElement('meta');
            if (property.startsWith('twitter:')) {
                tag.name = property;
            } else {
                tag.setAttribute('property', property);
            }
            document.head.appendChild(tag);
        }
        tag.content = content;
    }
}

// Run immediately
initSEO();

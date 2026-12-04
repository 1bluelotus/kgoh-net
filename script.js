// Waypoint positions on the minimap
const waypoints = {
    home:    { x: 50,  y: 50  },
    about:   { x: 150, y: 50  },
    studies: { x: 100, y: 80  },
    blog:    { x: 50,  y: 120 },
    photos:  { x: 150, y: 120 },
    resume:  { x: 100, y: 155 }
};

const navLinks = document.querySelectorAll('.nav-link');
const sections = document.querySelectorAll('.section');
const arrow = document.getElementById('arrow');
const arcCarrier = document.getElementById('arc-carrier');

// Every section has its own real URL, built by Eleventy from src/_data/sections.json.
// Moving between them inside the site never reloads the page: the address changes
// and the HUD (music, weather, minimap, theme) simply stays where it is.
const sectionInfo = {};
navLinks.forEach(link => {
    sectionInfo[link.dataset.section] = { path: link.getAttribute('href'), title: link.dataset.title };
});

// Blog posts, the Now page and case studies open in the centre column too. Each
// belongs to a section, and the minimap stays on that section's waypoint.
const PAGE_PATH = /^\/(?:blog\/[^/]+|case-studies\/[^/]+|now)\/$/;

function sectionFromPath(path) {
    const withSlash = path.endsWith('/') ? path : path + '/';
    if (withSlash.startsWith('/blog/')) return 'blog';
    if (withSlash.startsWith('/case-studies/')) return 'studies';
    return Object.keys(sectionInfo).find(id => sectionInfo[id].path === withSlash) || 'home';
}

function isInternalRoute(path) {
    return PAGE_PATH.test(path) || Object.values(sectionInfo).some(info => info.path === path);
}

// A plain click stays inside the HUD. Cmd/Ctrl/Shift clicks and middle clicks are
// left to the browser, so sections can be opened in a new tab or window.
function isPlainClick(e) {
    return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

// Arrow state: the page is built with its own section already active
let currentSection = document.querySelector('.nav-link.active').dataset.section;
let travelAngle = 0;

// Navigation trail
const navTrail = document.getElementById('nav-trail');
let navigationHistory = [currentSection];
let activeTrailGroup = null;   // the currently visible path
let fadingTrailGroup = null;   // the path currently fading out

const TRAIL_DOTS     = 10;
const TRAIL_OPACITY  = 0.4;
const FADE_DURATION  = 300; // ms per dot
const FADE_STAGGER   = 50;  // ms between dot fades

// Sandevistan gradient: bright violet (oldest) → electric blue → cyan (newest)
const SANDEVISTAN_COLORS = ['#7df9ff', '#00f5ff', '#38bdf8', '#8b5cf6', '#c060ff', '#e040fb'];

function hexToRgb(hex) {
    return [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16)
    ];
}

function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}

function interpolateGradient(colors, t) {
    const segments = colors.length - 1;
    const scaled   = t * segments;
    const idx      = Math.min(Math.floor(scaled), segments - 1);
    const segT     = scaled - idx;
    const [r1, g1, b1] = hexToRgb(colors[idx]);
    const [r2, g2, b2] = hexToRgb(colors[idx + 1]);
    return rgbToHex(r1 + (r2 - r1) * segT, g1 + (g2 - g1) * segT, b1 + (b2 - b1) * segT);
}

function getDotColor(index, total) {
    const body = document.body;
    if (body.classList.contains('mode-neon')) {
        return interpolateGradient(SANDEVISTAN_COLORS, index / (total - 1));
    }
    if (body.classList.contains('mode-retro')) return '#33ff33';
    if (body.classList.contains('mode-kaneda')) return '#5dffa6';
    return '#00ffff';
}

function drawTrailPath(fromSection, toSection) {
    const from    = waypoints[fromSection];
    const to      = waypoints[toSection];
    const isCyber = document.body.classList.contains('mode-neon');
    const group   = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('class', 'trail-path');
    group._timeouts = [];

    // Spread spawns across the arrow's CSS transition (500ms normal, 650ms cyber)
    const TRAVEL_MS   = isCyber ? 624 : 480;
    const DOT_STAGGER = TRAVEL_MS / TRAIL_DOTS;

    // Travel angle for orienting trail arrows in cyber mode
    const dx         = to.x - from.x;
    const dy         = to.y - from.y;
    const arrowAngle = Math.atan2(dy, dx) * 180 / Math.PI + 90;

    navTrail.appendChild(group);

    for (let i = 0; i < TRAIL_DOTS; i++) {
        const t     = i / (TRAIL_DOTS - 1);
        const cx    = from.x + (to.x - from.x) * t;
        const cy    = from.y + (to.y - from.y) * t;
        const color = getDotColor(i, TRAIL_DOTS);

        const id = setTimeout(() => {
            if (isCyber) {
                // Bloom glow
                const bloom = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                bloom.setAttribute('cx', cx);
                bloom.setAttribute('cy', cy);
                bloom.setAttribute('r', 5);
                bloom.setAttribute('fill', color);
                bloom.setAttribute('opacity', '0.15');
                group.appendChild(bloom);

                // Mini arrow pointing in direction of travel (~60% of main arrow)
                const miniArrow = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                miniArrow.setAttribute('points', '0,-4.8 -3.6,4.8 3.6,4.8');
                miniArrow.setAttribute('fill', color);
                miniArrow.setAttribute('opacity', '0.85');
                miniArrow.setAttribute('filter', 'url(#dot-glow)');
                miniArrow.setAttribute('transform', `translate(${cx},${cy}) rotate(${arrowAngle})`);
                group.appendChild(miniArrow);
            } else {
                const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                dot.setAttribute('cx', cx);
                dot.setAttribute('cy', cy);
                dot.setAttribute('r', 2);
                dot.setAttribute('fill', color);
                dot.setAttribute('opacity', TRAIL_OPACITY);
                group.appendChild(dot);
            }
        }, i * DOT_STAGGER);

        group._timeouts.push(id);
    }

    return group;
}

function fadeOutTrail(group) {
    if (!group) return;
    if (group._timeouts) group._timeouts.forEach(id => clearTimeout(id));
    // Select both dot circles and mini arrow polygons
    const elements = Array.from(group.querySelectorAll('circle, polygon'));
    elements.forEach((el, i) => {
        setTimeout(() => {
            el.style.transition = `opacity ${FADE_DURATION}ms ease`;
            el.setAttribute('opacity', '0');
            el.style.opacity = '0';
        }, i * FADE_STAGGER);
    });
    const totalTime = (elements.length - 1) * FADE_STAGGER + FADE_DURATION;
    setTimeout(() => {
        if (group.parentNode) group.parentNode.removeChild(group);
    }, totalTime + 50);
}

function updateTrail(toSection) {
    const fromSection = navigationHistory[navigationHistory.length - 1];
    if (fromSection === toSection) return;

    // Fade out the previous active trail (it becomes the old trail)
    if (fadingTrailGroup) {
        // Already fading — just let it finish
    }
    if (activeTrailGroup) {
        fadingTrailGroup = activeTrailGroup;
        fadeOutTrail(fadingTrailGroup);
        fadingTrailGroup = null;
    }

    // Draw new path and make it the active trail
    activeTrailGroup = drawTrailPath(fromSection, toSection);

    // Update history (keep last 2)
    navigationHistory.push(toSection);
    if (navigationHistory.length > 2) navigationHistory.shift();
}

// Calculate angle (in degrees) from one waypoint to another.
// Arrow polygon points up by default, so offset atan2 by 90°.
function calculateAngle(fromSection, toSection) {
    const from = waypoints[fromSection];
    const to = waypoints[toSection];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return Math.atan2(dy, dx) * 180 / Math.PI + 90;
}

// Apply both position and rotation in a single consistent transform string
// so the CSS transition can interpolate smoothly between states. Set as a CSS
// property (px = SVG user units here), not the transform attribute: Safari
// won't run a CSS transition on an attribute change, so on iPhone the arrow
// jumped straight to its waypoint instead of travelling there.
function setArrowTransform(x, y, angle) {
    arrow.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg)`;
    arcCarrier.style.transform = `translate(${x}px, ${y}px)`;
}

// Initialize arrow at this page's waypoint, pointing up
setArrowTransform(waypoints[currentSection].x, waypoints[currentSection].y, 0);

// Sandevistan green background flash (Cyberpsycho mode only)
const minimapFlashBg = document.getElementById('minimap-flash-bg');

function triggerMinimapFlash() {
    if (!document.body.classList.contains('mode-neon') || !minimapFlashBg) return;
    // Instant green burst
    minimapFlashBg.style.transition = 'none';
    minimapFlashBg.setAttribute('opacity', '1');
    minimapFlashBg.style.opacity = '1';
    // Fade out after arrow finishes travelling (0.65s)
    setTimeout(() => {
        minimapFlashBg.style.transition = 'opacity 0.3s ease';
        minimapFlashBg.setAttribute('opacity', '0');
        minimapFlashBg.style.opacity = '0';
    }, 650);
}


// Kaneda: green lightning thrown off the arrow as it pulls away. Each frame is
// held like anime on twos and the bolts are redrawn at random, so no two
// launches match. One burst per trip, never a loop.
const arcLayers = document.querySelectorAll('#arc-carrier path');
const ARC_FRAME_MS = 80;
const ARC_BURST = [
    { bolts: 2, reach: 16 },
    { bolts: 3, reach: 38 },
    { bolts: 3, reach: 30 },
    { bolts: 1, reach: 16 }
];
const ARROW_TAIL = 8;
let arcTimers = [];

function setArcs(path) {
    arcLayers.forEach(layer => layer.setAttribute('d', path));
}

// A zigzag that swings to alternating sides of its line, tapering to a point
function zigzag(x, y, heading, reach, segments) {
    const along = [Math.cos(heading), Math.sin(heading)];
    const across = [-along[1], along[0]];
    const swing = reach * 0.2;
    const joints = [];
    let path = `M${x.toFixed(1)} ${y.toFixed(1)}`;
    for (let i = 1; i <= segments; i++) {
        const distance = (reach * i) / segments;
        const taper = 1 - i / (segments + 1);
        const offset = (i % 2 ? 1 : -1) * swing * taper * (0.5 + Math.random() * 0.8);
        const px = x + along[0] * distance + across[0] * offset;
        const py = y + along[1] * distance + across[1] * offset;
        path += `L${px.toFixed(1)} ${py.toFixed(1)}`;
        joints.push({ x: px, y: py });
    }
    return { path, joints };
}

function bolt(x, y, heading, reach) {
    const main = zigzag(x, y, heading, reach, 5);
    if (reach < 24 || Math.random() < 0.4) return main.path;
    const fork = main.joints[1];
    const side = Math.random() < 0.5 ? -0.7 : 0.7;
    return main.path + zigzag(fork.x, fork.y, heading + side, reach * 0.45, 3).path;
}

function fireArrowLightning(fromSection, toSection) {
    arcTimers.forEach(clearTimeout);
    arcTimers = [];
    setArcs('');
    if (!document.body.classList.contains('mode-kaneda') || reduceThemeMotion.matches) return;

    const from = waypoints[fromSection];
    const to = waypoints[toSection];
    const behind = Math.atan2(from.y - to.y, from.x - to.x);
    const tailX = Math.cos(behind) * ARROW_TAIL;
    const tailY = Math.sin(behind) * ARROW_TAIL;

    ARC_BURST.forEach(({ bolts, reach }, frame) => {
        arcTimers.push(setTimeout(() => {
            let path = '';
            for (let i = 0; i < bolts; i++) {
                const fan = (i - (bolts - 1) / 2) * 0.45 + (Math.random() - 0.5) * 0.25;
                path += bolt(tailX, tailY, behind + fan, reach);
            }
            setArcs(path);
        }, frame * ARC_FRAME_MS));
    });
    arcTimers.push(setTimeout(() => setArcs(''), ARC_BURST.length * ARC_FRAME_MS));
}


// Mobile Nav Drawer
const drawerToggle = document.getElementById('drawer-toggle');
const drawerClose = document.getElementById('drawer-close');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const hudNav = document.getElementById('hud-nav');

// After a nav pick on mobile, the drawer stays open until the minimap arrow
// (at the top of the drawer) has finished travelling to the new waypoint,
// then holds for a short beat so the arrival registers before it slides away.
const ARRIVAL_BEAT_MS = 200;
let drawerCloseTimer = null;

// The arrow's travel time comes from CSS and differs per HUD theme (0.5s / 0.65s)
function arrowTravelMs() {
    const d = getComputedStyle(arrow).transitionDuration.split(',')[0].trim();
    return (parseFloat(d) || 0) * (d.endsWith('ms') ? 1 : 1000);
}

function closeDrawerAfterArrival(arrowMoved) {
    clearTimeout(drawerCloseTimer);
    if (!hudNav.classList.contains('drawer-open')) return;
    drawerCloseTimer = setTimeout(closeDrawer, arrowMoved ? arrowTravelMs() + ARRIVAL_BEAT_MS : 0);
}

// Stop the page scrolling behind an overlay, keeping the scrollbar in place (see style.css)
let lockedScrollY = null;

function lockPageScroll() {
    if (lockedScrollY !== null) return;
    lockedScrollY = window.scrollY;
    document.body.style.top = `-${lockedScrollY}px`;
    document.documentElement.classList.add('page-locked');
}

function unlockPageScroll() {
    if (lockedScrollY === null) return;
    document.documentElement.classList.remove('page-locked');
    document.body.style.top = '';
    window.scrollTo(0, lockedScrollY);
    lockedScrollY = null;
}

// While the drawer is open, everything outside it is inert, so Tab and screen
// readers stay inside the drawer instead of wandering into the page behind it
function setOutsideDrawerInert(on) {
    const keep = new Set();
    [hudNav, drawerClose].forEach(el => {
        for (let n = el; n && n !== document.body; n = n.parentElement) keep.add(n);
    });
    keep.forEach(node => {
        for (const sib of node.parentElement.children) {
            if (!keep.has(sib) && sib.tagName !== 'SCRIPT') sib.inert = on;
        }
    });
}

function openDrawer() {
    clearTimeout(drawerCloseTimer);
    hudNav.classList.add('drawer-open');
    drawerClose.classList.add('drawer-open');
    drawerBackdrop.classList.add('visible');
    drawerToggle.setAttribute('aria-expanded', 'true');
    lockPageScroll();
    setOutsideDrawerInert(true);
    drawerClose.focus({ preventScroll: true });
}

function closeDrawer() {
    clearTimeout(drawerCloseTimer);
    const focusWasInside = hudNav.contains(document.activeElement) || document.activeElement === drawerClose;
    hudNav.classList.remove('drawer-open');
    drawerClose.classList.remove('drawer-open');
    drawerBackdrop.classList.remove('visible');
    drawerToggle.setAttribute('aria-expanded', 'false');
    setOutsideDrawerInert(false);
    unlockPageScroll();
    if (headingFocusPending) {
        headingFocusPending = false;
        if (focusWasInside) focusPageHeading();
    } else if (focusWasInside) {
        drawerToggle.focus({ preventScroll: true });
    }
}

drawerToggle.addEventListener('click', openDrawer);
drawerClose.addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', closeDrawer);

// Move the HUD Theme card into the drawer (below Navigation) on mobile,
// and back into the right-hud stack on desktop
const displayModeCard = document.querySelector('.display-mode');
const rightHud = document.querySelector('.right-hud');
const mobileBreakpoint = window.matchMedia('(max-width: 768px)');

function placeDisplayModeCard(isMobile) {
    if (isMobile) {
        hudNav.appendChild(displayModeCard);
    } else {
        rightHud.appendChild(displayModeCard);
    }
}

placeDisplayModeCard(mobileBreakpoint.matches);
mobileBreakpoint.addEventListener('change', (e) => {
    placeDisplayModeCard(e.matches);
    // Widening past mobile with the drawer open would leave the page inert
    if (!e.matches && hudNav.classList.contains('drawer-open')) closeDrawer();
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && hudNav.classList.contains('drawer-open')) closeDrawer();
});

const canHover = matchMedia('(hover: hover) and (pointer: fine)');

// An old /#about link followed while already on the homepage doesn't reload the
// page, so the forward in index.njk never runs. Catch it here instead.
window.addEventListener('hashchange', () => {
    const sectionId = window.location.hash.slice(1);
    if (!sectionInfo[sectionId]) return;
    window.history.replaceState(null, '', sectionInfo[sectionId].path);
    showSection(sectionId);
});

// Point the HUD at a section: the arrow flies there and the nav updates
function moveHud(sectionId) {
    // Mobile: close the nav drawer once the minimap arrow arrives
    closeDrawerAfterArrival(sectionId !== currentSection);

    // Update active nav state
    navLinks.forEach(l => {
        const isTarget = l.dataset.section === sectionId;
        l.classList.toggle('active', isTarget);
        l.querySelector('.nav-icon').textContent = isTarget ? '▲' : '●';
    });

    // Update waypoint opacity
    document.querySelectorAll('.waypoint').forEach(w => {
        w.style.opacity = w.dataset.section === sectionId ? '1' : '0.5';
    });

    // Draw navigation trail before updating currentSection
    if (sectionId !== currentSection) {
        updateTrail(sectionId);
        triggerMinimapFlash();
        fireArrowLightning(currentSection, sectionId);
    }

    // Rotate to face direction of travel, then move simultaneously
    if (sectionId !== currentSection) {
        travelAngle = calculateAngle(currentSection, sectionId);
    }
    const target = waypoints[sectionId];
    setArrowTransform(target.x, target.y, travelAngle);
    currentSection = sectionId;
}

function showPanel(panelId) {
    sections.forEach(section => section.classList.toggle('active', section.id === panelId));
}

function showSection(sectionId) {
    moveHud(sectionId);
    showPanel(sectionId);
    pageContent.innerHTML = '';
    document.title = sectionInfo[sectionId].title;
}

function showPage(path, page) {
    moveHud(sectionFromPath(path));
    pageContent.innerHTML = page.html;
    showPanel('page');
    document.title = page.title;
}

// Each page is fetched once, and only its centre column is used. A direct visit
// already has its page in the HTML.
const pageContent = document.getElementById('page-content');
const pageCache = new Map();
if (document.querySelector('#page.active')) {
    pageCache.set(window.location.pathname, { html: pageContent.innerHTML, title: document.title });
}

async function loadPage(path) {
    if (pageCache.has(path)) return pageCache.get(path);
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Couldn't load ${path}`);
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const content = doc.getElementById('page-content');
    if (!content) throw new Error(`No content at ${path}`);
    const page = { html: content.innerHTML, title: doc.title };
    pageCache.set(path, page);
    return page;
}

// Put whatever lives at this path in the centre column. Resolves to false if a
// newer click took over while the page was loading.
let latestRoute = 0;

async function showPath(path) {
    const route = ++latestRoute;
    if (!PAGE_PATH.test(path)) {
        showSection(sectionFromPath(path));
        return true;
    }
    const page = await loadPage(path);
    if (route !== latestRoute) return false;
    showPage(path, page);
    return true;
}

// Scroll positions are kept with each history entry, so Back lands where you left off
history.scrollRestoration = 'manual';

function rememberScroll() {
    const y = lockedScrollY === null ? window.scrollY : lockedScrollY;
    history.replaceState({ y }, '');
}

// After a page swap, focus moves to the new page's heading, so keyboard users
// start from the top of it and screen readers announce where they are. If the
// mobile drawer is still open (it closes once the arrow arrives), the heading
// is inert until then, so the drawer hands focus over as it closes.
let headingFocusPending = false;

function focusPageHeading() {
    const heading = document.querySelector('main .section.active :is(h1, h2)');
    if (!heading) return;
    if (hudNav.classList.contains('drawer-open')) {
        headingFocusPending = true;
        return;
    }
    heading.setAttribute('tabindex', '-1');
    heading.setAttribute('data-page-heading', '');
    heading.focus({ preventScroll: true });
}

// Move to a path inside the site. Back and Forward use showPath directly, so going
// back never adds another history entry. If a page can't be fetched, fall back to
// an ordinary page load.
async function navigate(path) {
    rememberScroll();
    try {
        if (!await showPath(path)) return;
    } catch {
        window.location.href = path;
        return;
    }
    if (window.location.pathname !== path) history.pushState(null, '', path);
    if (lockedScrollY !== null) lockedScrollY = 0;
    window.scrollTo(0, 0);
    focusPageHeading();
}

document.addEventListener('click', (e) => {
    if (e.defaultPrevented || !isPlainClick(e)) return;
    const link = e.target.closest('a[href^="/"]');
    if (link && !link.target && isInternalRoute(link.pathname)) {
        e.preventDefault();
        navigate(link.pathname);
        return;
    }
    // The whole blog card opens the post, not just its button
    const card = e.target.closest('.blog-card');
    if (card) navigate(card.querySelector('.blog-card-btn').pathname);
});

window.addEventListener('popstate', async (e) => {
    try {
        if (!await showPath(window.location.pathname)) return;
    } catch {
        window.location.reload();
        return;
    }
    window.scrollTo(0, (e.state && e.state.y) || 0);
    focusPageHeading();
});

// The skip link jumps past the HUD to the page's heading
document.querySelector('.skip-link').addEventListener('click', (e) => {
    e.preventDefault();
    focusPageHeading();
});

// A reload or a return from another site picks up where the visitor left off. The
// position is saved shortly after each scroll, as saving on the way out doesn't stick.
let scrollSaveTimer = null;
window.addEventListener('scroll', () => {
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(rememberScroll, 150);
}, { passive: true });
window.addEventListener('load', () => {
    if (history.state && history.state.y) window.scrollTo(0, history.state.y);
});

// Hover preview of a section: its pip lights up, the target bar shows and the
// arrow turns in place to face it. From a nav link, red brackets lock onto the
// pip. From the pip itself, the reticle cursor clamps onto it instead, its nav
// link highlights, and a holographic label beside it names where it leads.
const targetIndicator = document.getElementById('target-lock-indicator');
const minimapSvg = document.querySelector('.minimap');
const pipHits = document.querySelectorAll('.pip-hit');
const pipLabel = document.getElementById('pip-label');
const PIP_LABEL_GAP = 18;   // px from the pip's centre to the label, past the reticle

// The label always floats to the right of its pip, spilling past the map's
// edge for pips on the right half
function showPipLabel(sectionId, label) {
    const { x, y } = waypoints[sectionId];
    const scale = minimapSvg.getBoundingClientRect().width / 200;
    pipLabel.textContent = label;
    pipLabel.style.left = `${x * scale + PIP_LABEL_GAP}px`;
    pipLabel.style.top = `${y * scale}px`;
    pipLabel.classList.add('visible');
}

function previewSection(sectionId, fromPip) {
    const waypoint = document.querySelector(`.waypoint[data-section="${sectionId}"]`);
    waypoint.classList.add('previewed');
    if (targetIndicator && sectionId !== currentSection) {
        targetIndicator.setAttribute('opacity', '1');
    }

    if (fromPip) {
        if (window.Reticle) window.Reticle.lock(waypoint.getBoundingClientRect());
        document.querySelector(`.nav-link[data-section="${sectionId}"]`).classList.add('pip-hover');
        showPipLabel(sectionId, fromPip.dataset.label);
    } else {
        const lockElement = document.querySelector(`.waypoint-lock[data-section="${sectionId}"]`);
        if (lockElement) lockElement.classList.add('active');
    }

    if (sectionId !== currentSection) {
        const pos = waypoints[currentSection];
        setArrowTransform(pos.x, pos.y, calculateAngle(currentSection, sectionId));
    }
}

function endPreview(sectionId) {
    const lockElement = document.querySelector(`.waypoint-lock[data-section="${sectionId}"]`);
    if (lockElement) lockElement.classList.remove('active');
    document.querySelector(`.waypoint[data-section="${sectionId}"]`).classList.remove('previewed');
    if (targetIndicator) targetIndicator.setAttribute('opacity', '0');
    document.querySelector(`.nav-link[data-section="${sectionId}"]`).classList.remove('pip-hover');
    pipLabel.classList.remove('visible');
    if (window.Reticle) window.Reticle.lock(null);

    // Restore arrow to last travel direction
    const pos = waypoints[currentSection];
    setArrowTransform(pos.x, pos.y, travelAngle);
}

// Hover previews are for mouse users only. On touch, iOS fires these on the tap
// itself; the lock fading in reads to Safari as hover-revealed content, so it
// can swallow that first tap, and the stale lock lingers after the drawer closes.
//
// A preview stays up while the pointer is anywhere in the nav panel, so it can
// move onto the pip label or the target bar without them vanishing (WCAG 1.4.13).
// It ends on hovering something else, leaving the panel, or pressing Escape.
let previewedSection = null;

function startPreview(sectionId, fromPip) {
    if (previewedSection) endPreview(previewedSection);
    previewedSection = sectionId;
    previewSection(sectionId, fromPip);
}

function stopPreview() {
    if (!previewedSection) return;
    endPreview(previewedSection);
    previewedSection = null;
}

if (canHover.matches) {
    navLinks.forEach(link => {
        link.addEventListener('mouseenter', () => startPreview(link.dataset.section));
    });
    pipHits.forEach(pip => {
        pip.addEventListener('mouseenter', () => startPreview(pip.dataset.section, pip));
        // The reticle lets go of the pip as soon as the pointer leaves it
        pip.addEventListener('mouseleave', () => { if (window.Reticle) window.Reticle.lock(null); });
    });
    hudNav.addEventListener('mouseleave', stopPreview);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') stopPreview(); });
}

// A pip goes where its nav link goes. Cmd/Ctrl/Shift and middle clicks open a
// new tab, as they would on the link.
pipHits.forEach(pip => {
    const path = sectionInfo[pip.dataset.section].path;
    pip.addEventListener('click', (e) => {
        if (isPlainClick(e)) {
            navigate(path);
        } else if (e.button === 0) {
            window.open(path, '_blank');
        }
    });
    pip.addEventListener('auxclick', (e) => {
        if (e.button === 1) window.open(path, '_blank');
    });
});



// Weather Panel — Open-Meteo (free, no API key)
const WEATHER_PARAMS = '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph';
const SEATTLE = { lat: 47.6062, lon: -122.3321, label: 'SEATTLE, WA' };

// SVG inner markup for each condition (viewBox 0 0 50 50, stroke="currentColor")
const WEATHER_ICONS = {
    clear: `
        <circle cx="25" cy="25" r="8"/>
        <line x1="25" y1="10" x2="25" y2="6"/><line x1="25" y1="44" x2="25" y2="40"/>
        <line x1="10" y1="25" x2="6" y2="25"/><line x1="44" y1="25" x2="40" y2="25"/>
        <line x1="15" y1="15" x2="12" y2="12"/><line x1="38" y1="12" x2="35" y2="15"/>
        <line x1="15" y1="35" x2="12" y2="38"/><line x1="35" y1="35" x2="38" y2="38"/>`,
    partlyCloudy: `
        <circle cx="16" cy="19" r="6"/>
        <line x1="16" y1="9"  x2="16" y2="7"/><line x1="22" y1="13" x2="24" y2="11"/>
        <line x1="10" y1="13" x2="8"  y2="11"/>
        <path d="M12 33 Q12 26 19 26 Q20 21 27 21 Q34 21 36 26 Q41 26 41 33 Q41 38 35 38 L18 38 Q12 38 12 33"/>`,
    cloudy: `
        <path d="M9 30 Q9 22 17 22 Q17 14 26 14 Q35 14 37 22 Q43 22 43 30 Q43 37 36 37 L14 37 Q9 37 9 30"/>`,
    fog: `
        <line x1="8"  y1="17" x2="42" y2="17"/>
        <line x1="5"  y1="25" x2="45" y2="25"/>
        <line x1="8"  y1="33" x2="42" y2="33"/>`,
    rain: `
        <path d="M9 24 Q9 17 17 17 Q17 10 26 10 Q35 10 37 17 Q43 17 43 24 Q43 30 36 30 L14 30 Q9 30 9 24"/>
        <line x1="16" y1="34" x2="14" y2="42"/>
        <line x1="25" y1="34" x2="23" y2="42"/>
        <line x1="34" y1="34" x2="32" y2="42"/>`,
    snow: `
        <path d="M9 24 Q9 17 17 17 Q17 10 26 10 Q35 10 37 17 Q43 17 43 24 Q43 30 36 30 L14 30 Q9 30 9 24"/>
        <line x1="16" y1="35" x2="16" y2="43"/><line x1="12" y1="39" x2="20" y2="39"/>
        <line x1="25" y1="35" x2="25" y2="43"/><line x1="21" y1="39" x2="29" y2="39"/>
        <line x1="34" y1="35" x2="34" y2="43"/><line x1="30" y1="39" x2="38" y2="39"/>`,
    storm: `
        <path d="M9 22 Q9 15 17 15 Q17 8 26 8 Q35 8 37 15 Q43 15 43 22 Q43 28 36 28 L14 28 Q9 28 9 22"/>
        <polyline points="27,28 22,37 28,37 23,47"/>`
};

function codeToIcon(code) {
    if (code === 0)                           return 'clear';
    if (code <= 2)                            return 'partlyCloudy';
    if (code === 3)                           return 'cloudy';
    if (code <= 48)                           return 'fog';
    if (code <= 67 || (code >= 80 && code <= 82)) return 'rain';
    if (code <= 77 || (code >= 85 && code <= 86)) return 'snow';
    if (code >= 95)                           return 'storm';
    return 'cloudy';
}

function codeToCondition(code) {
    if (code === 0)  return 'CLEAR SKY';
    if (code === 1)  return 'MAINLY CLEAR';
    if (code === 2)  return 'PARTLY CLOUDY';
    if (code === 3)  return 'OVERCAST';
    if (code <= 48)  return 'FOGGY';
    if (code <= 55)  return 'DRIZZLE';
    if (code <= 65)  return 'RAIN';
    if (code <= 75)  return 'SNOW';
    if (code <= 82)  return 'RAIN SHOWERS';
    if (code <= 86)  return 'SNOW SHOWERS';
    if (code >= 95)  return 'THUNDERSTORM';
    return 'UNKNOWN';
}

async function fetchWeather() {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${SEATTLE.lat}&longitude=${SEATTLE.lon}${WEATHER_PARAMS}`;
    try {
        const resp = await fetch(url);
        const data = await resp.json();
        const c    = data.current;

        document.getElementById('weather-temp').textContent      = `${Math.round(c.temperature_2m)}°`;
        document.getElementById('weather-condition').textContent  = codeToCondition(c.weather_code);
        document.getElementById('weather-location').textContent   = SEATTLE.label;
        document.getElementById('weather-icon').innerHTML         = WEATHER_ICONS[codeToIcon(c.weather_code)];
    } catch {
        document.getElementById('weather-condition').textContent = 'DATA UNAVAILABLE';
    }
}

fetchWeather();
setInterval(fetchWeather, 10 * 60 * 1000);

// Visual Mode Selector
const vmDisplay = document.getElementById('vm-display');
const vmBtns = document.querySelectorAll('.vm-btn');
const minimapGridBg = document.getElementById('minimap-grid-bg');

const visualModes = {
    straylight: { name: 'STRAYLIGHT',  bodyClass: '',           gridPattern: 'grid-straylight', defaultTrack: 0 },
    retro:    { name: 'DECKARD',     bodyClass: 'mode-retro', gridPattern: 'grid-retro',    defaultTrack: 1 },
    neon:     { name: 'CYBERPSYCHO', bodyClass: 'mode-neon',  gridPattern: 'grid-neon',     defaultTrack: 2, lockLabel: 'SANDEVISTAN: READY' },
    kaneda:   { name: 'KANEDA',      bodyClass: 'mode-kaneda', gridPattern: 'grid-kaneda',  defaultTrack: 0, lockLabel: 'SOL: TRACKING' }
};

// Kaneda's stickers live in their own file, fetched the first time the theme is used
let kanedaStickersRequested = false;

function loadKanedaStickers() {
    if (kanedaStickersRequested) return;
    kanedaStickersRequested = true;
    const script = document.createElement('script');
    script.src = '/kaneda-stickers.js';
    script.onerror = () => { kanedaStickersRequested = false; };   // retry next time
    document.head.appendChild(script);
}

function applyVisualMode(modeName) {
    const mode = visualModes[modeName];
    if (!mode) return;

    // Swap body class — all variable overrides live in CSS
    document.body.classList.remove('mode-retro', 'mode-neon', 'mode-kaneda');
    if (mode.bodyClass) document.body.classList.add(mode.bodyClass);

    // Swap minimap grid pattern
    if (minimapGridBg) minimapGridBg.setAttribute('fill', `url(#${mode.gridPattern})`);

    // Update target lock label
    const targetLockText = document.getElementById('target-lock-text');
    if (targetLockText) {
        targetLockText.textContent = mode.lockLabel || 'TARGET: LOCKED';
    }

    // Update display and active button
    vmDisplay.textContent = mode.name;
    vmBtns.forEach(btn => {
        const selected = btn.dataset.mode === modeName;
        btn.classList.toggle('active', selected);
        btn.setAttribute('aria-pressed', String(selected));
    });

    localStorage.setItem('visualMode', modeName);

    if (modeName === 'kaneda') loadKanedaStickers();

    // Cue the theme's default track only if nothing is currently playing
    if (window.audioSystemReady && !audioIsPlaying) {
        cueTrack(mode.defaultTrack);
    }

    fetchWeather();
}

// Load saved mode on page load
// A saved theme that no longer exists falls back to the default
const savedMode = localStorage.getItem('visualMode');
const initialMode = savedMode in visualModes ? savedMode : 'straylight';
applyVisualMode(initialMode);

// Theme transition: a scanline sweeps the new theme down the screen. The look
// lives in style.css under "HUD theme transition". Starting a new sweep while
// one is running skips the old one, so rapid clicks stay responsive.
const reduceThemeMotion = matchMedia('(prefers-reduced-motion: reduce)');
const themeSweepLine = document.createElement('div');
themeSweepLine.className = 'theme-sweep-line';
themeSweepLine.setAttribute('aria-hidden', 'true');
let activeThemeSweep = null;

function switchVisualMode(modeName) {
    if (localStorage.getItem('visualMode') === modeName) return;

    if (!document.startViewTransition || reduceThemeMotion.matches) {
        applyVisualMode(modeName);
        return;
    }

    const root = document.documentElement;
    root.dataset.themeSweep = modeName;

    const sweep = document.startViewTransition(() => {
        applyVisualMode(modeName);
        document.body.appendChild(themeSweepLine);
    });
    activeThemeSweep = sweep;

    const cleanUp = () => {
        if (activeThemeSweep !== sweep) return;
        activeThemeSweep = null;
        themeSweepLine.remove();
        delete root.dataset.themeSweep;
    };
    sweep.ready.catch(() => {});   // a skipped sweep rejects this; nothing to do
    sweep.finished.then(cleanUp, cleanUp);
}

vmBtns.forEach(btn => btn.addEventListener('click', () => switchVisualMode(btn.dataset.mode)));

document.querySelectorAll('.latest-project-card').forEach(function (card) {
    card.addEventListener('click', function (e) {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        navigate(sectionInfo.studies.path);

        var targetId = card.dataset.project;
        if (!targetId) return;

        setTimeout(function () {
            var target = document.getElementById(targetId);
            if (!target) return;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('project-highlight');
            target.addEventListener('animationend', function () {
                target.classList.remove('project-highlight');
            }, { once: true });
        }, 80);
    });
});

// Case study image zoom. Pages are swapped in as visitors move around, so this
// listens at the document rather than on each image.
(function () {
    const backdrop = document.getElementById('img-lightbox');
    const img = document.getElementById('img-lightbox-img');
    const closeBtn = document.getElementById('img-lightbox-close');
    let open = false;
    let returnFocus = null;   // where focus was before the viewer opened

    function close() {
        if (!open) return;
        backdrop.classList.remove('visible');
        open = false;
        unlockPageScroll();
        if (returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
        returnFocus = null;
        setTimeout(() => {
            if (open) return;   // reopened during the fade
            backdrop.hidden = true;
            img.src = '';
        }, 300);
    }

    document.addEventListener('click', (e) => {
        const target = e.target.closest('.cs-body .cs-img');
        if (!target) return;
        img.src = target.src;
        img.alt = target.alt;
        returnFocus = document.activeElement;
        backdrop.hidden = false;
        backdrop.offsetHeight;
        backdrop.classList.add('visible');
        open = true;
        lockPageScroll();
        closeBtn.focus({ preventScroll: true });
    });

    // Case-study images are buttons for keyboard users: Enter or Space opens them
    document.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cs-body .cs-img')) {
            e.preventDefault();
            e.target.click();
        }
    });

    closeBtn.addEventListener('click', close);
    img.addEventListener('click', close);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
        // CLOSE is the viewer's only control, so Tab stays on it while it's open
        if (e.key === 'Tab' && open) {
            e.preventDefault();
            closeBtn.focus();
        }
    });
})();


// Hover captions (Photos, case studies): Esc tucks the caption away until the
// pointer moves on to another image (WCAG 1.4.13)
(function () {
    let captionHost = null;
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') document.documentElement.classList.add('captions-dismissed');
    });
    // Moving the pointer or keyboard focus to another image brings captions back
    function enterHost(e) {
        const host = e.target.closest('.masonry-item, .cs-img-wrap, .cs-img-pair');
        if (host === captionHost) return;
        captionHost = host;
        document.documentElement.classList.remove('captions-dismissed');
    }
    document.addEventListener('mouseover', enterHost);
    document.addEventListener('focusin', enterHost);
})();

// ========================
// Audio System — YouTube
// ========================
const AUDIO_TRACKS = [
    { id: '-yNHlKAzyVA', label: 'TRACK 01' },
    { id: 'uXXo1YDA9tE', label: 'TRACK 02' },
    { id: 'NgUuQvwwzaU', label: 'TRACK 03' }
];

let ytPlayer        = null;
let ytReady         = false;
let currentTrackIdx = 0;
let audioIsPlaying  = false;
let pendingTrackIdx = null;
let pendingAutoplay = false;

const ytContainer     = document.getElementById('yt-container');
const audioPlayBtn    = document.getElementById('audio-play');
const audioTrackLabel = document.getElementById('audio-track-label');

function scrollTrackLabel(idx, direction) {
    const newLabel = AUDIO_TRACKS[idx].label;
    if (!audioTrackLabel) return;
    if (direction === 'none') {
        audioTrackLabel.textContent = newLabel;
        return;
    }

    const outX = direction === 'next' ? '-100%' : '100%';
    const inX  = direction === 'next' ? '100%'  : '-100%';

    audioTrackLabel.style.transition = 'transform 0.22s ease';
    audioTrackLabel.style.transform  = `translateX(${outX})`;

    setTimeout(() => {
        audioTrackLabel.style.transition = 'none';
        audioTrackLabel.style.transform  = `translateX(${inX})`;
        audioTrackLabel.textContent = newLabel;
        audioTrackLabel.getBoundingClientRect(); // force reflow
        audioTrackLabel.style.transition = 'transform 0.22s ease';
        audioTrackLabel.style.transform  = 'translateX(0)';
    }, 220);
}

function setActiveTrack(idx, direction = 'none') {
    scrollTrackLabel(idx, direction);
    currentTrackIdx = idx;
}

// Cue a track (loads it ready-to-play but stays paused)
function cueTrack(idx, direction = 'none') {
    setActiveTrack(idx, direction);
    ytContainer.classList.add('visible');

    if (!ytReady || !ytPlayer) {
        pendingTrackIdx = idx;
        pendingAutoplay = false;
        return;
    }

    ytPlayer.cueVideoById(AUDIO_TRACKS[idx].id);
}

// Load and immediately play a track
function loadTrack(idx, direction = 'none') {
    setActiveTrack(idx, direction);
    ytContainer.classList.add('visible');

    if (!ytReady || !ytPlayer) {
        pendingTrackIdx = idx;
        pendingAutoplay = true;
        return;
    }

    ytPlayer.loadVideoById(AUDIO_TRACKS[idx].id);
}

// Called automatically by the YouTube IFrame API once the script loads
window.onYouTubeIframeAPIReady = function () {
    ytPlayer = new YT.Player('youtube-player', {
        height: '120',
        width: '200',
        playerVars: {
            controls: 0,
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3
        },
        events: {
            onReady(e) {
                ytReady = true;
                if (pendingTrackIdx !== null) {
                    if (pendingAutoplay) {
                        e.target.loadVideoById(AUDIO_TRACKS[pendingTrackIdx].id);
                    } else {
                        e.target.cueVideoById(AUDIO_TRACKS[pendingTrackIdx].id);
                    }
                    pendingTrackIdx = null;
                    pendingAutoplay = false;
                } else {
                    e.target.cueVideoById(AUDIO_TRACKS[currentTrackIdx].id);
                }
            },
            onStateChange(e) {
                if (e.data === YT.PlayerState.PLAYING) {
                    audioIsPlaying = true;
                    audioPlayBtn.textContent = '⏸';
                    audioPlayBtn.setAttribute('aria-label', 'Pause');
                } else if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) {
                    audioIsPlaying = false;
                    audioPlayBtn.textContent = '▶';
                    audioPlayBtn.setAttribute('aria-label', 'Play');
                }
                if (e.data === YT.PlayerState.ENDED) {
                    loadTrack((currentTrackIdx + 1) % AUDIO_TRACKS.length, 'next');
                }
            }
        }
    });
};

// Inject YouTube IFrame API script
(function () {
    const tag = document.createElement('script');
    tag.src   = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
}());

// Mark audio system as ready and cue the default track for the active theme (no autoplay)
window.audioSystemReady = true;
cueTrack(visualModes[initialMode].defaultTrack);

// Prev / Next → load and play with directional scroll
document.getElementById('audio-prev').addEventListener('click', () => {
    loadTrack((currentTrackIdx - 1 + AUDIO_TRACKS.length) % AUDIO_TRACKS.length, 'prev');
});

document.getElementById('audio-next').addEventListener('click', () => {
    loadTrack((currentTrackIdx + 1) % AUDIO_TRACKS.length, 'next');
});

// Play/Pause → read state directly from the player (never stale)
audioPlayBtn.addEventListener('click', () => {
    if (!ytPlayer || !ytReady) return;
    if (ytPlayer.getPlayerState() === YT.PlayerState.PLAYING) {
        ytPlayer.pauseVideo();
    } else {
        ytPlayer.playVideo();
    }
});

// Photo wrap tidy-up (home intro + About). Text wraps around the floated
// photo, but if a paragraph would start with only one or two lines beside the
// photo and then jump out to full width, it reads like a stray indent. In that
// case push the whole paragraph below the photo instead.
function tidyPhotoWrap(body) {
    const photo = body.querySelector('.profile-photo-wrap');
    const blocks = body.querySelectorAll('.section-content > p, .section-content > ul');
    blocks.forEach(b => { b.style.clear = ''; });
    if (!photo || getComputedStyle(photo).float === 'none') return;

    blocks.forEach(b => {
        const photoBottom = photo.getBoundingClientRect().bottom + parseFloat(getComputedStyle(photo).marginBottom);
        const rect = b.getBoundingClientRect();
        const besideHeight = photoBottom - rect.top;
        const lineHeight = parseFloat(getComputedStyle(b).lineHeight);
        const linesBeside = besideHeight / lineHeight;
        const runsPastPhoto = rect.bottom > photoBottom + 1;
        if (linesBeside > 0 && linesBeside < 2.5 && runsPastPhoto) {
            b.style.clear = 'left';
        }
    });
}

document.querySelectorAll('.home-body').forEach(body => {
    let lastWidth = -1;
    new ResizeObserver(entries => {
        const width = Math.round(entries[0].contentRect.width);
        if (width === lastWidth) return;
        lastWidth = width;
        tidyPhotoWrap(body);
    }).observe(body);
    if (document.fonts) document.fonts.ready.then(() => tidyPhotoWrap(body));
});

// HUD dock (short or narrow desktop screens): each button opens its module
// beside the dock, one at a time. Clicking elsewhere or pressing Escape
// closes it, and leaving dock mode resets it.
const dockButtons = document.querySelectorAll('.dock-btn');

function setDockPanel(name) {
    if (name) {
        rightHud.dataset.open = name;
    } else {
        delete rightHud.dataset.open;
    }
    dockButtons.forEach(btn => {
        btn.setAttribute('aria-expanded', String(btn.dataset.panel === name));
    });
}

dockButtons.forEach(btn => {
    btn.addEventListener('click', e => {
        e.stopPropagation();
        setDockPanel(rightHud.dataset.open === btn.dataset.panel ? null : btn.dataset.panel);
    });
});

document.addEventListener('click', e => {
    if (rightHud.dataset.open && !rightHud.contains(e.target)) setDockPanel(null);
});

document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && rightHud.dataset.open) setDockPanel(null);
});

window.matchMedia('(min-width: 769px) and (max-height: 599px), (min-width: 769px) and (max-width: 1099px)')
    .addEventListener('change', () => setDockPanel(null));


// Projects layout toggle: Masonry (two columns) or Rows (one column). One
// icon button shows the layout a click switches to. Masonry needs the grid
// to be at least 620px wide: two 300px columns plus the 20px gap, set by
// .project-card-grid in style.css. Narrower than that the cards fall into
// one column anyway, so the button greys out. The visitor's pick is
// remembered and comes back when the window widens.
(function () {
    const grid = document.querySelector('.project-card-grid');
    const button = document.querySelector('.layout-toggle-btn');
    if (!grid || !button) return;

    const MASONRY_MIN_WIDTH = 620;
    let preferred = localStorage.getItem('projectsLayout') === 'rows' ? 'rows' : 'masonry';
    let tooNarrow = false;

    function render() {
        const layout = tooNarrow ? 'rows' : preferred;
        const target = layout === 'rows' ? 'masonry' : 'rows';
        const label = tooNarrow
            ? 'Window too narrow for masonry view'
            : 'Switch to ' + target + ' view';
        grid.classList.toggle('is-rows', layout === 'rows');
        button.dataset.target = target;
        button.setAttribute('aria-disabled', String(tooNarrow));
        button.setAttribute('aria-label', label);
        button.title = label;
    }

    button.addEventListener('click', () => {
        if (tooNarrow) return;
        preferred = button.dataset.target;
        localStorage.setItem('projectsLayout', preferred);
        render();
    });

    new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (width === 0) return; // Projects section is hidden
        const narrow = width < MASONRY_MIN_WIDTH;
        if (narrow !== tooNarrow) {
            tooNarrow = narrow;
            render();
        }
    }).observe(grid);

    render();
})();

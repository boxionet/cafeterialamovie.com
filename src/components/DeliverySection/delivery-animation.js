// Cafetería La Movie — 3D delivery animation (Three.js + GSAP).
// Loaded lazily (dynamic import) only when the Delivery section nears
// the viewport. Story: rider walks out of the storefront with the bag,
// opens the delivery box by hand, loads it, rides past Dominican barrio
// houses, rings the doorbell, the girl comes out, hand-to-hand delivery,
// end card, loop.
import * as THREE from "three";
import gsap from "gsap";

const C = {
	red: 0xfe0500,
	darkRed: 0xbf1313,
	yellow: 0xfdcc00,
	orange: 0xd87f2a,
	green: 0x5f9b0a,
	black: 0x111114,
	cream: 0xf5efe6,
};

const mat = (color, opts = {}) =>
	new THREE.MeshLambertMaterial({ color, ...opts });

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
	const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
	m.position.set(x, y, z);
	return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 14) {
	const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
	m.position.set(x, y, z);
	return m;
}
function sph(r, color, x = 0, y = 0, z = 0) {
	const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(color));
	m.position.set(x, y, z);
	return m;
}

// Canvas texture helper — redraws once the logo image arrives.
function canvasTexture(w, h, draw, renderer) {
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d");
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
	tex.generateMipmaps = true;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.magFilter = THREE.LinearFilter;
	const render = (logo) => {
		draw(ctx, w, h, logo);
		tex.needsUpdate = true;
	};
	render(null);
	const img = new Image();
	img.onload = () => render(img);
	img.src = "/assets/logo.svg";
	return tex;
}

// ---------- stylized low-poly person ----------
function person({ shirt, pants, skin, hair = 0x1c1410, cap = null, dress = null }) {
	const g = new THREE.Group();
	const torso = dress
		? cyl(0.2, 0.42, 0.95, dress, 0, 1.05, 0)
		: box(0.48, 0.64, 0.27, shirt, 0, 1.27, 0);
	g.add(torso);
	if (!dress) g.add(box(0.46, 0.2, 0.26, pants, 0, 0.92, 0));
	const head = new THREE.Group();
	head.position.set(0, 1.62, 0);
	head.add(sph(0.21, skin, 0, 0.14, 0));
	const hairMesh = sph(0.22, hair, 0, 0.2, -0.03);
	hairMesh.scale.set(1, 0.82, 1);
	head.add(hairMesh);
	if (dress) {
		const back = box(0.34, 0.62, 0.1, hair, 0, -0.12, -0.16);
		head.add(back);
	}
	if (cap !== null) {
		head.add(cyl(0.23, 0.24, 0.13, cap, 0, 0.3, 0));
		head.add(box(0.3, 0.04, 0.26, cap, 0, 0.25, 0.26));
	}
	g.add(head);

	const limb = (x, y, upper, lower, upperColor, lowerColor, r = 0.075) => {
		const joint = new THREE.Group();
		joint.position.set(x, y, 0);
		joint.add(box(r * 2, upper, r * 2, upperColor, 0, -upper / 2, 0));
		const mid = new THREE.Group();
		mid.position.set(0, -upper, 0);
		mid.add(box(r * 1.7, lower, r * 1.7, lowerColor, 0, -lower / 2, 0));
		joint.add(mid);
		g.add(joint);
		return { joint, mid };
	};
	const armL = limb(-0.31, 1.52, 0.4, 0.38, shirt, skin);
	const armR = limb(0.31, 1.52, 0.4, 0.38, shirt, skin);
	armL.mid.add(sph(0.085, skin, 0, -0.42, 0));
	armR.mid.add(sph(0.085, skin, 0, -0.42, 0));
	const legColor = dress ? skin : pants;
	const legL = limb(-0.14, 0.95, 0.46, 0.44, legColor, legColor, 0.09);
	const legR = limb(0.14, 0.95, 0.46, 0.44, legColor, legColor, 0.09);
	legL.mid.add(box(0.15, 0.09, 0.3, 0x222222, 0, -0.46, 0.06));
	legR.mid.add(box(0.15, 0.09, 0.3, 0x222222, 0, -0.46, 0.06));
	return { g, head, armL, armR, legL, legR };
}
function seatPose(p) {
	for (const leg of [p.legL, p.legR]) {
		leg.joint.rotation.x = -Math.PI / 2;
		leg.mid.rotation.x = Math.PI / 2;
	}
	p.g.position.y = -0.42;
}
function walkSwing(p, t, amp = 0.55) {
	const s = Math.sin(t * 7) * amp;
	p.legL.joint.rotation.x = s;
	p.legR.joint.rotation.x = -s;
	p.legL.mid.rotation.x = Math.max(0, -s) * 0.8;
	p.legR.mid.rotation.x = Math.max(0, s) * 0.8;
}
function legsStill(p) {
	for (const leg of [p.legL, p.legR]) {
		leg.joint.rotation.x = 0;
		leg.mid.rotation.x = 0;
	}
}

// ---------- barrio house ----------
function house({ color, trim = 0xffffff, w = 4.6, sign = null, renderer }) {
	const g = new THREE.Group();
	const h = 2.9;
	g.add(box(w, h, 0.35, color, 0, h / 2, 0));
	// zinc roof
	const roof = box(w + 0.7, 0.1, 1.9, 0x9aa3ab, 0, h + 0.42, 0.25);
	roof.rotation.x = 0.32;
	g.add(roof);
	const roof2 = box(w + 0.7, 0.1, 1.4, 0x868e96, 0, h + 0.5, -0.55);
	roof2.rotation.x = -0.42;
	g.add(roof2);
	// tinaco
	g.add(cyl(0.34, 0.34, 0.62, 0x22262b, -w / 2 + 0.8, h + 0.85, -0.3));
	// galería: slab + columns
	g.add(box(w, 0.12, 1.25, trim, 0, h - 0.35, 0.8));
	for (const cx of [-w / 2 + 0.25, 0, w / 2 - 0.25])
		g.add(cyl(0.07, 0.07, h - 0.4, trim, cx, (h - 0.4) / 2, 1.32));
	g.add(box(w, 0.1, 1.35, 0xb9b0a0, 0, 0.05, 0.8));
	// door + barred windows (rejas)
	const door = box(0.85, 1.95, 0.08, 0x4a2f1d, w / 2 - 1.05, 0.98, 0.2);
	g.add(door);
	for (const wx of [-w / 2 + 0.95, -0.35]) {
		g.add(box(0.95, 1.05, 0.06, 0xffe9a8, wx, 1.75, 0.19, { emissive: 0x8a6a1a }));
		for (let i = -1; i <= 1; i++)
			g.add(box(0.045, 1.05, 0.04, 0x2b2b2b, wx + i * 0.3, 1.75, 0.24));
		g.add(box(1.02, 0.06, 0.05, trim, wx, 2.3, 0.22));
		g.add(box(1.02, 0.06, 0.05, trim, wx, 1.2, 0.22));
	}
	if (sign) {
		const tex = canvasTexture(512, 128, (ctx, cw, ch) => {
			ctx.fillStyle = "#fdcc00";
			ctx.fillRect(0, 0, cw, ch);
			ctx.fillStyle = "#141414";
			ctx.font = "900 64px Arial, sans-serif";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText(sign, cw / 2, ch / 2 + 2);
		}, renderer);
		const s = new THREE.Mesh(
			new THREE.PlaneGeometry(2.6, 0.65),
			new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
		);
		s.position.set(0, h - 0.05, 0.55);
		g.add(s);
	}
	// reja fence
	const fence = new THREE.Group();
	for (let x = -w / 2; x <= w / 2; x += 0.42)
		fence.add(box(0.04, 0.95, 0.04, 0x333333, x, 0.48, 0));
	fence.add(box(w, 0.05, 0.05, 0x333333, 0, 0.95, 0));
	fence.position.z = 2.15;
	g.add(fence);
	return { g, door };
}

function palm(x, z, s = 1) {
	const g = new THREE.Group();
	const trunk = cyl(0.09, 0.14, 3.4, 0x6b4a2f, 0, 1.7, 0);
	trunk.rotation.z = 0.1;
	g.add(trunk);
	for (let i = 0; i < 7; i++) {
		const frond = box(1.7, 0.05, 0.34, 0x2e7d32, 0.8, 0, 0);
		const pivot = new THREE.Group();
		pivot.position.set(0.32, 3.45, 0);
		pivot.rotation.y = (i / 7) * Math.PI * 2;
		pivot.rotation.z = -0.5;
		pivot.add(frond);
		g.add(pivot);
	}
	g.position.set(x, 0, z);
	g.scale.setScalar(s);
	return g;
}

export function initDeliveryAnimation(stage) {
	const poster = stage.querySelector("[data-delivery-poster]");
	const statusEl = stage.querySelector("[data-delivery-status]");
	const bubbleEl = stage.querySelector("[data-delivery-bubble]");
	const endcardEl = stage.querySelector("[data-delivery-endcard]");
	const replayBtn = stage.querySelector("[data-delivery-replay]");
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	stage.prepend(renderer.domElement);

	const scene = new THREE.Scene();
	scene.fog = new THREE.Fog(0x0d1230, 26, 46);
	const camera = new THREE.PerspectiveCamera(42, 1.6, 0.1, 100);
	camera.position.set(0.4, 2.9, 12.6);

	scene.add(new THREE.AmbientLight(0x8fa3ff, 0.85));
	const moonLight = new THREE.DirectionalLight(0xcdd8ff, 1.1);
	moonLight.position.set(-6, 10, 8);
	scene.add(moonLight);
	const warm = new THREE.PointLight(0xffb45e, 60, 18, 1.8);
	warm.position.set(0.5, 3.4, 1.5);
	scene.add(warm);

	// stars + moon
	{
		const n = 260;
		const pos = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) {
			pos[i * 3] = -14 + Math.random() * 62;
			pos[i * 3 + 1] = 5.5 + Math.random() * 7;
			pos[i * 3 + 2] = -13;
		}
		const geo = new THREE.BufferGeometry();
		geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
		scene.add(
			new THREE.Points(
				geo,
				new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, fog: false }),
			),
		);
		const moon = new THREE.Mesh(
			new THREE.CircleGeometry(0.85, 32),
			new THREE.MeshBasicMaterial({ color: 0xf7ead0, fog: false }),
		);
		moon.position.set(16, 8.6, -13);
		scene.add(moon);
	}

	// ground: sidewalk + street
	const ground = box(78, 0.1, 12, 0x23242e, 18, -0.06, 1.5);
	scene.add(ground);
	scene.add(box(78, 0.14, 3.4, 0x3a3b44, 18, 0, -0.6)); // sidewalk
	for (let x = -12; x < 50; x += 2.4)
		scene.add(box(1.2, 0.02, 0.16, 0xd8d2b8, x, 0.02, 3.1));

	// power poles + sagging lines
	for (let x = -8; x <= 44; x += 8.5) {
		scene.add(cyl(0.09, 0.11, 6.4, 0x4c3a28, x, 3.2, -2.9));
		scene.add(box(1.7, 0.09, 0.09, 0x4c3a28, x, 6.05, -2.9));
	}
	for (const ly of [6.05, 5.7]) {
		const pts = [];
		for (let x = -8; x <= 44; x += 0.85) {
			const seg = ((x + 8) % 8.5) / 8.5;
			pts.push(new THREE.Vector3(x, ly - Math.sin(seg * Math.PI) * 0.45, -2.9));
		}
		const line = new THREE.Line(
			new THREE.BufferGeometry().setFromPoints(pts),
			new THREE.LineBasicMaterial({ color: 0x0a0a12 }),
		);
		scene.add(line);
	}

	// ---------- storefront ----------
	const sf = new THREE.Group();
	sf.position.set(0, 0, -2.35);
	scene.add(sf);
	sf.add(box(12.4, 5.6, 0.4, 0x101013, 0, 2.8, 0)); // black facade
	// yellow banner with original logo + menu words
	const bannerTex = canvasTexture(2048, 384, (ctx, w, h, logo) => {
		ctx.fillStyle = "#fdcc00";
		ctx.fillRect(0, 0, w, h);
		ctx.fillStyle = "#141414";
		ctx.textAlign = "center";
		ctx.font = "900 62px Arial, sans-serif";
		ctx.fillText("TOSTADAS · SANDWICH · YAROA · TACOS", w / 2, 92);
		ctx.fillText("BURRITOS · BATIDAS · BEBIDAS · JUGOS NATURALES", w / 2, h - 48);
		if (logo) {
			const lh = h - 205;
			const lw = lh * (logo.width / logo.height || 1.2);
			ctx.drawImage(logo, w / 2 - lw / 2, 104, lw, lh);
		} else {
			ctx.font = "900 120px Arial, sans-serif";
			ctx.fillStyle = "#bf1313";
			ctx.fillText("LA MOVIE", w / 2, h / 2 + 44);
		}
	}, renderer);
	const banner = new THREE.Mesh(
		new THREE.PlaneGeometry(11.6, 2.15),
		new THREE.MeshBasicMaterial({ map: bannerTex, toneMapped: false }),
	);
	banner.position.set(0, 4.45, 0.23);
	sf.add(banner);
	// floodlights
	for (const fx of [-4.6, 4.6]) {
		sf.add(box(0.34, 0.22, 0.22, 0x2b2b2b, fx, 5.75, 0.35));
		sf.add(box(0.28, 0.16, 0.03, 0xfff2c4, fx, 5.72, 0.48, { emissive: 0xffdf8a }));
	}
	// AC unit
	sf.add(box(1.05, 0.8, 0.45, 0xb9bec6, -5.3, 3.1, 0.4));
	sf.add(cyl(0.27, 0.27, 0.05, 0x6d7278, -5.3, 3.1, 0.65)).children;
	sf.children[sf.children.length - 1].rotation.x = Math.PI / 2;
	// logo mural + LED strip
	const muralTex = canvasTexture(640, 640, (ctx, w, h, logo) => {
		ctx.fillStyle = "#16161c";
		ctx.fillRect(0, 0, w, h);
		if (logo) ctx.drawImage(logo, 60, 60, w - 120, h - 120);
	}, renderer);
	const mural = new THREE.Mesh(
		new THREE.PlaneGeometry(2.5, 2.5),
		new THREE.MeshBasicMaterial({ map: muralTex, toneMapped: false }),
	);
	mural.position.set(-3.9, 1.85, 0.23);
	sf.add(mural);
	sf.add(box(2.66, 0.07, 0.05, C.red, -3.9, 3.16, 0.26, { emissive: 0x7a0200 }));
	// sign
	const signTex = canvasTexture(1024, 128, (ctx, w, h) => {
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, w, h);
		ctx.fillStyle = "#141414";
		ctx.font = "900 40px Arial, sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("PARA LOS QUE SE LA JUEGAN TODOS LOS DÍAS", w / 2, h / 2 + 2);
	}, renderer);
	const sign = new THREE.Mesh(
		new THREE.PlaneGeometry(4.6, 0.5),
		new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }),
	);
	sign.position.set(0.15, 3.05, 0.23);
	sf.add(sign);
	// glass door, warm interior
	sf.add(box(1.5, 2.75, 0.1, 0x2b2b2b, 0.7, 1.38, 0.2));
	const doorGlass = box(1.28, 2.55, 0.06, 0xffc978, 0.7, 1.32, 0.26, {
		emissive: 0xa86a1e,
	});
	sf.add(doorGlass);
	sf.add(box(1.28, 0.5, 0.04, 0x3f7a2e, 0.7, 0.3, 0.3)); // green floor hint
	// food collage panel
	const collageTex = canvasTexture(640, 800, (ctx, w, h) => {
		const cols = ["#d87f2a", "#bf1313", "#5f9b0a", "#fdcc00", "#8a4b16", "#e20a0a"];
		for (let r = 0; r < 3; r++)
			for (let c = 0; c < 2; c++) {
				ctx.fillStyle = cols[r * 2 + c];
				ctx.fillRect(c * w / 2 + 8, r * h / 3 + 8, w / 2 - 16, h / 3 - 16);
				ctx.fillStyle = "#141414";
				ctx.beginPath();
				ctx.arc(c * w / 2 + w / 4, r * h / 3 + h / 6, 78, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = "#f5efe6";
				ctx.beginPath();
				ctx.arc(c * w / 2 + w / 4, r * h / 3 + h / 6, 56, 0, Math.PI * 2);
				ctx.fill();
			}
	}, renderer);
	const collage = new THREE.Mesh(
		new THREE.PlaneGeometry(2.1, 2.65),
		new THREE.MeshBasicMaterial({ map: collageTex, toneMapped: false }),
	);
	collage.position.set(3.9, 1.8, 0.23);
	sf.add(collage);

	// outdoor furniture + diners
	const tableSet = (x, z) => {
		const g = new THREE.Group();
		g.add(cyl(0.62, 0.62, 0.07, 0xf2f2f2, 0, 0.78, 0));
		g.add(cyl(0.06, 0.06, 0.78, 0x888888, 0, 0.39, 0));
		for (const px of [-0.3, 0.3]) {
			g.add(cyl(0.2, 0.16, 0.05, 0xffffff, px, 0.84, 0));
			g.add(sph(0.13, 0xd87f2a, px, 0.9, 0));
			g.add(cyl(0.07, 0.06, 0.18, C.red, px * 0.4, 0.9, 0.32));
		}
		g.position.set(x, 0, z);
		scene.add(g);
		return g;
	};
	const chair = (x, z, ry) => {
		const g = new THREE.Group();
		g.add(box(0.52, 0.07, 0.5, 0xe8e8e8, 0, 0.48, 0));
		g.add(box(0.52, 0.62, 0.07, 0xe8e8e8, 0, 0.82, -0.24));
		for (const [lx, lz] of [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]])
			g.add(box(0.06, 0.48, 0.06, 0xcccccc, lx, 0.24, lz));
		g.position.set(x, 0, z);
		g.rotation.y = ry;
		scene.add(g);
		return g;
	};
	tableSet(-4.1, 0.15);
	chair(-4.95, 0.15, Math.PI / 2);
	chair(-3.25, 0.15, -Math.PI / 2);
	const dinerA = person({ shirt: 0x5f9b0a, pants: 0x2b3a55, skin: 0x8a5a3b });
	dinerA.g.position.set(-4.95, 0, 0.15);
	dinerA.g.rotation.y = Math.PI / 2;
	seatPose(dinerA);
	scene.add(dinerA.g);
	const dinerB = person({ shirt: 0xf2f2f2, pants: 0x333333, skin: 0xc68863, hair: 0x0d0d0d });
	dinerB.g.position.set(-3.25, 0, 0.15);
	dinerB.g.rotation.y = -Math.PI / 2;
	seatPose(dinerB);
	scene.add(dinerB.g);
	// third person by the palm, drink + phone
	scene.add(palm(5.3, -0.7, 0.92));
	chair(4.55, 0.35, -0.5);
	const phoneGuy = person({ shirt: 0x2b5ea7, pants: 0x222222, skin: 0x6e452a, cap: C.red });
	phoneGuy.g.position.set(4.55, 0, 0.35);
	phoneGuy.g.rotation.y = -0.5;
	seatPose(phoneGuy);
	phoneGuy.legR.joint.rotation.z = 0.5;
	phoneGuy.head.rotation.x = 0.42;
	phoneGuy.armL.joint.rotation.x = -0.75;
	phoneGuy.armR.joint.rotation.x = -0.75;
	phoneGuy.armL.mid.rotation.x = -0.85;
	phoneGuy.armR.mid.rotation.x = -0.85;
	phoneGuy.armR.mid.add(box(0.16, 0.3, 0.03, 0x111111, 0, -0.5, 0.05));
	scene.add(phoneGuy.g);
	const sideTable = cyl(0.3, 0.3, 0.06, 0xf2f2f2, 5.15, 0.62, 0.5);
	scene.add(sideTable);
	scene.add(cyl(0.05, 0.05, 0.62, 0x888888, 5.15, 0.31, 0.5));
	scene.add(cyl(0.07, 0.06, 0.2, C.yellow, 5.15, 0.75, 0.5));

	// ---------- barrio houses + hero house ----------
	const houseCols = [0xf2a7b8, 0x9fd4c5, 0xf6e3a1, 0xa8c6e8, 0xf4c48d];
	houseCols.forEach((col, i) => {
		const hx = 10.5 + i * 5.4;
		const { g } = house({
			color: col,
			renderer,
			sign: i === 2 ? "COLMADO" : null,
		});
		g.position.set(hx, 0, -2.35);
		scene.add(g);
		if (i % 2 === 0) scene.add(palm(hx + 2.9, -0.9, 0.85));
	});
	const HERO_X = 39;
	const hero = house({ color: 0xf7c948, trim: 0xffffff, w: 6, renderer });
	hero.g.position.set(HERO_X, 0, -2.35);
	scene.add(hero.g);
	scene.add(palm(HERO_X - 4.1, -0.8, 1));
	// hero door pivot (swings open) + warm light spill
	const heroDoorPivot = new THREE.Group();
	heroDoorPivot.position.set(HERO_X + 1.55, 0, -2.12);
	const heroDoor = box(0.9, 2.0, 0.08, 0x5a3620, 0.45, 1.0, 0);
	heroDoorPivot.add(heroDoor);
	scene.add(heroDoorPivot);
	hero.door.visible = false;
	const spill = box(0.95, 2.0, 0.04, 0xffd9a0, HERO_X + 2.0, 1.0, -2.16, {
		emissive: 0xb57e2e,
	});
	spill.visible = false;
	scene.add(spill);
	// doorbell button
	scene.add(box(0.14, 0.2, 0.06, 0x222222, HERO_X + 1.32, 1.35, -2.08));
	scene.add(sph(0.045, C.yellow, HERO_X + 1.32, 1.35, -2.03));
	// gate in the reja
	const gatePivot = new THREE.Group();
	gatePivot.position.set(HERO_X + 0.9, 0, -0.2);
	for (let i = 0; i < 4; i++)
		gatePivot.add(box(0.04, 0.95, 0.04, 0x333333, 0.2 + i * 0.36, 0.48, 0));
	gatePivot.add(box(1.45, 0.05, 0.05, 0x333333, 0.72, 0.95, 0));
	scene.add(gatePivot);

	// ---------- motorcycle + delivery box ----------
	const ride = new THREE.Group();
	scene.add(ride);
	const bike = new THREE.Group();
	ride.add(bike);
	const wheelGeo = new THREE.TorusGeometry(0.34, 0.09, 10, 22);
	const wheelF = new THREE.Mesh(wheelGeo, mat(0x181818));
	wheelF.position.set(0.78, 0.36, 0);
	const wheelR = wheelF.clone();
	wheelR.position.x = -0.72;
	bike.add(wheelF, wheelR);
	for (const wx of [0.78, -0.72]) {
		const hub = cyl(0.13, 0.13, 0.1, 0xb9bec6, wx, 0.36, 0);
		hub.rotation.x = Math.PI / 2;
		bike.add(hub);
	}
	const body = box(1.15, 0.34, 0.34, C.red, 0.05, 0.62, 0);
	body.rotation.z = 0.06;
	bike.add(body);
	bike.add(box(0.62, 0.16, 0.36, 0x1c1c1c, -0.28, 0.86, 0)); // seat
	const tank = sph(0.3, C.darkRed, 0.38, 0.82, 0);
	tank.scale.set(1.25, 0.75, 0.8);
	bike.add(tank);
	const fork = cyl(0.045, 0.045, 0.95, 0xb9bec6, 0.72, 0.78, 0);
	fork.rotation.z = 0.42;
	bike.add(fork);
	const bars = cyl(0.035, 0.035, 0.72, 0x333333, 0.52, 1.18, 0);
	bars.rotation.x = Math.PI / 2;
	bike.add(bars);
	bike.add(sph(0.11, 0xfff2c4, 0.82, 1.02, 0)); // headlight
	bike.add(cyl(0.07, 0.09, 0.55, 0x8b9096, -0.35, 0.34, 0.2)).children;
	bike.children[bike.children.length - 1].rotation.z = Math.PI / 2 - 0.12;
	const kickstand = cyl(0.03, 0.03, 0.55, 0x555555, -0.15, 0.26, 0.24);
	kickstand.rotation.x = 0.5;
	bike.add(kickstand);
	// black delivery box, regular text label (crisp canvas texture)
	const labelTex = canvasTexture(1024, 860, (ctx, w, h) => {
		ctx.fillStyle = "#0c0c0e";
		ctx.fillRect(0, 0, w, h);
		ctx.strokeStyle = "#fdcc00";
		ctx.lineWidth = 14;
		ctx.strokeRect(36, 36, w - 72, h - 72);
		ctx.textAlign = "center";
		ctx.fillStyle = "#ffffff";
		ctx.font = "700 132px Georgia, serif";
		ctx.fillText("Cafetería", w / 2, 245);
		ctx.font = "900 182px Arial, sans-serif";
		const laW = ctx.measureText("LA ").width;
		const movW = ctx.measureText("MOVIE").width;
		const startX = w / 2 - (laW + movW) / 2;
		ctx.textAlign = "left";
		ctx.fillStyle = "#fdcc00";
		ctx.fillText("LA ", startX, 520);
		ctx.fillStyle = "#fe0500";
		ctx.fillText("MOVIE", startX + laW, 520);
		ctx.textAlign = "center";
		ctx.fillStyle = "#ffffff";
		ctx.font = "700 80px Arial, sans-serif";
		ctx.fillText("D E L I V E R Y", w / 2, 725);
	}, renderer);
	const labelMat = new THREE.MeshBasicMaterial({ map: labelTex, toneMapped: false });
	const boxSide = mat(0x0c0c0e);
	const delBox = new THREE.Mesh(
		new THREE.BoxGeometry(0.98, 0.82, 0.88),
		[boxSide, labelMat, boxSide, boxSide, labelMat, labelMat],
	);
	delBox.position.set(-0.95, 1.28, 0);
	bike.add(delBox);
	const lidPivot = new THREE.Group();
	lidPivot.position.set(-1.44, 1.7, 0);
	const lid = box(1.02, 0.09, 0.92, 0x16161a, 0.51, 0.045, 0);
	lidPivot.add(lid);
	bike.add(lidPivot);

	// takeout bag (in hand) + bag inside box
	const bagTex = canvasTexture(512, 512, (ctx, w, h, logo) => {
		ctx.fillStyle = "#f7f1e3";
		ctx.fillRect(0, 0, w, h);
		if (logo) ctx.drawImage(logo, 56, 90, w - 112, (w - 112) * 0.83);
	}, renderer);
	const makeBag = () => {
		const b = new THREE.Group();
		const bodyM = new THREE.Mesh(
			new THREE.CylinderGeometry(0.2, 0.26, 0.52, 4),
			mat(0xf7f1e3),
		);
		bodyM.rotation.y = Math.PI / 4;
		b.add(bodyM);
		const face = new THREE.Mesh(
			new THREE.PlaneGeometry(0.34, 0.34),
			new THREE.MeshBasicMaterial({ map: bagTex, toneMapped: false }),
		);
		face.position.set(0, 0, 0.2);
		b.add(face);
		b.add(box(0.3, 0.09, 0.3, 0xe8dcc2, 0, 0.29, 0));
		return b;
	};
	const bag = makeBag();
	const steam = [];
	for (let i = 0; i < 6; i++) {
		const s = sph(0.055, 0xffffff, 0, 0.45, 0);
		s.material = new THREE.MeshBasicMaterial({
			color: 0xffffff,
			transparent: true,
			opacity: 0.5,
		});
		steam.push(s);
		bag.add(s);
	}
	const bagInBox = makeBag();
	bagInBox.position.set(-0.95, 1.32, 0);
	bagInBox.visible = false;
	bike.add(bagInBox);

	// ---------- people ----------
	const rider = person({ shirt: C.red, pants: 0x23232b, skin: 0x9c6642, cap: 0x141414 });
	scene.add(rider.g);
	const girl = person({ shirt: 0xf2a7b8, pants: 0xf2a7b8, skin: 0xb57a52, dress: 0xe85d8a, hair: 0x140d08 });
	girl.g.position.set(HERO_X + 2.0, 0, -2.5);
	girl.g.visible = false;
	scene.add(girl.g);

	// ---------- HTML overlay helpers ----------
	const showStatus = (text) => {
		statusEl.textContent = text;
		gsap.to(statusEl, { opacity: 1, y: 0, xPercent: -50, duration: 0.35, overwrite: true });
	};
	const hideStatus = () =>
		gsap.to(statusEl, { opacity: 0, y: 8, xPercent: -50, duration: 0.3, overwrite: true });
	const showBubble = (html, left) => {
		bubbleEl.innerHTML = html;
		if (left) {
			bubbleEl.style.right = "auto";
			bubbleEl.style.left = left;
		}
		gsap.to(bubbleEl, { opacity: 1, scale: 1, rotate: -2, duration: 0.4, ease: "back.out(2)", overwrite: true });
	};
	const hideBubble = () =>
		gsap.to(bubbleEl, { opacity: 0, scale: 0.7, duration: 0.25, overwrite: true });

	// ---------- state / render loop ----------
	const state = { walking: null, riding: false, visible: true, raf: 0 };
	const clock = new THREE.Clock();
	function frame() {
		state.raf = requestAnimationFrame(frame);
		const t = clock.getElapsedTime();
		// diners eating loop
		for (const [d, ph] of [[dinerA, 0], [dinerB, 2.1]]) {
			const bite = Math.max(0, Math.sin(t * 1.5 + ph));
			d.armR.joint.rotation.x = -0.55 - bite * 0.35;
			d.armR.mid.rotation.x = -0.5 - bite * 1.15;
			d.armL.joint.rotation.x = -0.5 + Math.sin(t * 2.2 + ph) * 0.16;
			d.armL.mid.rotation.x = -0.7 + Math.cos(t * 2.2 + ph) * 0.25;
			d.head.rotation.x = bite * 0.16;
			d.head.rotation.y = Math.sin(t * 0.9 + ph) * 0.18;
		}
		phoneGuy.g.position.y = -0.42 + Math.sin(t * 1.8) * 0.012;
		if (state.walking) {
			walkSwing(state.walking, t);
			state.walking.g.position.y = Math.abs(Math.sin(t * 7)) * 0.045;
		}
		if (state.riding) {
			wheelF.rotation.z -= 0.32;
			wheelR.rotation.z -= 0.32;
			bike.position.y = Math.sin(t * 26) * 0.012;
		}
		steam.forEach((s, i) => {
			const p = (t * 0.55 + i / steam.length) % 1;
			s.position.set(Math.sin((p + i) * 6) * 0.07, 0.42 + p * 0.5, 0);
			s.scale.setScalar(0.6 + p * 1.5);
			s.material.opacity = 0.5 * (1 - p);
		});
		camera.lookAt(camera.position.x + 0.2, 1.85, 0);
		renderer.render(scene, camera);
	}

	// ---------- timeline ----------
	const BIKE_START = 2.45;
	const BIKE_STOP = HERO_X - 5.1;
	const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.6, paused: true });
	const arm = (p, side, jx, mx, dur, pos, ease = "sine.inOut") => {
		tl.to(p[side].joint.rotation, { x: jx, duration: dur, ease }, pos);
		tl.to(p[side].mid.rotation, { x: mx, duration: dur, ease }, pos);
	};
	const walkTo = (p, x, z, ry, dur, pos) => {
		tl.call(() => { state.walking = p; }, null, pos);
		tl.to(p.g.position, { x, z, duration: dur, ease: "sine.inOut" }, pos);
		tl.to(p.g.rotation, { y: ry, duration: Math.min(0.4, dur), ease: "sine.inOut" }, pos);
		tl.call(() => { state.walking = null; legsStill(p); p.g.position.y = 0; }, null, pos + dur);
	};
	const lidOpen = (pos) => {
		// hand reaches, grips, flips lid open — hand follows the lid arc
		arm(rider, "armL", -1.15, -0.25, 0.45, pos);
		tl.to(lidPivot.rotation, { z: 1.82, duration: 1.05, ease: "back.out(1.1)" }, pos + 0.45);
		arm(rider, "armL", -2.25, -0.1, 1.05, pos + 0.45, "sine.out");
	};
	const lidClose = (pos) => {
		tl.to(lidPivot.rotation, { z: 0, duration: 0.95, ease: "sine.inOut" }, pos);
		arm(rider, "armL", -1.05, -0.2, 0.95, pos, "sine.inOut");
		// light pat + linger
		arm(rider, "armL", -0.92, -0.32, 0.16, pos + 0.98, "sine.out");
		arm(rider, "armL", -0.25, -0.35, 0.5, pos + 1.2);
	};

	function reset() {
		ride.position.set(BIKE_START, 0, 1.35);
		bike.rotation.z = 0.045;
		bike.position.y = 0;
		lidPivot.rotation.z = 0;
		bagInBox.visible = false;
		bag.visible = true;
		rider.g.position.set(0.7, 0, -1.85);
		rider.g.rotation.set(0, 0.25, 0);
		legsStill(rider);
		rider.armR.joint.rotation.set(-0.55, 0, 0);
		rider.armR.mid.rotation.set(-0.95, 0, 0);
		rider.armL.joint.rotation.set(-0.15, 0, 0.12);
		rider.armL.mid.rotation.set(-0.3, 0, 0);
		// bag hangs from the rider's right hand
		rider.armR.mid.add(bag);
		bag.position.set(0, -0.72, 0.05);
		bag.rotation.set(0, 0, 0);
		girl.g.visible = false;
		girl.g.position.set(HERO_X + 2.0, 0, -2.5);
		girl.g.rotation.y = 0;
		legsStill(girl);
		heroDoorPivot.rotation.y = 0;
		gatePivot.rotation.y = 0;
		spill.visible = false;
		camera.position.set(0.4, 2.9, 12.6);
		gsap.set(endcardEl, { opacity: 0 });
		gsap.set(statusEl, { opacity: 0, xPercent: -50, y: 8 });
		gsap.set(bubbleEl, { opacity: 0 });
		state.riding = false;
		state.walking = null;
	}

	// 1) walk out of the storefront carrying the bag
	tl.call(reset, null, 0);
	tl.to({}, { duration: 0.7 });
	walkTo(rider, 0.45, 2.0, Math.PI / 2, 1.9, 0.7);
	// 2) open box by hand, lower bag in, close with a pat
	lidOpen(2.7);
	arm(rider, "armR", -1.5, -0.35, 0.8, 4.15);
	tl.call(() => { bag.visible = false; bagInBox.visible = true; bagInBox.position.y = 1.85; }, null, 4.95);
	tl.to(bagInBox.position, { y: 1.3, duration: 0.55, ease: "sine.inOut" }, 4.95);
	arm(rider, "armR", -0.3, -0.4, 0.5, 5.15);
	lidClose(5.6);
	// 3) mount, rev, take off
	walkTo(rider, BIKE_START - 0.15, 1.95, Math.PI / 2, 0.8, 7.0);
	tl.call(() => {
		seatPose(rider);
		rider.g.position.set(BIKE_START - 0.2, 0.62, 1.35);
		rider.g.rotation.y = Math.PI / 2;
		bike.rotation.z = 0;
	}, null, 7.85);
	arm(rider, "armL", -0.95, -0.25, 0.4, 7.9);
	arm(rider, "armR", -0.95, -0.25, 0.4, 7.9);
	tl.to(bike.position, { y: 0.03, duration: 0.07, yoyo: true, repeat: 5 }, 8.3);
	tl.call(() => { showStatus("¡A repartir!"); state.riding = true; }, null, 8.75);
	tl.to(ride.position, { x: BIKE_STOP, duration: 6.4, ease: "sine.inOut" }, 8.75);
	tl.to(rider.g.position, { x: BIKE_STOP - 0.2, duration: 6.4, ease: "sine.inOut" }, 8.75);
	tl.to(camera.position, { x: BIKE_STOP - 1.6, duration: 6.4, ease: "sine.inOut" }, 8.75);
	tl.call(hideStatus, null, 11.6);
	// 4) stop, dismount, open box by hand, take package out
	tl.call(() => { state.riding = false; bike.rotation.z = 0.045; }, null, 15.2);
	tl.call(() => {
		legsStill(rider);
		rider.g.position.set(BIKE_STOP - 0.2, 0, 1.95);
		rider.g.rotation.y = Math.PI;
	}, null, 15.45);
	walkTo(rider, BIKE_STOP - 2.05, 2.0, Math.PI / 2, 0.9, 15.5);
	lidOpen(16.5);
	arm(rider, "armR", -1.55, -0.3, 0.7, 17.9);
	tl.call(() => { bagInBox.visible = false; bag.visible = true; }, null, 18.6);
	arm(rider, "armR", -0.6, -0.95, 0.7, 18.6);
	lidClose(19.35);
	// 5) through the gate, ring the bell, girl comes out
	tl.call(() => showStatus("Entregando tu pedido…"), null, 20.6);
	tl.to(camera.position, { x: HERO_X - 3.1, duration: 2.4, ease: "sine.inOut" }, 20.7);
	walkTo(rider, HERO_X + 0.75, 0.35, 0.5, 1.7, 20.7);
	tl.to(gatePivot.rotation, { y: -1.15, duration: 0.7, ease: "sine.inOut" }, 21.7);
	walkTo(rider, HERO_X + 1.05, -1.05, 0.35, 1.1, 22.45);
	// press the doorbell twice
	arm(rider, "armL", -1.35, -0.1, 0.45, 23.6);
	tl.call(() => showBubble("🔔 ¡Ding dong!"), null, 24.05);
	arm(rider, "armL", -1.15, -0.3, 0.22, 24.15, "sine.out");
	arm(rider, "armL", -1.35, -0.1, 0.22, 24.4, "sine.in");
	tl.call(() => showBubble("🔔 ¡Ding dong!"), null, 24.62);
	arm(rider, "armL", -0.3, -0.4, 0.55, 24.85);
	tl.call(hideBubble, null, 25.7);
	// door opens, girl walks out
	tl.call(() => { spill.visible = true; girl.g.visible = true; }, null, 25.35);
	tl.to(heroDoorPivot.rotation, { y: -1.85, duration: 0.9, ease: "sine.inOut" }, 25.35);
	walkTo(girl, HERO_X + 1.85, -0.75, -0.45, 1.5, 25.6);
	// 6) hand-to-hand handover
	arm(rider, "armR", -1.25, -0.15, 0.6, 27.2);
	arm(girl, "armL", -1.2, -0.2, 0.6, 27.25);
	arm(girl, "armR", -1.2, -0.2, 0.6, 27.25);
	tl.call(() => {
		girl.armR.mid.add(bag);
		bag.position.set(0, -0.72, 0.08);
		bag.rotation.set(0, 0, 0);
		showBubble("¡Buen provecho!");
		showStatus("¡Pedido entregado!");
	}, null, 27.9);
	arm(rider, "armR", -0.25, -0.35, 0.6, 28.1);
	arm(girl, "armL", -0.55, -0.9, 0.6, 28.15);
	arm(girl, "armR", -0.55, -0.9, 0.6, 28.15);
	tl.to(girl.g.rotation, { y: 0.5, duration: 0.6 }, 28.3);
	tl.call(hideBubble, null, 29.6);
	tl.call(hideStatus, null, 29.9);
	// 7) remount and ride away, end card
	walkTo(rider, BIKE_STOP - 0.2, 1.95, -Math.PI / 2, 1.9, 29.7);
	tl.call(() => {
		seatPose(rider);
		rider.g.position.set(BIKE_STOP - 0.2, 0.62, 1.35);
		rider.g.rotation.y = Math.PI / 2;
		bike.rotation.z = 0;
		state.riding = true;
	}, null, 31.65);
	arm(rider, "armL", -0.95, -0.25, 0.35, 31.7);
	arm(rider, "armR", -0.95, -0.25, 0.35, 31.7);
	tl.to(ride.position, { x: BIKE_STOP + 13, duration: 2.6, ease: "sine.in" }, 32.1);
	tl.to(rider.g.position, { x: BIKE_STOP + 12.8, duration: 2.6, ease: "sine.in" }, 32.1);
	tl.to(endcardEl, { opacity: 1, duration: 0.9, ease: "sine.inOut" }, 33.4);
	tl.to({}, { duration: 3.4 }, 34.3);
	tl.to(endcardEl, { opacity: 0, duration: 0.6 }, 37.7);
	tl.call(() => { state.riding = false; }, null, 38.3);

	// ---------- sizing / visibility / controls ----------
	function resize() {
		const w = stage.clientWidth;
		const h = stage.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.fov = camera.aspect < 1.15 ? 46 : 42;
		camera.updateProjectionMatrix();
	}
	resize();
	new ResizeObserver(resize).observe(stage);

	reset();
	if (poster) poster.style.display = "none";
	frame();

	if (reduced) {
		// static end state, no motion
		gsap.set(endcardEl, { opacity: 1 });
		cancelAnimationFrame(state.raf);
		renderer.render(scene, camera);
		replayBtn.style.display = "none";
		return;
	}

	tl.play(0);
	const io = new IntersectionObserver(
		(entries) => {
			const vis = entries.some((e) => e.isIntersecting);
			state.visible = vis;
			if (vis && !document.hidden) {
				tl.play();
				if (!state.raf) frame();
			} else {
				tl.pause();
				cancelAnimationFrame(state.raf);
				state.raf = 0;
			}
		},
		{ threshold: 0.12 },
	);
	io.observe(stage);
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) tl.pause();
		else if (state.visible) tl.play();
	});
	replayBtn.addEventListener("click", () => tl.restart());

	// small hook for verification tooling
	window.__laMovieDelivery = { timeline: tl, seek: (t) => tl.time(t, false) };
}

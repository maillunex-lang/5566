import { i as __toESM } from "../_runtime.mjs";
import { G as require_jsx_runtime, K as require_react } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as Sword, c as Crown, i as Target, l as Coins, n as Volume2, o as Skull, s as Flame, t as VolumeX } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-BCRgBBEc.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
var CLASSES = [
	{
		id: "blade",
		name: "Пепельный клинок",
		role: "Воин",
		blurb: "Рубит в упор. Вихрь, рывок и раскол земли.",
		range: "Ближний бой",
		hp: 150,
		mp: 72,
		speed: 6.15,
		skills: [
			{
				name: "Вихрь",
				key: "Q",
				cd: 6.5,
				cost: 16,
				blurb: "Круговой удар"
			},
			{
				name: "Рывок",
				key: "E",
				cd: 7,
				cost: 12,
				blurb: "Выпад сквозь строй"
			},
			{
				name: "Раскол",
				key: "R",
				cd: 11,
				cost: 26,
				blurb: "Удар по земле"
			}
		]
	},
	{
		id: "bow",
		name: "Ночная тетива",
		role: "Следопыт",
		blurb: "Держит дистанцию. Залп, пронзание и ливень стрел.",
		range: "Дальний бой",
		hp: 112,
		mp: 84,
		speed: 6.55,
		skills: [
			{
				name: "Залп",
				key: "Q",
				cd: 5.5,
				cost: 14,
				blurb: "Три стрелы веером"
			},
			{
				name: "Пронзание",
				key: "E",
				cd: 7.5,
				cost: 18,
				blurb: "Сквозная стрела"
			},
			{
				name: "Ливень",
				key: "R",
				cd: 12,
				cost: 28,
				blurb: "Дождь по области"
			}
		]
	},
	{
		id: "veil",
		name: "Вуаль огня",
		role: "Чародей",
		blurb: "Жжёт издалека. Снаряд, вспышка и метеор.",
		range: "Магия",
		hp: 96,
		mp: 120,
		speed: 6.05,
		skills: [
			{
				name: "Жар",
				key: "Q",
				cd: 4.5,
				cost: 12,
				blurb: "Самонаводящийся шар"
			},
			{
				name: "Вспышка",
				key: "E",
				cd: 8,
				cost: 22,
				blurb: "Огненное кольцо"
			},
			{
				name: "Метеор",
				key: "R",
				cd: 13,
				cost: 36,
				blurb: "Падает на цель"
			}
		]
	}
];
function classById(id) {
	return CLASSES.find((c) => c.id === id) ?? CLASSES[0];
}
var INITIAL_HUD = {
	screen: "title",
	ready: false,
	classId: "blade",
	hp: 150,
	hpMax: 150,
	mp: 72,
	mpMax: 72,
	stamina: 100,
	staminaMax: 100,
	level: 1,
	xp: 0,
	xpNext: 46,
	gold: 0,
	kills: 0,
	night: 1,
	time: 0,
	potions: 2,
	potionCd: 0,
	skills: [
		{
			cd: 0,
			max: 6.5
		},
		{
			cd: 0,
			max: 7
		},
		{
			cd: 0,
			max: 11
		}
	],
	toast: "",
	combo: 0,
	objective: "Зачистите руины",
	bestNight: 0,
	shakeOn: true,
	muted: false,
	bossUp: false
};
var state = INITIAL_HUD;
var listeners = /* @__PURE__ */ new Set();
function getHud() {
	return state;
}
function getServerHud() {
	return INITIAL_HUD;
}
function subscribeHud(listener) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
function patchHud(partial) {
	state = {
		...state,
		...partial
	};
	for (const listener of listeners) listener();
}
var api = null;
function setGameApi(next) {
	api = next;
}
function gameApi() {
	return api;
}
function clock(seconds) {
	const s = Math.max(0, Math.floor(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function Stick({ onChange }) {
	const base = (0, import_react.useRef)(null);
	const pid = (0, import_react.useRef)(null);
	const [knob, setKnob] = (0, import_react.useState)({
		x: 0,
		y: 0
	});
	function fromEvent(e) {
		const el = base.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const dx = e.clientX - (rect.left + rect.width / 2);
		const dy = e.clientY - (rect.top + rect.height / 2);
		const max = rect.width * .36;
		const len = Math.hypot(dx, dy) || 1;
		const clamped = Math.min(1, len / max);
		const nx = dx / len * clamped;
		const ny = dy / len * clamped;
		setKnob({
			x: nx * max,
			y: ny * max
		});
		onChange(nx, -ny);
	}
	function release(e) {
		if (pid.current !== e.pointerId) return;
		pid.current = null;
		setKnob({
			x: 0,
			y: 0
		});
		onChange(0, 0);
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		ref: base,
		className: "stick touch-only",
		"aria-label": "Движение",
		onPointerDown: (e) => {
			pid.current = e.pointerId;
			e.currentTarget.setPointerCapture(e.pointerId);
			e.preventDefault();
			fromEvent(e);
		},
		onPointerMove: (e) => {
			if (pid.current !== e.pointerId) return;
			fromEvent(e);
		},
		onPointerUp: release,
		onPointerCancel: release,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "knob",
			style: { transform: `translate(${knob.x}px, ${knob.y}px)` }
		})
	});
}
function GameView() {
	const canvasRef = (0, import_react.useRef)(null);
	const fxRef = (0, import_react.useRef)(null);
	const miniRef = (0, import_react.useRef)(null);
	const vigRef = (0, import_react.useRef)(null);
	const hud = (0, import_react.useSyncExternalStore)(subscribeHud, getHud, getServerHud);
	const [selected, setSelected] = (0, import_react.useState)("blade");
	const [bootError, setBootError] = (0, import_react.useState)(null);
	const kit = classById(hud.screen === "title" ? selected : hud.classId);
	const low = hud.hpMax > 0 && hud.hp / hud.hpMax < .3;
	(0, import_react.useEffect)(() => {
		const canvas = canvasRef.current;
		const fx = fxRef.current;
		const mini = miniRef.current;
		const vignette = vigRef.current;
		if (!canvas || !fx || !mini || !vignette) return;
		let cancelled = false;
		let dispose = () => {};
		import("./createGame-f5Nlo7Ri.mjs").then((mod) => {
			if (cancelled) return;
			dispose = mod.startGame({
				canvas,
				fx,
				mini,
				vignette
			});
		}).catch((err) => {
			if (cancelled) return;
			const message = err instanceof Error ? err.message : "Не удалось запустить 3D";
			setBootError(message);
		});
		return () => {
			cancelled = true;
			dispose();
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!hud.ready) return;
		gameApi()?.preview(selected);
	}, [hud.ready, selected]);
	const playing = hud.screen === "play" || hud.screen === "pause";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "game-shell",
		"data-game-ready": hud.ready ? "1" : "0",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
				ref: canvasRef,
				className: "game-canvas",
				"aria-label": "Поле боя"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "shade" }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: vigRef,
				className: "vignette"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: fxRef,
				className: "fx-layer"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
				ref: miniRef,
				width: 192,
				height: 192,
				className: playing ? "mini" : "mini mini-hide",
				"aria-hidden": "true"
			}),
			hud.toast && playing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "toast ornate",
				children: hud.toast
			}) : null,
			playing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "hud",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hud-top",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: `plate ornate ${low ? "low" : ""}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "kicker",
									children: [
										kit.role,
										" · ур. ",
										hud.level,
										" · ночь ",
										hud.night
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-display text-xl leading-none",
									children: kit.name
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "obj mobile-obj text-sm text-gold-2",
									children: hud.objective
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "meter",
									"aria-label": "Здоровье",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hp",
										style: { width: `${hud.hp / hud.hpMax * 100}%` }
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "meter",
									"aria-label": "Мана",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "mp",
										style: { width: `${hud.mp / hud.mpMax * 100}%` }
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "meter",
									"aria-label": "Выносливость",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "st",
										style: { width: `${hud.stamina / hud.staminaMax * 100}%` }
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "stat-row mt-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											Math.ceil(hud.hp),
											"/",
											hud.hpMax
										] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coins, {
												className: "size-3.5",
												"aria-hidden": "true"
											}), hud.gold]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: clock(hud.time) }),
										hud.combo > 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Серия ", hud.combo] }) : null
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "btn-ghost mt-2 px-3 py-1 text-base",
									onClick: () => gameApi()?.pause(),
									children: "Пауза"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "zone",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Руины Пепла" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-sm text-gold-2",
									children: hud.objective
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "fine-hint mt-2",
									children: "WASD — ход, мышь — обзор, ЛКМ или F — удар, Q E R — навыки, пробел — уклон, 1 — зелье"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "w-16 shrink-0" })
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "hud-bottom",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stick, { onChange: (x, y) => gameApi()?.setJoy(x, y) }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "skillbar",
							children: [kit.skills.map((skill, index) => {
								const cd = hud.skills[index]?.cd ?? 0;
								const max = hud.skills[index]?.max || skill.cd;
								const pct = max > 0 ? Math.min(1, cd / max) : 0;
								const blocked = cd > 0 || hud.mp < skill.cost;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "skill",
									disabled: blocked,
									onPointerDown: (e) => {
										e.preventDefault();
										if (!blocked) gameApi()?.skill(index);
									},
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: skill.key }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: skill.name }),
										pct > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "cd-cover",
											style: { height: `${pct * 100}%` }
										}) : null
									]
								}, skill.key);
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "skill",
								disabled: hud.potions <= 0 || hud.potionCd > 0 || hud.hp >= hud.hpMax,
								onPointerDown: (e) => {
									e.preventDefault();
									gameApi()?.potion();
								},
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "1" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: hud.potions }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs text-muted",
										children: "Зелье"
									}),
									hud.potionCd > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "cd-cover",
										style: { height: `${Math.min(100, hud.potionCd / 8 * 100)}%` }
									}) : null
								]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "cluster touch-only",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "skill",
								onPointerDown: (e) => {
									e.preventDefault();
									gameApi()?.dodge();
								},
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "Пробел" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "Уклон" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "atk",
								onPointerDown: (e) => {
									e.preventDefault();
									gameApi()?.attackDown();
								},
								onPointerUp: (e) => {
									e.preventDefault();
									gameApi()?.attackUp();
								},
								onPointerCancel: () => gameApi()?.attackUp(),
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "F" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "Удар" })]
							})]
						})
					]
				})]
			}) : null,
			hud.screen === "title" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "title-layer",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
					className: "panel title-top",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "kicker inline-flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, {
								className: "size-4",
								"aria-hidden": "true"
							}), "Хроники рубежа"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "wordmark",
							children: "Чёрные Пески"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 max-w-md text-sm leading-relaxed text-muted",
							children: "Ночь у руин, где выбирают один путь — клинок, тетиву или огонь. Зачистите лагерь и разбудите Стража Пепла."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-gold-2",
							children: hud.bestNight > 0 ? `Лучшая ночь: ${hud.bestNight}` : "Первая ночь ещё не пережита"
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "panel title-bottom ornate",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "class-row",
							children: CLASSES.map((item) => {
								const Icon = item.id === "blade" ? Sword : item.id === "bow" ? Target : Flame;
								const on = selected === item.id;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "class-card",
									"data-on": on ? "true" : "false",
									onClick: () => setSelected(item.id),
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "class-role inline-flex items-center gap-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, {
												className: "size-3.5",
												"aria-hidden": "true"
											}), item.role]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "class-name",
											children: item.name
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-1 text-sm leading-snug text-muted",
											children: item.blurb
										})
									]
								}, item.id);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "kit-line",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: kit.range }), kit.skills.map((skill) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
									skill.key,
									" ",
									skill.name
								] }),
								" ",
								skill.blurb
							] }, skill.key))]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "row-btns",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "btn-gold",
								disabled: !hud.ready || Boolean(bootError),
								onClick: () => gameApi()?.start(selected),
								children: hud.ready ? "В бой" : "Собираем лагерь…"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "fine-hint",
							children: "На телефоне — рычаг слева и кнопки справа. Тяните взгляд по земле, чтобы повернуть камеру."
						})
					]
				})]
			}) : null,
			hud.screen === "pause" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "modal-wrap",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "modal ornate",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "kicker",
							children: "Привал"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Пауза" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm text-muted",
							children: [
								"Руины ждут. Ночь ",
								hud.night,
								" ещё не кончилась."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "row-btns",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "btn-gold",
									onClick: () => gameApi()?.resume(),
									children: "Дальше"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "btn-ghost",
									onClick: () => gameApi()?.toggleShake(),
									children: ["Тряска: ", hud.shakeOn ? "вкл" : "выкл"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "btn-ghost",
									onClick: () => gameApi()?.toggleMute(),
									children: [
										hud.muted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VolumeX, { className: "mr-1 inline size-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "mr-1 inline size-4" }),
										"Звук: ",
										hud.muted ? "выкл" : "вкл"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "btn-ghost",
									onClick: () => gameApi()?.menu(),
									children: "В меню"
								})
							]
						})
					]
				})
			}) : null,
			hud.screen === "dead" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "modal-wrap",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "modal ornate",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Skull, {
							className: "mx-auto size-8 text-ember",
							"aria-hidden": "true"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Вы пали" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm text-muted",
							children: [
								"Песок принял вас на ночи ",
								hud.night,
								". Убито ",
								hud.kills,
								", золота ",
								hud.gold,
								", время ",
								clock(hud.time),
								"."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "row-btns",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "btn-ember",
								onClick: () => gameApi()?.retry(),
								children: "Ещё раз"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "btn-ghost",
								onClick: () => gameApi()?.menu(),
								children: "В меню"
							})]
						})
					]
				})
			}) : null,
			hud.screen === "win" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "modal-wrap",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "modal ornate",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, {
							className: "mx-auto size-8 text-gold",
							"aria-hidden": "true"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "Ночь пережита" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm text-muted",
							children: [
								"Страж пал. До рассвета ещё далеко — ночь ",
								hud.night + 1,
								" будет злее. Золота ",
								hud.gold,
								", уровень ",
								hud.level,
								"."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "row-btns",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "btn-gold",
								onClick: () => gameApi()?.nextNight(),
								children: "Следующая ночь"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "btn-ghost",
								onClick: () => gameApi()?.menu(),
								children: "В меню"
							})]
						})
					]
				})
			}) : null,
			bootError ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "error-banner ornate",
				role: "alert",
				children: ["Не удалось открыть мир: ", bootError]
			}) : null
		]
	});
}
var routes_exports = /* @__PURE__ */ __exportAll({ component: () => Home });
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GameView, {});
}
//#endregion
export { classById as i, patchHud as n, setGameApi as r, routes_exports as t };
